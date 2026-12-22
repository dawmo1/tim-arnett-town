// What someone has in their left hand to eat or drink: a glass, a cup, a bag of chips. ch.item = { kind, level (1 full, 0
// gone), p (0..1 through a sip or a bite, 0 none), auto? (a townsperson's: sips by themselves) }; character.js calls
// itemPose after every pose, so you, other players and townspeople all go through here. src/drinks.js runs your own.
// At a table or a machine (people/play.js) the glass stands on the ledge between sips.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isPlay, playInfo, glassSpot, sipHand } from './play.js';

const L = (pts, seg = 14) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const cyl = (r0, r1, h, y, seg = 14) => new THREE.CylinderGeometry(r1, r0, h, seg).translate(0, y + h / 2, 0);
const box = (x, y, z, w, h, d) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const col = (g, c) => { const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g = g.index ? g.toNonIndexed() : g; const m = g.attributes.position.count, b = new Float32Array(m * 3); for (let i = 0; i < m; i++) k.toArray(b, i * 3); g.setAttribute('color', new THREE.BufferAttribute(b, 3)); g.deleteAttribute('uv'); return g; };
const join = (...l) => (l.length ? mergeGeometries(l.map(([g, c]) => col(g, c))) : null);
// { grip: height of the hand on it, glass, solid, liq: [radius below, above, from y, height, colour], eat?, bag? }
const tumbler = (r, h, liq, c, extra = []) => ({ grip: h * 0.5, glass: () => L([[0, 0.004], [r * 0.92, 0], [r, h], [r - 0.003, h], [r * 0.9, 0.012], [0, 0.012]]), liq: [r * 0.88, r * 0.94, 0.012, liq, c], solid: extra.length ? () => join(...extra.map(([g, k]) => [g(), k])) : null });
const ice = (y) => [() => box(0.006, y, 0.008, 0.02, 0.02, 0.02).rotateY(0.5), 0xe8f4f8];
const straw = (h, c) => [() => cyl(0.0035, 0.0035, h, 0.02, 6).rotateZ(-0.16).rotateX(-0.1), c];
const cup = (r0, r1, h, c, band, lid) => ({ grip: h * 0.5, liq: null, solid: () => join([cyl(r0, r1, h, 0, 16), c], [cyl(r0 + (r1 - r0) * 0.3 + 0.0015, r0 + (r1 - r0) * 0.72 + 0.0015, h * 0.42, h * 0.3, 16), band], ...(lid ? [[cyl(r1 + 0.003, r1 - 0.002, 0.012, h, 16), lid]] : [])) });
const pack = (w, h, d, c, c2) => ({ grip: h * 0.45, eat: 1, bag: 1, solid: () => { const g = new THREE.SphereGeometry(1, 10, 8); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), s = Math.sqrt(Math.max(0.02, 1 - Math.abs(y) ** 5)); p.setXYZ(i, Math.sign(p.getX(i)) * Math.min(1, Math.abs(p.getX(i)) * 1.5) * w / 2 * s, h / 2 + y * h / 2, p.getZ(i) * d / 2 * (1 - 0.6 * y * y)); } g.computeVertexNormals(); return join([g, c], [box(0, h * 0.52, d * 0.4, w * 0.6, h * 0.3, d * 0.2), c2], [box(0, h * 0.985, 0, w * 0.86, 0.012, 0.004), c2]); } });
const KIND = {
  beer: tumbler(0.041, 0.148, 0.118, 0xd98a14, [[() => cyl(0.037, 0.0385, 0.018, 0.126), 0xfff6e2]]),
  bottle: { grip: 0.09, solid: () => join([L([[0, 0], [0.03, 0.002], [0.031, 0.13], [0.013, 0.178], [0.012, 0.226], [0, 0.226]]), 0x5a2c0c], [cyl(0.0316, 0.0316, 0.05, 0.05, 14), 0xe9dfc2]) },
  whiskey: tumbler(0.041, 0.086, 0.034, 0xb5651d, [ice(0.036)]),
  shot: tumbler(0.024, 0.058, 0.044, 0xe0c060),
  cocktail: { grip: 0.075, glass: () => L([[0, 0.002], [0.036, 0], [0.036, 0.004], [0.005, 0.008], [0.004, 0.05], [0.03, 0.075], [0.04, 0.11], [0.034, 0.17], [0.032, 0.17], [0.037, 0.11], [0.02, 0.076], [0, 0.07]]), liq: [0.026, 0.034, 0.078, 0.07, 0x1f8fe0], solid: () => join([straw(0.17, 0)[0]().translate(0.01, 0.06, 0), 0xf2f2f2], [new THREE.ConeGeometry(0.036, 0.018, 8).rotateZ(-0.35).translate(-0.028, 0.196, 0), 0xf05a8c], [cyl(0.0014, 0.0014, 0.07, 0.13, 5).translate(-0.024, 0, 0), 0xc9a36b]) },
  mud: tumbler(0.04, 0.12, 0.096, 0x4a2a16, [[() => cyl(0.036, 0.02, 0.018, 0.108), 0xf3e8d8], straw(0.17, 0x2a2a2a)]),
  wine: { grip: 0.07, glass: () => L([[0, 0.002], [0.034, 0], [0.034, 0.003], [0.004, 0.008], [0.004, 0.09], [0.03, 0.115], [0.04, 0.15], [0.033, 0.2], [0.031, 0.2], [0.037, 0.15], [0.02, 0.112], [0, 0.1]]), liq: [0.022, 0.036, 0.106, 0.045, 0x6a0f22] },
  coffee: cup(0.029, 0.041, 0.112, 0xf3efe6, 0x8a5a34, 0x2b2320),
  soda: { ...cup(0.036, 0.05, 0.16, 0xd8232a, 0xf6f6f6, 0xe8eef2), solid: () => join([cyl(0.036, 0.05, 0.16, 0, 16), 0xd8232a], [cyl(0.0415, 0.0465, 0.05, 0.06, 16), 0xf6f6f6], [cyl(0.053, 0.05, 0.01, 0.16, 16), 0xe8eef2], [cyl(0.004, 0.004, 0.09, 0.16, 6), 0xf04040]) },
  water: { grip: 0.09, glass: () => L([[0, 0], [0.031, 0.002], [0.032, 0.14], [0.013, 0.18], [0.013, 0.2], [0, 0.2]]), liq: [0.028, 0.029, 0.004, 0.13, 0xbfe3f2], solid: () => join([cyl(0.0325, 0.0325, 0.045, 0.07), 0x2f7fc4], [cyl(0.0145, 0.0145, 0.014, 0.198), 0xf4f4f4]) },
  juice: tumbler(0.038, 0.14, 0.11, 0xe8c25a, [ice(0.115), straw(0.2, 0xf04040)]),
  bag: pack(0.13, 0.17, 0.05, 0xd9a520, 0x7a3b12), chips: pack(0.17, 0.22, 0.075, 0x1f5fb0, 0xf7e27a),
  hotdog: { grip: 0.02, eat: 1, solid: () => join([new THREE.CapsuleGeometry(0.025, 0.1, 4, 10).rotateX(Math.PI / 2).scale(1.25, 0.8, 1).translate(0, 0.012, 0), 0xd89a52], [new THREE.CapsuleGeometry(0.014, 0.135, 4, 10).rotateX(Math.PI / 2).translate(0, 0.034, 0), 0xa8401f], [new THREE.CapsuleGeometry(0.004, 0.11, 2, 6).rotateX(Math.PI / 2).translate(0, 0.049, 0), 0xf2c21a]) },
  donut: { grip: 0, eat: 1, solid: () => join([new THREE.TorusGeometry(0.032, 0.018, 8, 18).translate(0, 0.03, 0), 0xc98a45], [new THREE.TorusGeometry(0.032, 0.0165, 6, 18).scale(1.02, 1.02, 0.8).translate(0, 0.03, 0.0055), 0xf07aa8]) },
  jerky: { grip: 0.03, eat: 1, solid: () => join([box(0, 0.07, 0, 0.03, 0.13, 0.008).rotateY(0.3), 0x5c2414], [box(0.01, 0.055, 0.004, 0.018, 0.09, 0.008).rotateZ(0.12), 0x74301a]) },
  candy: { grip: 0.04, eat: 1, solid: () => join([box(0, 0.045, 0, 0.036, 0.09, 0.016), 0x7a1f8c], [box(0, 0.11, 0, 0.03, 0.05, 0.012), 0x4a2812], [box(0, 0.09, 0, 0.04, 0.008, 0.018), 0xd8dce0]) },
  margarita: { grip: 0.07, glass: () => L([[0, 0.002], [0.036, 0], [0.036, 0.004], [0.005, 0.008], [0.004, 0.07], [0.024, 0.09], [0.028, 0.115], [0.056, 0.135], [0.057, 0.155], [0.054, 0.155], [0.052, 0.137], [0.022, 0.116], [0, 0.09]]), liq: [0.05, 0.054, 0.134, 0.016, 0xc6dd7a], solid: () => join([new THREE.TorusGeometry(0.056, 0.003, 5, 20).rotateX(Math.PI / 2).translate(0, 0.155, 0), 0xffffff], [cyl(0.02, 0.02, 0.005, 0, 12).rotateX(Math.PI / 2).translate(0.045, 0.165, 0), 0x6fae3a]) },
  bloody: tumbler(0.039, 0.145, 0.115, 0xb3201a, [[() => box(0.02, 0.15, 0, 0.014, 0.13, 0.014), 0x7fae4a], ice(0.12)]),
  can: { grip: 0.06, solid: () => join([cyl(0.031, 0.031, 0.11, 0.006, 16), 0x1f2328], [cyl(0.0315, 0.0315, 0.04, 0.045, 16), 0x7be03a], [cyl(0.031, 0.026, 0.01, 0.116, 16), 0xc8ccd0]) },
};
export const KINDS = Object.keys(KIND); // (only ever append: the network sends the number)
export const isFood = (k) => !!KIND[k]?.eat;
let MS = null, MG = null;
const mats = () => { MS ||= Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), { name: 'item' }); MG ||= Object.assign(new THREE.MeshStandardMaterial({ color: 0xe6f2f4, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }), { name: 'item:glass' }); return [MS, MG]; };
const GEO = {};
export function itemMesh(kind) {
  const K = KIND[kind], [ms, mg] = mats(), g = new THREE.Group(), in_ = new THREE.Group(); g.add(in_); in_.position.y = -K.grip;
  const c = (GEO[kind] ||= { s: K.solid?.() || null, g: K.glass?.() || null, l: K.liq ? col(cyl(K.liq[0], K.liq[1], 1, 0), K.liq[4]) : null });
  if (c.s) in_.add(new THREE.Mesh(c.s, ms)); if (c.l) { const m = new THREE.Mesh(c.l, ms); m.position.y = K.liq[2]; m.scale.y = K.liq[3]; in_.add(m); g.userData.liq = m; } if (c.g) in_.add(new THREE.Mesh(c.g, mg));
  g.userData.in = in_; return g;
}
export const warmMats = () => mats();
const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)), bell = (p) => sm(p / 0.32) * sm((1 - p) / 0.3);
const v = new THREE.Vector3(), w = new THREE.Vector3(), gq = new THREE.Quaternion();
// before the pose (character.js): the arm is up with it
export function itemState(ch, st, dt) {
  const I = ch.item; if (!I) { ch.sipK = undefined; return st; }
  if (I.auto) { I.t = (I.t ?? Math.random() * 9) + dt; if (I.t > I.auto) { I.t = 0; I.auto = 5 + Math.random() * 9; I.level = I.level < 0.2 ? 1 : I.level - 0.14; } I.p = I.t < 2.2 ? I.t / 2.2 : 0; }
  I.off = !!(st.aim || st.phone || st.text || st.film || st.melee || st.swim || st.dead || st.drive || st.handsUp || st.cower || st.climb || st.vault || st.getUp || st.flee || st.over || (st.act && !isPlay(st.act.n)));
  ch.sipK = I.off ? undefined : KIND[I.kind]?.bag ? 0 : bell(I.p || 0);
  return I.off || st.act ? st : { ...st, drink: true };
}
export function itemPose(ch, st, dt, reach, setProp) {
  const I = ch.item, K = I && KIND[I.kind];
  if (ch.itemM && (!K || ch.itemM.userData.kind !== I.kind)) { ch.itemM.removeFromParent(); ch.itemM = null; }
  if (!K) return;
  if (!ch.itemM) { ch.itemM = itemMesh(I.kind); ch.itemM.userData.kind = I.kind; ch.g.add(ch.itemM); ch.itemAt = setProp(ch, 'itemAt', true); }
  const M = ch.itemM, U = M.userData; M.visible = !I.off && !!ch.itemAt; if (!M.visible) return;
  ch.g.updateMatrixWorld(true); ch.g.getWorldQuaternion(gq);
  const at = st.act && isPlay(st.act.n) ? playInfo(st.act.n) : null, p = I.p || 0;
  let k = bell(p), hand = 1;
  if (at) { const s = glassSpot(at.base), q = at.g === 'sip' ? st.act.k : 0; hand = !s ? 1 : q > 0.22 && q < 0.84 ? 1 : 0; k = q ? sm((q - 0.3) / 0.16) * sm((0.84 - q) / 0.12) : 0; if (!hand) { M.position.set(s[2], s[1] + K.grip, s[0]); M.quaternion.identity(); } }
  else if (K.bag) { // out of the bag and into the mouth with the other hand
    if (p > 0 && ch.bones.head) { ch.itemAt.getWorldPosition(w); ch.bones.head.getWorldPosition(v); v.add(M.position.clone().set(-0.05, -0.07, 0.17).applyQuaternion(gq)); w.y += 0.13; w.lerp(v, sm((p - 0.3) / 0.25) * sm((1 - p) / 0.2)); reach(ch, 'R', w.x, w.y, w.z, sm(p / 0.2) * sm((1 - p) / 0.15)); }
    k = 0;
  } else if (k > 0.02) sipHand(ch, reach, k * 0.96);
  if (hand) { ch.itemAt.getWorldPosition(v); ch.g.worldToLocal(v); M.position.copy(v); M.rotation.set(K.eat ? -0.25 * k : -(0.5 + 0.75 * (1 - I.level)) * k, 0, 0); }
  if (U.liq) { const h = Math.max(0.001, I.level); U.liq.scale.y = K.liq[3] * h; U.liq.visible = I.level > 0.03; }
  if (K.eat && !K.bag) { const s = 0.35 + 0.65 * I.level; U.in.scale.set(1, I.kind === 'hotdog' ? 1 : s, I.kind === 'hotdog' ? s : 1); }
}
