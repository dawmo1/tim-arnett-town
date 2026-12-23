// Small hand jobs done standing or walking (Dain, 2026-12-22: "make sure there is good animation for every single
// action"): pressing a button, picking something up, drawing a gun, throwing, drilling, bagging cash. They lie over
// whatever the legs do (st.over), never hold the player still, and give way to aiming and punches (main.js).
// anim.js plays them (gest / hold) and sends the code like any action (g_<name>); ik.js puts the hands on the spots.
//
// One gesture: { d: seconds, loop, keys: [[k, { L, R, spine, tw, head, hy, dn }], ...], prop, gun }
//   L / R: where that hand goes: [forward, up, to the left] in metres off the body, or a named spot off the head / chest
//   ('mouth', 'crown', 'eyes', 'strap'), or 'horn' / 'dash' off the hands on the wheel; left out = the hand is free
//   spine: bend forward, tw: shoulders turned (+ left), head: nod, hy: look (+ left), dn: 0..1 down on the haunches
//   gun: true = the gun stays in the hand; a number = it's out of sight until that point (drawing) or, negative, after it
const both = (f, u, s) => ({ L: [f, u, s], R: [f, u, -s] });
export const G = {
  throw: { d: 0.5, gun: -0.28, keys: [[0, { R: [-0.2, 1.72, -0.36], L: [0.42, 1.4, 0.16], tw: -26, spine: -7 }], [0.28, { R: [0.42, 1.8, -0.14], L: [0.2, 1.15, 0.26], tw: 14, spine: 12 }], [0.52, { R: [0.46, 0.95, 0.12], tw: 26, spine: 22 }], [1, {}]] },
  cock: { d: 1, loop: 1, gun: true, keys: [[0, { R: [-0.2, 1.7, -0.36], L: [0.44, 1.42, 0.14], tw: -24, spine: -5 }], [0.5, { R: [-0.21, 1.72, -0.36], L: [0.44, 1.43, 0.14], tw: -25, spine: -5 }], [1, { R: [-0.2, 1.7, -0.36], L: [0.44, 1.42, 0.14], tw: -24, spine: -5 }]] },
  pick: { d: 0.8, keys: [[0, {}], [0.4, { R: [0.4, 0.09, -0.14], dn: 1, spine: 24, head: 12 }], [0.52, { R: [0.38, 0.1, -0.12], dn: 1, spine: 24, head: 12 }], [0.8, { R: [0.26, 0.95, -0.16], spine: 6 }], [1, {}]] },
  put: { d: 0.9, keys: [[0, both(0.36, 1.02, 0.15)], [0.45, { ...both(0.44, 0.14, 0.16), dn: 1, spine: 26, head: 10 }], [0.6, { ...both(0.44, 0.12, 0.2), dn: 1, spine: 24, head: 10 }], [1, {}]] },
  press: { d: 0.6, keys: [[0, {}], [0.38, { R: [0.5, 1.24, -0.08], spine: 4, head: 6 }], [0.52, { R: [0.55, 1.24, -0.08], spine: 6, head: 6 }], [1, {}]] },
  type: { d: 1.5, loop: 1, keys: [[0, { R: [0.44, 1.1, -0.1], L: [0.42, 1.07, 0.12], head: 14, spine: 7 }], [0.18, { R: [0.47, 1.05, -0.06], L: [0.42, 1.09, 0.12], head: 14, spine: 7 }], [0.36, { R: [0.44, 1.1, -0.12], L: [0.45, 1.05, 0.09], head: 15, spine: 7 }], [0.58, { R: [0.46, 1.05, -0.12], L: [0.42, 1.09, 0.13], head: 13, spine: 7 }], [0.8, { R: [0.44, 1.1, -0.07], L: [0.45, 1.05, 0.12], head: 6, spine: 6 }], [1, { R: [0.44, 1.1, -0.1], L: [0.42, 1.07, 0.12], head: 14, spine: 7 }]] },
  card: { d: 0.75, keys: [[0, { R: [0.05, 0.95, -0.26] }], [0.36, { R: [0.52, 1.32, -0.1], spine: 4, head: 6 }], [0.62, { R: [0.52, 1.06, -0.1], spine: 6, head: 10 }], [1, {}]] },
  dial: { d: 1.5, loop: 1, keys: [[0, { R: [0.5, 1.05, -0.1], L: [0.46, 1.2, 0.2], spine: 18, head: 6, hy: 26, dn: 0.2 }], [0.25, { R: [0.5, 1.0, -0.05], L: [0.46, 1.2, 0.2], spine: 18, head: 6, hy: 28, dn: 0.2 }], [0.5, { R: [0.5, 0.95, -0.1], L: [0.46, 1.2, 0.2], spine: 18, head: 6, hy: 26, dn: 0.2 }], [0.75, { R: [0.5, 1.0, -0.15], L: [0.46, 1.2, 0.2], spine: 18, head: 6, hy: 24, dn: 0.2 }], [1, { R: [0.5, 1.05, -0.1], L: [0.46, 1.2, 0.2], spine: 18, head: 6, hy: 26, dn: 0.2 }]] },
  drill: { d: 0.42, loop: 1, keys: [[0, { R: [0.4, 1.12, -0.1], L: [0.52, 1.14, 0.04], spine: 13, head: 8, dn: 0.14 }], [0.3, { R: [0.425, 1.135, -0.1], L: [0.54, 1.15, 0.04], spine: 15, head: 8, dn: 0.14 }], [0.65, { R: [0.41, 1.11, -0.09], L: [0.525, 1.13, 0.05], spine: 14, head: 7, dn: 0.14 }], [1, { R: [0.4, 1.12, -0.1], L: [0.52, 1.14, 0.04], spine: 13, head: 8, dn: 0.14 }]] },
  pry: { d: 1.2, loop: 1, keys: [[0, { R: [0.52, 1.12, -0.1], L: [0.54, 1.24, 0.03], spine: 20, tw: 12, dn: 0.1 }], [0.55, { R: [0.3, 1.02, -0.26], L: [0.36, 1.14, -0.1], spine: -7, tw: -20, dn: 0.22 }], [0.7, { R: [0.29, 1.0, -0.27], L: [0.35, 1.12, -0.11], spine: -9, tw: -22, dn: 0.24 }], [1, { R: [0.52, 1.12, -0.1], L: [0.54, 1.24, 0.03], spine: 20, tw: 12, dn: 0.1 }]] },
  scoop: { d: 0.8, loop: 1, prop: 'moneybag', keys: [[0, { L: [0.22, 1.02, 0.2], R: [0.56, 0.92, -0.16], spine: 20, head: 14 }], [0.25, { L: [0.24, 1.03, 0.2], R: [0.5, 0.94, -0.02], spine: 18, head: 16 }], [0.6, { L: [0.26, 1.04, 0.19], R: [0.28, 1.06, 0.14], spine: 9, tw: 12, head: 18 }], [1, { L: [0.22, 1.02, 0.2], R: [0.56, 0.92, -0.16], spine: 20, head: 14 }]] },
  plant: { d: 1, keys: [[0, both(0.28, 1.0, 0.1)], [0.35, { ...both(0.53, 1.16, 0.08), spine: 10, head: 6 }], [0.55, { ...both(0.56, 1.16, 0.1), spine: 13, head: 6 }], [0.72, { L: [0.5, 1.14, 0.1], R: [0.53, 1.18, 0], spine: 8, head: 8 }], [1, {}]] },
  hat: { d: 0.8, keys: [[0, {}], [0.4, { L: 'crown', R: 'crown', head: 8 }], [0.6, { L: 'crown', R: 'crown', head: 2 }], [1, {}]] },
  specs: { d: 0.7, keys: [[0, {}], [0.4, { L: 'eyes', R: 'eyes', head: 8 }], [0.58, { L: 'eyes', R: 'eyes' }], [1, {}]] },
  vest: { d: 1.1, keys: [[0, {}], [0.25, { ...both(0.24, 1.42, 0.12), head: 14 }], [0.5, { ...both(0.2, 1.08, 0.19), head: 18, spine: -4 }], [0.68, { L: [0.26, 1.12, 0.02], R: [0.24, 1.1, -0.1], head: 18 }], [0.8, { L: [0.24, 1.25, 0.04], R: [0.24, 1.22, -0.08], spine: -5 }], [1, {}]] },
  draw: { d: 0.4, gun: 0.3, keys: [[0, { R: [-0.02, 0.98, -0.25] }], [0.3, { R: [-0.05, 0.96, -0.25], tw: -7 }], [0.65, { R: [0.34, 1.16, -0.16], L: [0.32, 1.12, 0.0] }], [1, {}]] },
  sling: { d: 0.45, gun: 0.4, keys: [[0, { R: [0.0, 1.45, -0.26], tw: -8 }], [0.38, { R: [-0.12, 1.52, -0.14], tw: -14, spine: 5 }], [0.7, { R: [0.26, 1.12, -0.16], L: [0.36, 1.14, 0.06], tw: 4 }], [1, { R: [0.24, 1.06, -0.16], L: [0.36, 1.1, 0.08] }]] },
  det: { d: 0.6, gun: true, keys: [[0, {}], [0.35, { L: [0.34, 1.3, 0.1], head: 10, hy: 8 }], [0.45, { L: [0.36, 1.33, 0.1], head: 10, hy: 8 }], [0.65, { L: [0.34, 1.28, 0.1], head: 4 }], [1, {}]] },
  pay: { d: 0.8, prop: 'cash', keys: [[0, { R: [0.05, 0.95, -0.22] }], [0.4, { R: [0.56, 1.08, -0.05], spine: 5, head: 4 }], [0.62, { R: [0.57, 1.08, -0.05], spine: 5, head: 6 }], [1, {}]] },
  fix: { d: 1.3, loop: 1, keys: [[0, { R: [0.52, 0.92, -0.14], L: [0.48, 0.96, 0.18], spine: 30, head: 4 }], [0.3, { R: [0.56, 0.86, -0.04], L: [0.48, 0.96, 0.18], spine: 32, head: 6 }], [0.6, { R: [0.5, 0.9, -0.18], L: [0.52, 0.92, 0.12], spine: 31, head: 4, hy: -10 }], [1, { R: [0.52, 0.92, -0.14], L: [0.48, 0.96, 0.18], spine: 30, head: 4 }]] },
  vape: { d: 1.5, keys: [[0, {}], [0.25, { R: 'mouth', head: 3 }], [0.5, { R: 'mouth', head: -3 }], [0.68, { R: [0.26, 1.15, -0.2], head: -14, spine: -3 }], [0.85, { R: [0.24, 1.1, -0.22], head: -12 }], [1, {}]] },
  photo: { d: 2, loop: 1, prop: 'phone', keys: [[0, { L: [0.4, 1.54, 0.05], R: [0.4, 1.52, -0.05] }], [1, { L: [0.4, 1.54, 0.05], R: [0.4, 1.52, -0.05] }]] },
  selfie: { d: 2, loop: 1, prop: 'phone', keys: [[0, { L: [0.6, 1.62, 0.24], tw: -14, hy: 14, head: -4 }], [1, { L: [0.6, 1.62, 0.24], tw: -14, hy: 14, head: -4 }]] },
  wave: { d: 1.1, gun: true, keys: [[0, {}], [0.2, { L: [0.24, 1.72, 0.34], head: -3 }], [0.36, { L: [0.24, 1.74, 0.22], head: 4 }], [0.52, { L: [0.24, 1.72, 0.4] }], [0.68, { L: [0.24, 1.74, 0.24] }], [1, {}]] },
  jeer: { d: 1, gun: true, keys: [[0, {}], [0.22, { L: [0.56, 1.4, 0.05], spine: 7, head: -5 }], [0.38, { L: [0.42, 1.3, 0.12], spine: 3 }], [0.54, { L: [0.58, 1.42, 0.03], spine: 8, head: -6 }], [0.72, { L: [0.4, 1.25, 0.3], tw: 8 }], [1, {}]] },
  rip: { d: 0.5, keys: [[0, { R: 'strap' }], [0.35, { R: 'strap' }], [0.6, { R: [0.3, 1.5, -0.55] }], [1, {}]] },
  // ball games (src/activities/tbk.js); leg: the right leg, back (-1) and through the ball (1)
  dribble: { d: 0.54, loop: 1, keys: [[0, { R: [0.4, 0.98, -0.3], spine: 6 }], [0.35, { R: [0.44, 0.76, -0.3], spine: 9 }], [0.7, { R: [0.43, 0.8, -0.3], spine: 9 }], [1, { R: [0.4, 0.98, -0.3], spine: 6 }]] },
  hoopup: { d: 1.4, loop: 1, keys: [[0, { ...both(0.27, 1.7, 0.11), head: -10 }], [0.5, { ...both(0.27, 1.72, 0.11), head: -10 }], [1, { ...both(0.27, 1.7, 0.11), head: -10 }]] },
  hoopshot: { d: 0.55, keys: [[0, { ...both(0.27, 1.72, 0.11), head: -10 }], [0.3, { L: [0.36, 1.95, 0.14], R: [0.46, 2.04, -0.04], head: -10, spine: -3 }], [0.65, { L: [0.34, 1.85, 0.18], R: [0.52, 1.92, -0.04], head: -8 }], [1, {}]] },
  bump: { d: 0.5, keys: [[0, { ...both(0.4, 0.86, 0.05), dn: 0.35, spine: 12 }], [0.35, { ...both(0.52, 1.14, 0.03), dn: 0.1, spine: 4 }], [0.6, { ...both(0.52, 1.1, 0.04) }], [1, {}]] },
  spike: { d: 0.5, keys: [[0, { R: [-0.16, 1.82, -0.26], L: [0.36, 1.85, 0.14], tw: -20, spine: -8 }], [0.32, { R: [0.36, 2.06, -0.1], L: [0.3, 1.3, 0.2], tw: 10, spine: 6 }], [0.55, { R: [0.46, 1.2, 0.06], tw: 20, spine: 18 }], [1, {}]] },
  kick: { d: 0.5, keys: [[0, {}], [0.26, { leg: -1, L: [0.3, 1.2, 0.4], R: [-0.2, 1.05, -0.4], spine: 4 }], [0.5, { leg: 1, L: [-0.1, 1.1, 0.42], R: [0.25, 1.15, -0.4], spine: -7 }], [1, {}]] },
  // at the wheel (the left hand stays on it)
  horn: { d: 0.4, keys: [[0, {}], [0.3, { R: 'horn' }], [0.6, { R: 'horn' }], [1, {}]] },
  dash: { d: 0.8, keys: [[0, {}], [0.35, { R: 'dash', head: 8, hy: -14 }], [0.6, { R: 'dash', head: 8, hy: -14 }], [1, {}]] },
  back: { d: 2, loop: 1, keys: [[0, { tw: -34, hy: -62, spine: -2 }], [1, { tw: -34, hy: -62, spine: -2 }]] },
};
// sent over the network by their place in this list: only ever append
const ORDER = ['throw', 'cock', 'pick', 'put', 'press', 'type', 'card', 'dial', 'drill', 'pry', 'scoop', 'plant', 'hat', 'specs', 'vest', 'draw', 'sling', 'det', 'pay', 'fix', 'vape', 'photo', 'selfie', 'rip', 'horn', 'dash', 'back', 'wave', 'jeer'];
const LATER = ['dribble', 'hoopup', 'hoopshot', 'bump', 'spike', 'kick']; // (added after others had joined anim.js's list behind these: append here now)
export const GEST_CODES = ORDER.map((n) => 'g_' + n), GEST_LATER = LATER.map((n) => 'g_' + n);
const BY = new Map([...ORDER, ...LATER].map((n) => ['g_' + n, G[n]]));
export const isGest = (n) => BY.has(n);
export const gestOf = (n) => BY.get(n);
const WHEEL = new Set(['g_horn', 'g_dash', 'g_back']);
export const atWheel = (n) => WHEEL.has(n);
// is the gun out of sight now (put away while the hands do something else)
export function gunAway(a) { const g = BY.get(a.n)?.gun; return g === true || WHEEL.has(a.n) || !BY.has(a.n) ? false : g > 0 ? a.k < g : g < 0 ? a.k > -g : true; }

