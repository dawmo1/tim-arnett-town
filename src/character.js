// People on screen: built from the Blender model (people/rig.js), dressed from the shared atlas
// (people/paint.js) and animated by people/pose.js. This file keeps the small API the rest of the
// game uses: makeCharacter, placeCharacter, animateCharacter, disposeCharacter, nameTag, mat.
import * as THREE from 'three';
import { initPeople, buildPerson, propMesh, setExpression, faceLife, T } from './people/rig.js';
import { initPose, animate, snapPose } from './people/pose.js';
import { handIK, reach as ikReach } from './people/ik.js';
import { itemState, itemPose } from './people/item.js';
import { gunAway } from './people/gest.js';
import { randomLook as rl, roleLook, normLook, isFemale, BODIES } from './people/looks.js';
import { loadLate, gltf, geometryOf } from './assets.js';
import { dressParts, gunMat } from './partmat.js';

const mats = new Map();
export function mat(c) {
  let m = mats.get(c);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.82, metalness: 0 }); mats.set(c, m); }
  return m;
}
export const randomLook = (r = Math.random) => rl(r);
export { roleLook, normLook };

let ready = false;
export function initCharacters(quality) { if (!ready) { initPeople(quality); initPose(); ready = true; } }

// Held weapons come from assets/models/weapons.glb (grip at the origin, barrel forward). In the
// hand's canonical frame the arm hangs down, so the barrel goes along -Y and the grip's top faces +Z.
// Two versions: weapons_lo.glb (tools/lod-glb.mjs, about a tenth of the triangles) is what loads before play, hangs on
// shop walls and is in people's hands past a few metres; weapons.glb comes the first time a gun is seen up close, and
// each gun then swaps its geometry by how near the camera is (gunLod: a mesh's own onBeforeRender, so nobody has to ask).
const WEAPON_SRC = new Map(), FULL = new Map();
const NEAR_GUN = { low: 2.2, medium: 7, high: 12, ultra: 18 }; let gunNear = NEAR_GUN.high, full = null;
let gunCam = null; // (only the player's own view decides: the river's mirror and the map tools draw them as they are)
export const setGunDetail = (q, cam) => { gunCam = cam || gunCam; gunNear = NEAR_GUN[q] || NEAR_GUN.medium; };
export const fullGuns = () => (full ||= loadLate('weapons_full', 'weapons.glb').then((g) => { if (!g) { full = null; return false; } g.scene.traverse((o) => { if (o.isMesh) FULL.set(o.name, o.geometry); }); return true; }));
let askAt = 0;
function gunLod(r, sc, cam) {
  if (cam !== gunCam) return;
  const e = this.matrixWorld.elements, c = cam.matrixWorld.elements, hi = this.geometry !== this._lo, k = (hi ? gunNear * 1.15 : gunNear) * (cam.fov ? Math.max(1, 50 / cam.fov) : 1); // (a scope brings it nearer)
  const near = (e[12] - c[12]) ** 2 + (e[13] - c[13]) ** 2 + (e[14] - c[14]) ** 2 < k * k;
  if (near === hi) return;
  if (!near) { this.geometry = this._lo; return; }
  const g = FULL.get(this.name); if (g) this.geometry = g; else if (!FULL.size && performance.now() > askAt) { askAt = performance.now() + 20000; fullGuns(); }
}
// the detailed version at once (a bench, a studio picture), once fullGuns() has it; it stays that way
export function gunFull(m) { m.traverse((o) => { const g = o.isMesh && FULL.get(o.name); if (g && o._lo) { o.geometry = g; o.onBeforeRender = NOTHING; } }); return m; }
const NOTHING = () => {};
export function weaponModel(name) {
  if (!name) return null;
  let src = WEAPON_SRC.get(name);
  if (src === undefined) {
    const g = gltf('weapons'); src = null;
    if (g && !g.scene.userData.dressed) { g.scene.userData.dressed = true; dressParts(g.scene); } // (the game's own materials on it: partmat.js)
    if (g) g.scene.traverse((o) => { if (!src && o.name === 'w_' + name) src = o; });
    WEAPON_SRC.set(name, src);
  }
  if (!src) return null;
  const m = src.clone(true);
  m.position.set(0, 0, 0); m.rotation.set(0, 0, 0);
  m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o._lo = o.geometry; o.onBeforeRender = gunLod; } if (o.name.startsWith('muzzle')) m.userData.muzzle = o; if (o.name.startsWith('barrels')) m.userData.barrels = o; if (o.name.startsWith('mag_')) m.userData.mag = o.position; if (o.name.startsWith('rail_')) m.userData.rail = o.position; }); // (barrels: the minigun's, spun by main.js; mag / rail: where a reload's hand goes, src/gunmods.js mount points)
  return m;
}
export function holdWeapon(ch, name) {
  if (ch.heldName === name) return ch.held;
  if (ch.held) ch.held.visible = false;
  if (ch.tank) ch.tank.visible = name === 'flamer'; // the flamethrower's tanks ride on your back while it's out
  ch.heldName = name; ch.held = null;
  if (!name) return null;
  if (name === 'flamer' && !ch.tank && ch.bones?.chest) { const t = weaponModel('flamer_tank'); if (t) { canonicalChild(ch.bones.chest, 'chest', t, [0, 0.02, -0.17], [0, 0, 0]); ch.tank = t; } }
  let m = ch.weapons[name];
  if (!m) {
    m = weaponModel(name); if (!m) return null;
    const twoHanded = ['bat', 'crowbar', 'golfclub'].includes(name);
    canonicalChild(ch.bones.handR, 'handR', m, [0, -0.085, 0.015], [Math.PI / 2, 0, 0]);
    ch.weapons[name] = m;
    if (twoHanded) m.position.y -= 0.02;
    m.userData.p0 = m.position.clone(); m.userData.q0 = m.quaternion.clone(); // (holdLong moves long guns about)
  }
  m.visible = true; ch.held = m;
  return m;
}
const MUZ = new THREE.Vector3();
// where bullets leave the gun (world space), or null
// the back end of the RPG's tube (world space), or null
export function rearOf(ch) { return ch.held && ch.heldName === 'rpg' ? ch.held.localToWorld(MUZ.set(0, 0.13, -0.4)) : null; }
export function muzzleOf(ch) { const m = ch.held && ch.held.userData.muzzle; if (!m) return null; m.getWorldPosition(MUZ); return MUZ; }
function canonicalChild(bone, name, obj, pos, rot = [0, 0, 0]) {
  // place obj at `pos` (character space at the canonical pose, relative to the bone) and orient it
  const r = boneRest(name), q = r.Ci;
  obj.position.copy(new THREE.Vector3(...pos).applyQuaternion(q));
  obj.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)));
  bone.add(obj);
  return obj;
}
let REST_CACHE = null;
function boneRest(name) {
  if (!REST_CACHE) REST_CACHE = {};
  if (!REST_CACHE[name]) { const { REST } = POSE; REST_CACHE[name] = { Ci: REST[name].C.clone().invert() }; }
  return REST_CACHE[name];
}
import * as POSE from './people/pose.js';

