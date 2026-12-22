// Semi trailers (Phase 10, ACT-26, 2026-12-21): a 40 ft box trailer that follows the Semi truck's fifth wheel. The
// trailer isn't a vehicle of its own (no record, no seats): hooked, it's part of the truck (vehicle record lamp bit
// 1 << 28, free on everything but bikes, whose wheelie uses 28-30), and every game swings it after the cab with the
// same simple kinematics (the axle point is dragged towards the kingpin, a jackknife stops at ~77°). Dropped, it
// stands where it was let go on every screen that saw it (a game that joins later doesn't: dropped trailers are
// local, and go once nobody's within 300 m), plus deterministic ones parked at farmyards (farms.js).
// G at the wheel of a Semi drops it (stopped), or hooks a trailer whose kingpin is within 2.5 m of the fifth wheel.
import * as THREE from 'three';
import * as W from './world.js';
import { angDiff, clamp } from './util.js';

export const LEN = 12.2, WID = 2.55, HGT = 4.0;
const KING = LEN / 2 - 1.1; // the kingpin, ahead of the trailer's middle
const AXLE = -(LEN / 2 - 1.6); // the tandem's middle, behind it
const L = KING - AXLE; // kingpin to axle (the trailer's wheelbase)
const JACK = 1.35; // the most the trailer swings off the cab's line (rad)
export const HITCH_Z = -2.25, HITCH_Y = 1.22; // the Semi's fifth wheel, in the cab's own frame (assets/src/cars2.py semi_body)
const isSemi = (v) => v && v.T && v.T.name === 'Semi truck';
export const HOOK_BIT = 1 << 28;

