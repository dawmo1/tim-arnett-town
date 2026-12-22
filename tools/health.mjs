// The health check before a push (review QA-IDEA-1, WLD-IDEA-1): node tools/health.mjs   (about a minute)
// Everything a small script can catch, in parallel; exits 1 when something that must hold doesn't. bump-build.mjs runs it
// first and refuses to stamp a broken build (--skip-health to push anyway).
//   syntax of every module · imports that don't exist · names a module uses but nobody declared (esbuild) · leftover
//   debug lines · the preload list · the rules file parses, and rules-test.mjs when the emulator is up on 9411 ·
//   chain names · nothing standing in front of a door · map files the code asks for · exports nobody uses (a warning)
// HEALTH_SOAK=1 adds the guard and exitcar soaks (several minutes; needs playwright on NODE_PATH and a server on 8765).
import { readFileSync, readdirSync, statSync, existsSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { join, relative, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const root = fileURLToPath(new URL('../', import.meta.url)), T0 = Date.now();
const files = []; const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } }; walk(join(root, 'src'));
const src = new Map(files.map((f) => [f, readFileSync(f, 'utf8')])), rel = (f) => relative(root, f);
let bad = 0; const lines = [];
const say = (ok, name, more = '') => { if (ok === false) bad++; lines.push(`${ok === false ? 'FAIL' : ok === null ? 'warn' : 'ok  '}  ${name}${more ? '\n' + String(more).split('\n').map((l) => '        ' + l).join('\n') : ''}`); console.log(lines[lines.length - 1]); };
const run = (cmd, args, opt = {}) => new Promise((res) => execFile(cmd, args, { cwd: root, maxBuffer: 64e6, ...opt }, (e, out, er) => res({ code: e ? e.code ?? 1 : 0, out: String(out) + String(er) })));
const node = (args, opt) => run(process.execPath, args, opt);