export function makeCharacter(look, opts = {}) {
  if (!ready) initCharacters();
  let L = look;
  if (opts.hat === 'cop') L = roleLook('police');
  else if (opts.role) L = roleLook(opts.role);
  const p = buildPerson(L, opts.now);
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body); body.add(p.rig);
  const seed = Math.random() * 100;
  const female = isFemale(p.look);
  p.rig.scale.setScalar((female ? 0.95 : 1.0) * (0.96 + (seed % 1) * 0.08));
  const B = p.bones;
  const ch = { g, body, rig: p.rig, mesh: p.body, acc: p.acc, mat: p.mat, bones: B, look: p.look, free: p.free, weapons: {}, held: null, heldName: null, props: {}, seed, roll: (Math.random() - 0.5) * 2, walk: 0, deadT: 0 };
  ch.armOut = [3, 10, 0, 2, 8, 6, 2, 6][p.look[1]] ?? 3; // arms clear of the hips and belly, by build
  // walk style (people/pose.js): heavy people waddle, women sway, grey-haired people shuffle; npc.js sets 'gang'
  const bt = BODIES[p.look[1]];
  ch.style = bt === 'heavy' ? 'fat' : female ? 'woman' : p.look[5] === 7 || p.look[5] === 8 ? 'old' : null;
  ch.build = bt; // (pose.js: heavier builds move with more weight)
  return ch;
}

