// The mod shop workshop's inside (modshop.js builds it round your car): an epoxy floor with a painted bay, steel panelled
// walls over a tyre-plate skirting in the shop's colour, trusses and tube lights, a two-post lift, tool chests, a bench
// under a tool board, a tyre rack, wheel boards either side of the sign and a paint wall. Local +z is the way the car
// looks; the door it came in by is behind it. rw x rd x rh: the room; r: the turntable; a: the shop's colour; dw, dh: its door.
import * as THREE from 'three';
import { Fit, seed } from './fit.js';
import * as fs from './fitshop.js';
import * as fb from './fitbiz.js';

const PI = Math.PI;
// a wheel on a board, facing +z (its middle at x, y): five kinds of rim, 0.94 across
export function showWheel(F, x, y, z, k, rim = 0xd4d8dc) {
  const n = [5, 10, 6, 7, 8][k % 5], R = 0.31;
  F.at(x, z, 0, () => {
    F.geo(new THREE.TorusGeometry(0.385, 0.085, 8, 30), 0, y, 0, 'rubber', 0x1b1b1c).geo(new THREE.TorusGeometry(R, 0.022, 6, 32), 0, y, 0.055, 'steel', rim).cyl(0, y, -0.05, R, 0.05, 'steel', 0x2a2c30, { rx: PI / 2, seg: 28 }).cyl(0, y, 0.03, 0.06, 0.07, 'steel', rim, { rx: PI / 2, seg: 18 }).cyl(0, y, 0.069, 0.03, 0.012, 'powder', 0x17181a, { rx: PI / 2, seg: 14 });
    for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2 + 0.3; F.box(Math.cos(a) * 0.175, y + Math.sin(a) * 0.175, 0.035, 0.27, k % 5 === 0 ? 0.085 : k % 5 === 1 ? 0.022 : 0.045, 0.035, 'steel', k % 5 === 3 ? 0x2c2f34 : rim, { rz: a, bevel: 0.006 }); if (k % 5 === 0) F.cyl(Math.cos(a + 0.63) * 0.1, y + Math.sin(a + 0.63) * 0.1, 0.03, 0.012, 0.03, 'steel', 0x8a9096, { rx: PI / 2, seg: 8 }); }
  });
}
export function modRoom(group, { rw: RW, rd: RD, rh: RH, r, a, dw, dh, lx }) {
  const F = new Fit(), W = RW / 2 - 0.15, D = RD / 2 - 0.15, rnd = seed(41), dark = 0x33383f, gold = 0xe0b416;
  F.shell({ w: W * 2, d: D * 2, h: RH, floor: ['concrete', 0x6a7078], sides: 'nsew', wall: ['plaster', 0x99a1aa], ceil: ['plaster', 0x3f444b], base: ['steel', 0x2a2c31], baseH: 0.1, dado: [1.25, 'plate', 0x747b84, undefined, ['powder', a]] });
  for (const s of [-1, 1]) F.box(0, 1.62, s * (D - 0.012), W * 2, 0.55, 0.024, 'powder', a, { bevel: 0 }).box(s * (W - 0.012), 1.62, 0, 0.024, 0.55, D * 2, 'powder', a, { bevel: 0 });
  for (const s of [-1, 1]) { for (let x = -W + 1.2; x < W - 0.6; x += 1.2) F.box(x, (RH + 1.9) / 2, s * (D - 0.012), 0.05, RH - 1.9, 0.024, 'powder', 0x747c86, { bevel: 0 }); for (let z = -D + 1.2; z < D - 0.6; z += 1.2) F.box(s * (W - 0.012), (RH + 1.9) / 2, z, 0.024, RH - 1.9, 0.05, 'powder', 0x747c86, { bevel: 0 }); }
  F.box(0, 4.05, D - 0.018, 9.12, 2.37, 0.036, 'powder', 0x15171b, { bevel: 0 });
  // LED strips in the shop's colour, high and low
  for (const [y, h] of [[RH - 0.62, 0.05], [0.13, 0.025]]) for (const s of [-1, 1]) F.glowBox(0, y, s * (D - 0.035), W * 2 - 0.3, h, 0.03, a).glowBox(s * (W - 0.035), y, 0, 0.03, h, D * 2 - 0.3, a);
  // the steelwork, the lights, the air line and the ducts
  for (const x of [-W + 0.14, W - 0.14]) for (const z of [-7.2, -2.4, 2.6, 7.2]) F.box(x, RH / 2, z, 0.26, RH, 0.2, 'powder', dark, { bevel: 0.01 });
  for (const z of [-7.2, -2.4, 2.6, 7.2]) { F.box(0, RH - 0.12, z, W * 2, 0.09, 0.14, 'powder', dark).box(0, RH - 0.56, z, W * 2, 0.08, 0.12, 'powder', dark); for (let x = -W + 0.6; x < W - 0.5; x += 1.2) F.rod([x, RH - 0.54, z], [x + 0.6, RH - 0.14, z], 0.025, 'powder', dark, 6).rod([x + 0.6, RH - 0.14, z], [x + 1.2, RH - 0.54, z], 0.025, 'powder', dark, 6); }
  for (const x of [-6.8, 0, 6.8]) for (const z of [-4.8, 0.1, 4.9]) { F.tubeLight(x, RH - 0.5, z, 3.0, 0, 0xf4f8ff, 1.2); for (const s of [-1, 1]) F.rod([x + s * 1.2, RH - 0.42, z], [x + s * 1.2, RH, z], 0.006, 'steel', 0x9aa0a6, 5); }
  fs.pipe(F, -D + 0.3, D - 0.3, RH - 0.85, W - 0.42, RH, 0xb3261e, 0.03, true); fs.pipe(F, -D + 0.3, D - 0.3, RH - 0.85, -W + 0.42, RH, 0x8d9399, 0.16, true);
  // the bay painted on the floor, drains, the turntable with its rig over it
  for (const s of [-1, 1]) F.box(s * 4.2, 0.004, 0, 0.12, 0.008, RD - 2, 'powder', gold, { bevel: 0 }).box(s * (dw / 2 + 0.2), 0.004, -D + 0.6, 0.1, 0.008, 1.1, 'powder', gold, { bevel: 0 }); F.box(0, 0.004, D - 1.05, 8.26, 0.008, 0.12, 'powder', gold, { bevel: 0 });
  F.box(0, 0.006, -D + 1.4, dw, 0.012, 0.24, 'steel', 0x5a5f65, { bevel: 0 }); for (let x = -dw / 2 + 0.06; x < dw / 2; x += 0.1) F.box(x, 0.013, -D + 1.4, 0.03, 0.004, 0.2, 'powder', 0x111214, { bevel: 0 });
  F.geo(new THREE.CylinderGeometry(r, r, 0.1, 72, 1, false), 0, 0.05, 0, 'plate', 0x5a616a, { natural: true }); F.geo(new THREE.TorusGeometry(r - 0.16, 0.03, 6, 72), 0, 0.1, 0, 'powder', gold, { rx: PI / 2 }).geo(new THREE.TorusGeometry(r * 0.55, 0.02, 6, 60), 0, 0.1, 0, 'steel', 0x9aa1aa, { rx: PI / 2 }).cyl(0, 0.105, 0, 0.22, 0.02, 'steel', 0x9aa1aa, { seg: 28 }); F.block(0, 0, 0.1, 0.1, 0.05);
  const rig = r + 0.6, ty = RH - 1.1;
  for (const s of [-1, 1]) { fb.truss(F, rig * 2 + 0.3, ty, s * rig, RH); F.at(s * rig, 0, PI / 2, () => fb.truss(F, rig * 2 + 0.3, ty, 0, RH)); }
  for (const [x, z] of [[-rig, 0], [rig, 0], [0, -rig], [0, rig], [-rig, -rig], [rig, rig], [-rig, rig], [rig, -rig]]) {
    const L = Math.hypot(x, z), ry = Math.atan2(-x, -z), t = Math.atan2(ty - 0.35 - 0.8, L); // (aimed at the car)
    F.at(x, z, ry, () => { F.box(0, ty - 0.16, 0, 0.3, 0.05, 0.05, 'powder', 0x15171a); for (const s of [-1, 1]) F.box(s * 0.15, ty - 0.3, 0, 0.02, 0.3, 0.05, 'powder', 0x15171a, { bevel: 0.003 }); F.geo(new THREE.CylinderGeometry(0.13, 0.11, 0.36, 18), 0, ty - 0.38, 0, 'powder', 0x1b1d21, { rx: PI / 2 + t }); const c = Math.cos(t) * 0.183, q = Math.sin(t) * 0.183; const g = new THREE.CircleGeometry(0.115, 18), P = g.attributes.position, S = F.gl, k = S.n, [u, v] = F.whiteUV(); g.rotateX(t).translate(0, ty - 0.38 - q, c); for (let i = 0; i < P.count; i++) S.vert(F.pt(P.getX(i), P.getY(i), P.getZ(i)), F.dir(0, -q, c), u, v, F.rgb(0xfff3d6), 1); for (const i of g.index.array) S.I.push(k + i); });
    F.lamp(x * 0.55, 3.4, z * 0.55, 0xfff3d6, 0.45, 2.2);
  }
  // the door you came in by: its frame, the motor and its tracks
  for (const s of [-1, 1]) { F.box(s * (dw / 2 + 0.13), (dh + 0.2) / 2, -D + 0.07, 0.26, dh + 0.2, 0.14, 'powder', gold, { bevel: 0.01 }).box(s * (dw / 2 + 0.05), dh / 2, -D + 0.16, 0.05, dh, 0.06, 'steel', 0x5a5f65); for (let y = 0.25; y < dh; y += 0.6) F.box(s * (dw / 2 + 0.13), y, -D + 0.142, 0.27, 0.2, 0.006, 'powder', 0x17181a, { bevel: 0, rz: s * 0.6 }); }
  F.box(0, dh + 0.24, -D + 0.18, dw + 0.6, 0.42, 0.36, 'steel', 0x6a7077, { bevel: 0.02 }).box(dw / 2 + 0.5, dh + 0.2, -D + 0.2, 0.36, 0.34, 0.3, 'powder', 0x2a2d31); F.box(dw / 2 + 0.75, 1.4, -D + 0.05, 0.16, 0.28, 0.08, 'powder', 0x2a2d31); for (const [y, c] of [[1.47, 0x2fbf5a], [1.4, 0x222222], [1.33, 0xe03a2a]]) F.cyl(dw / 2 + 0.75, y, -D + 0.1, 0.022, 0.02, 'powder', c, { rx: PI / 2, seg: 12 });
  // left: the two-post lift under the car that's up on it (its floor plates, the arms)
  F.at(lx, -1, 0, () => fb.carLift(F, 1.43, 1.64, 1.25)); F.at(lx - 0.5, 1.9, 0.6, () => fb.engineStand(F)); fs.floorJack(F, -3, 7.6, PI);
  // the paint wall: tins on a shelf, sprayed panels
  F.at(-W, 5.2, PI / 2, () => {
    F.box(0, 2.62, 0.03, 4.5, 1.5, 0.05, 'powder', 0x17191d); const C = [0x111111, 0xf2f2f2, 0x9a1c1c, 0xd23a2a, 0xe86a17, 0xe0b416, 0x2e7d32, 0x1aa0a8, 0x1f6fd1, 0x1c3f9a, 0x7b3fc4, 0xd14fa0, 0x6b4a2f, 0x8e959e, 0xc0c6cc, 0x3a5f3a, 0xffd36b, 0x00a2df, 0xff4f8b, 0x5a2a82, 0xb87333];
    C.forEach((c, i) => F.geo(new THREE.SphereGeometry(0.2, 18, 8, 0, PI * 2, 0, PI * 0.42).scale(1, 0.55, 1), -1.86 + (i % 7) * 0.62, 3.08 - Math.floor(i / 7) * 0.46, 0.03, 'steel', c, { rx: PI / 2 }));
    F.box(0, 0.86, 0.26, 4.3, 0.05, 0.5, 'steel', 0x6a7077).box(0, 0.3, 0.26, 4.3, 0.04, 0.5, 'steel', 0x6a7077); for (const s of [-2.1, 0, 2.1]) for (const q of [0.04, 0.48]) F.box(s, 0.43, q, 0.05, 0.86, 0.05, 'steel', 0x4a4f55);
    F.nb = true; for (let i = 0; i < 19; i++) { const c = C[(i * 5) % 21]; F.can(-1.98 + i * 0.22, 0.89, 0.24 + (i % 2) * 0.05, 0.075, 0.17, 'white', 0xd8dadd, { cap: c }); if (i % 2) F.can(-1.98 + i * 0.22, 0.32, 0.26, 0.09, 0.22, 'white', c, { cap: 0xc4c8cc }); } F.nb = false;
    F.lamp(0, 3.6, 0.9, 0xffffff, 0.5, 2.4); F.box(0, 3.5, 0.3, 4.2, 0.05, 0.1, 'powder', 0x15171a); F.flat(F.gl, 0, 3.472, 0.3, 4.1, 0.07, 'white', 0xffffff, -1); for (const s of [-1.8, 1.8]) F.rod([s, 3.5, 0.3], [s, 3.5, 0], 0.012, 'powder', 0x15171a, 6);
  }); F.block(-W + 0.3, 5.2, 0.3, 2.15, 1);
  // right: rolling chests, a bench under its tool board, the tyre rack
  for (let k = 0; k < 3; k++) { F.at(W - 0.36, -7.2 + k * 1.75, -PI / 2, () => fs.toolChest(F, 1.55, [0xb3261e, a, 0x22252a][k], { h: 1.0 })); F.block(W - 0.36, -7.2 + k * 1.75, 0.27, 0.8, 1.4); }
  F.at(W - 0.4, 0.7, -PI / 2, () => fs.workbench(F, 3.4, 0x3a4048, { d: 0.7 })); F.at(W - 0.005, 0.7, -PI / 2, () => fs.toolBoard(F, 3.3, 1.5, 1.95, rnd)); F.block(W - 0.4, 0.7, 0.35, 1.7, 0.94);
  { const z0 = 5.4, x = W - 0.42; for (const z of [-1.7, 0, 1.7]) for (const q of [-0.3, 0.3]) F.box(x + q, 1.55, z0 + z, 0.06, 3.1, 0.06, 'powder', 0x1f4f8a, { bevel: 0.004 }); for (const y of [0.35, 1.25, 2.15]) { for (const q of [-0.2, 0.2]) F.box(x + q, y, z0, 0.05, 0.06, 3.44, 'powder', 0xe07a1a, { bevel: 0.004 }); for (let i = 0; i < 13; i++) { if (Math.abs(i - 6) < 0.5) continue; F.at(x, z0 - 1.5 + i * 0.25, PI / 2, () => fs.tyre(F, 0, y + 0.31, 0, { stand: true, w: 0.22 })); } } F.block(x, z0, 0.34, 1.75, 3); }
  // the far wall either side of the sign: the wheel boards
  for (const s of [-1, 1]) { F.at(s * 7.4, D, PI, () => { F.box(0, 2.1, 0.03, 4.7, 2.7, 0.06, 'powder', 0x15171b, { bevel: 0.006 }).glowBox(0, 3.49, 0.05, 4.7, 0.05, 0.05, a); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const x = (i - 1) * 1.45, y = 1.45 + j * 1.25; F.rod([x, y, 0.05], [x, y, 0.2], 0.03, 'steel', 0x5a5f65, 8); showWheel(F, x, y, 0.2, i + j * 3 + (s > 0 ? 2 : 0), [0xd4d8dc, 0xc9a24a, 0x6a6f76][(i + j + (s > 0 ? 1 : 0)) % 3]); } }); F.lamp(s * 7.4, 3.9, D - 1.1, 0xffffff, 0.5, 2.4); }
  // the corners: drums, a compressor, the tyre changer, stacks of tyres, an extinguisher
  const drum = (x, z, c) => { F.cyl(x, 0.45, z, 0.29, 0.88, 'powder', c, { seg: 26 }); for (const y of [0.03, 0.31, 0.6, 0.88]) F.geo(new THREE.TorusGeometry(0.292, 0.012, 6, 26), x, y, z, 'powder', c, { rx: PI / 2 }); F.cyl(x + 0.14, 0.895, z, 0.035, 0.02, 'steel', 0xc4c8cc, { seg: 12 }); F.block(x, z, 0.29, 0.29, 0.9); };
  drum(-W + 0.45, -D + 0.5, 0x1f5fa8); drum(-W + 1.12, -D + 0.5, 0x2e7d32); drum(-W + 0.45, -D + 1.18, 0x1f5fa8); drum(-W + 1.8, -D + 0.5, 0xc4b01a);
  fs.compressor(F, W - 1.0, D - 0.55, PI); for (let k = 0; k < 4; k++) fs.tyre(F, -W + 0.6, 0.1 + k * 0.205, D - 0.6); for (let k = 0; k < 3; k++) fs.tyre(F, -W + 1.35, 0.1 + k * 0.205, D - 0.55); F.at(-dw / 2 - 1.0, -D, 0, () => fs.extinguisher(F, 0, 0.9, 0.12)); F.box(-dw / 2 - 1.0, 1.05, -D + 0.05, 0.1, 0.16, 0.1, 'steel', 0x5a5f65);
  F.at(W - 0.9, -D + 0.75, 0.5, () => { F.box(0, 0.36, 0, 0.8, 0.72, 0.7, 'powder', 0xc4161c, { bevel: 0.02 }).box(0, 0.36, 0.355, 0.5, 0.4, 0.012, 'powder', 0x8f1d17).cyl(0, 0.77, 0.05, 0.09, 0.1, 'steel', null, { seg: 18 }).cyl(0, 0.85, 0.05, 0.34, 0.05, 'steel', 0x8d9399, { seg: 30 }).box(-0.3, 1.3, -0.24, 0.12, 1.16, 0.12, 'powder', 0x2a2d31).box(-0.08, 1.86, -0.12, 0.6, 0.08, 0.1, 'powder', 0x2a2d31, { ry: -0.35 }).cyl(0.16, 1.5, 0.0, 0.022, 0.72, 'steel', null, { seg: 12 }).box(0.16, 1.12, 0.03, 0.07, 0.09, 0.14, 'steel', 0x9aa0a6); fs.tyre(F, 0, 0.98, 0.05); }); F.block(W - 0.9, -D + 0.75, 0.45, 0.45, 1.6);
  F.at(W, -D + 2.2, -PI / 2, () => fs.oilShelf(F, 1.1, 2.1, rnd)); F.at(W, 3.05, -PI / 2, () => fs.wallClock(F, 0, 3.2, 0, 0.24)); fs.mat(F, W - 1.25, 0.7, 0.7, 2.6, 0x26282c);
  F.done(group, { amb: 0.5 }); return F;
}
