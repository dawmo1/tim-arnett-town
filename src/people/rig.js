// Builds a person: the skeleton from assets/models/people.glb and one skinned body in their own shape, face, clothes and
// hair (folk.js puts the geometry together, wardrobe.js says what each look wears), one draw and one material each.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { gltf } from '../assets.js';
import { unseeded } from '../netsync.js';
import { normLook, CLOTH, MASKS } from './looks.js';
import { initFolk, bodyFor, makeMaterial, dress, letGo, pickLevel, shadowLevel, setReach, ready } from './folk.js';
import { propTexture, PAD } from './paint.js';

export let T = null; // template
export function initPeople(quality = 'medium') {
  if (T) return T;
  const g = gltf('people'); if (!g || !ready()) return null;
  g.scene.updateMatrixWorld(true);
  let body = null; const acc = new Map();
  g.scene.traverse((o) => { if (o.isSkinnedMesh) { if (o.name === 'body') body = o; } else if (o.isMesh && o.name.startsWith('acc_')) acc.set(o.name, o); });
  let rig = body.parent; while (rig.parent && rig.parent !== g.scene) rig = rig.parent;
  const inv = body.matrixWorld.clone().invert(), bones = body.skeleton.bones, bi = new Map(bones.map((b, i) => [b.name, i]));
  const accGeo = new Map(); for (const [n, o] of acc) accGeo.set(n, propGeo(o, inv));
  const inverses = body.skeleton.boneInverses; // (the old body stays out of every clone)
  const gone = []; rig.traverse((o) => { if (o.isMesh) gone.push(o); }); for (const o of gone) o.parent.remove(o);
  initFolk(quality, bones.map((b) => b.name)); setReach(quality);
  T = { rig, bones, bi, inverses, accGeo }; return T;
}
// props (acc_*): uv region 6 takes the hat colour, 7 the fixed plastics, metals and woods; both on one small texture
function propGeo(o, inv) {
  const g = o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(inv); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  g.morphAttributes = {}; const u = g.attributes.uv, n = u.count, v = new Float32Array(n * 2), dye = new Uint8Array(n);
  // (a triangle belongs to one region: a vertex right on the far edge of region 6 or 7 mustn't jump to the next)
  for (let i = 0; i < n; i++) { const x = u.getX(i), r = Math.min(7, Math.floor(x + 1e-4) > 6 && x < 7.0001 && x > 6.9999 ? 7 : Math.floor(x)); dye[i] = r === 6 ? 1 : 0; v[i * 2] = (r === 6 ? 0 : 0.5) + (PAD + Math.max(0, Math.min(1, x - r)) * (1 - 2 * PAD)) * 0.5; v[i * 2 + 1] = 1 - PAD - u.getY(i) * (1 - 2 * PAD); }
  g.setAttribute('uv', new THREE.BufferAttribute(v, 2)); g.userData.dye = dye; return g;
}
const propGeos = new Map(); let propMat = null; const cc = new THREE.Color();
export function propMesh(name, m) {
  const src = T.accGeo.get('acc_' + name); if (!src) return null;
  const c = m?.userData.hat ?? 0, key = name + '|' + c; let geo = propGeos.get(key);
  if (!geo) { geo = src.clone(); const n = src.attributes.position.count, a = new Float32Array(n * 3); cc.set(CLOTH[c % CLOTH.length]); for (let i = 0; i < n; i++) { const d = src.userData.dye[i]; a[i * 3] = d ? cc.r : 1; a[i * 3 + 1] = d ? cc.g : 1; a[i * 3 + 2] = d ? cc.b : 1; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); propGeos.set(key, geo); }
  propMat ||= new THREE.MeshStandardMaterial({ map: propTexture(), vertexColors: true, roughness: 0.75, metalness: 0, envMapIntensity: 0.6 });
  const mesh = new THREE.Mesh(geo, propMat); mesh.castShadow = true; return mesh;
}

export function buildPerson(look) {
  const L = normLook(look), rig = unseeded(() => SkeletonUtils.clone(T.rig)), by = {}; rig.traverse((o) => { if (o.isBone) by[o.name] = o; });
  const { e, W } = bodyFor(L), mat = unseeded(() => makeMaterial(L, W)); mat.userData.hat = L[14];
  const body = unseeded(() => new THREE.SkinnedMesh(e.geo, mat)); body.name = 'body'; body.castShadow = true; body.receiveShadow = false;
  body.onBeforeRender = pickLevel; body.onBeforeShadow = shadowLevel;
  const sk = unseeded(() => new THREE.Skeleton(T.bones.map((b) => by[b.name]), T.inverses));
  rig.add(body); body.bind(sk, new THREE.Matrix4());
  body.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.7); // fixed and roomy: three.js would work it out from the first pose it sees
  return { rig, body, acc: null, mat, bones: by, look: L, folk: e, free: () => { if (e) { letGo(e); body.geometry = EMPTY; } } };
}
const EMPTY = new THREE.BufferGeometry();
export function applyLook(m, L) { dress(m, L); }

// ---- faces and hands that move: weights of the shapes in folk.js (1 jaw, 2 lids, 3 brows, 4 left hand, 5 right hand) ----
export function setShape(ch, k, v) { const w = ch.mat?.userData.U?.pW.value; if (w) w[k] = v; }
export function setExpression(ch, scared) { ch.scared = !!scared && !MASKS[ch.look[18]]; }
