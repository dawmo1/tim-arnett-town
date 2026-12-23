// Gzipped copies of the models: GitHub Pages doesn't compress .glb files, so every model of 40 KB or more that
// gzips at least 15% smaller gets a <file>.glb.gz next to it, and assets/models/gz.json lists them with the
// sha1 of the .glb they came from. src/assets.js fetches the .gz (unpacked in the browser by DecompressionStream)
// when the list has it. Run by tools/bump-build.mjs before every push, so the copies always match; only changed
// models are redone. Usage: node tools/gz-glb.mjs
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, unlinkSync } from 'fs';
import { gzipSync } from 'zlib';
import { createHash } from 'crypto';
import { join, relative } from 'path';
const root = new URL('../assets/models/', import.meta.url).pathname, listFile = join(root, 'gz.json');
const old = existsSync(listFile) ? JSON.parse(readFileSync(listFile, 'utf8')) : {}, list = {};
let made = 0, kept = 0, saved = 0;
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { walk(p); continue; }
    if (!f.endsWith('.glb') && !/^(folk.*|animals)\.bin$/.test(f)) continue; // (folk*.bin: the people, src/people/folk.js; animals.bin: src/animals.js)
    const rel = relative(root, p).split('\\').join('/'), raw = readFileSync(p);
    if (raw.length < 40000) { if (existsSync(p + '.gz')) unlinkSync(p + '.gz'); continue; }
    const sha = createHash('sha1').update(raw).digest('hex');
    if (old[rel] === sha && existsSync(p + '.gz')) { list[rel] = sha; kept++; saved += raw.length - statSync(p + '.gz').size; continue; }
    const gz = gzipSync(raw, { level: 9 });
    if (gz.length > raw.length * 0.85) { if (existsSync(p + '.gz')) unlinkSync(p + '.gz'); continue; }
    writeFileSync(p + '.gz', gz); list[rel] = sha; made++; saved += raw.length - gz.length;
  }
})(root);
// copies whose model is gone
for (const rel of Object.keys(old)) if (!list[rel] && existsSync(join(root, rel + '.gz')) && !existsSync(join(root, rel))) unlinkSync(join(root, rel + '.gz'));
writeFileSync(listFile, JSON.stringify(list, null, 0) + '\n');
// The loading bar's weights (assets/manifest.json `kb`, src/assets.js loadAssets): what each model really downloads,
// the .gz when there is one (review PRF-14: they had drifted to twice the real size for the car sets).
const manFile = new URL('../assets/manifest.json', import.meta.url).pathname;
if (existsSync(manFile)) {
  const man = JSON.parse(readFileSync(manFile, 'utf8')), was = JSON.stringify(man);
  for (const a of man) { const p = join(root, a.file); if (existsSync(p)) a.kb = Math.max(1, Math.round(statSync(list[a.file] && existsSync(p + '.gz') ? p + '.gz' : p).size / 1024)); }
  if (JSON.stringify(man) !== was) { writeFileSync(manFile, '[' + man.map((a) => '{' + Object.entries(a).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ') + '}').join(', ') + ']\n'); console.log('gz-glb: manifest.json loading weights updated'); }
}
console.log(`gz-glb: ${made} made, ${kept} unchanged, ${(saved / 1e6).toFixed(1)} MB less to download`);
