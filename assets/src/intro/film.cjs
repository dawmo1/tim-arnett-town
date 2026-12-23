// SPOT=x,z SIZE=1280x720 NODE_PATH=$(npm root -g) node film.cjs shots/A.js <out dir>: films a clip in the real game (Firebase cut off):
// film(name, frames, set) steps the game's own clock a 30th of a second at a time and saves each drawn frame
const fs = require('fs'), path = require('path'), http = require('http'); const { chromium } = require('playwright');
const ROOT = process.env.ROOT || path.join(__dirname, '../../..'), MD = process.env.MODELS;
const TY = { js: 'text/javascript', html: 'text/html', json: 'application/json', wasm: 'application/wasm', glb: 'model/gltf-binary', png: 'image/png', jpg: 'image/jpeg', css: 'text/css', mp3: 'audio/mpeg', svg: 'image/svg+xml' };
const HOOKS = fs.readFileSync(ROOT + '/tools/soak/hooks.txt', 'utf8');
const srv = http.createServer((q, a) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f === '/') f = '/index.html';
  let p = path.join(ROOT, f); if (MD && f.startsWith('/assets/models/')) { const m = path.join(MD, path.basename(f)); if (fs.existsSync(m)) p = m; }
  fs.readFile(p, (e, b) => { if (e) { a.writeHead(404); return a.end(); } a.setHeader('content-type', TY[p.split('.').pop()] || 'application/octet-stream'); if (f === '/src/main.js') b = b + '\n' + HOOKS; a.end(b); }); });
(async () => { await new Promise((r) => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  const [W, H] = (process.env.SIZE || '1000x560').split('x').map(Number), p = await b.newPage({ viewport: { width: W, height: H } });
  await p.route(/vendor\/firebase|gstatic|firebaseio|firebasedatabase|googleapis|identitytoolkit|firebaseapp/, (r) => r.abort());
  p.on('pageerror', (e) => console.log('PAGEERROR', e.stack || e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|404/.test(m.text())) console.log('CONSOLE', m.text().slice(0, 2500)); });
  await p.addInitScript(() => { const rn = performance.now.bind(performance), rd = Date.now, rr = requestAnimationFrame.bind(window); let vt = 0, vd = 0, q = []; window.__man = false;
    performance.now = () => window.__man ? vt : rn(); Date.now = () => window.__man ? vd : rd(); window.requestAnimationFrame = (f) => window.__man ? (q.push(f), q.length) : rr((t) => window.__man ? q.push(f) : f(t));
    window.__manual = () => { vt = rn(); vd = rd(); window.__man = true; }; window.__step = (ms) => { vt += ms; vd += ms; const a = q; q = []; for (const f of a) f(vt); }; });
  await p.addInitScript(([q, st]) => { localStorage.setItem('tat-name', 'Tester'); localStorage.setItem('tat-updates-seen', '9.99.99'); localStorage.setItem('tat-settings', JSON.stringify({ quality: q, autoQ: false, dynRes: false })); sessionStorage.setItem('tat-go', ''); if (st) sessionStorage.setItem('tat-mode', 'story'); }, [process.env.QUALITY || 'high', process.env.MODE === 'story']);
  await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction(() => window.__dbg, null, { timeout: 480000 }); await p.waitForTimeout(2000);
  await p.evaluate(() => { const D = __dbg; __ev('window.__cr = composer.render.bind(composer)'); window.__draw = false; __ev('composer.render = (...a) => { if (window.__cam) window.__cam(); if (window.__draw) return window.__cr(...a); scene.traverseVisible((o) => { if (o.isLOD && o.autoUpdate) o.update(camera); }); }'); { const u = D.camera.updateMatrixWorld; let on = false; D.camera.updateMatrixWorld = function (f) { if (window.__cam && window.__draw && !on) { on = true; try { window.__cam(); } finally { on = false; } } return u.call(this, f); }; } /* (the river's mirror is drawn first, from the film's camera too) */ D.startGame(sessionStorage.getItem('tat-mode') === 'story' ? 'story' : 'Davenport'); });
  await p.waitForFunction(() => __dbg.playing, null, { timeout: 600000 });
  await p.evaluate(([x, z]) => { __ev('adm.clockOff += msToHour(net.now() + adm.clockOff, 13); adm.clockFrozen = net.now() + adm.clockOff'); __dbg.teleport(x, z, false); }, (process.env.SPOT || '520,120').split(',').map(Number));
  await p.waitForTimeout(+(process.env.SETTLE || 12000));
  const out = process.argv[3] || '.'; fs.mkdirSync(out, { recursive: true });
  const shot = async (n) => { await p.evaluate(() => { window.__draw = true; window.__fr = 0; const c = window.__cr; }); await p.waitForTimeout(+(process.env.WAIT || 6000)); await p.screenshot({ path: path.join(out, n + '.jpg'), type: 'jpeg', quality: 90, timeout: 180000 }); await p.evaluate(() => { window.__draw = false; }); };
  const step = (n) => p.evaluate((n) => { for (let i = 0; i < n; i++) window.__step(1000 / 30); }, n);
  // one film: `n` frames a 30th apart, set(i) run in the game just before each draw
  const film = async (name, n, set, pre = 20) => { fs.mkdirSync(path.join(out, name), { recursive: true }); await p.evaluate((set) => { window.__fi = -999; window.__cam = window.__ev('(' + set + ')'); const c = window.__cam; window.__cam = () => c(window.__fi); if (!window.__man) window.__manual(); }, set);
    await p.evaluate((pre) => { for (let i = -pre; i < 0; i++) { window.__fi = i; window.__draw = i > -4; window.__step(1000 / 30); } window.__draw = true; }, pre);
    for (let i = 0; i < n; i++) { const d = await p.evaluate((i) => { window.__fi = i; window.__step(1000 / 30); return document.getElementById('game').toDataURL('image/jpeg', 0.93); }, i); fs.writeFileSync(path.join(out, name, String(i).padStart(3, '0') + '.jpg'), Buffer.from(d.split(',')[1], 'base64')); } await p.evaluate(() => { window.__draw = false; }); };
  const ev = (s) => p.evaluate((x) => window.__ev(x), s);
  await new Function('p', 'ev', 'shot', 'film', 'step', 'return (async () => {' + fs.readFileSync(path.join(__dirname, 'shots/_pre.js'), 'utf8') + fs.readFileSync(process.argv[2], 'utf8') + '})()')(p, ev, shot, film, step);
  await b.close(); srv.close(); process.exit(0); })().catch((e) => { console.error(e); process.exit(1); });
