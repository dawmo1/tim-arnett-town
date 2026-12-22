// Darts with nothing drawn (darts.js shows it, selftest.mjs checks it): the board's scoring, checkouts and where a player aims.
export const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
// board radii in mm (regulation)
export const BULL = 6.35, OUTER_BULL = 15.9, TR_IN = 99, TR_OUT = 107, DB_IN = 162, DB_OUT = 170, EDGE = 228;
export function scoreAt(x, y) { // mm from the centre, y down -> { pts, label, n (the number hit), m (times) }
  const d = Math.hypot(x, y); if (d <= BULL) return { pts: 50, label: 'BULL', n: 25, m: 2 }; if (d <= OUTER_BULL) return { pts: 25, label: '25', n: 25, m: 1 }; if (d > DB_OUT) return { pts: 0, label: 'MISS', n: 0, m: 0 };
  const deg = ((Math.atan2(x, -y) * 180) / Math.PI + 360 + 9) % 360, n = ORDER[Math.floor(deg / 18)];
  if (d >= TR_IN && d <= TR_OUT) return { pts: n * 3, label: 'T' + n, n, m: 3 }; if (d >= DB_IN) return { pts: n * 2, label: 'D' + n, n, m: 2 }; return { pts: n, label: String(n), n, m: 1 };
}
const at = (n, r) => { const a = (ORDER.indexOf(n) * 18 * Math.PI) / 180; return [Math.sin(a) * r, -Math.cos(a) * r]; };
export const T = (n) => (n === 25 ? [0, 0] : at(n, 103)), D = (n) => (n === 25 ? [0, 0] : at(n, 166)), S = (n) => (n === 25 ? [11, 0] : at(n, 135));
// a way out from `rem` in `k` darts: labels, or null. dbl: the last dart must be a double (or the bull)
const LAST = (dbl) => { const o = []; for (const n of [20, 16, 18, 12, 10, 8, 14, 6, 4, 2, 19, 17, 15, 13, 11, 9, 7, 5, 3, 1]) o.push(['D' + n, n * 2]); o.push(['BULL', 50]); if (!dbl) { for (let n = 20; n; n--) o.unshift(['T' + n, n * 3]); for (let n = 1; n <= 20; n++) o.unshift([String(n), n]); o.push(['25', 25]); } return o; };
const ANY = (() => { const o = []; for (let n = 20; n; n--) o.push(['T' + n, n * 3]); for (let n = 20; n; n--) o.push([String(n), n]); o.push(['25', 25], ['BULL', 50]); return o; })(), OUT = { 0: LAST(false), 1: LAST(true) };
export function checkout(rem, k = 3, dbl = true) {
  if (rem < 1 || rem > 180) return null; const l = OUT[+dbl].find((q) => q[1] === rem); if (l) return [l[0]]; if (k < 2) return null;
  for (let need = 2; need <= k; need++) for (const [n, v] of ANY) if (v < rem) { const r = checkout(rem - v, need - 1, dbl); if (r && r.length < need) return [n, ...r]; } return null;
}
export const point = (l) => (l === 'BULL' ? [0, 0] : l === '25' ? [11, 0] : l[0] === 'T' ? T(+l.slice(1)) : l[0] === 'D' ? D(+l.slice(1)) : S(+l));
export function npcAim01(rem, dartsLeft, dbl) { // 301 / 501
  const c = checkout(rem, dartsLeft, dbl); if (c) return point(c[0]); if (rem > 60 + (dbl ? 2 : 0)) return T(20);
  for (const d of [32, 40, 24, 16, 8, 36, 20, 12, 4, 2]) if (rem - d > 0 && rem - d <= 20) return S(rem - d); return rem > 40 ? S(Math.min(20, rem - 32)) : S(1);
}
export const CRICKET = [20, 19, 18, 17, 16, 15, 25];
// cricket: me / them = { m: { n: marks 0-3 }, s: points }
export function npcAimCricket(me, them) {
  const open = CRICKET.filter((n) => (me.m[n] || 0) < 3); if (me.s < them.s) { const p = CRICKET.find((n) => (me.m[n] || 0) >= 3 && (them.m[n] || 0) < 3); if (p) return T(p); } if (open.length) return T(open[0]); const p = CRICKET.find((n) => (them.m[n] || 0) < 3); return T(p || 25);
}
export function hitCricket(me, them, h) { // counts a dart; returns { marks, pts }
  if (!CRICKET.includes(h.n)) return { marks: 0, pts: 0 }; const was = me.m[h.n] || 0, add = Math.min(3 - was, h.m), over = h.m - add; me.m[h.n] = was + add; const pts = over > 0 && (them.m[h.n] || 0) < 3 ? over * h.n : 0; me.s += pts; return { marks: add, pts };
}
export const wonCricket = (me, them) => CRICKET.every((n) => (me.m[n] || 0) >= 3) && me.s >= them.s;
