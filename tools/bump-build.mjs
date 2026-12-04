// Stamp a new build (UTC yyyymmddhhmm) into version.json and index.html's <meta name="tat-build">, so every open
// game notices the update and reloads (src/updater.js). Run before every push to main: node tools/bump-build.mjs
import { readFileSync, writeFileSync } from 'fs';
const root = new URL('..', import.meta.url), b = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
writeFileSync(new URL('version.json', root), `{ "build": "${b}" }\n`);
const f = new URL('index.html', root), h = readFileSync(f, 'utf8').replace(/(<meta name="tat-build" content=")[^"]*(")/, `$1${b}$2`);
writeFileSync(f, h);
console.log('build', b);