// carried things on the right bone, in the canonical frame (arms hanging down)
const PROP_AT = {
  backpack: ['chest', [0, 0.05, -0.2], [0, 0, 0]],
  bag: ['handL', [0.02, -0.12, 0], [0, 0, 0]],
  mailbag: ['hips', [-0.22, -0.05, 0.02], [0, 0, 0]],
  guitar: ['chest', [0, -0.05, 0.17], [0, 0, 0.9]],
  cane: ['handR', [0, -0.05, 0.02], [0, 0, 0]],
  phone: ['handL', [0, -0.08, 0.03], [0, 0, 0]],
  foil: ['head', [0, 0.17, 0], [0, 0, 0]], // Uncle Dale's tinfoil hat (src/daleegg.js)
  cig: ['handR', [0, -0.1, 0.02], [0, 0, 0]],
  coffee: ['handL', [0, -0.09, 0.03], [0, 0, 0]],
  sign: ['handR', [0, -0.04, 0], [Math.PI, 0, 0]],
  // held during actions (src/anim.js)
  cash: ['handR', [0, -0.1, 0.03], [0, 0, 0]],
  moneybag: ['handL', [0, -0.1, 0], [0, 0, 0]],
  cue: ['handR', [0, -0.09, 0.01], [0, Math.PI, 0]],
  dart: ['handR', [0, -0.11, 0.02], [0, 0, 0]],
  cards: ['handL', [0, -0.1, 0.03], [0, 0, 0]],
  hotdog: ['handR', [0, -0.1, 0.05], [0, 0, Math.PI / 2]],
  beer: ['handR', [0, -0.09, 0.04], [0, 0, 0]],
  pad: ['handR', [-0.07, -0.07, 0.05], [0.2, 0, 0]], // a game controller held in both hands
  duffelBack: ['chest', [0, 0.2, -0.27], [0, Math.PI / 2, 0]], // story M5: the same duffel strapped across his back
  bills: ['handR', [0, -0.06, 0.02], [0, 0, 0]], // story M3: a banded stack of hundreds, pinched by one end
  billsL: ['handL', [0, -0.06, 0.02], [0, 0, 0]],
  duffel: ['handL', [0.02, -0.06, 0], [0, 0, 0]], // story M1: Flynn's Midwestern Iron gym duffel
};
// What they look like: assets/models/held.glb (assets/src/held.py), h_<name>; packs and bags come in three colours, picked
// by the person's look so every screen agrees. (The old plain shapes in people.glb stand in if it didn't load.)
const HELD_AS = { billsL: 'bills', duffelBack: 'duffel' }, COLOURED = new Set(['backpack', 'bag']);
function heldMesh(name, ch) {
  const n = HELD_AS[name] || name, L = ch.look, geo = geometryOf('held', 'h_' + n + (COLOURED.has(n) ? (L[6] + L[7] + L[5]) % 3 : ''));
  if (!geo) return propMesh(n, ch.mat);
  const m = new THREE.Mesh(geo, gunMat()); m.castShadow = true; return m;
}
// other modules' own props (holidays.js: Halloween costumes): registerProp(name, [bone, pos, rot], make)
const PROP_MAKERS = {};
export function registerProp(name, at, make) { PROP_AT[name] = at; PROP_MAKERS[name] = make; }
registerProp('itemAt', ['handL', [0, -0.09, 0.03], [0, 0, 0]], () => new THREE.Object3D()); // where something to eat or drink is held (people/item.js)
export function setProp(ch, name, on = true) {
  if (!ch.bones) return null;
  let o = ch.props[name];
  if (on && !o) {
    const at = PROP_AT[name]; if (!at) return null;
    o = PROP_MAKERS[name] ? PROP_MAKERS[name]() : heldMesh(name, ch); if (!o) return null;
    canonicalChild(ch.bones[at[0]], at[0], o, at[1], at[2]);
    ch.props[name] = o;
  }
  if (o) o.visible = on;
  return o;
}

// (the skeleton too: three.js gives each drawn skeleton its own bone texture, which stayed on the GPU for every person who
// ever walked past)
export function disposeCharacter(c) { c.mat?.dispose(); c.mesh?.skeleton?.dispose(); c.free?.(); c.free = null; }

