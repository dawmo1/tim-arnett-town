// probe: node probe.cjs <file.js> [settle ms]   (env SHOT=file.png for a picture afterwards, VW / VH the window)   loads the game without drawing (RENDER=1 draws), goes to SPOT="x,z" (default 0,0), waits, then
// runs the file's body in the page (it may use __dbg and __ev, and return a value) and prints what it returns.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const browser = await chromium.launch({ args: [...(process.env.NOSANDBOX ? ['--no-sandbox', '--enable-logging=stderr'] : []), '--enable-unsafe-swiftshader', '--use-gl=swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc' + (process.env.JSFLAGS ? ' ' + process.env.JSFLAGS : '')] });
  const page = await browser.newPage({ viewport: { width: +(process.env.VW || 128), height: +(process.env.VH || 72) } });
  await page.route(/gstatic\.com\/firebasejs|vendor\/firebase|firebaseio|googleapis|firebasedatabase|fonts\.g/, (r) => r.abort());
  await page.addInitScript(([q, story]) => { localStorage.setItem('tat-name', 'Tester'); localStorage.setItem('tat-settings', JSON.stringify({ quality: q, autoQ: false, dynRes: false })); sessionStorage.setItem('tat-go', ''); if (story) sessionStorage.setItem('tat-mode', 'story'); }, [process.env.QUALITY || 'high', process.env.MODE === 'story']);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.goto(process.env.URL || 'http://localhost:8840/');
  await page.waitForFunction(() => window.__dbg, null, { timeout: 480000 });
  await page.waitForTimeout(2500);
  if (!process.env.RENDER) await page.evaluate(() => { const D = __dbg; window.__lod = () => D.scene.traverseVisible((o) => { if (o.isLOD && o.autoUpdate) o.update(D.camera); }); D.renderer.render = window.__lod; __ev('composer.render = window.__lod'); });
  await page.evaluate((s) => { __dbg.startGame(s ? 'story' : 'Davenport'); }, process.env.MODE === 'story');
  await page.waitForFunction(() => __dbg.playing, null, { timeout: 600000 });
  await page.evaluate(() => setInterval(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F13', key: 'F13' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'F13', key: 'F13' })); }, 20000));
  if (process.env.MODE !== 'story') { const [x, z] = (process.env.SPOT || '0,0').split(',').map(Number); await page.evaluate(([x, z]) => { __ev('adm.clockOff += msToHour(net.now() + adm.clockOff, 12); adm.clockFrozen = net.now() + adm.clockOff'); __dbg.teleport(x, z, false); }, [x, z]); }
  await page.waitForTimeout(+(process.argv[3] || 30000));
  const body = fs.readFileSync(process.argv[2], 'utf8');
  const r = await page.evaluate('(async () => {' + body + '})()');
  console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 1));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, timeout: 180000 });
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
