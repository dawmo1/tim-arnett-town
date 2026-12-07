// Streaming under a fast flight (headless): flies a straight-line route at a fixed speed in real time (60 frames a
// second, simulated network latency on every data fetch) and logs how the tile streaming keeps up.
//   node --max-old-space-size=1024 fly-sim.mjs [speed m/s = 180] [alt m = 300] [quality = medium]   (LAT=ms latency, default 90)
// "missingAhead": land tiles in front of you within VIS m (default 800) that aren't built yet; "leadM": how far straight
// ahead the built city reaches; "streamMs": main-thread time a frame spends in the world streaming.
import { ROOT } from './headless.mjs';
const realFetch = globalThis.fetch;
const LAT = +(process.env.LAT || 90);
globalThis.fetch = (u) => new Promise((r) => setTimeout(() => r(realFetch(u)), LAT * (0.6 + Math.random() * 0.8)));
const THREE = await import(ROOT + 'vendor/three.module.js');
const W = await import(ROOT + 'src/world.js');
const speed = +(process.argv[2] || 180), alt = +(process.argv[3] || 300), q = process.argv[4] || 'medium', FPS = +(process.env.FPS || 60);
const scene = new THREE.Scene();
await W.initWorld(scene, q);
W.setPropQuality(q); W.setDetailRadius(q === 'low' ? 260 : q === 'medium' ? 400 : 520);
const route = [[91, 259], [4639, 1458], [3100, 640], [5472, -22]];
let x = route[0][0], z = route[0][1];
await W.preload(x, z, 300);
const T = 200, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const frames = []; let leg = 1, hx = 0, hz = 0;
let tNext = performance.now();
while (leg < route.length) {
  const [gx, gz] = route[leg], d = Math.hypot(gx - x, gz - z);
  hx = (gx - x) / d; hz = (gz - z) / d;
  const step = speed / FPS;
  if (d < step) { leg++; continue; }
  x += hx * step; z += hz * step;
  W.setStreamMotion?.(hx * speed, hz * speed, alt > 100);
  const t0 = performance.now();
  W.updateWorld(x, z, 1 / FPS);
  const ms = performance.now() - t0;
  const built = W.builtTiles, R = +(process.env.VIS || 800); let miss = 0, lead = 0;
  for (let tz = Math.floor((z - R) / T); tz <= Math.floor((z + R) / T); tz++) for (let tx = Math.floor((x - R) / T); tx <= Math.floor((x + R) / T); tx++) {
    const k = tx + '_' + tz; if (!W.D.tileSet.has(k)) continue;
    const cx = (tx + 0.5) * T - x, cz = (tz + 0.5) * T - z;
    if (Math.hypot(cx, cz) > R || cx * hx + cz * hz < 0) continue;
    if (!built.has(k)) miss++;
  }
  for (let s = 0; s <= 1500; s += 25) { const k = Math.floor((x + hx * s) / T) + '_' + Math.floor((z + hz * s) / T); if (W.D.tileSet.has(k) && !built.has(k)) break; lead = s; }
  frames.push({ ms, miss, lead, late: Math.max(0, t0 - tNext), R: W.streamRadius?.() || 400, n: built.size });
  tNext += 1000 / FPS; const w = tNext - performance.now(); if (w > 0) await sleep(w); else tNext = performance.now();
}
const N = frames.length, srt = (k) => frames.map((f) => f[k]).sort((a, b) => a - b), pct = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
const ms = srt('ms'), miss = srt('miss'), lead = srt('lead'), late = srt('late');
console.log(JSON.stringify({ speed, alt, q, FPS, frames: N, buildR: frames[N >> 1].R, builtMean: Math.round(frames.reduce((a, f) => a + f.n, 0) / N),
  streamMs: { p50: +pct(ms, 0.5).toFixed(2), p99: +pct(ms, 0.99).toFixed(2), max: +ms[N - 1].toFixed(1), over8: ms.filter((v) => v > 8).length },
  lateMs: { p99: +pct(late, 0.99).toFixed(1), max: +late[N - 1].toFixed(1), over16: late.filter((v) => v > 16).length },
  missingAhead: { mean: +(miss.reduce((a, b) => a + b, 0) / N).toFixed(1), p90: pct(miss, 0.9), max: miss[N - 1] },
  leadM: { p10: pct(lead, 0.1), median: pct(lead, 0.5), min: lead[0], fracUnder200: +(frames.filter((f) => f.lead < 200).length / N).toFixed(2) } }));
process.exit(0);