export function placeCharacter(c, x, y, z, h) {
  if (c.rag) { if (c.itemM) { c.itemM.visible = false; c.item = null; } return; }
  c.g.position.set(x, y, z);
  c.g.rotation.set(0, h, 0);
}
export function animateCharacter(c, dt, st) {
  if (c.rag) return;
  if (c.item || c.itemM) st = itemState(c, st, dt);
  // st.wmodel names the model; older callers just say weapon: 'gun' | 'bat'
  holdWeapon(c, st.over && !st.melee && gunAway(st.over) ? null /* the hands are at something else (people/gest.js) */ : st.wmodel !== undefined ? st.wmodel : st.weapon === 'gun' ? 'pistol' : st.weapon === 'bat' ? 'bat' : null);
  c.animSpeed = st.speed || 0;
  setExpression(c, !!(st.cower || st.handsUp || st.beg || st.scared || st.flee || st.reel || st.holdFace || st.daze || st.panic));
  animate(c, dt, st); faceLife(c, dt, st);
  if (st.ik || st.act || st.over || st.holdFace || st.melee) handIK(c, st); // hands onto what they touch (people/ik.js)
  if (c.item || c.itemM) itemPose(c, st, dt, ikReach, setProp);
  supportHand(c, dt, !!(c.held && !LONG.has(c.heldName) && st.aim && st.weapon === 'gun' && !(st.reload > 0) && !st.drive && !st.sit && !st.swim && !st.act && !st.over && !st.coverPose && !st.melee && !st.dead));
  if (!c.held || !LONG.has(c.heldName)) { c.gunAt = null; return; }
  c.g.updateMatrixWorld(true);
  const rpg = c.heldName === 'rpg';
  const busy = st.dead || st.sit || st.swim || st.melee || st.punch || st.swing > 0 || st.handsUp || st.act || st.phone || st.text || st.film;
  if (c.gunAt && c.gunAt.name !== c.heldName) c.gunAt = null; // (another long gun now)
  // 2026-12-19 gun overhaul: a long gun is held in both hands all the time, not only aimed: carried at a low ready across
  // the body (higher and further across at a run), and reloaded in front of the chest with the left hand going to the mag
  const free = !st.coverPose && !st.cover && !st.climb && !st.vault && !st.getUp && !st.lie && !st.cower && !st.skate && !st.drive && !st.flee;
  const mode = busy ? null : rpg ? (st.aim || !st.coverPose ? 'aim' : null) : st.aim && !(st.reload > 0) ? 'aim' : st.reload > 0 && !st.coverPose ? 'reload' : free ? 'carry' : null;
  if (mode) { if (c.gunAt) c.gunAt.out = 0; holdLong(c, dt, st, rpg, mode); return; }
  if (c.gunAt) { // just let go of the two-handed hold: ease out of it over a fifth of a second (it used to jump)
    c.gunAt.out = (c.gunAt.out || 0) + dt * 5;
    c.held.position.copy(c.held.userData.p0); c.held.scale.set(1, 1, 1);
    if (c.gunAt.out >= 1 || st.dead) c.gunAt = null;
  }
  // long guns point where the person faces (and aims), not along the forearm
  const tilt = st.aim ? -(st.pitch || 0) * DEG : 0.55;
  LQ.copy(c.g.quaternion).multiply(LE.setFromEuler(LEU.set(tilt, 0, 0)));
  c.held.parent.getWorldQuaternion(LQ2);
  c.held.quaternion.copy(LQ2.invert().multiply(LQ));
  if (c.gunAt) releaseLong(c, c.gunAt);
}
// A pistol (or any short gun) aimed in both hands: the left hand closes round the right on the grip. The posed arm
// alone left it open-palmed 10-15 cm behind the gun. Eased in and out with the aim.
function supportHand(c, dt, on) {
  c.supW = (c.supW || 0) + ((on ? 1 : 0) - (c.supW || 0)) * Math.min(1, dt * 12);
  if (c.supW < 0.02 || !c.held) return;
  c.g.updateMatrixWorld(true);
  const B = c.bones, sc = B.upper_armR.getWorldScale(hv[7]).x, gq = c.held.getWorldQuaternion(hq[0]); // (the gun: +Z the barrel, +Y up)
  const T = B.handR.getWorldPosition(hv[0]).add(hv[1].set(SUPPORT[0], SUPPORT[1], SUPPORT[2]).multiplyScalar(sc).applyQuaternion(gq));
  reach(c, 'L', T, hq[1].copy(gq).multiply(QX90i), c.supW);
}
const SUPPORT = [0.055, -0.035, -0.015]; // the left wrist from the right one, in the gun's frame
// the arms and the gun from where the two-handed hold had them (holdLong saved them) toward the pose and the carry
const ARM_BONES = ['upper_armL', 'forearmL', 'handL', 'upper_armR', 'forearmR', 'handR'];
function releaseLong(c, A) {
  const k = Math.min(1, A.out), w = 1 - k * k * (3 - 2 * k), m = c.held;
  for (const n of ARM_BONES) if (A.arm[n]) c.bones[n].quaternion.slerp(A.arm[n], w);
  c.g.updateMatrixWorld(true);
  const P = m.getWorldPosition(hv[0]), Q = m.getWorldQuaternion(hq[1]), sc = m.getWorldScale(hv[3]).x;
  P.lerp(hv[1].copy(A.p).applyMatrix4(c.g.matrixWorld), w);
  Q.slerp(c.g.getWorldQuaternion(hq[2]).multiply(A.q), w);
  m.parent.updateMatrixWorld(true);
  hm.copy(m.parent.matrixWorld).invert().multiply(hm2.compose(P, Q, hv[6].setScalar(sc)));
  hm.decompose(m.position, m.quaternion, m.scale);
  m.updateMatrixWorld(true);
}
const LONG = new Set(['smg', 'shotgun', 'rifle', 'sniper', 'rpg', 'autoshotgun', 'carbine', 'marksman', 'lmg', 'minigun', 'flamer', 'launcher']), DEG = Math.PI / 180;
const LQ = new THREE.Quaternion(), LQ2 = new THREE.Quaternion(), LE = new THREE.Quaternion(), LEU = new THREE.Euler();

