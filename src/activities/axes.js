// Brady Street Axe Co. (302 Brady Street, downtown Davenport): four wooden throwing lanes in a room under the street, with
// a couple throwing next door, regulars to play a match against and a counter for root beer. The throwing itself is
// src/minigames/axes.js; this file builds the room and the front, and has the flight of an axe (Thrower), which the
// regular, the couple and you all use.
import * as THREE from 'three';
import * as W from '../world.js';
import { addBoxes, removeBoxes, makeBox } from '../city/collide.js';
import * as interior from '../interiors.js';
import { makeCharacter, animateCharacter, disposeCharacter, randomLook } from '../character.js';
import { normLook, TOPS, HATS } from '../people/looks.js';
import { Batch } from '../matlib.js';
import { Fit, seed } from '../fit.js';
import * as fs from '../fitshop.js';

import * as D2 from '../decor.js';
import { AXE_SHOP as SHOP } from './funplaces.js';
import { zone, canvasTex, solid } from './kit.js';
import { frameOf } from './stage.js';
import { record, best, dayKey } from './prize.js';
import { skey } from '../story/mode.js';

const PI = Math.PI, DEPTH = 400, HW = 7.6, HD = 7.6, CH = 4.4, X = HW - 0.15, Z = HD - 0.15;
export { SHOP };
export const TG = { z: -Z + 0.34, y: 1.5, rings: [[0.083, 5], [0.2, 3], [0.31, 1]], clutch: [[-0.27, 0.36], [0.27, 0.36]], cr: 0.04, w: 1.24, h: 1.36, line: 4.27, stand: 4.72 };
export const LANES = [-5.9, -4.1, -1.7, 0.1];
export const REGULARS = [
  { n: 'Deb', line: 'Deb hasn\'t missed a Tuesday since we opened.', sp: 0.135, stick: 0.84 }, { n: 'Dutch', line: 'Dutch splits his own firewood. All of it.', sp: 0.1, stick: 0.91 }, { n: 'Big Swede', line: 'Big Swede took second at regionals.', sp: 0.074, stick: 0.95 }];
let C = null, pay = null, R = null, playing = false;

export function points(u, v, clutch) { if (clutch) for (const [a, b] of TG.clutch) if (Math.hypot(u - a, v - b) < TG.cr + 0.022) return 7; const d = Math.hypot(u, v); for (const [r, p] of TG.rings) if (d < r + 0.008) return p; return 0; } // (the line counts)

// ---------- an axe ----------
export function axeMesh() { // the middle of the handle at the origin, the head up (+y), its blade towards -z
  const b = new Batch(); b.cyl(0, -0.03, 0, 0.014, 0.4, 'wood', 0xb98a52, { seg: 10, sz: 1.35 }).cyl(0, -0.2, 0.002, 0.018, 0.07, 'wood', 0x9a6e3c, { seg: 10, sz: 1.4 }).box(0, 0.175, 0.012, 0.028, 0.062, 0.07, 'steel', 0x3a3d42, { bevel: 0.006 }).box(0, 0.172, -0.052, 0.017, 0.082, 0.075, 'steel', 0x4a4e55, { bevel: 0.005 }).box(0, 0.165, -0.1, 0.007, 0.118, 0.036, 'steel', 0xd8dce2, { bevel: 0.003 });
  return b.mesh({ object: true, cast: true });
}
export const flight = (p) => 5.2 + p * 4; // metres a second for a throw of power 0..1
const VS = flight(0.65), LIM = 0.4; // one clean turn at 0.65; it sticks within +-0.4 rad of that
export class Thrower {
  constructor(parent, lx) { this.m = axeMesh(); parent.add(this.m); this.lx = lx; this.st = 'none'; this.m.visible = false; this.ev = null; this.t = 0; this.k = 0; }
  // swing: k from the pose (0..0.48 held back); let go at 0.66
  inHand(h) { const m = this.m; m.visible = true; m.position.set(h[0], h[1] + 0.1, h[2] - 0.02); const q = this.k < 0.48 ? this.k / 0.48 : Math.max(0, 1 - (this.k - 0.48) / 0.18); m.rotation.set(0.12 + q * 1.35, 0, 0); }
  // from a hand point (room-local) at the target point (u, v): power decides the turn it makes on the way
  throwIt(h, u, v, p) { const s = flight(p), z1 = TG.z + 0.02, T = Math.max(0.2, (h[2] - z1 - 0.1) / s), turn = 2 * PI * (VS / s); this.f = { a: [h[0], h[1] + 0.1, h[2]], u, v, T, turn, err: turn - 2 * PI }; this.st = 'fly'; this.t = 0; }
  step(dt, clutch) { // returns what happened: { stick, pts } when it gets there
    const m = this.m, f = this.f; this.t += dt;
    if (this.st === 'fly') { const k = Math.min(1, this.t / f.T), x = this.lx + f.u, y = TG.y + f.v - 0.16; m.position.set(f.a[0] + (x - f.a[0]) * k, f.a[1] + (y - f.a[1]) * k + 0.5 * 9.8 * f.T * f.T * k * (1 - k), f.a[2] + (TG.z + 0.12 - f.a[2]) * k); m.rotation.set(-(f.turn * k), 0, 0);
      if (k >= 1) { const ok = Math.abs(f.err) < LIM && Math.abs(f.u) < TG.w / 2 && Math.abs(f.v) < TG.h / 2; if (ok) { this.st = 'stuck'; m.position.set(x, y, TG.z + 0.075); m.rotation.set(-f.err * 0.6 - 0.05, 0, 0); return { stick: true, pts: points(f.u, f.v, clutch), u: f.u, v: f.v }; } this.st = 'drop'; this.v = [(Math.random() - 0.5) * 0.8, 0.9, 1.5]; this.w = f.err > 0 ? 7 : -7; return { stick: false, pts: 0, long: f.err < 0 }; } }
    else if (this.st === 'drop') { this.v[1] -= 9.8 * dt; m.position.x += this.v[0] * dt; m.position.y += this.v[1] * dt; m.position.z += this.v[2] * dt; m.rotation.x += this.w * dt; if (m.position.y < 0.035) { m.position.y = 0.035; m.rotation.set(-PI / 2, 0.6, 0); this.st = 'floor'; return { floor: true }; } }
    return null;
  }
  free() { this.m.parent?.remove(this.m); this.m.geometry.dispose(); }
}

