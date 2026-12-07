// Debug: the drawn floor heights (modelfloors.js) of one model at a few points. node floors-at.mjs <model> x,z [x,z ...]
import { ROOT } from './headless.mjs';
import fs from 'node:fs';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
const addons = pathToFileURL(ROOT + 'vendor/addons/').href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { if (s.startsWith('three/addons/')) return { url: ${JSON.stringify(addons)} + s.slice(13), shortCircuit: true }; return next(s, c); }`));
const THREE = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const data = await import(ROOT + 'src/city/data.js');
await data.loadData();
const FL = await import(ROOT + 'src/modelfloors.js');
const LM = await import(ROOT + 'src/landmarks.js');
const { loadRegionsNear } = await import(ROOT + 'src/regions/index.js');
const q = console.warn; console.warn = () => {};
const scene = new THREE.Scene(); (await import(ROOT + 'src/interiors.js')).initInteriors(scene);
LM.initLandmarks(scene, { addHeli() {}, addBoat() {}, onCasino: () => null, horn() {} });
await loadRegionsNear(12000, 0, 1e6); console.warn = q;
const { MODELS } = LM.scanHooks;
const L = MODELS.find((m) => (m.id || m.file) === process.argv[2]);
const buf = fs.readFileSync(ROOT + 'assets/models/' + (L.path || `landmarks/${L.file}.glb`));
const dv = new DataView(buf.buffer, buf.byteOffset), jl = dv.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + jl)));
delete json.images; delete json.textures; delete json.samplers; for (const m of json.materials || []) { delete m.pbrMetallicRoughness?.baseColorTexture; delete m.normalTexture; delete m.emissiveTexture; delete m.occlusionTexture; delete m.pbrMetallicRoughness?.metallicRoughnessTexture; delete m.extensions; }
let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const rest = buf.subarray(20 + jl), out = Buffer.alloc(20 + js.length + rest.length);
out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8); out.writeUInt32LE(js.length, 12); out.writeUInt32LE(0x4e4f534a, 16); js.copy(out, 20); rest.copy(out, 20 + js.length);
const g = await new Promise((res, rej) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(out.buffer.slice(out.byteOffset, out.byteOffset + out.length), '', res, rej));
L.y = data.terrainHeight(L.x, L.z) + (L.dy || 0);
const root = new THREE.Group(); root.position.set(L.x, L.y, L.z); root.rotation.order = 'YXZ'; root.rotation.y = L.h || 0; root.add(g.scene); root.updateMatrixWorld(true);
const meshes = []; root.traverse((o) => { if (!o.isMesh) return; for (let p = o; p; p = p.parent) if (/_lod1$/.test(p.name)) return; meshes.push(o); });
const F = FL.floorsOf(meshes);
console.log(`base y ${L.y.toFixed(2)}, grid ${F.nx}x${F.nz} @ ${F.c} m, ${F.h.length} heights`);
for (const a of process.argv.slice(3)) {
  const [x, z] = a.split(',').map(Number), c = Math.floor((z - F.z0) / F.c) * F.nx + Math.floor((x - F.x0) / F.c);
  console.log(a, [...F.h.slice(F.start[c], F.start[c + 1])].map((h) => '+' + (h - L.y).toFixed(2)).join(' '));
}
