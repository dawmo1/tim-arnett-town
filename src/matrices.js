// World matrices, once a frame (main.js calls sceneMatrices(scene) before it draws; three.js's own pass is off:
// scene.matrixWorldAutoUpdate = false). What it leaves out is what makes it cheap:
// - an object gets a new matrix only when its position, rotation, scale or parent changed since last frame (nearly
//   all of the ~15,000 objects in a busy street are car parts sitting still);
// - a hidden object's children are skipped, and so is a hidden part with nothing under it. They are flagged if a
//   parent moved meanwhile and catch up the moment they show again. That goes for a hidden person's skeleton too
//   (the far-off walkers drawn as instanced figures): nothing may read a bone's matrixWorld of a hidden character
//   without updating it first (combat.js checks `live`, the rest call updateMatrixWorld / getWorldPosition);
// - whatever is under a "quiet" object is skipped the same way: a car's parts while its merged model stands in for
//   them (carmodel.js), a placed map tile's meshes (stream.js). Adding or removing anything under a quiet object
//   wakes it at once (Object3D.add / remove are wrapped below), so a new part is never left without its matrix.
// Explicit updateMatrixWorld() / getWorldPosition() calls still update everything they touch.
// Each object's bookkeeping sits in one record (o._mw) that also keeps direct references to its vectors and
// matrices: the pass reads a handful of properties off objects of a dozen different classes, the slow kind of
// property read, and the record cut those from ~18 a visit to ~6.
// 2026-12-15, headless without drawing, Davenport / Moline / Geneseo: 2.8 / 1.9 / 2.1 ms a frame -> see CLAUDE.md.
import * as THREE from 'three';

const OBJ_UMW = THREE.Object3D.prototype.updateMatrixWorld;
class Rec {
  constructor(o) {
    this.own = o.updateMatrixWorld === OBJ_UMW; // false: a skinned mesh (its bind matrix), a camera (its inverse): three's own update
    this.p = o.position; this.q = o.quaternion; this.s = o.scale; this.m = o.matrix; this.mw = o.matrixWorld; this.ch = o.children;
    this.px = NaN; this.py = 0; this.pz = 0; this.qx = 0; this.qy = 0; this.qz = 0; this.qw = 0; this.sx = 0; this.sy = 0; this.sz = 0;
    this.par = null; this.quiet = false; this.subV = 0;
  }
}
const recOf = (o) => o._mw || (o._mw = new Rec(o));

// count what is added or removed under every object that has a record, and wake the quiet ones
for (const fn of ['add', 'remove']) {
  const orig = THREE.Object3D.prototype[fn];
  THREE.Object3D.prototype[fn] = function (...a) {
    for (let p = this; p; p = p.parent) { const r = p._mw; if (r !== undefined) { r.subV++; r.quiet = false; } }
    return orig.apply(this, a);
  };
}
// quiet: nothing under o needs a matrix until further notice (the caller has made sure they are up to date, or hidden)
export function setQuiet(o, on) { recOf(o).quiet = on; }
// a number that changes whenever something is added or removed anywhere under o
export function subVersion(o) { return recOf(o).subV; }

export function sceneMatrices(o, force) {
  let r = o._mw; if (r === undefined) r = o._mw = new Rec(o);
  if (r.own === false) { o.updateMatrixWorld(force); return; }
  if (o.matrixAutoUpdate) {
    const p = r.p, q = r.q, s = r.s;
    if (r.px !== p.x || r.py !== p.y || r.pz !== p.z || r.qx !== q._x || r.qy !== q._y || r.qz !== q._z || r.qw !== q._w || r.sx !== s.x || r.sy !== s.y || r.sz !== s.z || r.par !== o.parent) {
      r.px = p.x; r.py = p.y; r.pz = p.z; r.qx = q._x; r.qy = q._y; r.qz = q._z; r.qw = q._w; r.sx = s.x; r.sy = s.y; r.sz = s.z; r.par = o.parent;
      r.m.compose(p, q, s); o.matrixWorldNeedsUpdate = true;
    }
  }
  if (o.matrixWorldNeedsUpdate || force) {
    const par = o.parent;
    if (par === null) r.mw.copy(r.m); else r.mw.multiplyMatrices(par.matrixWorld, r.m);
    o.matrixWorldNeedsUpdate = false; force = true;
  }
  const ch = r.ch, n = ch.length;
  if (!o.visible || r.quiet) { if (force) for (let i = 0; i < n; i++) ch[i].matrixWorldNeedsUpdate = true; return; }
  for (let i = 0; i < n; i++) {
    const c = ch[i];
    if (c.visible === false && c.children.length === 0 && c.isBone !== true) { if (force) c.matrixWorldNeedsUpdate = true; continue; }
    if (c.matrixWorldAutoUpdate === true || force) sceneMatrices(c, force);
  }
}
