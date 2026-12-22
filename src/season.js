// The season (Phase 11.g), from the real date in Quad Cities time, the same for everyone: what colour each crown is, who has
// dropped their leaves, and how green the lawns are. `setSeason` (admin console `season`) forces one on this screen.
//   year day -> green-up in mid April (crabapples and pears in bloom), full summer from late May, colour from late
//   September with its peak in mid October, bare by mid November; pin and bur oaks hang on to brown leaves all winter
import { WX } from './city/mats.js';

export const SEASON = { day: 200, name: 'summer', forced: null };
const DAY = { winter: 15, spring: 116, summer: 190, autumn: 288 }, listeners = [];
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const onSeason = (f) => listeners.push(f);
export function updateSeason(ms = Date.now()) {
  const d = new Date(ms - 21600000), day = SEASON.forced ? DAY[SEASON.forced] : Math.floor((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000);
  if (day === SEASON.day && SEASON.set) return; SEASON.set = true; SEASON.day = day;
  SEASON.name = day < 80 || day >= 335 ? 'winter' : day < 150 ? 'spring' : day < 262 ? 'summer' : 'autumn';
  WX.dormant.value = 1 - sm(88, 118, day) * (1 - sm(300, 338, day)); // (cool-season lawns go tan slowly, and never all the way)
  for (const f of listeners) f();
}
export function setSeason(name) { SEASON.forced = DAY[name] ? name : null; SEASON.set = false; updateSeason(); return SEASON.name; }
// linear colours, multiplied with the pale leaf cards
const GREEN = { oak: [0.12, 0.21, 0.045], maple: [0.13, 0.25, 0.05], locust: [0.24, 0.35, 0.07], elm: [0.12, 0.22, 0.05], linden: [0.14, 0.25, 0.055], cotton: [0.17, 0.27, 0.07], pear: [0.12, 0.23, 0.045], crab: [0.13, 0.2, 0.055], spruce: [0.1, 0.17, 0.115], pine: [0.13, 0.24, 0.12] };
const FALL = { oak: [[0.32, 0.1, 0.035], [0.3, 0.16, 0.05]], maple: [[0.75, 0.13, 0.03], [0.85, 0.32, 0.03], [0.85, 0.5, 0.05]], locust: [[0.85, 0.6, 0.06]], elm: [[0.7, 0.5, 0.07], [0.5, 0.35, 0.08]], linden: [[0.75, 0.55, 0.08]], cotton: [[0.85, 0.62, 0.07]], pear: [[0.45, 0.07, 0.05], [0.65, 0.18, 0.04]], crab: [[0.55, 0.3, 0.06]] };
export function crownTint(c, n, S, t) {
  const g = GREEN[n], s = t.seed, k = 0.8 + ((s * 17.3) % 1) * 0.4, warm = ((s * 41.7) % 1), d = SEASON.day; c.setRGB(g[0] * k * (0.88 + warm * 0.3), g[1] * k, g[2] * k * (1.1 - warm * 0.3));
  if (S.ever) return c;
  const u = ((s * 23.9) % 1), out = 104 + u * 12, gone = 304 + u * 16 + (n === 'oak' ? 14 : 0) - (n === 'locust' ? 8 : 0), full = sm(out, out + 26, d) * (1 - sm(262 + u * 8, 284 + u * 8, d));
  if (S.flower && d >= out - 8 && d < out + 9) { c.setRGB(...S.flower.map((v) => v * 1.15)); return c; }
  if (d < out || d > gone) { if (n === 'oak' && u < 0.45) { c.setRGB(0.2 * k, 0.115 * k, 0.055 * k); return c; } c.g += 8; return c; } // (bare)
  if (d < 200) { const y = 1 - full; c.r += 0.13 * y; c.g += 0.17 * y; c.b += 0.01 * y; } else if (full < 1) { const F = FALL[n], f = F[Math.floor(warm * F.length)], y = 1 - full; c.r += (f[0] * k - c.r) * y; c.g += (f[1] * k - c.g) * y; c.b += (f[2] * k - c.b) * y; }
  return c;
}