// Long guns held properly: the gun is placed against the body (aiming: the stock in the right shoulder with the sights
// by the eye, or the RPG's tube resting on top of the shoulder; the RPG carried: low at the right hip, pointing ahead
// and down), then both arms reach for it (two-bone IK): right hand on the pistol grip, left hand on the fore-end.
// Model space (glTF): +Z = barrel forward, +Y = up, the pistol grip at the origin.
//   rest: the point of the gun that sits on the shoulder (it pivots there to aim up and down); at: where that point goes,
//   from the shoulder joint, in the body's frame (x = toward the head); fore: where the left hand holds.
const HOLD = {
  rpg: { rest: [0, 0.13, -0.17], at: [0.01, 0.13, 0], fore: [0, 0, 0.3] },
  rifle: { rest: [0, 0.07, -0.34], at: [0.08, 0.1, 0], fore: [0, 0.03, 0.33] },
  smg: { rest: [0, 0.08, -0.25], at: [0.08, 0.09, 0], fore: [0, 0, 0.19] },
  shotgun: { rest: [0, 0.04, -0.36], at: [0.08, 0.11, 0], fore: [0, 0.03, 0.32] },
  sniper: { rest: [0, 0.03, -0.44], at: [0.08, 0.12, 0], fore: [0, 0.01, 0.28] },
  // 0.9.00
  autoshotgun: { rest: [0, 0.05, -0.33], at: [0.08, 0.11, 0], fore: [0, 0.03, 0.3] },
  carbine: { rest: [0, 0.07, -0.28], at: [0.08, 0.1, 0], fore: [0, 0.03, 0.3] },
  marksman: { rest: [0, 0.05, -0.31], at: [0.08, 0.12, 0], fore: [0, 0.02, 0.33] },
  lmg: { rest: [0, 0.07, -0.33], at: [0.08, 0.1, 0], fore: [0, 0.0, 0.36] },
  launcher: { rest: [0, 0.07, -0.21], at: [0.08, 0.11, 0], fore: [0, 0.0, 0.3] },
  // no stock: held low at the hip, the left hand up on the carry handle / under the wand
  minigun: { rest: [0, 0.05, -0.05], at: [0.1, -0.34, 0.2], fore: [0, 0.03, 0.3] },
  flamer: { rest: [0, 0.02, -0.03], at: [0.1, -0.3, 0.18], fore: [0, -0.07, 0.38] },
};
const GRIP = new THREE.Vector3(0, -0.085, 0.015); // where a held grip sits in the hand's canonical frame (holdWeapon)
const QX90 = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), QX90i = QX90.clone().invert();
const hv = Array.from({ length: 8 }, () => new THREE.Vector3()), hq = Array.from({ length: 4 }, () => new THREE.Quaternion()), hm = new THREE.Matrix4(), hm2 = new THREE.Matrix4();
const ss = (t) => t * t * (3 - 2 * t);
function holdLong(c, dt, st, rpg, mode = 'aim') {
  const H = HOLD[c.heldName], B = c.bones, m = c.held, aim = st.aim && !(st.reload > 0);
  const hip = c.heldName === 'minigun' || c.heldName === 'flamer'; // (held low at the hip anyway)
  const sc = B.upper_armR.getWorldScale(hv[7]).x;
  const gq = c.g.getWorldQuaternion(hq[0]);
  // where the gun wants to be (world): position of its grip `P`, orientation `Q`
  const Q = hq[1], P = hv[0];
  if (aim) {
    const kick = (st.recoil || 0);
    Q.copy(gq).multiply(LE.setFromEuler(LEU.set(-((st.pitch || 0) + kick * (rpg ? 5 : 3)) * DEG, 0, 0)));
    B.upper_armR.getWorldPosition(P); // the shoulder joint
    P.add(hv[1].set(H.at[0], H.at[1], H.at[2] - kick * 0.05).multiplyScalar(sc).applyQuaternion(gq));
    P.sub(hv[1].set(...H.rest).multiplyScalar(sc).applyQuaternion(Q));
  } else if (rpg) { // the RPG carried low at the right hip, the muzzle ahead and down, a little across the body
    const up = st.reload > 0 ? Math.sin(Math.min(1, st.reload) * Math.PI) : 0; // reloading: tipped up to load the front
    Q.copy(gq).multiply(LE.setFromEuler(LEU.set((0.28 - up * 0.7), 0.18, 0)));
    B.thighR.getWorldPosition(P);
    P.add(hv[1].set(-0.14, 0.02 + up * 0.15, 0.2).multiplyScalar(sc).applyQuaternion(gq));
  } else if (mode === 'reload') { // in front of the chest, canted over so the mag well faces the left hand, muzzle a touch up
    const r = Math.min(1, st.reload || 0), bob = Math.sin(r * Math.PI * 2) * 0.012;
    Q.copy(gq).multiply(LE.setFromEuler(LEU.set(-0.18, 0.42, hip ? 0.1 : 0.55)));
    B.upper_armR.getWorldPosition(P);
    P.add(hv[1].set(0.1, (hip ? -0.3 : -0.16) + bob, hip ? 0.22 : 0.26).multiplyScalar(sc).applyQuaternion(gq));
  } else { // carried: a low ready across the body, the muzzle down and to the left; at a run it comes up and across
    const run = Math.min(1, Math.max(0, ((st.speed || 0) - 4.8) / 2.5)), t = (c.time || 0), sway = (st.speed || 0) > 0.5 ? Math.sin(t * 8) * 0.012 : Math.sin(t * 1.6) * 0.004;
    Q.copy(gq).multiply(LE.setFromEuler(LEU.set(hip ? 0.18 : 0.62 - run * 0.25, hip ? 0.12 : 0.5 + run * 0.35, hip ? 0 : 0.18 + run * 0.1)));
    B.upper_armR.getWorldPosition(P);
    P.add(hv[1].set(hip ? 0.04 : 0.09 + run * 0.06, (hip ? -0.36 : -0.27 + run * 0.1) + sway, hip ? 0.2 : 0.16).multiplyScalar(sc).applyQuaternion(gq));
  }
  // ease between holds (kept in the person's own space, so walking doesn't drag it)
  hm.copy(c.g.matrixWorld).invert();
  const lp = hv[2].copy(P).applyMatrix4(hm), lq = hq[2].copy(gq).invert().multiply(Q);
  if (!c.gunAt) { // start from where the posed hand has it
    m.position.copy(m.userData.p0); m.quaternion.copy(m.userData.q0); m.scale.set(1, 1, 1);
    m.updateMatrixWorld(true);
    // (the grip put where the right wrist is now, so the first frame of the reach doesn't jump the hand: the carried gun
    // is turned to point ahead, so its own grip sat a hand's length off the posed wrist and the arm snapped 30-40 cm)
    const q0 = m.getWorldQuaternion(new THREE.Quaternion()), p0 = B.handR.getWorldPosition(new THREE.Vector3()).add(hv[1].copy(GRIP).multiplyScalar(sc).applyQuaternion(hq[3].copy(q0).multiply(QX90i)));
    c.gunAt = { name: c.heldName, p: p0.applyMatrix4(hm), q: hq[3].copy(gq).invert().multiply(q0).clone(), k: 0, arm: {} };
  }
  const A = c.gunAt, k = 1 - Math.exp(-dt * (aim && A.k >= 1 ? 22 : 12)); // (raised a little slower than it then tracks the aim: it snapped up in two frames)
  A.p.lerp(lp, k); A.q.slerp(lq, k); A.k = Math.min(1, A.k + dt * 5);
  P.copy(A.p).applyMatrix4(c.g.matrixWorld); Q.copy(gq).multiply(A.q);
  // right hand on the grip
  const F = hq[2].copy(Q).multiply(QX90i); // the hand's canonical frame that holds the gun like that
  reach(c, 'R', hv[3].copy(GRIP).multiplyScalar(sc).applyQuaternion(F).negate().add(P), F, 1);
  // left hand on the fore-end (reloading: down to the belt for a rocket, then up to push it in the front)
  const fore = hv[4].set(...H.fore).multiplyScalar(sc).applyQuaternion(Q).add(P);
  if (mode === 'reload' && !rpg) { // the left hand: to the mag, out and down to the belt, a fresh one up and in, then the charging handle
    const r = Math.min(1, st.reload || 0), home = hv[7].copy(fore), belt = B.thighL.getWorldPosition(hv[5]).add(hv[1].set(0.06, 0.18, 0.1).multiplyScalar(sc).applyQuaternion(gq));
    const mp = m.userData.mag, rl = m.userData.rail;
    const mag = hv[6].set(mp ? mp.x : -0.03, mp ? mp.y * 0.6 : 0.02, mp ? mp.z : 0.05).multiplyScalar(sc).applyQuaternion(Q).add(P);
    if (c.heldName === 'shotgun' || c.heldName === 'autoshotgun' && !mp) { // shells into the port, three trips, then work the pump
      const port = hv[6].set(0, 0.035, 0.08).multiplyScalar(sc).applyQuaternion(Q).add(P), k = r < 0.8 ? (r / 0.8) * 3 % 1 : 0;
      if (r < 0.8) { fore.copy(belt).lerp(port, k < 0.5 ? ss(k * 2) : ss(2 - k * 2)); } else { const pk = (r - 0.8) / 0.2; fore.copy(home).add(hv[1].set(0, 0, -0.09 * Math.sin(pk * Math.PI)).multiplyScalar(sc).applyQuaternion(Q)); }
    } else {
      const ch = hv[3].set(-0.03, rl ? rl.y + 0.01 : 0.12, rl ? rl.z - 0.12 : -0.05).multiplyScalar(sc).applyQuaternion(Q).add(P);
      const seg = [[0, home], [0.14, mag], [0.32, belt], [0.46, belt], [0.62, mag], [0.68, mag], [0.82, ch], [1, home]];
      for (let i = 1; i < seg.length; i++) if (r <= seg[i][0]) { const a = seg[i - 1], b = seg[i], k = (r - a[0]) / Math.max(1e-3, b[0] - a[0]); fore.copy(a[1]).lerp(b[1], ss(Math.min(1, k))); break; }
    }
  }
  if (rpg && st.reload > 0) {
    const r = st.reload, home = hv[7].copy(fore), belt = B.thighL.getWorldPosition(hv[5]).add(hv[1].set(0.05, 0.12, 0.08).multiplyScalar(sc).applyQuaternion(gq));
    const front = hv[6].set(0, 0.13, 0.62).multiplyScalar(sc).applyQuaternion(Q).add(P);
    const s = (t) => t * t * (3 - 2 * t);
    if (r < 0.3) fore.lerp(belt, s(r / 0.3)); else if (r < 0.6) fore.copy(belt).lerp(front, s((r - 0.3) / 0.3)); else if (r < 0.8) fore.copy(front); else fore.copy(front).lerp(home, s((r - 0.8) / 0.2));
  }
  reach(c, 'L', fore.sub(hv[5].copy(GRIP).multiplyScalar(sc).applyQuaternion(F)), F, A.k);
  // the gun exactly where it should be, whatever the right hand managed
  m.parent.updateMatrixWorld(true);
  hm.copy(m.parent.matrixWorld).invert().multiply(hm2.compose(P, Q, hv[6].setScalar(sc)));
  hm.decompose(m.position, m.quaternion, m.scale);
  m.updateMatrixWorld(true);
  for (const n of ARM_BONES) (A.arm[n] ||= new THREE.Quaternion()).copy(B[n].quaternion); // (for releaseLong)
}
// two-bone IK: put this arm's wrist at `T` (world) with the hand turned to canonical frame `F`; `w` blends it in
const iv = Array.from({ length: 9 }, () => new THREE.Vector3()), iq = Array.from({ length: 3 }, () => new THREE.Quaternion());
function turnBone(b, from, to) {
  if (from.lengthSq() < 1e-8 || to.lengthSq() < 1e-8) return;
  iq[0].setFromUnitVectors(from.normalize(), to.normalize());
  b.getWorldQuaternion(iq[1]); iq[1].premultiply(iq[0]);
  b.parent.getWorldQuaternion(iq[2]);
  b.quaternion.copy(iq[2].invert().multiply(iq[1]));
  b.updateMatrixWorld(true);
}
function reach(c, side, T, F, w) {
  const B = c.bones, ua = B['upper_arm' + side], fa = B['forearm' + side], hd = B['hand' + side];
  if (w < 1) T = iv[7].copy(hd.getWorldPosition(iv[8])).lerp(T, w);
  const S = ua.getWorldPosition(iv[0]), E = fa.getWorldPosition(iv[1]), Wr = hd.getWorldPosition(iv[2]);
  const a = S.distanceTo(E), b = E.distanceTo(Wr), d = iv[3].subVectors(T, S), dl = d.length();
  if (dl < 1e-4) return;
  const cl = Math.max(Math.abs(a - b) + 1e-3, Math.min(a + b - 1e-3, dl));
  d.multiplyScalar(1 / dl);
  const cosA = (a * a + cl * cl - b * b) / (2 * a * cl), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  // the elbow drops down and out to the side
  const g = c.g.getWorldQuaternion(iq[0]);
  const pole = iv[4].set(side === 'R' ? -0.5 : 0.5, -1, -0.2).applyQuaternion(g);
  pole.addScaledVector(d, -pole.dot(d)).normalize();
  const E2 = pole.multiplyScalar(a * sinA).addScaledVector(d, a * cosA).add(S);
  turnBone(ua, iv[5].subVectors(E, S), iv[6].subVectors(E2, S));
  fa.getWorldPosition(E); hd.getWorldPosition(Wr);
  turnBone(fa, iv[5].subVectors(Wr, E), iv[6].subVectors(T, E));
  // the hand turned to hold it
  const want = iq[1].copy(F).multiply(POSE.REST['hand' + side].C);
  if (w < 1) want.slerp(hd.getWorldQuaternion(iq[2]), 1 - w);
  hd.parent.getWorldQuaternion(iq[2]);
  hd.quaternion.copy(iq[2].invert().multiply(want));
  hd.updateMatrixWorld(true);
}
export { snapPose };

export function nameTag(text, color = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.font = '38px "Pricedown Bl", Impact, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  const w = x.measureText(text).width; if (w > 244) x.font = `${Math.floor((38 * 244) / w)}px "Pricedown Bl", Impact, sans-serif`; // (a long name and a price: shrink to fit)
  x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,.75)';
  x.strokeText(text, 128, 32);
  x.fillStyle = color; x.fillText(text, 128, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  // (dimmed: a pure white tag went over the bloom threshold and blazed, worst at night; Dain 2026-12-14)
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, color: 0xc8c8c8, opacity: 0.9 }));
  s.scale.set(2, 0.5, 1);
  s.position.y = 2.33;
  s.renderOrder = 10;
  return s;
}
export function disposeTag(s) { if (s) { s.material.map?.dispose(); s.material.dispose(); } }