let scene = null, M = null;
const dropped = []; // { id, x, z, h, mesh, keep }
export function initTrailers(s) { scene = s; }
function mats() {
  if (M) return M;
  const side = document.createElement('canvas'); side.width = 1024; side.height = 256;
  const g = side.getContext('2d'); g.scale(2, 2);
  g.fillStyle = '#f3f3f1'; g.fillRect(0, 0, 512, 128);
  for (let x = 0; x < 512; x += 24) { g.fillStyle = (x / 24) % 2 ? '#c81e1e' : '#f5f5f5'; g.fillRect(x, 125, 12, 3); } // reflective tape
  g.fillStyle = '#3d5a80'; g.font = 'bold 44px Arial'; g.textAlign = 'center'; g.fillText('MISSISSIPPI FREIGHT', 256, 66);
  g.fillStyle = '#6b7a8a'; g.font = '18px Arial'; g.fillText('QUAD CITIES · DAVENPORT, IA', 256, 98);
  const st = new THREE.CanvasTexture(side); st.colorSpace = THREE.SRGBColorSpace; st.anisotropy = 4;
  // everything else is one merged, vertex-coloured mesh per finish (a trailer is 7 draws: it was over 50)
  M = {
    side: new THREE.MeshStandardMaterial({ map: st, roughness: 0.42, metalness: 0.2 }),
    hard: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.25 }),
    lamp: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
  return M;
}
export function warmMats() { return Object.values(mats()); }
// a pile of coloured shapes that ends up as one geometry
class Pile {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.u = []; }
  add(geo, col, m) {
    const g = geo.clone().applyMatrix4(m), b = this.p.length / 3, c = new THREE.Color(col), P = g.attributes.position, N = g.attributes.normal;
    for (let k = 0; k < P.count; k++) { this.p.push(P.getX(k), P.getY(k), P.getZ(k)); this.n.push(N.getX(k), N.getY(k), N.getZ(k)); this.c.push(c.r, c.g, c.b); }
    const ix = g.index; for (let k = 0; k < (ix ? ix.count : P.count); k++) this.i.push(b + (ix ? ix.getX(k) : k));
    g.dispose();
  }
  at(x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)); }
  // a box with softened long edges (e: the bevel); the size is baked in so the bevel stays even
  box(col, sx, sy, sz, x, y, z, e = 0, rx = 0, rz = 0) {
    if (!e) { this.add(BOX, col, this.at(x, y, z, sx, sy, sz, rx, 0, rz)); return; }
    const a = sx / 2, b = sy / 2, d = sz / 2 - e, s = new THREE.Shape([[-a + e, -b], [a - e, -b], [a, -b + e], [a, b - e], [a - e, b], [-a + e, b], [-a, b - e], [-a, -b + e]].map((q) => new THREE.Vector2(...q)));
    const g = new THREE.ExtrudeGeometry(s, { depth: d * 2, bevelEnabled: false }); g.translate(0, 0, -d);
    this.add(g, col, this.at(x, y, z, 1, 1, 1, rx, 0, rz)); g.dispose();
  }
  rod(col, r, a, b, n = 8) { // a round bar from a to b
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), n);
    this.add(g, col, new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); g.dispose();
  }
  turn(col, prof, x, y, z, side, n = 28) { // a shape turned round the axle: prof = [out, radius]
    const g = new THREE.LatheGeometry(prof.map(([o, r]) => new THREE.Vector2(r, o)), n); // (the lathe's axis is y: laid over to +-x)
    this.add(g, col, this.at(x, y, z, 1, 1, 1, 0, 0, -side * Math.PI / 2)); g.dispose();
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    return g;
  }
}
const BOX = new THREE.BoxGeometry(1, 1, 1);
const DECK = 1.3, STEEL = 0x24272b, ALU = 0xb9bec3, WHITE = 0xeeeeec, RED = 0xc4161c, AMBER = 0xff9a1f, RUBBER = 0x161616;
let G = null; // the shared geometry
function build() {
  const B = new Pile(), K = new Pile(), W2 = WID / 2, Lh = LEN / 2, H = HGT - DECK;
  const pair = (f) => { f(1); f(-1); };
  // the box: roof with a soft edge, a nose wall with rounded corner posts, rails along the top and bottom
  B.box(WHITE, WID - 0.05, 0.05, LEN - 0.06, 0, HGT - 0.02, 0, 0.012);
  B.box(WHITE, WID - 0.16, H - 0.1, 0.05, 0, DECK + H / 2, Lh - 0.03);
  for (let k = -2; k <= 2; k++) B.box(0xdcdedd, 0.05, H - 0.3, 0.02, k * 0.42, DECK + H / 2, Lh); // the nose's stiffeners
  pair((s) => {
    B.add(new THREE.CylinderGeometry(0.09, 0.09, H - 0.04, 12), ALU, B.at(s * (W2 - 0.085), DECK + H / 2, Lh - 0.085)); // corner post
    B.box(ALU, 0.05, 0.11, LEN - 0.18, s * (W2 - 0.012), HGT - 0.05, 0, 0.012); // top rail
    B.box(ALU, 0.06, 0.17, LEN - 0.18, s * (W2 - 0.014), DECK + 0.0, 0, 0.012); // bottom rail
    // the tail frame, its hinges, the two lock rods with their cams and handles
    B.box(ALU, 0.1, H + 0.06, 0.09, s * (W2 - 0.04), DECK + H / 2 - 0.02, -Lh + 0.045, 0.012);
    B.box(WHITE, W2 - 0.1, H - 0.2, 0.05, s * (W2 / 2 - 0.045), DECK + H / 2 - 0.01, -Lh + 0.03);
    for (let k = 0; k < 4; k++) B.box(ALU, 0.12, 0.05, 0.03, s * (W2 - 0.1), DECK + 0.3 + k * (H - 0.6) / 3, -Lh - 0.006, 0.006);
    for (const x of [0.28, 0.82]) {
      B.rod(ALU, 0.016, [s * x, DECK + 0.03, -Lh - 0.03], [s * x, HGT - 0.12, -Lh - 0.03]);
      for (const y of [DECK + 0.08, DECK + 0.95, HGT - 0.75, HGT - 0.17]) B.box(STEEL, 0.075, 0.06, 0.05, s * x, y, -Lh - 0.018, 0.006);
      B.box(ALU, 0.3, 0.035, 0.02, s * (x + 0.13), DECK + 0.62 + (x > 0.5 ? 0.12 : 0), -Lh - 0.05, 0.004); // handle
    }
    for (let k = 0; k < 4; k++) B.box(k % 2 ? 0xf5f5f5 : RED, 0.28, 0.05, 0.004, s * (0.17 + k * 0.28), DECK + 0.16, -Lh - 0.0); // reflective tape
    // underneath: the two I-beams, cross members, the side skirts, mud flaps
    B.box(STEEL, 0.13, 0.03, LEN - 1, s * 0.45, DECK - 0.1, -0.3); B.box(STEEL, 0.13, 0.03, LEN - 1, s * 0.45, DECK - 0.42, -0.3); B.box(STEEL, 0.02, 0.3, LEN - 1, s * 0.45, DECK - 0.26, -0.3);
    B.box(0xdfe1e0, 0.02, 0.72, 5.2, s * (W2 - 0.1), DECK - 0.44, -0.15, 0.004); // skirt
    for (let k = 0; k < 4; k++) B.rod(STEEL, 0.018, [s * (W2 - 0.12), DECK - 0.7, -2.4 + k * 1.5], [s * 0.5, DECK - 0.12, -2.4 + k * 1.5], 6);
    B.box(RUBBER, 0.62, 0.62, 0.012, s * (W2 - 0.36), 0.62, AXLE - 1.36); B.box(STEEL, 0.64, 0.05, 0.03, s * (W2 - 0.36), 0.94, AXLE - 1.36);
    // the underride guard
    B.box(STEEL, 0.09, 0.62, 0.09, s * 0.55, 0.88, -Lh + 0.09, 0.01);
    // air spring, shock and brake chamber at each axle
    for (const z of [AXLE + 0.65, AXLE - 0.65]) {
      B.add(new THREE.CylinderGeometry(0.13, 0.15, 0.26, 14), RUBBER, B.at(s * 0.45, 0.76, z - 0.22));
      B.box(STEEL, 0.09, 0.07, 0.75, s * 0.45, 0.6, z + 0.1, 0.01);
      B.rod(STEEL, 0.03, [s * 0.62, 0.55, z - 0.2], [s * 0.58, 0.95, z + 0.12]);
    }
    // lamps: a pair and a reflector each side, three markers over the doors, ambers along the rail
    K.add(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 16), RED, K.at(s * 0.95, 0.6, -Lh - 0.0, 1, 1, 1, Math.PI / 2)); K.add(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 16), RED, K.at(s * 0.8, 0.6, -Lh - 0.0, 1, 1, 1, Math.PI / 2));
    K.box(RED, 0.1, 0.035, 0.02, s * (W2 - 0.16), HGT - 0.07, -Lh - 0.004);
    for (let k = 0; k < 4; k++) K.box(k === 3 ? RED : AMBER, 0.02, 0.035, 0.09, s * (W2 + 0.02), DECK + 0.0, Lh - 1 - k * 3.4);
    K.box(AMBER, 0.02, 0.035, 0.09, s * (W2 + 0.018), HGT - 0.05, Lh - 0.5);
  });
  for (const x of [-0.16, 0, 0.16]) K.box(RED, 0.09, 0.035, 0.02, x, HGT - 0.07, -Lh - 0.004);
  B.box(ALU, WID - 0.1, 0.1, 0.08, 0, HGT - 0.07, -Lh + 0.045, 0.01); B.box(ALU, WID - 0.02, 0.17, 0.1, 0, DECK, -Lh + 0.05, 0.012); // door header and sill
  B.box(STEEL, WID - 0.02, 0.035, LEN - 0.3, 0, DECK - 0.06, 0); // floor
  for (let k = 0; k < 14; k++) B.box(STEEL, WID - 0.2, 0.09, 0.05, 0, DECK - 0.12, -Lh + 0.6 + k * 0.84); // cross members
  B.box(STEEL, 1.25, 0.05, 1.5, 0, 1.2, KING, 0.02); B.add(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 14), ALU, B.at(0, 1.14, KING)); // coupler plate, kingpin
  B.box(STEEL, WID - 0.1, 0.12, 0.1, 0, 0.6, -Lh + 0.05, 0.02);
  for (let k = 0; k < 8; k++) B.box(k % 2 ? 0xf5f5f5 : RED, 0.3, 0.05, 0.004, -1.05 + k * 0.3, 0.6, -Lh - 0.004);
  // two gladhands and the cable socket on the nose
  B.box(RED, 0.07, 0.07, 0.07, 0.3, DECK + 0.28, Lh + 0.03, 0.01); B.box(0x2458a8, 0.07, 0.07, 0.07, -0.3, DECK + 0.28, Lh + 0.03, 0.01); B.box(STEEL, 0.09, 0.09, 0.06, 0, DECK + 0.28, Lh + 0.03, 0.01);
  // one axle: a tube, brake drums, dual tyres with a tread, dished steel rims, hub and nuts
  const A = new Pile();
  A.rod(STEEL, 0.065, [-W2 + 0.3, 0, 0], [W2 - 0.3, 0, 0], 12);
  pair((s) => {
    A.turn(STEEL, [[-0.1, 0], [-0.1, 0.2], [0.1, 0.2], [0.1, 0]], s * (W2 - 0.56), 0, 0, s, 20);
    for (const x of [W2 - 0.2, W2 - 0.53]) {
      A.turn(RUBBER, [[-0.12, 0.3], [-0.145, 0.36], [-0.145, 0.46], [-0.115, 0.512], [-0.06, 0.52], [-0.056, 0.508], [-0.044, 0.508], [-0.04, 0.52], [0.04, 0.52], [0.044, 0.508], [0.056, 0.508], [0.06, 0.52], [0.115, 0.512], [0.145, 0.46], [0.145, 0.36], [0.12, 0.3]], s * x, 0, 0, s, 36);
      A.turn(0xe4e5e4, [[-0.12, 0.29], [0.125, 0.29], [0.135, 0.3], [0.12, 0.3]], s * x, 0, 0, s, 30);
    }
    const o = s * (W2 - 0.2);
    A.turn(0xe4e5e4, [[0.115, 0.29], [0.06, 0.27], [-0.02, 0.21], [-0.03, 0.14], [-0.03, 0.1]], o, 0, 0, s, 30);
    A.turn(ALU, [[-0.03, 0.115], [0.07, 0.1], [0.095, 0.075], [0.1, 0]], o, 0, 0, s, 20);
    for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; A.add(new THREE.CylinderGeometry(0.014, 0.014, 0.04, 6), ALU, A.at(o - s * 0.01, Math.cos(a) * 0.165, Math.sin(a) * 0.165, 1, 1, 1, 0, 0, Math.PI / 2)); }
    for (let k = 0; k < 5; k++) { const a = (k + 0.5) * Math.PI * 0.4; A.add(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 10), STEEL, A.at(o + s * 0.034, Math.cos(a) * 0.238, Math.sin(a) * 0.238, 1, 1, 1, 0, 0, Math.PI / 2 )); } // hand holes
  });
  // the landing gear: two square legs with an inner tube and a foot, a cross shaft and its crank
  const T = new Pile();
  pair((s) => {
    T.box(STEEL, 0.13, 0.62, 0.13, s * 0.85, 0.94, 0, 0.012); T.box(ALU, 0.095, 0.55, 0.095, s * 0.85, 0.36, 0, 0.008); T.box(STEEL, 0.3, 0.04, 0.27, s * 0.85, 0.06, 0, 0.012); T.box(STEEL, 0.08, 0.07, 0.1, s * 0.85, 0.11, 0, 0.01);
    T.rod(STEEL, 0.02, [s * 0.83, 0.75, 0], [s * 0.45, 1.16, -0.45], 6);
  });
  T.rod(STEEL, 0.022, [-0.85, 0.98, 0], [0.98, 0.98, 0]); T.rod(ALU, 0.013, [0.98, 0.98, 0], [1.05, 0.98, 0]); T.rod(ALU, 0.013, [1.05, 0.99, 0], [1.05, 0.7, 0.05]); T.rod(RUBBER, 0.017, [1.05, 0.7, 0.05], [1.15, 0.7, 0.05]);
  // the two livery sides: gently ribbed sheets between the rails, the lettering the right way round on both
  const S = { p: [], n: [], u: [], i: [] }, N = 48, z0 = -Lh + 0.09, z1 = Lh - 0.09, y0 = DECK + 0.08, y1 = HGT - 0.1;
  for (const s of [1, -1]) for (let k = 0; k < N; k++) { // one flat panel and one narrow raised post per bay
    const za = z0 + (z1 - z0) * k / N, w = (z1 - z0) / N, zs = [za, za + w * 0.84, za + w * 0.87, za + w * 0.97, za + w], hs = [0, 0, 0.007, 0.007, 0];
    for (let j = 0; j < 4; j++) {
      const b = S.p.length / 3, nz = -(hs[j + 1] - hs[j]) / (zs[j + 1] - zs[j]), l = Math.hypot(1, nz);
      for (const [q, y] of [[j, y0], [j + 1, y0], [j + 1, y1], [j, y1]]) {
        const t = (zs[q] - z0) / (z1 - z0);
        S.p.push(s * (W2 - 0.016 + hs[q]), y, zs[q]); S.n.push(s / l, 0, nz / l); S.u.push(s > 0 ? 1 - t : t, (y - y0) / (y1 - y0));
      }
      S.i.push(...(s > 0 ? [b, b + 2, b + 1, b, b + 3, b + 2] : [b, b + 1, b + 2, b, b + 2, b + 3]));
    }
  }
  const side = new THREE.BufferGeometry(); side.setAttribute('position', new THREE.Float32BufferAttribute(S.p, 3)); side.setAttribute('normal', new THREE.Float32BufferAttribute(S.n, 3)); side.setAttribute('uv', new THREE.Float32BufferAttribute(S.u, 2)); side.setIndex(S.i);
  return { hard: B.geo(), lamp: K.geo(), axle: A.geo(), legs: T.geo(), side };
}
// The trailer's mesh, its middle at the origin on the ground, nose to +z. userData: wheels (one group an axle, spun by
// the distance rolled), legs (the landing gear, cranked up when it's hooked)
export function trailerMesh() {
  const m = mats(), q = G || (G = build());
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const put = (to, geo, mat) => { const o = new THREE.Mesh(geo, mat); o.castShadow = mat !== m.lamp; o.receiveShadow = mat !== m.lamp; to.add(o); };
  put(body, q.side, m.side); put(body, q.hard, m.hard); put(body, q.lamp, m.lamp);
  const wheels = [];
  for (const z of [AXLE + 0.65, AXLE - 0.65]) { const w = new THREE.Group(); w.position.set(0, 0.52, z); body.add(w); put(w, q.axle, m.hard); wheels.push(w); }
  const legs = new THREE.Group(); legs.position.set(0, 0, KING - 2.2); body.add(legs); put(legs, q.legs, m.hard);
  g.userData = { body, wheels, legs, roll: 0 };
  return g;
}

