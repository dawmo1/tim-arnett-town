// Numbers for the admin console's `perf` (and tools/perf/perf.cjs): draw calls and triangles a frame (every pass of the
// frame added up: shadows, the scene, bloom), frame times, shader programs, and every shader compiled *late* (once the
// loading pictures have lifted). A late compile is a hitch on a real PC (50-300 ms on Windows / ANGLE), so each one is
// listed with what compiled it: a material that skipped the prewarm (main.js prewarmShaders) shows up here at once.
// The list is kept in localStorage `tat-late-progs` (last 30) so it can be pasted into a bug report.
// Watching costs nothing a frame: it hooks three.js's program list (a push per new program) and renderer.render (one
// addition per pass, one assignment per draw). drawOwners() groups draws by owner for a few frames only, when asked.
import * as THREE from 'three';

let R = null, armed = false, lastMat = null, lastObj = null;
const acc = { calls: 0, tris: 0 }, cur = { calls: 0, tris: 0 };
const times = new Float32Array(240); let ti = 0, tn = 0; // frame times (ms), a ring
const late = []; let lateN = 0, onLate = null;
const KEY = 'tat-late-progs';

const matName = (m) => !m ? '?' : (m.name ? m.name + ' (' + m.type + ')' : m.type + (m.color ? ' #' + m.color.getHexString() : '') + (m.map ? ' map' : '') + (m.vertexColors ? ' vcol' : '') + (m.transparent ? ' transp' : '') + (m.side === THREE.DoubleSide ? ' 2side' : ''));

export function initPerfWatch(renderer) {
  R = renderer;
  // what is being drawn when a program is made (three makes them inside renderBufferDirect, shadow pass included)
  const rbd = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (cam, sc, geo, mat, obj, grp) { lastMat = mat; lastObj = obj; return rbd.call(this, cam, sc, geo, mat, obj, grp); };
  const progs = renderer.info.programs, push = progs.push;
  progs.push = function (...ps) {
    if (armed) for (const p of ps) {
      let who = ''; for (let o = lastObj; o && !who; o = o.parent) who = o.name || '';
      const e = { t: Math.round(performance.now() / 1000), prog: p.name || '', mat: matName(lastMat), obj: who.replace(/:merged$/, '') || (lastObj ? lastObj.type : '?'), k: String(lastMat?.customProgramCacheKey?.() || '').replace(/\s+/g, ' ').slice(0, 40) + ' ' + Object.entries(lastObj?.geometry?.attributes || {}).map(([n, a]) => n + a.itemSize).join(' ') };
      lastMat = lastObj = null;
      late.push(e); lateN++; if (late.length > 30) late.shift();
      try { localStorage.setItem(KEY, JSON.stringify(late)); } catch { /* private mode */ }
      try { onLate?.(e); } catch { /* only a note */ }
    }
    return push.apply(this, ps);
  };
  const render = renderer.render;
  renderer.render = function (...a) { const r = render.apply(this, a); acc.calls += this.info.render.calls; acc.tris += this.info.render.triangles; return r; };
}
// from main.js once the loading pictures lift: compiles from here on count as late
export function armLate(fn) { armed = true; onLate = fn || null; }
// once a frame, after the draw: ms = the frame's time
export function frameDone(ms) {
  cur.calls = acc.calls; cur.tris = acc.tris; acc.calls = acc.tris = 0;
  if (ms > 0 && ms < 5000) { times[ti] = ms; ti = (ti + 1) % times.length; if (tn < times.length) tn++; }
}
export function stats() {
  const t = Array.from(times.subarray(0, tn)).sort((a, b) => a - b), avg = t.length ? t.reduce((a, b) => a + b, 0) / t.length : 0, q = (k) => (t.length ? t[Math.min(t.length - 1, Math.floor(t.length * k))] : 0);
  const mem = performance.memory;
  return {
    calls: cur.calls, tris: cur.tris, programs: R ? R.info.programs.length : 0, geometries: R?.info.memory.geometries ?? 0, textures: R?.info.memory.textures ?? 0,
    frameAvg: avg, frameP95: q(0.95), frameMax: t.length ? t[t.length - 1] : 0, frames: t.length,
    lateN, late: late.slice(), heapMB: mem ? Math.round(mem.usedJSHeapSize / 1048576) : null,
  };
}
// Draw calls of the next `frames` frames grouped by owner (a named group, else the classify() answer, else "other"),
// main pass and shadow pass apart. classify(obj, chain) may name what main.js knows (vehicles, walkers).
let classifier = null;
export function setClassifier(fn) { classifier = fn; }
// the owners that are many things by design (every car, every person, the whole map): a budget check leaves them out
export const AGGREGATE = new Set(['vehicles', 'people', 'you', 'map tiles', 'instanced', 'other', 'sprites']);
export function drawOwners(scene, classify = classifier, frames = 2) {
  return new Promise((resolve) => {
    if (!R) return resolve(null);
    const sm = R.shadowMap, sr = sm.render, rbd = R.renderBufferDirect, main = {}, shadow = {};
    let inShadow = false, n = -1; const tot = { main: 0, shadow: 0 };
    const owner = (o) => {
      const chain = []; for (let p = o; p && p !== scene; p = p.parent) chain.push(p);
      const c = classify?.(o, chain); if (c) return c;
      const named = chain.find((p) => p.name && !/:merged$/.test(p.name)) || chain.find((p) => p.name);
      if (named) return named.name.replace(/:merged$/, '').replace(/[_-]?\d[\d_.-]*$/, '');
      const top = chain[chain.length - 1];
      if (top && top.matrixAutoUpdate === false && top.isGroup) return 'map tiles';
      return o.isInstancedMesh ? 'instanced' : o.isSkinnedMesh ? 'people' : o.isSprite ? 'sprites' : 'other';
    };
    sm.render = function (...a) { inShadow = true; try { return sr.apply(this, a); } finally { inShadow = false; } };
    R.renderBufferDirect = function (cam, sc, geo, mat, obj, grp) {
      if (n >= 0) { const b = inShadow ? shadow : main, k = owner(obj); b[k] = (b[k] || 0) + 1; tot[inShadow ? 'shadow' : 'main']++; }
      return rbd.call(this, cam, sc, geo, mat, obj, grp);
    };
    const step = () => {
      if (++n < frames) return requestAnimationFrame(step);
      sm.render = sr; R.renderBufferDirect = rbd;
      const top = (o) => Object.entries(o).map(([k, v]) => [k, Math.round((v / frames) * 10) / 10]).sort((a, b) => b[1] - a[1]);
      resolve({ main: top(main), shadow: top(shadow), mainTotal: tot.main / frames, shadowTotal: tot.shadow / frames });
    };
    requestAnimationFrame(step);
  });
}
