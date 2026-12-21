// Writes the <link rel="modulepreload"> list in index.html: every module src/main.js loads statically, so the browser
// fetches them all at once instead of discovering them a level of imports at a time (about six round trips).
// Run after adding, removing or renaming a module:  cd tools && npm run preload   (plain node, no packages needed)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const html = resolve(root, 'index.html');
const START = '<!-- modulepreload: tools/preload.mjs -->', END = '<!-- /modulepreload -->';
const seen = new Set(), order = [];
function visit(file) {
  if (seen.has(file)) return;
  seen.add(file);
  if (!existsSync(file)) throw new Error('missing module ' + relative(root, file));
  order.push(file);
  const src = readFileSync(file, 'utf8').replace(/(^|\s)\/\/.*$/gm, '$1').replace(/\/\*[\s\S]*?\*\//g, ''); // (line comments first: a '/*' inside one, like src/events/*.js, isn't a block comment)
  // static imports and re-exports only: import(...) stays lazy on purpose (Rapier, regions, phone apps)
  const re = /^\s*(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm;
  for (let m; (m = re.exec(src));) {
    const spec = m[1] || m[2];
    if (spec === 'three') visit(resolve(root, 'vendor/three.module.js'));
    else if (spec.startsWith('three/addons/')) visit(resolve(root, 'vendor/addons/' + spec.slice(13)));
    else if (spec.startsWith('.')) visit(resolve(dirname(file), spec));
  }
}
visit(resolve(root, 'src/main.js'));
const links = order.slice(1).map((f) => `  <link rel="modulepreload" href="${relative(root, f)}">`).join('\n');
const page = readFileSync(html, 'utf8'), a = page.indexOf(START), b = page.indexOf(END);
if (a < 0 || b < a) throw new Error(`index.html needs the markers ${START} ... ${END} in <head>`);
writeFileSync(html, page.slice(0, a + START.length) + '\n' + links + '\n  ' + page.slice(b));
console.log(`index.html: ${order.length - 1} modulepreload links`);
