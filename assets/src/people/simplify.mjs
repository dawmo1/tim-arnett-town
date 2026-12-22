// Fewer triangles over the same vertices (meshoptimizer): stdin = JSON jobs, one line each { n, pos, attr, k, w, idx, targets }
// as file names of raw float32 / uint32 arrays; writes <idx>.0, .1, ... for each target count. Used by build.py.
import { readFileSync, writeFileSync } from 'fs';
import { createRequire } from 'module';
const { MeshoptSimplifier: S, MeshoptEncoder: E } = await import(process.env.MESHOPT || createRequire(import.meta.url).resolve('meshoptimizer'));
await S.ready; await E.ready; S.useExperimentalFeatures = true;
const f32 = (f) => new Float32Array(new Uint8Array(readFileSync(f)).buffer), u32 = (f) => new Uint32Array(new Uint8Array(readFileSync(f)).buffer);
for (const j of JSON.parse(readFileSync(0, 'utf8'))) {
  const P = f32(j.pos), A = f32(j.attr); let I = u32(j.idx);
  j.targets.forEach((t, k) => {
    if (I.length / 3 > t) I = S.simplifyWithAttributes(I, P, 3, A, j.k, j.w, null, t * 3, 1, j.flags || [])[0];
    if (j.sloppy && I.length / 3 > t * 1.5 && k === j.targets.length - 1) I = S.simplifySloppy(I, P, 3, t * 3, 1)[0];
    // the same triangles in an order the graphics chip's vertex cache likes (shared corners aren't worked out again)
    const O = new Uint32Array(I), [remap] = E.reorderMesh(O, true, false), back = new Uint32Array(remap.length); remap.forEach((to, from) => { if (to !== 0xffffffff) back[to] = from; }); for (let i = 0; i < O.length; i++) O[i] = back[O[i]];
    writeFileSync(`${j.idx}.${k}`, new Uint8Array(O.buffer, O.byteOffset, O.byteLength));
  });
}
