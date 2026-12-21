// Prints every name on the map that src/city/names.js `displayName` changes (building names in the tiles, the
// index's places, the region `names` / `stores` / `places` overrides), so a too-loose pattern shows up: a local place
// renamed after a chain. Run it after editing the table: node tools/check-parody.mjs [--all] (--all also lists names kept)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(ROOT, 'src/city/names.js'), 'utf8');
const body = src.slice(src.indexOf('const PARODY'), src.indexOf('// generic parody chains')).replace('export function', 'function');
const displayName = new Function(body + '; return displayName;')();
const names = new Map(), add = (n, where) => { if (n && !names.has(n)) names.set(n, where); };
const TD = path.join(ROOT, 'data/tiles');
for (const f of fs.readdirSync(TD)) for (const b of JSON.parse(fs.readFileSync(path.join(TD, f))).b || []) add(b[5], 'tile');
for (const p of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/index.json'))).poi || []) add(p.name, 'place');
const RD = path.join(ROOT, 'src/regions');
for (const f of fs.readdirSync(RD)) if (f.endsWith('.js')) for (const m of fs.readFileSync(path.join(RD, f), 'utf8').matchAll(/name: ?("([^"]+)"|'((?:[^'\\]|\\.)+)')/g)) add((m[2] || m[3]).replace(/\\'/g, "'"), 'region ' + f);
const all = process.argv.includes('--all');
let n = 0;
for (const [name, where] of [...names].sort((a, b) => a[0].localeCompare(b[0]))) {
  const d = displayName(name);
  if (d !== name) { n++; console.log(`${name.padEnd(52)} -> ${d.padEnd(32)} (${where})`); } else if (all) console.log(`${name.padEnd(52)}    (kept)`);
}
console.log(`\n${n} of ${names.size} names changed`);
