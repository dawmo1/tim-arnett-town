// Keeps everyone on the newest version. The game checks version.json every 2 minutes (never from the cache).
// When a newer build is live it warms the browser cache with the new files (fetch with cache: 'reload', so the
// reload can't pick up 10-minute-old copies from GitHub Pages' cache headers), shows a short GTA-style notice,
// saves, and reloads. In the menu it reloads at once; in play it waits a minute (or until you're out of a
// vehicle chase / not wanted, at most 3 minutes) so nobody is yanked out mid-fight without warning.
// The page carries its own build in <meta name="tat-build">. Bump it and version.json's "build" together with every
// push to main (see CLAUDE.md), so a page served from an old cache notices too.
let ver = '', mine = document.querySelector('meta[name="tat-build"]')?.content || null, pending = null, ctx = null, el = null, due = 0;
const CHECK_MS = 120000;
async function latest() {
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return null;
    const v = await r.json();
    if (typeof v?.version === 'string') ver = v.version;
    return v && typeof v.build === 'string' ? v.build : null;
  } catch { return null; }
}
// every file the page preloads, plus the page itself: fetch each fresh so the reload gets the new copies
async function warm() {
  const urls = ['./', 'index.html', 'style.css', ...[...document.querySelectorAll('link[rel="modulepreload"]')].map((l) => l.getAttribute('href'))];
  await Promise.allSettled(urls.map((u) => fetch(u, { cache: 'reload' })));
}
function notice(text) {
  if (!el) {
    el = document.createElement('div'); el.id = 'updNotice'; el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = text; el.hidden = false;
}
// one reload per new build every 10 minutes: if the site's cache still hands out the old page after the reload,
// don't keep reloading (it settles within GitHub Pages' 10-minute cache)
function tried(b) {
  try { const t = JSON.parse(sessionStorage.getItem('tat-upd') || 'null'); return t && t.b === b && Date.now() - t.at < 600000; } catch { return false; }
}
function mark(b) { try { sessionStorage.setItem('tat-upd', JSON.stringify({ b, at: Date.now() })); } catch { /* private mode */ } }
async function apply() {
  if (tried(pending)) { if (el) el.hidden = true; pending = null; return; } // (checked again in 2 min)
  mark(pending);
  try { ctx.save?.(); } catch { /* keep going */ }
  notice('Updating the game…');
  await warm();
  location.reload();
}
async function check() {
  if (pending) return;
  const b = await latest();
  if (!b) return;
  if (mine === null) { mine = b; return; } // (no build stamp in the page: take the first answer as ours)
  if (b === mine) return;
  pending = b;
  if (!ctx.playing()) { if (!ctx.idle?.()) apply(); return; } // (a menu gone offline for being idle waits for someone: the interval below)
  due = performance.now() + 60000;
  notice(`${ver ? 'Version ' + ver : 'A new update'} is out. ${ctx.hard?.() ? 'The game restarts once your job or fight is over' : 'The game restarts in about a minute'}; your progress is saved.`);
}
// ctx: { idle() -> bool (offline for being idle in the menu), playing() -> bool, busy() -> bool (wanted, dead), hard() -> bool (a heist, a fight), save() }
export function initUpdater(c) {
  ctx = c;
  check();
  setInterval(check, CHECK_MS);
  setInterval(() => {
    if (!pending || ctx.idle?.()) return; // (idle in the menu: reloading would put a nobody back online)
    const now = performance.now();
    // busy (wanted, dead): at most 3 minutes after the notice; hard (a heist on, in a fight): up to 50 minutes, the
    // longest a heist can run, so a push never drops a crew mid-job (review NET-09)
    if (!ctx.playing() || now >= due + (ctx.hard?.() ? 3000000 : 120000) || (now >= due && !ctx.busy() && !ctx.hard?.())) apply();
  }, 2000);
}
