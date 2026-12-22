// Two or more real game pages against the Realtime Database emulator, never the live server: the page gets the real
// database SDK pointed at 127.0.0.1:9411 and a stand-in for sign-in (window.__uid). Used by online.cjs; needs playwright
// on NODE_PATH, the emulator on 9411 and python3 tools/serve.py 8765 (URL= for another address).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../..'), URL0 = process.env.URL || 'http://localhost:8765/', EMU = 'http://127.0.0.1:9411/', NS = 'demo-tat-default-rtdb', V = 'vendor/firebase/10.12.2/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const own = async (method, p, body) => { const r = await fetch(`${EMU}${p}.json?ns=${NS}`, { method, headers: { Authorization: 'Bearer owner' }, body: body === undefined ? undefined : JSON.stringify(body) }); return r.json().catch(() => null); };
const AUTH = fs.readFileSync(path.join(__dirname, 'auth-fake.js'), 'utf8');
const DB = `import * as R from './firebase-database.js?real'; export * from './firebase-database.js?real';
export function getDatabase(app) { const db = R.getDatabase(app, 'http://127.0.0.1:9411?ns=${NS}'); if (!window.__emu) { window.__emu = 1; R.connectDatabaseEmulator(db, '127.0.0.1', 9411, { mockUserToken: { sub: window.__uid, user_id: window.__uid, firebase: { sign_in_provider: 'password' } } }); } return db; }`;
const HOOKS = fs.readFileSync(path.join(ROOT, 'tools/soak/hooks.txt'), 'utf8');
async function client(b, uid, name, errs) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const js = (r, body) => r.fulfill({ contentType: 'application/javascript', body });
  // (everything that could reach the live project is cut off first; the routes added after it win)
  await ctx.route(/firebaseio|firebasedatabase|googleapis\.com\/(?!css)|identitytoolkit|firebaseapp|gstatic\.com\/firebasejs/, (r) => r.abort());
  await ctx.route((u) => u.pathname.endsWith(V + 'firebase-auth.js'), (r) => js(r, AUTH));
  await ctx.route((u) => u.pathname.endsWith(V + 'firebase-database.js') && u.search !== '?real', (r) => js(r, DB));
  // (the debug hooks are added on the way to the page, so main.js itself is never touched)
  await ctx.route((u) => u.pathname.endsWith('/src/main.js'), (r) => js(r, fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8') + '\n' + HOOKS));
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(name + ' page error: ' + e.message));
  p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && !/ERR_FAILED|404|WebGL|GL Driver/.test(t)) errs.push(name + ': ' + t.slice(0, 200)); });
  await p.addInitScript(([n, u]) => { window.__uid = u; window.__anon = false; try { localStorage.setItem('tat-name', n); localStorage.setItem('tat-updates-seen', '9.99.99'); } catch { /* */ } }, [name, uid]);
  await p.goto(URL0);
  for (let i = 0; i < 90; i++) { await wait(700); if (await p.evaluate(() => !!(window.__dbg && window.__dbg.net.online && window.__dbg.net.uid === window.__uid))) break; }
  p.ev = (s) => p.evaluate((x) => window.__ev(x), s);
  p.mod = (file, s) => p.evaluate(async ([f, x]) => { const m = await import(f); return await new Function('m', 'return (' + x + ')')(m); }, [file, s]);
  return p;
}
async function start() {
  try { await own('GET', 'x'); } catch { throw new Error('the database emulator is not running on 9411'); }
  await fetch(`${EMU}.settings/rules.json?ns=${NS}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: fs.readFileSync(path.join(ROOT, 'database.rules.json')) });
  await own('PUT', '', null);
  return chromium.launch({ args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
}
module.exports = { client, start, own, wait };
