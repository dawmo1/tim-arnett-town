// Builds a person: the skeleton from assets/models/people.glb and one skinned body in their own shape, face, clothes and
// hair (folk.js puts the geometry together, wardrobe.js says what each look wears), one draw and one material each.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { gltf } from '../assets.js';
import { unseeded } from '../netsync.js';
import { normLook, CLOTH, MASKS } from './looks.js';
import { initFolk, bodyFor, makeMaterial, dress, letGo, pickLevel, shadowLevel, setReach, ready, pump, hurry, EMPTY } from './folk.js';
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

export function buildPerson(look, now) {
  const L = normLook(look), rig = unseeded(() => SkeletonUtils.clone(T.rig)), by = {}; rig.traverse((o) => { if (o.isBone) by[o.name] = o; });
  const { e, W } = bodyFor(L); if (now) hurry(e); const mat = unseeded(() => makeMaterial(L, W)); mat.userData.hat = L[14];
  const body = unseeded(() => new THREE.SkinnedMesh(e.geo, mat)); body.name = 'body'; body.userData.folk = e; body.userData.look = L; body.castShadow = true; body.receiveShadow = false;
  body.onBeforeRender = pickLevel; body.onBeforeShadow = shadowLevel;
  const sk = unseeded(() => new THREE.Skeleton(T.bones.map((b) => by[b.name]), T.inverses));
  rig.add(body); body.bind(sk, new THREE.Matrix4());
  body.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.7); // fixed and roomy: three.js would work it out from the first pose it sees
  body.boundingBox = new THREE.Box3(new THREE.Vector3(-1.7, -0.8, -1.7), new THREE.Vector3(1.7, 2.6, 1.7)); // (the packed bone numbers mean nothing to three.js: working the box out threw, so a room with a ready-made person in it never opened)
  return { rig, body, acc: null, mat, bones: by, look: L, folk: e, free: () => { if (e) { letGo(e); body.geometry = EMPTY; } } };
}
export function applyLook(m, L) { dress(m, L); }

// ---- faces and hands that move: weights of the shapes in folk.js (1 jaw, 2 lids, 3 brows, 4 left hand, 5 right hand) ----
export function setShape(ch, k, v) { const w = ch.mat?.userData.U?.pW.value; if (w) w[k] = v; }
export function setExpression(ch, scared) { ch.scared = !!scared && !MASKS[ch.look[18]]; }
// the face and the hands, alive: blinks, a mouth that moves on the words, wide eyes and a dropped jaw when scared, a
// frown behind a gun or a fist; fingers close round what's held (shader weights only, so it costs nothing to speak of)
export function faceLife(ch, dt, st) {
  pump(); const b = ch.mesh?.userData.folk; if (b && b.n > 0 && ch.mesh.geometry !== b.geo && ch.mesh.geometry !== b.fine) ch.mesh.geometry = b.geo; // (their shape came in since)
  const w = ch.mat?.userData.U?.pW.value; if (!w) return;
  const t = ch.time || 0, k = Math.min(1, dt * 14), fight = st.melee || st.punch || (st.aim && st.weapon), out = st.dead || st.playDead;
  if ((ch.blinkT = (ch.blinkT ?? (ch.seed * 1.7) % 4) - dt) < -0.16) ch.blinkT = 1.6 + ((t * 3.7 + ch.seed) % 4);
  const lid = out ? 0.85 : ch.blinkT < 0 ? Math.sin(Math.min(1, -ch.blinkT / 0.15) * Math.PI) : ch.scared ? -0.35 : fight ? 0.18 : 0;
  const c = ch.talk || 0, jaw = ch.scared ? 0.75 + 0.2 * Math.sin(t * 9) : st.chat ? Math.max(0, Math.sin(c * 11) * 0.5 + Math.sin(c * 6.3 + 1) * 0.4) * Math.max(0, Math.min(1, Math.sin(c * 0.9 + 1) * 4)) : st.speed > 5.6 ? 0.25 : 0;
  w[2] = lid; w[1] += (jaw - w[1]) * k; w[3] += ((ch.scared ? 1 : fight ? -0.7 : st.chat ? 0.35 * Math.sin(c * 1.3) : 0) - w[3]) * k;
  const fist = st.melee || st.punch || st.aim === 'fists' ? 1 : 0, two = ch.held && ch.gunAt ? 0.8 : 0, wheel = st.drive || st.climb !== undefined ? 0.9 : 0, run = st.speed > 4 ? 0.7 : 0;
  w[4] += (Math.max(fist, two, wheel, run, st.phone || st.text || st.film || st.drink ? 0.7 : 0, ch.supW || 0) - w[4]) * k; w[5] += (Math.max(fist, ch.held ? 1 : 0, wheel, run, st.text || st.film || st.smoke || st.cane ? 0.7 : 0) - w[5]) * k;
}