// ---------- a hooked trailer: kinematics, drawn after its cab ----------
// v.trailer = { h, ax, az, mesh, roll } (h: the trailer's heading; ax/az: its axle point)
function hitchOf(v) { return { x: v.x + Math.sin(v.h) * HITCH_Z, z: v.z + Math.cos(v.h) * HITCH_Z }; }
function attach(v, h) {
  const H = hitchOf(v); h = Number.isFinite(h) ? h : v.h;
  const mesh = trailerMesh(); scene.add(mesh);
  v.trailer = { h, ax: H.x - Math.sin(h) * L, az: H.z - Math.cos(h) * L, mesh, roll: 0 };
  mesh.userData.legs.position.y = 0.7; // cranked up
  place(v);
}
function detach(v) {
  const t = v.trailer; if (!t) return null;
  scene.remove(t.mesh); disposeMesh(t.mesh);
  v.trailer = null;
  return t;
}
function disposeMesh() { /* geometry and materials are shared */ }
// the trailer at its middle: from the kingpin back along its heading; tilted to the ground under the axles and the hitch
function place(v, dt = 0) {
  const t = v.trailer, H = hitchOf(v);
  const dx = H.x - t.ax, dz = H.z - t.az, d = Math.hypot(dx, dz);
  if (d > 1e-3) {
    let h = Math.atan2(dx, dz);
    const rel = angDiff(v.h, h); // (cab heading minus trailer heading, wrapped)
    if (Math.abs(rel) > JACK) h = v.h - Math.sign(rel) * JACK; // jackknifed: the trailer comes no further round
    t.h = h; t.ax = H.x - Math.sin(h) * L; t.az = H.z - Math.cos(h) * L;
  }
  const cx = H.x - Math.sin(t.h) * KING, cz = H.z - Math.cos(t.h) * KING;
  const hy = (v.y || 0) + HITCH_Y, ay = W.groundHeight(t.ax, t.az, (v.y || 0) + 3);
  const pitch = Math.atan2(hy - 1.22 - ay, L);
  t.mesh.position.set(cx, ay + (KING * Math.sin(pitch)) * (-AXLE / L) + Math.tan(pitch) * 0, cz);
  t.mesh.position.y = ay + (hy - 1.22 - ay) * (-AXLE) / L; // (straight line from the axle up to the hitch, at the middle)
  t.mesh.rotation.set(0, 0, 0); t.mesh.rotation.order = 'YXZ'; t.mesh.rotation.y = t.h; t.mesh.rotation.x = -pitch;
  if (dt) { t.roll += (Math.hypot(v.vx || 0, v.vz || 0) * Math.sign(v.speed || 1) * dt) / 0.52; for (const w of t.mesh.userData.wheels) w.rotation.x = t.roll; }
}
// Each frame, for every Semi (yours: driven here; others': from their lamp bit). own: you drive it.
export function tick(vehicles, dt) {
  for (const m of hooked) if (!vehicles.includes(m)) { if (m.trailer) detach(m); hooked.delete(m); } // a rig that went away
  for (const v of vehicles) if (isSemi(v)) sync(v, dt);
}
function sync(v, dt) {
  const want = v.hooked ?? !!v.trailer;
  if (want && !v.trailer) { const d = takeDropped(v); attach(v, d ? d.h : undefined); }
  else if (!want && v.trailer) { const t = detach(v); if (t) addDropped(t, v); }
  if (v.trailer) { if (v.exploded) { detach(v); v.hooked = false; hooked.delete(v); return; } place(v, dt); hooked.add(v); } else hooked.delete(v);
}

