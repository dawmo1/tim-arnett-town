// perf runner: node perf.cjs [name]     env: NORENDER=1 (no drawing: real frame rates, for update() time and garbage;
// without it each spot also lists draws by owner and, on QUALITY=medium, fails (exit 1) past BUDGET_OWNER (60) draws for
// one feature or BUDGET_MAIN (600) for the main pass), URL (default http://localhost:8840/), SPOTS=json [[x,z],...], PROFILE=1 (CPU profile), ALLOC=1 (allocation sampling), QUALITY=low|medium|high
// Measures things that don't depend on the graphics chip (headless Chromium draws in software): requests and bytes
// to the menu and to playing, and at each spot: draw calls, triangles, shader programs, geometries, textures, scene
// objects, CPU ms per update() and per sceneMatrices(), garbage made per frame. Results in out/<name>.json.
// Needs playwright on NODE_PATH and the lines of ../soak/hooks.txt appended to src/main.js (TEMP-DBG: never commit them).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const NAME = process.argv[2] || 'run', OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const URL_ = process.env.URL || 'http://localhost:8840/';
const Q = process.env.QUALITY || 'high';
const log = (...a) => console.log(...a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)));
(async () => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'] });
  const page = await browser.newPage({ viewport: { width: +(process.env.VW || 128), height: +(process.env.VH || 72) } });
  const cdp = await page.context().newCDPSession(page);
  await page.route(/gstatic\.com\/firebasejs|vendor\/firebase|firebaseio|googleapis|firebasedatabase|fonts\.g/, (r) => r.abort());
  await page.addInitScript((q) => { localStorage.setItem('tat-name', 'Tester'); localStorage.setItem('tat-settings', JSON.stringify({ quality: q, autoQ: false, dynRes: false })); sessionStorage.setItem('tat-go', ''); }, Q);
  if (process.env.PATCH) await page.addInitScript(process.env.PATCH); // (an experiment: script run before the page's own)
  const net = { n: 0, bytes: 0, by: {}, list: [] };
  page.on('response', async (r) => {
    const u = r.url(); if (!u.startsWith(URL_)) return;
    const len = +(r.headers()['content-length'] || 0); const rel = u.slice(URL_.length).split('?')[0];
    const kind = rel.startsWith('data/roads') ? 'roads' : rel.startsWith('data/') ? 'tiles' : rel.startsWith('assets/models') ? 'models' : rel.startsWith('assets/sfx') ? 'sfx' : rel.startsWith('assets/music') ? 'music' : rel.startsWith('assets/') ? 'art' : rel.startsWith('src/') ? 'js' : rel.startsWith('vendor/') ? 'vendor' : 'page';
    net.n++; net.bytes += len; const b = net.by[kind] || (net.by[kind] = { n: 0, bytes: 0 }); b.n++; b.bytes += len; net.list.push([rel, len]);
  });
  const errs = [];
  page.on('pageerror', (e) => { errs.push(String(e.message).slice(0, 200)); log('PAGEERROR', e.message); });
  const snap = () => ({ n: net.n, mb: +(net.bytes / 1048576).toFixed(2), by: Object.fromEntries(Object.entries(net.by).map(([k, v]) => [k, [v.n, +(v.bytes / 1048576).toFixed(2)]])) });
  const res = { name: NAME, quality: Q, spots: [] }, budget = [];
  const t0 = Date.now();
  await page.goto(URL_);
  await page.waitForFunction(() => window.__dbg, null, { timeout: 480000 });
  await page.waitForFunction(() => !document.getElementById('menu').hidden, null, { timeout: 480000 }).catch(() => {});
  await page.waitForTimeout(4000);
  res.menu = { s: (Date.now() - t0) / 1000, ...snap() };
  log('menu', res.menu);
  const t1 = Date.now();
  await page.evaluate(() => { __dbg.startGame(window.__town || 'Davenport'); });
  await page.waitForFunction(() => __dbg.playing, null, { timeout: 600000 });
  await page.waitForFunction(() => { const l = document.getElementById('loader'); return l.hidden || getComputedStyle(l).opacity === '0'; }, null, { timeout: 600000 }).catch(() => {});
  res.play = { s: (Date.now() - t1) / 1000, ...snap() };
  log('play', res.play);
  // instruments
  if (process.env.NORENDER) await page.evaluate(() => { window.__norender = true; });
  await page.evaluate(() => {
    const D = __dbg; __ev('adm.clockOff += msToHour(net.now() + adm.clockOff, 12); adm.clockFrozen = net.now() + adm.clockOff');
    const P = window.__perf = { on: false, upd: 0, mat: 0, n: 0, calls: 0, tris: 0, frames: 0 };
    // (matrixPass: main.js's once-a-frame world matrix pass; before 2026-12-15 it was sceneMatrices itself)
    __ev(`{ const u0 = update, P = window.__perf;
      update = function (dt, t) { const a = performance.now(); u0(dt, t); if (P.on) { P.upd += performance.now() - a; P.n++; } };
      if (typeof matrixPass === 'function') { const m0 = matrixPass; matrixPass = function () { const a = performance.now(); m0(); if (P.on) P.mat += performance.now() - a; }; }
      else { const m0 = sceneMatrices; sceneMatrices = function (o, f) { if (o !== scene) return m0(o, f); const a = performance.now(); m0(o, f); if (P.on) P.mat += performance.now() - a; }; } }`);
    const R = D.renderer; R.info.autoReset = false;
    if (window.__norender) { const lod = () => D.scene.traverseVisible((o) => { if (o.isLOD && o.autoUpdate) o.update(D.camera); }); R.render = lod; __ev('composer.render = () => {}'); window.__lod = lod; __ev('composer.render = window.__lod'); }
    const tick = () => { if (P.on) { P.calls += R.info.render.calls; P.tris += R.info.render.triangles; P.frames++; } R.info.reset(); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    setInterval(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F13', key: 'F13' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'F13', key: 'F13' })); }, 20000);
  });
  const SPOTS = JSON.parse(process.env.SPOTS || 'null') || await page.evaluate(() => { const T = __dbg.W.places.towns; const g = (n) => { const t = T.find((t) => t.name === n); return [n, Math.round(t.x), Math.round(t.z)]; }; return [g('Davenport'), g('Moline'), g('Geneseo')]; });
  for (const [name, x, z] of SPOTS) {
    await page.evaluate(([x, z]) => __dbg.teleport(x, z, false), [x, z]);
    await page.waitForFunction(() => { const l = document.getElementById('loader'); return l.hidden || getComputedStyle(l).opacity === '0'; }, null, { timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(+(process.env.SETTLE || 25000)); // streets, landmarks, people and traffic fill in
    if (process.env.PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
    if (process.env.ALLOC) { await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 8192, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true }); }
    await page.evaluate(() => { window.gc && gc(); const P = __perf; Object.assign(P, { on: true, upd: 0, mat: 0, n: 0, calls: 0, tris: 0, frames: 0, heap0: performance.memory.usedJSHeapSize, gcs: 0, alloc: 0, last: performance.memory.usedJSHeapSize });
      P.iv = setInterval(() => { const h = performance.memory.usedJSHeapSize; if (h > P.last) P.alloc += h - P.last; P.last = h; }, 20); });
    await page.waitForTimeout(+(process.env.MEASURE || 30000));
    const r = await page.evaluate(() => { const P = __perf, D = __dbg; P.on = false; clearInterval(P.iv); let objs = 0, vis = 0, meshes = 0; D.scene.traverse((o) => { objs++; if (o.isMesh) meshes++; }); D.scene.traverseVisible(() => { vis++; });
      const mats = new Set(); D.scene.traverse((o) => { if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) mats.add(m); });
      return { updMs: +(P.upd / P.n).toFixed(3), matMs: +(P.mat / P.n).toFixed(3), frames: P.n, calls: Math.round(P.calls / P.frames), tris: Math.round(P.tris / P.frames), allocKBperFrame: +(P.alloc / 1024 / P.n).toFixed(1),
        progs: D.renderer.info.programs.length, geo: D.renderer.info.memory.geometries, tex: D.renderer.info.memory.textures, objs, vis, meshes, mats: mats.size, veh: D.vehicles.length, walk: D.walkers.length, heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576), heapGcMB: (window.gc && gc(), Math.round(performance.memory.usedJSHeapSize / 1048576)) }; });
    r.name = name;
    // draws by owner (src/perfwatch.js, the same table as the console's perf): only with drawing on
    if (!process.env.NORENDER) {
      const own = await page.evaluate(() => __ev('Promise.resolve(perfStats.drawOwners(scene, undefined, 3)).then((o) => o && { ...o, agg: [...perfStats.AGGREGATE] })'));
      if (own) {
        r.owners = { main: own.main.slice(0, 15), shadow: own.shadow.slice(0, 15), mainTotal: own.mainTotal, shadowTotal: own.shadowTotal };
        log('draws by owner, main ' + Math.round(own.mainTotal) + ': ' + own.main.slice(0, 15).map(([k, v]) => k + ' ' + v).join(', '));
        log('draws by owner, shadow ' + Math.round(own.shadowTotal) + ': ' + own.shadow.slice(0, 15).map(([k, v]) => k + ' ' + v).join(', '));
        // the budget (PRF-IDEA-2): on Medium, no one feature over BUDGET_OWNER draws in the main pass, and the main pass
        // under BUDGET_MAIN (whole-map owners like every car or the map tiles are left out of the per-owner check)
        if (Q === 'medium') {
          const per = +(process.env.BUDGET_OWNER || 60), tot = +(process.env.BUDGET_MAIN || 600);
          for (const [k, v] of own.main) if (!own.agg.includes(k) && v > per) budget.push(`${name}: ${k} ${v} draws (budget ${per})`);
          if (own.mainTotal > tot) budget.push(`${name}: main pass ${Math.round(own.mainTotal)} draws (budget ${tot})`);
        }
      }
    }
    res.spots.push(r); log(r);
    if (process.env.PROFILE) {
      const { profile } = await cdp.send('Profiler.stop');
      const self = new Map(), dts = profile.timeDeltas, ids = profile.samples, byId = new Map(profile.nodes.map((n) => [n.id, n]));
      let total = 0; for (let i = 0; i < ids.length; i++) { const n = byId.get(ids[i]), cf = n.callFrame, k = cf.functionName + ' ' + cf.url.split('/').slice(-2).join('/').split('?')[0] + ':' + cf.lineNumber; self.set(k, (self.get(k) || 0) + dts[i]); total += dts[i]; }
      // inclusive time per function
      const parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
      const incl = new Map(); const keyOf = (n) => n.callFrame.functionName + ' ' + n.callFrame.url.split('/').slice(-2).join('/').split('?')[0] + ':' + n.callFrame.lineNumber;
      for (let i = 0; i < ids.length; i++) { const seen = new Set(); for (let id = ids[i]; id; id = parent.get(id)) { const k = keyOf(byId.get(id)); if (!seen.has(k)) { seen.add(k); incl.set(k, (incl.get(k) || 0) + dts[i]); } } }
      const top = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 70).map(([k, v]) => (v / 1000 / r.frames).toFixed(3).padStart(8) + ' ms/f  ' + k).join('\n');
      fs.writeFileSync(path.join(OUT, NAME + '-' + name + '-cpu.txt'), 'frames ' + r.frames + '  total ' + (total / 1000).toFixed(0) + ' ms\n\nSELF\n' + top(self) + '\n\nINCLUSIVE\n' + top(incl) + '\n');
    }
    if (process.env.ALLOC) {
      const { profile } = await cdp.send('HeapProfiler.stopSampling');
      const m = new Map(); const walk = (n) => { const k = n.callFrame.functionName + ' ' + n.callFrame.url.split('/').slice(-2).join('/').split('?')[0] + ':' + n.callFrame.lineNumber; if (n.selfSize) m.set(k, (m.get(k) || 0) + n.selfSize); for (const c of n.children) walk(c); }; walk(profile.head);
      fs.writeFileSync(path.join(OUT, NAME + '-' + name + '-alloc.txt'), [...m].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([k, v]) => (v / 1024).toFixed(0).padStart(8) + ' KB  ' + k).join('\n') + '\n');
    }
  }
  res.end = snap(); res.errs = errs; res.budget = budget;
  net.list.sort((a, b) => b[1] - a[1]); res.biggest = net.list.slice(0, 40);
  fs.writeFileSync(path.join(OUT, NAME + '.json'), JSON.stringify(res, null, 1));
  log('errors', errs.length);
  for (const b of budget) log('OVER BUDGET', b);
  await browser.close();
  if (budget.length) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exit(1); });