// ---------- the room ----------
let tgtTex = null, tgtMat = null;
function targetMat() { // the planks with the rings painted on, bitten by a few thousand throws
  tgtTex = canvasTex(496, 544, (g, w, h) => { const P = w / TG.w; g.fillStyle = '#b98d5a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5; i++) { const x = (i * w) / 5; g.fillStyle = ['#bf9460', '#b2864f', '#c49a68', '#b58a55', '#bd925c'][i]; g.fillRect(x, 0, w / 5 - 2, h); g.strokeStyle = 'rgba(96,60,24,.28)'; g.lineWidth = 1.3; for (let k = 0; k < 7; k++) { g.beginPath(); const a = x + 8 + k * 13; g.moveTo(a, 0); g.bezierCurveTo(a + 7, h * 0.3, a - 7, h * 0.6, a + 4, h); g.stroke(); } g.fillStyle = '#4a2c12'; g.fillRect(x + w / 5 - 2, 0, 2, h); }
    const cx = w / 2, cy = h / 2, ring = (r, c, l = 0) => { g.beginPath(); g.arc(cx, cy, r * P, 0, 7); if (l) { g.strokeStyle = c; g.lineWidth = l; g.stroke(); } else { g.fillStyle = c; g.fill(); } }; ring(0.31, 'rgba(20,40,90,.9)', 9); ring(0.2, 'rgba(176,24,32,.95)', 10); ring(0.083, 'rgba(18,18,20,.92)'); ring(0.03, '#b01820'); for (const [u, v] of TG.clutch) { g.fillStyle = 'rgba(30,140,60,.95)'; g.beginPath(); g.arc(cx + u * P, cy - v * P, TG.cr * P, 0, 7); g.fill(); }
    let a = 11; const r = () => ((a = (a * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 170; i++) { const q = (r() + r() - 1) * 0.42, s = (r() + r() - 1) * 0.42, x = cx + q * P, y = cy + s * P; g.strokeStyle = 'rgba(60,34,14,.75)'; g.lineWidth = 2 + r() * 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y + 14 + r() * 18); g.stroke(); g.strokeStyle = 'rgba(236,206,158,.55)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x + 3, y + 2); g.lineTo(x + 3, y + 16); g.stroke(); } });
  tgtMat = new THREE.MeshBasicMaterial({ map: tgtTex }); return tgtMat;
}
function build() {
  if (R) return R;
  const S = SHOP, y = W.groundHeight(S.x, S.z) - DEPTH, owner = 'act-axe', boxes = [], g = new THREE.Group(); g.position.set(S.x, y, S.z); C.scene.add(g);
  const sl = (x, z, sx, sz, h) => boxes.push(makeBox(S.x + x, S.z + z, 1, 0, sx / 2, sz / 2, y - 1, h + 1)); sl(0, -HD, HW * 2, 0.3, CH); sl(0, HD, HW * 2, 0.3, CH); sl(-HW, 0, 0.3, HD * 2, CH); sl(HW, 0, 0.3, HD * 2, CH);
  const F = new Fit(), rnd = seed(23), wood = 0x8a5c34, dark = 0x3a2414, lz1 = TG.z + TG.line - 0.55; // (lz1: where the lanes' walls end)
  F.shell({ w: X * 2, d: Z * 2, h: CH, floor: ['planks', 0x7a5636], sides: 'nsew', wall: { all: ['brickOld', null], n: ['planks', 0x6a4628] }, ceil: ['planks', 0x33241a], base: ['wood', 0x2a1a10] });
  for (let i = -2; i <= 2; i++) F.box(0, CH - 0.16, i * 3, X * 2, 0.3, 0.24, 'wood', 0x2e1d12, { bevel: 0.02 }); for (const x of [2.1, X - 0.14]) for (const z of [-3.0, 3.0]) { F.box(x, CH / 2, z, 0.26, CH, 0.26, 'wood', 0x2e1d12, { bevel: 0.02 }); sl(x, z, 0.3, 0.3, CH); }
  const len = lz1 - (-Z), mid = (lz1 - Z) / 2;
  for (const x of [-X + 0.05, -2.9, 1.3]) { F.box(x, 1.4, mid, 0.09, 2.8, len, 'planks', wood, { bevel: 0.005 }).box(x, 2.83, mid, 0.15, 0.07, len + 0.06, 'wood', dark).box(x, 1.42, lz1, 0.15, 2.84, 0.1, 'wood', dark); sl(x, mid, 0.16, len, 2.9); }
  for (const x of [-5.0, -0.8]) { // a chain-link fence between the two lanes of a bay
    for (const q of [-Z + 0.05, mid, lz1]) F.cyl(x, 1.25, q, 0.026, 2.5, 'steel', 0x8a8f96, { seg: 10 }); F.rod([x, 2.48, -Z], [x, 2.48, lz1], 0.022, 'steel', 0x8a8f96).rod([x, 0.1, -Z], [x, 0.1, lz1], 0.012, 'steel', 0x8a8f96); const st = 0.17; for (let i = -14; i < len / st; i++) for (const s of [0, 1]) { const a = -Z + i * st, b = a + 2.36; const cl = (t) => Math.max(-Z, Math.min(lz1, t)), za = cl(a), zb = cl(b); if (zb - za < 0.05) continue; const ya = 0.1 + (za - a), yb = 0.1 + (zb - a); F.rod([x + s * 0.006, s ? 2.56 - ya : ya, za], [x + s * 0.006, s ? 2.56 - yb : yb, zb], 0.0028, 'steel', 0x9aa0a8, 3); } sl(x, mid, 0.08, len, 2.5); }
  for (const lx of LANES) { // the target: a frame of heavy boards on the back wall, a rubber mat under it, the lane's boards and lines, a lamp
    F.box(lx, TG.y, TG.z - 0.12, TG.w + 0.02, TG.h + 0.02, 0.2, 'wood', 0xa67c4c, { bevel: 0.006 }).box(lx, 1.35, TG.z - 0.27, 1.7, 2.7, 0.06, 'planks', 0x5a3c22); for (const s of [-1, 1]) F.box(lx + s * (TG.w / 2 + 0.05), TG.y, TG.z - 0.12, 0.09, TG.h + 0.2, 0.26, 'wood', dark, { bevel: 0.008 }).box(lx, TG.y + s * (TG.h / 2 + 0.05), TG.z - 0.12, TG.w + 0.02, 0.09, 0.26, 'wood', dark, { bevel: 0.008 });
    F.box(lx, 0.012, TG.z + 0.95, 1.62, 0.024, 2.1, 'rubber', 0x1b1c1e, { bevel: 0.004 }); F.box(lx, 0.006, TG.z + TG.line, 1.62, 0.012, 0.07, 'powder', 0xd42a2a, { bevel: 0 }).box(lx, 0.005, TG.z + TG.line + 0.9, 1.62, 0.01, 0.04, 'powder', 0xe8e0c8, { bevel: 0 }); F.pendant(lx, CH, TG.z + 1.1, 3.0, 0x1c1c1e, 0.17, 0xffdca8, 1.1); F.lamp(lx, 2.6, TG.z + 0.9, 0xffe0b0, 1.2, 1.8); F.pendant(lx, CH, TG.z + 5.0, 2.75, 0x1c1c1e, 0.17, 0xffdca8, 0.8);
    F.at(lx + 0.62, TG.z + TG.stand + 0.75, 0, () => { F.cyl(0, 0.26, 0, 0.2, 0.52, 'wood', 0x7a5230, { seg: 16, r2: 0.18 }).cyl(0, 0.524, 0, 0.178, 0.012, 'wood', 0xd0a870, { seg: 16 }); }); sl(lx + 0.62, TG.z + TG.stand + 0.75, 0.36, 0.36, 0.6);
    for (let i = 0; i < 9; i++) F.box(lx + (rnd() - 0.5) * 1.3, 0.028, TG.z + 0.2 + rnd() * 1.2, 0.02 + rnd() * 0.05, 0.006, 0.012, 'wood', 0xd8b080, { ry: rnd() * 3, bevel: 0 }); }
  { const m = targetMat(), P = [], U = [], I = []; for (const lx of LANES) { const k = P.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(lx + (a * TG.w) / 2, TG.y + (b * TG.h) / 2, TG.z + 0.002); U.push((a + 1) / 2, (b + 1) / 2); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.setIndex(I); const o = new THREE.Mesh(q, m); o.name = 'targets'; g.add(o); }
  // the counter side: a long plank bar, an axe wall behind it, the soda taps
  const bx = 5.0, bz = -3.6; F.at(bx, bz, 0, () => { fs.counter(F, 4.2, { h: 1.1, d: 0.7, front: ['planks', wood], top: ['wood', 0x4a2e1a] }); fs.till(F, 1.45, 1.11, 0); for (let i = 0; i < 3; i++) F.cyl(-1.5 + i * 0.16, 1.25, -0.1, 0.018, 0.3, 'steel', null, { seg: 10 }).box(-1.5 + i * 0.16, 1.44, -0.06, 0.05, 0.12, 0.03, 'wood', [0x8a1a1a, 0x1a4a8a, 0x2a7a2a][i], { bevel: 0.008 }); F.box(-1.34, 1.115, -0.02, 0.62, 0.012, 0.26, 'steel', 0x8a8f96); for (let i = 0; i < 6; i++) F.cyl(-0.6 + (i % 3) * 0.1, 1.175, -0.14 + Math.floor(i / 3) * 0.11, 0.036, 0.12, 'powder', 0xd8c8a8, { seg: 12, r2: 0.04 }); }); sl(bx, bz, 4.2, 0.72, 1.1); sl(bx - 2.1, (bz - Z) / 2, 0.1, Z + bz, 1.1); F.box(bx - 2.05, 0.55, (bz - Z) / 2 - 0.15, 0.09, 1.1, Z + bz - 0.3, 'planks', wood, { bevel: 0.005 }); for (let i = 0; i < 4; i++) fs.stool(F, bx - 1.4 + i * 0.85, bz + 0.72, 0x5a2e18, 0.76);
  F.at(4.9, -Z, 0, () => { F.box(0, 2.1, 0.03, 4.6, 1.9, 0.06, 'planks', 0x4a2e1a); // axes on pegs, double and single bit, a two-man saw
    const ax = (x, yy, rz, s = 1.7, dbl) => { const c = Math.cos(rz), q = Math.sin(rz), at = (a, b) => [x + (a * c - b * q) * s, yy + (a * q + b * c) * s]; const p = at(0, -0.05), h = at(0, 0.17); F.cyl(p[0], p[1], 0.11, 0.015 * s, 0.44 * s, 'wood', 0xb98a52, { rz, seg: 8 }).box(h[0], h[1], 0.11, 0.07 * s, 0.06 * s, 0.028 * s, 'steel', 0x3a3d42, { rz, bevel: 0.005 }); for (const d of dbl ? [-1, 1] : [1]) { const e = at(d * 0.075, 0.17), e2 = at(d * 0.108, 0.166); F.box(e[0], e[1], 0.11, 0.08 * s, 0.085 * s, 0.017 * s, 'steel', dbl ? 0x8a1a1a : 0x4a4e55, { rz, bevel: 0.004 }).box(e2[0], e2[1], 0.11, 0.03 * s, 0.125 * s, 0.008 * s, 'steel', 0xd8dce2, { rz, bevel: 0.002 }); } const e = at(0, 0.1); F.rod([e[0], e[1], 0.05], [e[0], e[1], 0.14], 0.006, 'steel', 0x1b1b1b, 6); };
    for (let i = 0; i < 6; i++) ax(-1.95 + i * 0.78, 2.45, i % 2 ? 0.16 : -0.16, 1.7, i % 3 === 1); for (let i = 0; i < 4; i++) ax(-1.75 + i * 0.42, 1.55, 0, 1.15); F.box(1.15, 1.56, 0.1, 1.7, 0.13, 0.008, 'steel', 0x9aa0a8, { bevel: 0 }); for (let i = 0; i < 28; i++) F.box(0.32 + i * 0.061, 1.48, 0.1, 0.03, 0.05, 0.007, 'steel', 0x9aa0a8, { rz: PI / 4, bevel: 0 }); for (const s of [-1, 1]) F.cyl(1.15 + s * 0.9, 1.63, 0.1, 0.018, 0.2, 'wood', 0x7a5230, { seg: 10 }); });
  F.lamp(4.9, 3.3, -Z + 1.2, 0xffdca8, 0.9, 2.2); for (const x of [3.6, 6.2]) F.pendant(x, CH, bz, 2.45, 0x7a1a1a, 0.18, 0xffdca8, 0.7);
  // the tables: long planks on barrels, benches; string bulbs over them
  for (const [x, z] of [[-3.8, 4.4], [0.2, 4.4], [4.8, 1.0], [4.8, 4.6]]) { F.box(x, 0.8, z, 2.1, 0.06, 0.8, 'planks', 0x9a6c40, { bevel: 0.008 }); for (const s of [-1, 1]) { F.lathe([[0.2, 0], [0.25, 0.2], [0.265, 0.385], [0.25, 0.57], [0.2, 0.77]], x + s * 0.68, 0, z, 'planks', 0x6a4426, 18); for (const q of [0.12, 0.62]) F.geo(new THREE.TorusGeometry(q < 0.3 ? 0.24 : 0.245, 0.008, 5, 22), x + s * 0.68, q, z, 'steel', 0x2a2c30, { rx: PI / 2 }); F.box(x, 0.44, z + s * 0.72, 2.0, 0.05, 0.28, 'planks', 0x8a5c34, { bevel: 0.006 }); for (const q of [-0.8, 0.8]) F.box(x + q, 0.21, z + s * 0.72, 0.07, 0.42, 0.26, 'wood', dark); } sl(x, z, 2.1, 1.7, 0.9); F.box(x - 0.5, 0.836, z + 0.1, 0.24, 0.012, 0.16, 'powder', 0xf0e6d0, { bevel: 0 }).cyl(x + 0.3, 0.9, z - 0.12, 0.036, 0.13, 'powder', 0x5a2a10, { seg: 12 }).cyl(x + 0.3, 0.966, z - 0.12, 0.035, 0.014, 'powder', 0xf4ead6, { seg: 12 }).cyl(x + 0.62, 0.9, z + 0.14, 0.036, 0.13, 'powder', 0x5a2a10, { seg: 12 }).cyl(x + 0.62, 0.966, z + 0.14, 0.035, 0.014, 'powder', 0xf4ead6, { seg: 12 }); F.lamp(x, 2.7, z, 0xffd8a0, 0.6, 2.2); }
  for (const z of [2.6, 5.6]) { let p = null; for (let i = 0; i <= 36; i++) { const x = -X + (i / 36) * X * 2, yy = 3.55 - 0.34 * (1 - (((i % 12) / 6 - 1) ** 2)); if (p) F.rod(p, [x, yy, z], 0.005, 'rubber', 0x111111, 4); p = [x, yy, z]; if (i % 2) F.glowBall(x, yy - 0.05, z, 0.032, 0xffd890, 8).cyl(x, yy - 0.01, z, 0.014, 0.03, 'powder', 0x111111, { seg: 6 }); } }
  // on the walls: the league board, the rules, a deer, stacked firewood by the door
  F.at(-X, 4.6, PI / 2, () => { F.box(0, 1.9, 0.03, 2.5, 1.5, 0.05, 'wood', 0x4a2e1a, { bevel: 0.01 }); }); F.at(X, 1.4, -PI / 2, () => fs.deerHead(F, 2.35)); F.at(-3.3, Z, PI, () => { F.box(0, 0.03, 0.22, 1.7, 0.05, 0.4, 'wood', dark); for (let r = 0; r < 6; r++) for (let i = 0; i < 9 - (r % 2); i++) F.cyl(-0.72 + (i + (r % 2) * 0.5) * 0.18, 0.145 + r * 0.157, 0.22, 0.086, 0.36, 'wood', [0x8a6238, 0x9a7044, 0x7a5430][(i + r) % 3], { rx: PI / 2, seg: 9 }).cyl(-0.72 + (i + (r % 2) * 0.5) * 0.18, 0.145 + r * 0.157, 0.406, 0.074, 0.012, 'wood', 0xe0bc84, { rx: PI / 2, seg: 9 }); }); sl(-3.3, Z - 0.22, 1.8, 0.45, 1); fs.trashCan(F, 1.9, Z - 0.35); fs.plant(F, X - 0.5, Z - 0.5, 1.3);
  F.at(0, Z, PI, () => { for (const s of [-1, 1]) F.at(s * 0.5, 0, 0, () => fs.roomDoor(F, 0x4a2e1a, 0x2a1a10, { w: 0.98, h: 2.12, metal: 0x2a2c30 })); F.glowBox(0, 2.42, 0.05, 0.62, 0.26, 0.07, 0xffffff, 'exit'); }); for (const x of [-5.6, -1.4, 2.6, 6]) F.lamp(x, 3.4, 6.2, 0xffd8a0, 0.5, 2.4);
  for (const [z, cell, w, h] of [[3.1, 'po:safety', 0.7, 0.9], [4.3, 'po:deer', 0.8, 0.8], [5.4, 'po:bull', 0.7, 0.9]]) fs.poster(F, X, 1.95, z, cell, w, h, -PI / 2, 0x3a2414);
  for (const [s, zs] of [[-1, [-0.2, 2.4, 6.6]], [1, [-1.6, 2.35, 6.5]]]) for (const z of zs) { F.box(s * (X - 0.03), 2.5, z, 0.06, 0.2, 0.12, 'steel', 0x2a2c30, { bevel: 0.006 }).rod([s * (X - 0.05), 2.46, z], [s * (X - 0.17), 2.46, z], 0.011, 'steel', 0x2a2c30, 6).cyl(s * (X - 0.17), 2.475, z, 0.035, 0.05, 'steel', 0x2a2c30, { seg: 10 }).glowBall(s * (X - 0.17), 2.57, z, 0.06, 0xffdc9a, 10); F.lamp(s * (X - 0.45), 2.6, z, 0xffc880, 0.8, 1.7); } // lanterns on the brick
  F.done(g, { amb: 0.95 });
  const plane = (m, w, h, x, yy, z, ry) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, yy, z); o.rotation.y = ry; g.add(o); return o; };
  const chalk = canvasTex(640, 368, (c, w, h) => { c.fillStyle = '#1d2321'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.04)'; for (let i = 0; i < 30; i++) c.fillRect((i * 97) % w, (i * 53) % h, 120, 14); c.textBaseline = 'middle'; const f = (p) => { c.font = `400 ${p}px "Permanent Marker", "Comic Sans MS", cursive`; }; c.textAlign = 'center'; f(38); c.fillStyle = '#ffd98a'; c.fillText('TUESDAY LEAGUE', w / 2, 36); f(25); [['Big Swede', '412'], ['Dutch', '388'], ['Deb', '371'], ['Pastor Rick', '340'], ['The Vander-somethings', '305'], ['Gary (banned: juggling)', '0']].forEach(([a, b], i) => { c.textAlign = 'left'; c.fillStyle = i ? '#e8ece8' : '#9be8a0'; c.fillText(`${i + 1}. ${a}`, 34, 88 + i * 40); c.textAlign = 'right'; c.fillText(b, w - 34, 88 + i * 40); }); c.textAlign = 'center'; f(20); c.fillStyle = '#ff9a8a'; c.fillText('BULL 5 · RED 3 · BLUE 1 · GREEN DOTS 7 (LAST THROW)', w / 2, 340); });
  plane(new THREE.MeshBasicMaterial({ map: chalk }), 2.36, 1.36, -X + 0.058, 1.9, 4.6, PI / 2);
  const rules = canvasTex(320, 420, (c, w, h) => { c.fillStyle = '#ead9b4'; c.fillRect(0, 0, w, h); c.strokeStyle = '#5a2a14'; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, h - 20); c.fillStyle = '#5a2a14'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 40px Impact, sans-serif'; c.fillText('HOUSE RULES', w / 2, 50); c.font = '700 21px "Barlow Condensed", sans-serif'; ['One axe per person.', 'Closed toes. Yes, in July.', 'Do not catch.', 'Do not juggle, Gary.', 'Say "nice throw" and mean it.', 'Root beer only past the line.', 'If it bounces, let it.', 'Tip the axe guy.'].forEach((t, i) => c.fillText(t, w / 2, 104 + i * 38)); });
  plane(new THREE.MeshBasicMaterial({ map: rules }), 0.86, 1.13, X - 0.012, 1.75, 4.2, -PI / 2); const ne = plane(D2.neonMat('BRADY STREET AXE CO.', '#ff7a2a'), 5.6, 1.05, 0.2, 3.25, Z - 0.03, PI); ne.renderOrder = 3;
  addBoxes(owner, boxes); const crowd = buildPeople(g);
  R = { kind: 'axe', under: true, store: { name: S.n, alarmed: false, alarm: false, progress: 0, cooldown: 0 }, group: g, owner, people: [], crowd, bar: [bx, bz], x: S.x, y, z: S.z, w: HW * 2, d: HD * 2, cs: 1, sn: 0, exit: { x: S.x, z: S.z + HD - 1.2 }, ceil: CH - 0.4, half: [HW, HD], lx: S.x + 1, ly: 3.4, lz: S.z + 1, light: [0xffd9a8, 12],
    onLeave() { removeBoxes(owner); for (const p of crowd) { disposeCharacter(p.ch); } g.parent?.remove(g); g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); for (const t of [chalk, rules, tgtTex]) t.dispose(); tgtMat.dispose(); R = null; } };
  return R;
}
// what a hand holds: the point between a character's hands, in the room's own metres
const hv = new THREE.Vector3(), hw = new THREE.Vector3();
export function hands(ch) { ch.g.updateMatrixWorld(true); ch.bones.handR.getWorldPosition(hv); ch.bones.handL.getWorldPosition(hw); return [(hv.x + hw.x) / 2 - R.x, (hv.y + hw.y) / 2 - R.y, (hv.z + hw.z) / 2 - R.z]; }
function buildPeople(g) {
  const L = [], put = (x, z, ry, look, st, name) => { const ch = makeCharacter(look, { now: 1 }); ch.g.position.set(x, 0, z); ch.g.rotation.y = ry; g.add(ch.g); const p = { ch, st, x, z, ry, name, home: [x, z, ry] }; L.push(p); return p; };
  const flannel = (sd, fem, col, hat) => { const l = randomLook(seed(sd), { female: fem, old: false }); l[6] = TOPS.indexOf('flannel'); l[7] = col; l[13] = hat ? HATS.indexOf(hat) : 0; l[15] = 0; return l; };
  const LK = [flannel(61, true, 7, null), flannel(35, false, 5, 'trucker'), flannel(18, false, 1, null)]; { const s = LK[2]; s[1] = 1; s[16] = 1; s[5] = 6; s[4] = 6; }
  LK.forEach((l, i) => put([-4.75, -0.6, 5.6][i], [3.16, 3.16, -2.2][i], [0.2, -0.3, PI + 0.5][i], l, () => (i === 2 ? { look: Math.sin(performance.now() / 1700) * 0.4 } : { chat: true }), REGULARS[i].n));
  for (const [i, sd, fem] of [[2, 71, true], [3, 44, false]]) { const lx = LANES[i], p = put(lx, TG.z + TG.stand, PI, randomLook(seed(sd), { female: fem, old: false }), null), T = new Thrower(g, lx); let t = i * 2.3, sent = false; p.T = T; // the couple next door, throwing in turn
    p.st = (dt) => { t += dt; const c = t % 7; let k = 0; if (c < 2.2) k = 0; else if (c < 3) k = 0.48 * Math.min(1, (c - 2.2) / 0.5); else if (c < 3.9) k = 0.48 + (c - 3) * 0.58; T.k = k; if (c < 0.05 || (T.st !== 'none' && c < 2 && c > 1.4)) { T.st = 'none'; sent = false; T.m.visible = false; } if (!sent && c >= 1.4 && T.st === 'none') T.inHand(hands(p.ch)); if (k >= 0.66 && !sent) { sent = true; T.throwIt(hands(p.ch), (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, 0.56 + Math.random() * 0.24); } if (T.st === 'fly' || T.st === 'drop') T.step(dt); return c >= 1.4 && c < 4.3 ? { act: { n: 'axethrow', k } } : { look: 0.2 }; }; }
  put(5.0, -4.25, 0, (() => { const l = normLook(flannel(90, false, 10, 'beanie')).slice(); l[16] = 2; return l; })(), () => ({ look: Math.sin(performance.now() / 1400) * 0.5 }));
  return L;
}

// ---------- the front on Brady Street ----------
function buildFront() {
  const [x, z] = SHOP.front, h = PI / 2, y = W.groundHeight(x + 1.2, z);
  zone({ id: 'axe-f', x: SHOP.x, z: SHOP.z, near: 420, far: 620, build(g) {
    const F = new Fit(), o = new THREE.Group(); o.position.set(x, y, z); o.rotation.y = h; o.userData.live = true; const wd = 7.4;
    F.box(0, 1.85, 0, wd, 4.1, 0.2, 'planks', 0x3a2618, { bevel: 0.01 }).box(0, 0.16, 0.12, wd, 0.62, 0.06, 'brickOld', null, { bevel: 0.005 }).box(0, 3.98, 0.14, wd + 0.2, 0.14, 0.36, 'wood', 0x1f140c); for (const s of [-1, 1]) F.box(s * (wd / 2 - 0.08), 1.9, 0.13, 0.18, 4.0, 0.12, 'wood', 0x1f140c).box(s * 1.12, 1.35, 0.15, 0.12, 2.7, 0.1, 'wood', 0x1f140c);
    for (const s of [-1, 1]) { F.box(s * 0.52, 1.28, 0.12, 0.98, 2.4, 0.06, 'wood', 0x6a3a1c, { bevel: 0.008 }).box(s * 0.52, 1.7, 0.152, 0.66, 1.1, 0.01, 'powder', 0x2a1608, { bevel: 0 }).box(s * 0.52, 0.55, 0.156, 0.66, 0.6, 0.02, 'wood', 0x5a3018, { bevel: 0.006 }).rod([s * 0.12, 1.0, 0.21], [s * 0.12, 1.35, 0.21], 0.014, 'steel', 0x1b1b1c); F.box(s * 2.36, 1.62, 0.12, 2.3, 1.9, 0.06, 'wood', 0x1f140c, { bevel: 0.008 }); F.rod([s * 2.36, 3.86, 0.2], [s * 2.36, 3.9, 0.62], 0.014, 'steel', 0x1b1b1c).cyl(s * 2.36, 3.84, 0.64, 0.13, 0.12, 'powder', 0x1b1b1c, { r2: 0.05, seg: 16 }).glowBall(s * 2.36, 3.79, 0.64, 0.05, 0xffdca0); }
    // crossed axes over the door
    for (const s of [-1, 1]) F.at(0, 0.24, 0, () => { F.cyl(s * 0.02, 3.0, s * 0.012, 0.02, 0.86, 'wood', 0xb98a52, { rz: s * 0.8, seg: 8 }).box(-s * 0.3, 3.29, s * 0.012, 0.15, 0.13, 0.03, 'steel', 0x8a9098, { rz: s * 0.8, bevel: 0.006 }); }); F.done(o); g.add(o);
    const pl = (tex, w, hh, px, py, pz) => { const m = new THREE.MeshBasicMaterial({ map: tex }); m.userData.own = true; const q = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), m); q.position.set(px, py, pz); o.add(q); };
    const sg = canvasTex(1024, 128, (c) => { c.fillStyle = '#1f140c'; c.fillRect(0, 0, 1024, 128); c.strokeStyle = '#c98a3a'; c.lineWidth = 5; c.strokeRect(8, 8, 1008, 112); c.font = '900 78px Impact, "Arial Black", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffb35a'; c.fillText('BRADY STREET AXE CO.', 512, 70, 940); }); pl(sg, 4.8, 0.6, 0, 3.62, 0.106);
    const win = canvasTex(320, 260, (c) => { c.fillStyle = '#2a1608'; c.fillRect(0, 0, 320, 260); const q = c.createRadialGradient(160, 60, 10, 160, 90, 210); q.addColorStop(0, '#ffc878'); q.addColorStop(0.5, '#9a5a24'); q.addColorStop(1, '#2a1608'); c.fillStyle = q; c.fillRect(0, 0, 320, 260); for (const cx of [80, 240]) { c.fillStyle = '#7a4e28'; c.fillRect(cx - 46, 60, 92, 104); for (const [r, k] of [[36, '#22386a'], [31, '#8a5c34'], [23, '#a8242a'], [18, '#8a5c34'], [9, '#1a1a1a']]) { c.fillStyle = k; c.beginPath(); c.arc(cx, 112, r, 0, 7); c.fill(); } } c.fillStyle = '#1a0e06'; for (let i = 0; i < 6; i++) c.fillRect(0, 10 + i * 1, 320, 1); c.beginPath(); c.arc(160, 128, 17, 0, 7); c.fill(); c.fillRect(138, 146, 44, 120); c.fillStyle = 'rgba(255,255,255,.08)'; c.beginPath(); c.moveTo(40, 0); c.lineTo(96, 0); c.lineTo(10, 260); c.lineTo(-46, 260); c.fill(); }); for (const s of [-1, 1]) pl(win, 2.1, 1.7, s * 2.36, 1.62, 0.154);
    return [solid(x, z, wd / 2, 0.16, y - 1, y + 4, h)];
  } });
}

// ---------- in, near, play ----------
export function init(ctx, payer) { C = ctx; pay = payer; buildFront(); }
function enter() { C.enterRoom(build, { x: SHOP.x, z: SHOP.z + HD - 2.2, h: PI }, { x: SHOP.x, z: SHOP.z, h: SHOP.face + PI }); }
export const inside = () => (R && interior.room === R ? R : null);
export function near(me) {
  if (!inside()) { if (!C.room() && Math.hypot(me.x - SHOP.x, me.z - SHOP.z) < 2.4) return { kind: 'axedoor', hint: `Press <kbd>E</kbd> to go into ${SHOP.n}`, use: enter }; return null; }
  if (playing) return null; const lx = me.x - R.x, lz = me.z - R.z;
  if (Math.abs(lx - R.bar[0]) < 2.1 && lz > R.bar[1] && lz < R.bar[1] + 1.6) return { kind: 'axe', hint: 'Press <kbd>E</kbd> to order at the counter', use: drinks };
  if (lz > TG.z + TG.line - 0.6 && lz < TG.z + TG.stand + 1.3) for (let i = 0; i < 4; i++) if (Math.abs(lx - LANES[i]) < 0.85) return i < 2 ? { kind: 'axe', hint: 'Press <kbd>E</kbd> to throw axes: a match against a regular', use: () => play() } : { kind: 'axe', hint: 'This lane is taken', use: () => C.flash('This lane is taken: the first two are open') };
  return null;
}
// what you've won off the regulars today (Central day): they stop betting after STAKE_CAP
const STAKE_CAP = 1000;
function staked(n = 0) { let o = {}; try { o = JSON.parse(localStorage.getItem(skey('tat-axe-won')) || '{}') || {}; } catch { /* */ } if (o.day !== dayKey()) o = { day: dayKey(), n: 0 }; if (n) { o.n += n; try { localStorage.setItem(skey('tat-axe-won'), JSON.stringify(o)); } catch { /* private window */ } } return o.n || 0; }
function play() {
  playing = true; const x = R.x + LANES[1], o = R.crowd; // (you throw in lane 2, the regular in lane 1 next to you)
  C.start('axes', { fr: frameOf(x, R.y, R.z, 0), R, lanes: [LANES[1], LANES[0]], stand: { x, y: R.y, z: R.z + TG.z + TG.stand, h: PI }, people: o, camera: C.camera, animate: animateCharacter, best: best('axe'), pay, staked, stakeCap: STAKE_CAP, done: (score) => record('axe', score) }).catch((e) => console.warn('axes', e)).finally(() => { playing = false; });
}
function drinks() {
  const it = () => [['Root beer in a frosty mug', 'Brewed two doors down, or so they say', 4, 20], ['Pretzel and beer cheese', 'Hold the beer', 7, 40], ['Venison jerky', 'You could shingle a roof with it', 6, 30], ['Kettle chips', '', 3, 15]].map(([label, sub, price, h]) => ({ label, sub: `${sub ? sub + ' · ' : ''}+${h} health`, price, ok: () => C.me().hp < 100, buy: () => { const me = C.me(); me.hp = Math.min(100, me.hp + h); C.act('eat', 1.6); } }));
  C.shop('Brady Street Axe Co.', it(), it, { sub: 'Root beer only past the line', cash: true });
}
export function tick(dt, me) {
  if (!inside()) return; for (const p of R.crowd) { if (p.hold) continue; const dd = Math.hypot(me.x - R.x - p.x, me.z - R.z - p.z); p.acc = (p.acc || 0) + dt; if (dd > 9 && p.acc < 0.05) continue; animateCharacter(p.ch, p.acc, p.st(p.acc)); p.acc = 0; }
}
export const busy = () => playing;
export const buildRoom = (scene) => { C ||= { scene }; return build(); }; // (scene: the look checker builds it before play)