// ---------- dropped trailers ----------
let dropN = 0;
function addDropped(t, v) {
  const H = hitchOf(v), mesh = trailerMesh();
  const cx = H.x - Math.sin(t.h) * KING, cz = H.z - Math.cos(t.h) * KING;
  const d = { id: 'tr' + dropN++, x: cx, z: cz, h: t.h, mesh, keep: false };
  standMesh(d); scene.add(mesh); dropped.push(d);
  return d;
}
function standMesh(d) {
  const y = W.groundHeight(d.x, d.z, 50), kx = d.x + Math.sin(d.h) * KING, kz = d.z + Math.cos(d.h) * KING;
  const ky = W.groundHeight(kx, kz, 50), pitch = Math.atan2(ky - y, KING);
  d.mesh.position.set(d.x, y, d.z); d.mesh.rotation.order = 'YXZ'; d.mesh.rotation.set(-pitch, d.h, 0);
  d.mesh.userData.legs.position.y = 0;
}
// a parked trailer at a fixed spot (farms.js): the same id on every game, so it's the same trailer everywhere
export function park(id, x, z, h) {
  if (dropped.some((d) => d.id === id) || taken.has(id)) return;
  const d = { id, x, z, h, mesh: trailerMesh(), keep: true };
  standMesh(d); scene.add(d.mesh); dropped.push(d);
}
const taken = new Set(); // parked spots whose trailer went off with a truck (stay empty this session)
function kingOf(d) { return { x: d.x + Math.sin(d.h) * KING, z: d.z + Math.cos(d.h) * KING }; }
// the dropped trailer a Semi just hooked (its kingpin by the fifth wheel)
function takeDropped(v, reach = 6) {
  const H = hitchOf(v); let bi = -1, bd = reach;
  dropped.forEach((d, i) => { const k = kingOf(d), dd = Math.hypot(k.x - H.x, k.z - H.z); if (dd < bd) { bd = dd; bi = i; } });
  if (bi < 0) return null;
  const d = dropped.splice(bi, 1)[0];
  scene.remove(d.mesh); if (d.keep) taken.add(d.id);
  return d;
}
// G at the wheel of a Semi: drop the trailer (stopped), or hook the one by the fifth wheel. Returns a short note.
export function useKey(v) {
  if (!isSemi(v)) return null;
  if (Math.abs(v.speed || 0) > 1.5) return 'Stop first';
  if (v.trailer) { v.hooked = false; sync(v, 0); return 'Trailer dropped'; }
  const H = hitchOf(v);
  const near = dropped.find((d) => { const k = kingOf(d); return Math.hypot(k.x - H.x, k.z - H.z) < 2.5 && Math.abs(angDiff(d.h, v.h)) < 0.9; });
  if (!near) return dropped.some((d) => { const k = kingOf(d); return Math.hypot(k.x - H.x, k.z - H.z) < 12; }) ? 'Back the fifth wheel under the trailer' : null;
  v.hooked = true; sync(v, 0);
  return 'Trailer hooked';
}
// a trailer standing near (x, z): solid for cars and people (main.js asks)
export function droppedNear(x, z, r) { return dropped.filter((d) => Math.abs(d.x - x) < r + LEN && Math.abs(d.z - z) < r + LEN); }
// dropped ones go once nobody's near (parked ones come back from their spot when you return)
export function sweep(px, pz) {
  for (let i = dropped.length - 1; i >= 0; i--) {
    const d = dropped[i];
    if (Math.hypot(d.x - px, d.z - pz) > (d.keep ? 360 : 300)) { scene.remove(d.mesh); dropped.splice(i, 1); }
  }
}
// the record's lamp bits: hooked or not (read back by applyBits on others' screens)
export const bits = (v) => (isSemi(v) && v.trailer ? HOOK_BIT : 0);
export function applyBits(v, l) { if (isSemi(v)) v.hooked = !!(l & HOOK_BIT); }
export const hasTrailer = (v) => !!(v && v.trailer);
export const count = () => dropped.length;
// Solid trailers near (px, pz), shaped like vehicles for collideVehicles / pushCharOut (main.js trainAndBargeHits):
// dropped ones and other Semis' hooked ones (your own rig's trailer isn't solid to you). y is the ground under it.
const SOLID_T = { len: LEN, wid: WID, hgt: HGT, mass: 14 };
export function solids(px, pz, mine, r = 30) {
  const out = [];
  const add = (x, z, h) => { if (Math.abs(x - px) < r && Math.abs(z - pz) < r) out.push({ x, z, h, T: SOLID_T, vx: 0, vz: 0, w: 0, y: W.groundHeight(x, z, 50) }); };
  for (const d of dropped) add(d.x, d.z, d.h);
  for (const m of hooked) if (m !== mine && m.trailer) { const t = m.trailer; add(t.mesh.position.x, t.mesh.position.z, t.h); }
  return out;
}
const hooked = new Set();
