// Rapier's npm build inlines its WebAssembly as a 4.1 MB base64 string (1.65 MB gzipped on the wire). This takes it out:
// vendor/rapier.wasm (plain, the fallback) and vendor/rapier.wasm.gz (1.17 MB; GitHub Pages may not compress .wasm, so
// src/ragdoll.js fetches the .gz and unpacks it with DecompressionStream, like the models), and rapier.js then reads
// the bytes from globalThis.__rapierWasm, which ragdoll.js sets before init. ~440 KB less on a first visit.
// Run by build-vendor.mjs; on its own: node tools/split-rapier.mjs (does nothing if rapier.js is already split).
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const dir = new URL('../vendor/', import.meta.url).pathname, js = dir + 'rapier.js';
const src = readFileSync(js, 'utf8');
const m = src.match(/([A-Za-z_$][\w$]*)\.toByteArray\("([A-Za-z0-9+/=]{100000,})"\)\.buffer/);
if (!m) { console.log('split-rapier: already split (no inlined wasm found)'); process.exit(0); }
const wasm = Buffer.from(m[2], 'base64');
writeFileSync(dir + 'rapier.wasm', wasm);
writeFileSync(dir + 'rapier.wasm.gz', gzipSync(wasm, { level: 9 }));
writeFileSync(js, src.slice(0, m.index) + 'globalThis.__rapierWasm' + src.slice(m.index + m[0].length));
console.log(`split-rapier: rapier.wasm ${wasm.length} bytes, .gz ${gzipSync(wasm, { level: 9 }).length}, rapier.js now ${readFileSync(js).length}`);
