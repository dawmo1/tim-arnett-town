// soak runner: node soak.cjs <scenario.cjs>   env: URL (default http://localhost:8765/)  MODE=online|story  RENDER=1  PROG=json  NAME=run label  LS=json of extra localStorage
// Needs playwright (NODE_PATH) and the lines of hooks.txt appended to src/main.js while testing (never commit them). Logs go to out/<NAME>/.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const NAME = process.env.NAME || path.basename(process.argv[2], '.cjs');
const OUT = path.join(__dirname, 'out', NAME); fs.mkdirSync(OUT, { recursive: true });
const STORY = process.env.MODE === 'story', RENDER = !!process.env.RENDER;
const T0 = Date.now(), ts = () => ((Date.now() - T0) / 1000).toFixed(0).padStart(4);
const logf = fs.createWriteStream(path.join(OUT, 'log.txt'));
const log = (...a) => { const s = ts() + ' ' + a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); console.log(s); logf.write(s + '\n'); };
const IGN = /GL Driver|KHR_|ERR_FAILED|GPU stall|WebGL|net::ERR|Failed to load resource|AudioContext/;
(async () => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: RENDER ? 640 : 480, height: RENDER ? 400 : 270 } });
  await page.route(/gstatic\.com\/firebasejs|vendor\/firebase|firebaseio|googleapis|firebasedatabase/, (r) => r.abort());
  await page.addInitScript(([story, P, extra]) => {
    localStorage.setItem('tat-name', 'Tester'); localStorage.setItem('tat-settings', JSON.stringify({ quality: 'low' }));
    if (story) { sessionStorage.setItem('tat-mode', 'story'); if (P) localStorage.setItem('tat-story-progress', P); }
    for (const k in extra) localStorage.setItem(k, extra[k]);
    // timers: count what's outstanding
    const T = window.__timers = { to: new Set(), iv: new Set() };
    const st = window.setTimeout, ct = window.clearTimeout, si = window.setInterval, ci = window.clearInterval;
    window.setTimeout = (f, ms, ...a) => { const id = st(() => { T.to.delete(id); typeof f === 'function' ? f(...a) : 0; }, ms); T.to.add(id); return id; };
    window.clearTimeout = (id) => { T.to.delete(id); ct(id); };
    window.setInterval = (f, ms, ...a) => { const id = si(f, ms, ...a); T.iv.add(id); return id; };
    window.clearInterval = (id) => { T.iv.delete(id); ci(id); };
  }, [STORY, process.env.PROG || '', JSON.parse(process.env.LS || '{}')]);
  const errs = new Map();
  const note = (k) => { const n = (errs.get(k) || 0) + 1; errs.set(k, n); if (n <= 3) log('!!', k); };
  page.on('pageerror', (e) => note('PAGEERROR ' + (e.stack || e.message).split('\n').slice(0, 4).join(' | ')));
  page.on('console', (m) => { const t = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && !IGN.test(t)) note('CONSOLE ' + m.type() + ' ' + t.slice(0, 300)); });
  await page.goto(process.env.URL || 'http://localhost:8765/');
  await page.waitForFunction(() => window.__dbg, null, { timeout: 480000 });
  await page.waitForTimeout(3000);
  if (!RENDER) await page.evaluate(() => { __dbg.renderer.render = () => {}; });
  await page.evaluate((s) => { __dbg.startGame(s ? 'story' : (window.__town || 'Davenport')); }, STORY);
  await page.waitForFunction(() => __dbg.playing, null, { timeout: 400000 });
  log('playing');
  await page.waitForTimeout(3000);
  // in-page monitor
  await page.evaluate(() => {
    const D = __dbg, M = window.__mon = { frames: 0, maxDt: 0, spikes: [], last: performance.now(), sum: 0, tag: '' };
    const loop = (now) => { const dt = now - M.last; M.last = now; M.frames++; M.sum += dt; if (dt > M.maxDt) M.maxDt = dt; if (dt > 400) M.spikes.push([Math.round(now / 1000), Math.round(dt), M.tag]); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    const bad = (n) => typeof n !== 'number' || !isFinite(n);
    window.__sample = () => {
      const me = D.me, v = me.veh, nan = [];
      if (bad(me.x) || bad(me.y) || bad(me.z) || bad(me.h)) nan.push('me');
      for (const c of D.vehicles) if (bad(c.x) || bad(c.y) || bad(c.z) || bad(c.h) || bad(c.mesh.position.x)) nan.push('veh ' + c.id + ' ' + c.T.name + ' ' + (c.mode || ''));
      for (const w of D.walkers) if (bad(w.x) || bad(w.z) || bad(w.ch?.g.position.x)) nan.push('walker ' + w.mode);
      for (const u of D.police.cops.values()) { const P = D.police.posOf(u); if (P && (bad(P.x) || bad(P.z))) nan.push('cop ' + u.kind); }
      const cp = D.camera.position; if (bad(cp.x) || bad(cp.y) || bad(cp.z)) nan.push('cam');
      let objs = 0, vis = 0; D.scene.traverse((o) => { objs++; });
      const room = D.interior.room, gy = D.W.groundHeight(me.x, me.z), land = D.W.isLand(me.x, me.z);
      const open = []; for (const id of ['pause', 'shop', 'loader', 'menu', 'dead', 'phone', 'namePrompt', 'cutBars', 'cutscene', 'choose', 'browser', 'minigame', 'wheel', 'bigmap', 'chatInput', 'console', 'updates', 'showcase']) { const e = document.getElementById(id); if (e && !e.hidden && e.offsetParent !== null && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden') open.push(id); }
      const r = { p: [+me.x.toFixed(1), +me.y.toFixed(1), +me.z.toFixed(1)], gy: +gy.toFixed(1), land, hp: Math.round(me.hp), dead: me.dead, stars: D.wanted?.stars ?? me.stars, veh: v ? v.T.name : '', vsp: v ? +(v.speed || 0).toFixed(1) : 0, vy: v ? +v.y.toFixed(1) : 0, swim: !!me.swim, room: room ? (room.kind || room.part || 'room') : '',
        nVeh: D.vehicles.length, nWalk: D.walkers.length, nCop: D.police.cops.size, objs, geo: D.renderer.info.memory.geometries, tex: D.renderer.info.memory.textures, prog: D.renderer.info.programs?.length, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0,
        to: __timers.to.size, iv: __timers.iv.size, dom: document.getElementsByTagName('*').length, open, nan,
        fps: +(M.frames * 1000 / (M.sum || 1)).toFixed(1), maxDt: Math.round(M.maxDt), camD: +Math.hypot(cp.x - me.x, cp.z - me.z).toFixed(1), camY: +(cp.y - me.y).toFixed(1), paused: __ev('paused'), locked: __ev('typing') };
      M.frames = 0; M.sum = 0; M.maxDt = 0;
      return r;
    };
  });
  const ev = (f, a) => page.evaluate(f, a);
  const E = (s) => page.evaluate((s) => __ev(s), s);
  const samples = [];
  let tag = '', stop = false, prev = null, stuckN = 0;
  const flags = new Map();
  const flag = (k, s) => { const n = (flags.get(k) || 0) + 1; flags.set(k, n); if (n <= 4) log('FLAG', k, s || ''); };
  const sampler = (async () => {
    while (!stop) {
      await new Promise((r) => setTimeout(r, 5000));
      let s; try { s = await Promise.race([page.evaluate(() => __sample()), new Promise((_, j) => setTimeout(() => j(new Error('sample timeout')), 60000))]); } catch (e) { if (!stop) flag('sample-fail ' + String(e.message).slice(0, 80), tag); continue; }
      s.t = +ts(); s.tag = tag; samples.push(s);
      logf.write(ts() + ' S ' + JSON.stringify(s) + '\n');
      if (s.nan.length) flag('NaN ' + s.nan.slice(0, 3).join(','), tag);
      if (!s.room && !s.dead && !s.swim && s.p[1] < s.gy - 3 && s.land && !s.veh) flag('below-ground on foot', tag + ' ' + JSON.stringify(s.p) + ' gy ' + s.gy);
      if (s.veh && s.land && s.vy < s.gy - 3 && !s.room) flag('vehicle below ground ' + s.veh, tag + ' ' + JSON.stringify(s.p) + ' vy ' + s.vy + ' gy ' + s.gy);
      if (s.p[1] < -200 && !s.room) flag('fell out of world', tag + ' ' + JSON.stringify(s.p));
      if (s.camD > 80) flag('camera far from player ' + s.camD, tag);
      if (s.maxDt > 1500) flag('frame spike', tag + ' ' + s.maxDt + 'ms');
    }
  })();
  const api = { page, ev, E, log, flag, wait: (ms) => page.waitForTimeout(ms), tag: (t) => { tag = t; log('--', t); return page.evaluate((t) => { __mon.tag = t; }, t); }, shot: (n) => page.screenshot({ path: path.join(OUT, n + '.png'), timeout: 180000 }).catch((e) => log('shot failed', n)), samples,
    key: async (code, ms = 120) => { const kk = (c) => (/^Key/.test(c) ? c.slice(3).toLowerCase() : /^Digit/.test(c) ? c.slice(5) : c === 'Space' ? ' ' : c); await page.evaluate(([c, k]) => (document.activeElement && document.activeElement !== document.body ? document.activeElement : window).dispatchEvent(new KeyboardEvent('keydown', { code: c, key: k, bubbles: true, cancelable: true })), [code, kk(code)]); await page.waitForTimeout(ms); await page.evaluate(([c, k]) => window.dispatchEvent(new KeyboardEvent('keyup', { code: c, key: k, bubbles: true })), [code, kk(code)]); },
    until: async (f, ms = 30000, a) => { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(f, a).catch(() => false)) return true; await page.waitForTimeout(400); } return false; } };
  try { await require(path.resolve(process.argv[2]))(api); } catch (e) { log('SCENARIO ERROR', String(e.stack || e).slice(0, 600)); }
  stop = true; await sampler.catch(() => {});
  const spikes = await page.evaluate(() => __mon.spikes).catch(() => []);
  const f = samples[Math.min(2, samples.length - 1)] || {}, l = samples[samples.length - 1] || {};
  const g = (k) => `${k} ${f[k]}->${l[k]} (max ${Math.max(...samples.map((s) => s[k] || 0))})`;
  log('SUMMARY', NAME, 'samples', samples.length);
  log('  growth:', ['nVeh', 'nWalk', 'nCop', 'objs', 'geo', 'tex', 'prog', 'heap', 'to', 'iv', 'dom'].map(g).join('; '));
  log('  spikes>400ms:', spikes.length, JSON.stringify(spikes.slice(0, 30)));
  log('  errors:', errs.size); for (const [k, n] of errs) log('   x' + n, k);
  log('  flags:', flags.size); for (const [k, n] of flags) log('   x' + n, k);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
