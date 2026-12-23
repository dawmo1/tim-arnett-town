// 3D models made in Blender (assets/src/*.py builds them; the .glb files live in assets/models/).
// Everything listed in assets/manifest.json loads once, behind the loading screen, before you play.
// Models carry geometry, UVs, skeletons and named attach points; most textures are painted at runtime
// (see paint.js) so colours and outfits can be mixed freely.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadFolk, loadRest } from './people/folk.js';

// cars.glb is meshopt-compressed (tools/pack-glb.mjs); the decoder is plain JS with its WebAssembly inlined
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const store = new Map();
// Gzipped copies (tools/gz-glb.mjs, listed in assets/models/gz.json): GitHub Pages sends .glb files uncompressed, so
// the .gz is fetched and unpacked here instead (about 9 MB less on a first visit). Not on a local server, where a
// model can be newer than its copy; and any failure falls back to the plain .glb.
const local = typeof location === 'undefined' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && !/[?&]gz=1/.test(location.search); // (?gz=1 tests it locally; no location: the map tools in node)
const gzReady = (local || typeof DecompressionStream === 'undefined') ? Promise.resolve({})
  : fetch('assets/models/gz.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
// The parser (and through it the GLB's binary body and its buffer caches) is dropped once the model is built: nothing in
// the game reads gltf.parser, and it kept ~10 MB alive (review PRF-11).
function load(file, ok0, fail) {
  const ok = (g) => { if (g) delete g.parser; ok0(g); };
  const url = `assets/models/${file}`, base = url.slice(0, url.lastIndexOf('/') + 1);
  gzReady.then(async (l) => {
    if (l[file]) {
      try {
        const r = await fetch(url + '.gz'); if (!r.ok) throw new Error(r.status);
        const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        loader.parse(buf, base, ok, () => loader.load(url, ok, undefined, fail));
        return;
      } catch (e) { console.warn('gz model failed, loading the plain one', file, e); }
    }
    loader.load(url, ok, undefined, fail);
  });
}

// a plain binary file from assets/models, through its .gz when the list has one
export async function binary(file) {
  const l = await gzReady, url = `assets/models/${file}`;
  if (l[file]) try { const r = await fetch(url + '.gz'); if (r.ok) return await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); } catch { /* the plain one */ }
  return (await fetch(url)).arrayBuffer();
}

export async function loadAssets(onProgress) {
  let list = [];
  try { list = await (await fetch('assets/manifest.json', { cache: 'no-cache' })).json(); } catch (e) { console.warn('no asset manifest', e); return; }
  let done = 0;
  const total = list.reduce((t, a) => t + (a.kb || 100), 0) || 1;
  await Promise.all(list.map((a) => new Promise((res) => {
    if (a.folk) { loadFolk(binary).catch((e) => console.warn('people failed', e)).then(() => { done += a.kb || 100; onProgress?.(done / total); res(); }); return; } // (bodies, clothes and their paint: people/folk.js)
    load(a.file, (g) => {
      store.set(a.name, g);
      done += a.kb || 100; onProgress?.(done / total); res();
    }, (err) => { console.warn('asset failed', a.file, err); done += a.kb || 100; res(); });
  })));
  setTimeout(loadRest, 4000); // (finer bodies and sharper paint, once what's needed is in)
}
// Models fetched on demand (landmarks near you), not behind the loading screen. Resolves to the gltf, or null.
const lazy = new Map();
export function loadLazy(file) {
  if (!lazy.has(file)) lazy.set(file, new Promise((res) => load(file, res, (err) => { console.warn('asset failed', file, err); lazy.delete(file); res(null); })));
  return lazy.get(file);
}
// A model kept in the store like the manifest's, but fetched after the loading screen (the jet and
// tank, the prop planes): resolves once it's in, or null if it failed (then the next ask tries again).
const late = new Map();
export function loadLate(name, file) {
  if (!late.has(name)) late.set(name, loadLazy(file).then((g) => { if (g) store.set(name, g); else late.delete(name); return g; }));
  return late.get(name);
}
export const dropLazy = (file) => lazy.delete(file);
export const gltf = (name) => store.get(name);
// geometry of one named mesh in a model, for instancing
export function geometryOf(name, meshName) {
  const g = store.get(name); if (!g) return null;
  let geo = null; g.scene.traverse((o) => { if (!geo && o.isMesh && (!meshName || o.name === meshName)) geo = o.geometry; });
  return geo;
}
export { THREE };