// ---------- quick, in this process ----------
{
  const dbg = []; for (const [f, t] of [...src, [join(root, 'index.html'), readFileSync(join(root, 'index.html'), 'utf8')]]) t.split('\n').forEach((l, i) => { if (/TEMP-DBG|^\s*debugger;/.test(l)) dbg.push(`${rel(f)}:${i + 1}`); });
  say(!dbg.length, 'no debug lines left in', dbg.slice(0, 10).join('\n'));
  const lost = [];
  for (const [f, t] of src) for (const m of t.replace(/(^|\s)\/\/.*$/gm, '$1').matchAll(/^\s*(?:import|export)\s[^'"\n]*?from\s*['"](\.[^'"]+)['"]|^\s*import\s*['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]/gm)) { const p = resolve(dirname(f), (m[1] || m[2] || m[3]).split('?')[0]); if (!existsSync(p)) lost.push(`${rel(f)} -> ${m[1] || m[2] || m[3]}`); }
  say(!lost.length, 'every import exists', lost.join('\n'));
  try { JSON.parse(readFileSync(join(root, 'database.rules.json'), 'utf8')); say(true, 'the rules file parses'); } catch (e) { say(false, 'the rules file parses', e.message); }
  const gone = []; for (const f of ['version.json', 'assets/manifest.json', 'assets/models/gz.json', 'vendor/three.module.js', 'vendor/rapier.wasm', 'vendor/firebase/10.12.2/firebase-app.js', 'vendor/firebase/10.12.2/firebase-auth.js', 'vendor/firebase/10.12.2/firebase-database.js']) if (!existsSync(join(root, f))) gone.push(f);
  say(!gone.length, 'files the game loads are there', gone.join('\n'));
  const dead = [];
  for (const [f, t] of src) {
    if (/[\\/](story|regions)[\\/]/.test(f)) continue;
    for (const m of t.matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/gm)) { const re = new RegExp(`(?<![\\w$])${m[1].replace(/\$/g, '\\$')}(?![\\w$])`, 'g'); if ((t.match(re) || []).length > 1) continue; let used = false; for (const [g, u] of src) if (g !== f && u.search(re) >= 0) { used = true; break; } if (!used) dead.push(`${rel(f)} ${m[1]}`); }
  }
  const tools = readdirSync(join(root, 'tools')).filter((n) => n.endsWith('.mjs') && n !== 'health.mjs').map((n) => readFileSync(join(root, 'tools', n), 'utf8')).join('\n') + readFileSync(join(root, 'tools/soak/hooks.txt'), 'utf8'), d2 = dead.filter((d) => !tools.includes(d.split(' ')[1]));
  say(d2.length ? null : true, `exports nobody uses: ${d2.length}`, d2.slice(0, 12).join('\n'));
}
// ---------- the slower ones side by side ----------
const jobs = [];
const job = (name, f) => jobs.push(f().then((r) => say(r.ok, name, r.more), (e) => say(false, name, e.message)));
job('syntax, and no undeclared names', async () => {
  let es; try { es = await import('esbuild'); } catch { return { ok: null, more: 'esbuild is missing: cd tools && npm install' }; }
  // (bundled in memory only: a missing export or a syntax error is an error)
  const r = await es.build({ entryPoints: [join(root, 'src/main.js'), join(root, 'src/boot.js')], bundle: true, write: false, format: 'esm', outdir: 'x', logLevel: 'silent', splitting: true,
    metafile: false, plugins: [{ name: 'vendor', setup(b) { b.onResolve({ filter: /^three|vendor\// }, (a) => ({ path: a.path, external: true })); } }] }).catch((e) => e);
  const e = [...(r.errors || []), ...(r.warnings || []).filter((w) => /import-is-undefined|assign-to-constant|duplicate/.test(w.id || ''))].map((m) => `${m.location?.file}:${m.location?.line} ${m.text}`);
  if (e.length) return { ok: false, more: e.slice(0, 15).join('\n') };
  let L; try { L = createRequire(import.meta.url)('eslint'); } catch { return { ok: null, more: 'eslint not found (NODE_PATH=$(npm root -g)): undeclared names not checked' }; }
  const lint = new L.Linter({ configType: 'flat' }), g = Object.fromEntries('window document navigator location localStorage sessionStorage performance console setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame requestIdleCallback fetch URL URLSearchParams Blob File FileReader Image Audio AudioContext WebSocket BroadcastChannel MutationObserver ResizeObserver KeyboardEvent MouseEvent Event CustomEvent Node Element HTMLElement DOMParser DecompressionStream Response Request Headers TextEncoder TextDecoder ImageData OffscreenCanvas createImageBitmap matchMedia getComputedStyle innerWidth innerHeight devicePixelRatio addEventListener removeEventListener dispatchEvent history screen crypto atob btoa structuredClone queueMicrotask AbortController Path2D FontFace caches indexedDB WebAssembly self globalThis visualViewport confirm alert prompt open close focus scrollTo postMessage reportError CanvasRenderingContext2D NodeFilter Option CSS IntersectionObserver'.split(' ').map((k) => [k, 'readonly']));
  const out = []; for (const [f, t] of src) for (const m of lint.verify(t, [{ languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: g }, rules: { 'no-undef': 2 } }])) if (m.ruleId === 'no-undef' || m.fatal) out.push(`${rel(f)}:${m.line} ${m.message}`);
  return { ok: !out.length, more: out.slice(0, 15).join('\n') };
});
job('the preload list matches the modules', async () => { const f = join(root, 'index.html'), was = readFileSync(f, 'utf8'); const r = await node(['tools/preload.mjs']); const now = readFileSync(f, 'utf8'); if (now !== was) writeFileSync(f, was); return { ok: r.code === 0 && now === was, more: now === was ? '' : 'cd tools && npm run preload' }; });
job('chain names', async () => { const r = await node(['tools/check-parody.mjs']); return { ok: r.code === 0, more: r.code ? r.out.slice(-600) : '' }; });
job('nothing in front of a door (scan-placement)', async () => { const r = await node(['--max-old-space-size=2500', 'scan-placement.mjs'], { cwd: join(root, 'tools') }); return { ok: r.code === 0, more: r.code ? r.out.slice(-800) : '' }; });
job('rooms and models: no new flicker, floating or overlapping things (look-check)', async () => { const r = await node(['tools/look-check.cjs'], { env: { ...process.env, PAGES: '2' } }); return /Cannot find module 'playwright'/.test(r.out) ? { ok: null, more: 'skipped: needs NODE_PATH=$(npm root -g)' } : { ok: r.code === 0, more: r.code ? r.out.split('\n').filter((l) => /FAIL|ERROR|^ {8}/.test(l)).slice(0, 15).join('\n') : '' }; });
job('the database rules hold (rules-test)', async () => {
  try { await fetch('http://127.0.0.1:9411/.json?ns=health', { headers: { Authorization: 'Bearer owner' } }); } catch { return { ok: null, more: 'the emulator is not running on 9411: not tested' }; }
  const r = await node(['tools/rules-test.mjs']); return { ok: r.code === 0 && /all as expected/.test(r.out), more: r.code ? r.out.split('\n').filter((l) => /HOLE/.test(l)).slice(0, 15).join('\n') : '' };
});
await Promise.all(jobs);
if (process.env.HEALTH_SOAK) {
  const main = join(root, 'src/main.js'), keep = main + '.health'; copyFileSync(main, keep);
  try {
    writeFileSync(main, readFileSync(keep, 'utf8') + readFileSync(join(root, 'tools/soak/hooks.txt'), 'utf8'));
    for (const s of ['guard', 'exitcar']) { const r = await node(['soak.cjs', s + '.cjs'], { cwd: join(root, 'tools/soak'), timeout: 900000 }); say(r.code === 0 && !/PAGEERROR/.test(r.out), 'soak ' + s, r.out.slice(-500)); }
  } finally { copyFileSync(keep, main); rmSync(keep); }
}
console.log(`${bad ? bad + ' problem' + (bad === 1 ? '' : 's') : 'healthy'} · ${Math.round((Date.now() - T0) / 1000)} s`);
process.exit(bad ? 1 : 0);