const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
// the two key frames round k and how far between them (shared scratch)
const F = { a: null, b: null, u: 0 };
export function frame(a) {
  const K = BY.get(a.n).keys, k = a.k || 0; let i = 0;
  while (i < K.length - 2 && k > K[i + 1][0]) i++;
  F.a = K[i][1]; F.b = K[i + 1][1]; F.u = sm((k - K[i][0]) / Math.max(1e-6, K[i + 1][0] - K[i][0])); return F;
}
const mix = (n) => (F.a[n] || 0) + ((F.b[n] || 0) - (F.a[n] || 0)) * F.u;
const to = (o, i, v, w) => { o[i] += (v - o[i]) * w; };
// over the pose the legs and body already have
export function gestPose(P, a, st) {
  frame(a); const moving = (st.speed || 0) > 0.3 || st.drive || st.sit, half = moving ? 0.55 : 1;
  P.spine[0] += mix('spine') * half * 0.6; P.chest[0] += mix('spine') * half * 0.4; P.spine[1] += mix('tw') * 0.55; P.chest[1] += mix('tw') * 0.45;
  P.head[0] += mix('head'); P.head[1] += mix('hy');
  const dn = moving || st.crouch ? 0 : mix('dn');
  if (dn > 0.01) { // down on the haunches, one foot back
    P.root[1] -= 0.46 * dn; P.hips[0] += 12 * dn;
    to(P.thighL, 0, -112, dn); to(P.shinL, 0, 112, dn); to(P.footL, 0, -14, dn); to(P.thighR, 0, -62, dn); to(P.shinR, 0, 122, dn); to(P.footR, 0, 18, dn); to(P.thighL, 2, 8, dn); to(P.thighR, 2, -8, dn);
  }
  const lg = mix('leg'), la = Math.min(1, Math.abs(lg)); if (la > 0.01) { to(P.thighR, 0, lg > 0 ? -66 : 34, la); to(P.shinR, 0, lg > 0 ? 12 : 82, la); to(P.footR, 0, lg > 0 ? 24 : 10, la); }
  for (let i = 0; i < 2; i++) { // the arm roughly there with the elbow bent (ik.js takes the hand the rest of the way)
    const S = i ? 'R' : 'L', w = (F.a[S] ? 1 - F.u : 0) + (F.b[S] ? F.u : 0); if (w < 0.001 || st.drive) continue;
    const s = i ? -1 : 1, u = i ? P.upper_armR : P.upper_armL, f = i ? P.forearmR : P.forearmL, p = F.u < 0.5 ? F.a[S] || F.b[S] : F.b[S] || F.a[S], back = Array.isArray(p) && p[0] < -0.08, up = !Array.isArray(p) || p[1] > 1.4;
    const hd = !Array.isArray(p); to(u, 0, hd ? -64 : back ? (up ? -120 : 24) : up ? -72 : -44, w); to(u, 1, 0, w); to(u, 2, (hd ? 34 : back ? 58 : 14) * s, w); to(f, 0, hd ? -118 : back || up ? -96 : -62, w);
  }
}
