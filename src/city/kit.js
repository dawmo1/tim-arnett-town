// The static kit: what a procedural builder (a walk-in shop, the bank's front, a crew building) does once it has added
// its boxes, planes and trims to a group, so they cost one draw call per material instead of one per box, and so their
// shadow is drawn into the cached static shadow map (shadowcache.js) instead of again every frame.
// (With VSM shadows three.js draws every shadow *receiver* into the shadow map too, not only the casters, so a room of
// 70 receiving boxes was 70 more draws in the moving-things shadow pass, every frame.)
//
//   const g = new THREE.Group(); ... add meshes ...
//   mergeStatic(g, { keep: [door, spinner] });   // merge the group's direct child meshes by material
//   mergeStatic(doorLeaf, { moves: true });       // a group that swings as a whole: merged, but left on layer 0
//   ... later, when it goes:  dropStatic(g) before removing it
//
// Only direct children of the group are merged: anything in a nested group (a hinged door, a turntable) stays as it is,
// and so does anything in `keep` (things the builder moves, swaps or hides later), skinned / instanced meshes, sprites,
// lines, transparent materials (three sorts those one object at a time) and mirrored (negative scale) meshes. The merged
// mesh keeps the material, castShadow / receiveShadow and renderOrder of what it replaced; castShadow is only ever set
// here, at build time (never toggled on a mesh in the scene). Collision is separate (collide.js boxes) and unchanged.
// Everything that draws into the shadow map (castShadow, or receiveShadow under VSM) goes on STATIC_LAYER, so the group
// must not move after this (it's a building), unless it's merged with `moves: true` (then nothing goes on STATIC_LAYER).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STATIC_LAYER, staticChangedIn } from '../shadowcache.js';

const ATTRS = ['position', 'normal', 'uv'];
const sig = (g) => (g.index ? 'i' : 'n') + ATTRS.map((a) => (g.attributes[a] ? g.attributes[a].itemSize : 0)).join('');

// A geometry in the group's own space, with only position / normal / uv (what every builder shape has), or null.
function local(o) {
  const src = o.geometry;
  if (!src?.attributes?.position || !src.attributes.normal) return null;
  for (const k of Object.keys(src.attributes)) if (!ATTRS.includes(k)) return null; // (vertex colours, morphs: leave it)
  if (src.drawRange.start !== 0 || src.drawRange.count !== Infinity) return null;
  o.updateMatrix();
  if (o.matrix.determinant() <= 0) return null; // (mirrored: the winding would flip)
  const g = new THREE.BufferGeometry();
  for (const a of ATTRS) if (src.attributes[a]) g.setAttribute(a, src.attributes[a].clone());
  if (src.index) g.setIndex(src.index.clone());
  g.applyMatrix4(o.matrix);
  return g;
}

export function mergeStatic(group, opts = {}) {
  const keep = new Set(opts.keep || []), layer = !opts.moves;
  const bins = new Map(); // key -> { m, cast, recv, ro, list: [[mesh, geo]] }
  const lone = []; // things that stay separate but are just as static: they go on STATIC_LAYER too
  for (const o of group.children.slice()) {
    if (keep.has(o) || o.userData.live) continue;
    if (!o.isMesh || o.isSkinnedMesh || o.children.length || !o.visible) continue;
    if (o.isInstancedMesh || Array.isArray(o.material) || o.material.transparent || o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) { lone.push(o); continue; }
    const geo = local(o);
    if (!geo) { lone.push(o); continue; }
    const k = o.material.uuid + (o.castShadow ? 'c' : '') + (o.receiveShadow ? 'r' : '') + o.renderOrder + (o.frustumCulled ? '' : 'f') + sig(geo);
    let b = bins.get(k);
    if (!b) bins.set(k, (b = { m: o.material, cast: o.castShadow, recv: o.receiveShadow, ro: o.renderOrder, fc: o.frustumCulled, list: [] }));
    b.list.push([o, geo]);
  }
  let merged = 0;
  for (const b of bins.values()) {
    if (b.list.length < 2) { const [o, geo] = b.list[0]; geo.dispose(); lone.push(o); continue; }
    const geo = mergeGeometries(b.list.map((e) => e[1]), false);
    for (const [o, g] of b.list) g.dispose();
    if (!geo) { for (const [o] of b.list) lone.push(o); continue; }
    const m = new THREE.Mesh(geo, b.m);
    m.castShadow = b.cast; m.receiveShadow = b.recv; m.renderOrder = b.ro; m.frustumCulled = b.fc;
    m.name = (group.name || 'kit') + ':merged'; m.userData.kit = true;
    m.matrixAutoUpdate = false; m.updateMatrix();
    if (layer && (b.cast || b.recv)) m.layers.set(STATIC_LAYER);
    for (const [o] of b.list) { group.remove(o); if (!o.geometry.userData.keep) o.geometry.dispose(); }
    group.add(m); merged += b.list.length;
  }
  if (!layer) return merged;
  for (const o of lone) if (o.castShadow || o.receiveShadow) o.layers.set(STATIC_LAYER);
  // the cached shadow map has to be redrawn where it now stands
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (!box.isEmpty()) { group.userData.kitBox = box; staticChangedIn(box); }
  return merged;
}
// Before a merged group is removed: its shadow comes out of the cached static map.
export function dropStatic(group) { const box = group?.userData.kitBox; if (box) staticChangedIn(box); }
