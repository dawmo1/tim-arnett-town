// Splits the vehicle sets the Blender builders write into the files the game loads (src/carfiles.js says which is which):
//   assets/models/cars.glb          the START types and the shared wheels, behind the loading screen
//   assets/models/cars/<key>.glb    one file for each other type, fetched after play starts or on demand
// Takes the plain (unpacked) exports, after fix-zfight.mjs, and packs what it writes. The old whole sets don't ship.
//   node tools/split-cars.mjs <folder with cars.glb, cars2.glb, cars3.glb, cars4.glb>
import { readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readGlb, writeGlb } from './glb-lib.mjs';
import { START } from '../src/carfiles.js';

const root = fileURLToPath(new URL('../', import.meta.url)), out = root + 'assets/models/', dir = process.argv[2];
if (!dir) { console.error('usage: node tools/split-cars.mjs <folder of raw exports>'); process.exit(1); }
const EL = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, BY = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
class Out {
  constructor() { this.j = { asset: { version: '2.0', generator: 'split-cars.mjs' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }] }; this.parts = []; this.n = 0; this.mats = new Map(); }
  add(src, rootIdx) { // one top-level node and all it holds
    const { j, bin } = src, meshes = src.meshes[this.id ??= Math.random()] ??= new Map(), accs = src.accs[this.id] ??= new Map();
    const acc = (i) => {
      if (accs.has(i)) return accs.get(i);
      const a = j.accessors[i], v = j.bufferViews[a.bufferView], el = EL[a.type] * BY[a.componentType], at = (v.byteOffset || 0) + (a.byteOffset || 0);
      if (v.byteStride && v.byteStride !== el) throw new Error('interleaved vertex data');
      const b = Buffer.from(bin.subarray(at, at + a.count * el)), pad = (4 - (b.length % 4)) % 4;
      this.j.bufferViews.push({ buffer: 0, byteOffset: this.n, byteLength: b.length, ...(v.target ? { target: v.target } : {}) });
      this.parts.push(b, Buffer.alloc(pad)); this.n += b.length + pad;
      const c = { ...a, bufferView: this.j.bufferViews.length - 1 }; delete c.byteOffset;
      this.j.accessors.push(c); accs.set(i, this.j.accessors.length - 1); return this.j.accessors.length - 1;
    };
    const mat = (i) => { const m = j.materials[i]; if (!this.mats.has(m.name)) { this.mats.set(m.name, this.j.materials.length); this.j.materials.push(m); } return this.mats.get(m.name); };
    const mesh = (i) => {
      if (meshes.has(i)) return meshes.get(i);
      const m = j.meshes[i], c = { ...m, primitives: m.primitives.map((p) => ({ ...p, attributes: Object.fromEntries(Object.entries(p.attributes).map(([k, a]) => [k, acc(a)])), ...(p.indices === undefined ? {} : { indices: acc(p.indices) }), ...(p.material === undefined ? {} : { material: mat(p.material) }) })) };
      this.j.meshes.push(c); meshes.set(i, this.j.meshes.length - 1); return this.j.meshes.length - 1;
    };
    const node = (i) => {
      const n = { ...j.nodes[i] }, at = this.j.nodes.push(n) - 1;
      if (n.mesh !== undefined) n.mesh = mesh(n.mesh);
      if (n.children) n.children = n.children.map(node);
      return at;
    };
    this.j.scenes[0].nodes.push(node(rootIdx));
  }
  save(file) { this.j.buffers[0].byteLength = this.n; writeFileSync(file, writeGlb(this.j, Buffer.concat(this.parts))); }
}
mkdirSync(out + 'cars', { recursive: true });
const first = new Out(), files = [], keep = new Set(), left = new Set(START);
for (const f of ['cars', 'cars2', 'cars3', 'cars4']) {
  const { json: j, bin } = readGlb(readFileSync(join(dir, f + '.glb'))), src = { j, bin, meshes: {}, accs: {} };
  for (const i of j.scenes[j.scene || 0].nodes) {
    const name = j.nodes[i].name, key = name.startsWith('car_') ? name.slice(4) : null;
    if (!key || START.includes(key)) { first.add(src, i); left.delete(key); continue; }
    const o = new Out(); o.add(src, i); o.save(`${out}cars/${key}.glb`); files.push(`${out}cars/${key}.glb`); keep.add(key + '.glb');
  }
}
if (left.size) throw new Error('START types missing from the exports: ' + [...left]);
first.save(out + 'cars.glb');
for (const f of readdirSync(out + 'cars')) if (f.endsWith('.glb') && !keep.has(f)) unlinkSync(out + 'cars/' + f);
for (const f of ['cars2', 'cars3', 'cars4']) for (const e of ['.glb', '.glb.gz']) if (existsSync(out + f + e)) unlinkSync(out + f + e);
execFileSync('node', ['--max-old-space-size=1536', root + 'tools/pack-glb.mjs', out + 'cars.glb', ...files], { stdio: 'inherit' });
// (rounding to the packed grid can lay a sliver back on the face beside it: once more over the finished files)
execFileSync('node', ['--max-old-space-size=1536', root + 'tools/fix-zfight.mjs', out + 'cars.glb', ...files], { stdio: 'inherit' });
