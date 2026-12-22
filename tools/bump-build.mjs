// Stamp a new build (UTC yyyymmddhhmm) into version.json and index.html's <meta name="tat-build">, so every open
// game notices the update and reloads (src/updater.js). Run before every push to main: node tools/bump-build.mjs
// The player-facing version is the newest entry's v in src/updates.js (0.MINOR.PATCH: a big update raises MINOR and
// resets PATCH to 00, a patch adds 1; 1.0.00 = story mode). Add that entry first; it's copied into version.json.
import { readFileSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';
if (!process.argv.includes('--skip-health')) { try { execFileSync(process.execPath, [new URL('health.mjs', import.meta.url).pathname], { stdio: 'inherit' }); } catch { console.error('not stamped: fix the above first (or --skip-health)'); process.exit(1); } }
const root = new URL('..', import.meta.url), b = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
const v = readFileSync(new URL('src/updates.js', root), 'utf8').match(/\{ v: '(\d+\.\d+\.\d\d)'/)?.[1];
if (!v) { console.error('no version: the newest entry in src/updates.js needs v: \'0.x.yy\''); process.exit(1); }
const old = JSON.parse(readFileSync(new URL('version.json', root), 'utf8'));
if (old.version === v) console.warn(`warning: version ${v} was already pushed; add a new entry to src/updates.js`);
writeFileSync(new URL('version.json', root), `{ "build": "${b}", "version": "${v}" }\n`);
const f = new URL('index.html', root), h = readFileSync(f, 'utf8').replace(/(<meta name="tat-build" content=")[^"]*(")/, `$1${b}$2`);
writeFileSync(f, h);
// the gzipped model copies (src/assets.js) must match the models that go live
execFileSync(process.execPath, [new URL('gz-glb.mjs', import.meta.url).pathname], { stdio: 'inherit' });
console.log('version', v, 'build', b);
