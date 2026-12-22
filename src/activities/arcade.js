// The two arcades: Arcadia Family Fun Center in Geneseo (its real building on Oakwood Ave) and the Quarter Cities Arcade
// on NorthPark Mall's south wall in Davenport. E at the door walks you into one room built 400 m under the street like the
// bowling alley: cabinets with live screens, skee-ball, hoops, claw machines, Whack-A-Carp, the prize wall and a snack bar.
// Every machine plays (src/minigames/*); they pay in tickets, kept in this browser (localStorage tat-tickets) and traded
// at the prize counter. The furniture is src/fitarcade.js; how the balls move is rolling.js; the cabinets' games cabgames.js.
import * as THREE from 'three';
import * as W from '../world.js';
import { addBoxes, removeBoxes, makeBox } from '../city/collide.js';
import * as interior from '../interiors.js';
import { makeCharacter, animateCharacter, disposeCharacter, randomLook, registerProp, setProp } from '../character.js';
import { roleLook, normLook, HATS, GLASSES } from '../people/looks.js';
import { Batch, plainShapes } from '../matlib.js';
import { Fit, seed } from '../fit.js';
import * as fs from '../fitshop.js';
import * as fb from '../fitbiz.js';
import { ARCADES } from './funplaces.js';
import * as fa from '../fitarcade.js';
import * as D2 from '../decor.js';
import { zone, canvasTex, solid } from './kit.js';
import { frameOf, shown } from './stage.js';
import { record, best } from './prize.js';
import { Plow, Rat, title, roodCard, SW, SH } from './cabgames.js';
import { skey } from '../story/mode.js';

const PI = Math.PI, DEPTH = 400, HW = 11, HD = 8.5, CH = 4.1, X = HW - 0.15, Z = HD - 0.15, N = fa.NEON;
export { ARCADES };
export const PLAY = 2; // dollars a go, every machine
let C = null, pay = null, R = null, A = null, playing = null;

// ---------- tickets and plush toys (this browser only) ----------
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(skey(k)) || 'null') ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(skey(k), JSON.stringify(v)); } catch { /* private window */ } };
export const tickets = () => Math.max(0, Math.floor(+read('tat-tickets', 0)) || 0);
export function addTickets(n) { write('tat-tickets', Math.max(0, tickets() + Math.round(n))); }
const toys = () => { const o = read('tat-plush', null); return o && Array.isArray(o.n) ? o : { n: fa.PLUSH.map(() => 0), c: -1 }; };
export function giveToy(k) { const o = toys(); o.n[k] = (o.n[k] || 0) + 1; write('tat-plush', o); }
export const hasToys = () => toys().n.some((n) => n > 0);
export const toyList = () => { const o = toys(); return fa.PLUSH.map((name, k) => ({ k, name, n: o.n[k] || 0, on: o.c === k })).filter((t) => t.n > 0); };
let held = -1, heldBy = null;
export function carry(k) { const o = toys(); o.c = o.c === k || !(o.n[k] > 0) ? -1 : k; write('tat-plush', o); held = -2; }
function holdToy(me) { // the plush under your left arm: on foot, hands free
  if (held === -2 || heldBy !== me.ch) { if (heldBy?.props) for (let k = 0; k < fa.PLUSH.length; k++) if (heldBy.props['plush' + k]) setProp(heldBy, 'plush' + k, false); held = toys().c; heldBy = me.ch; }
  if (held < 0) return; const on = !me.veh && !me.swim && !me.dead && !me.weapon && !me.sky && !me.ch.rag; const p = me.ch.props?.['plush' + held]; if (on !== !!p?.visible) setProp(me.ch, 'plush' + held, on);
}

// ---------- the room ----------
const SCREENS = []; // [x, y, z, ry, w, h, rx, cell]
const kinds = ['plow', 'rat', 'rood'];
const M = []; // the machines you can play: { k, x, z, ry, r (how near), at (where you stand, local), hint }
const at = (m, a, d) => [m.x + a * Math.cos(m.ry) + d * Math.sin(m.ry), m.z - a * Math.sin(m.ry) + d * Math.cos(m.ry)];
{ // the floor plan (local metres, the door in the middle of the +z wall)
  const cab = (x, z, ry, i) => M.push({ k: kinds[i % 3], x, z, ry, r: 0.62, at: [0, 0.78] });
  for (let i = 0; i < 8; i++) cab(-X + 0.42, 4.6 - i * 0.86, PI / 2, i); // the left wall
  for (let i = 0; i < 4; i++) { cab(-6.7 + i * 0.86, 1.62, 0, i + 1); cab(-6.7 + i * 0.86, 0.82, PI, i + 2); } // the island, back to back
  for (let i = 0; i < 4; i++) M.push({ k: 'skee', x: -8.9 + i * 1.04, z: -Z + 2.16, ry: 0, r: 0.75, at: [-0.12, 1.86], i });
  for (let i = 0; i < 2; i++) M.push({ k: 'hoops', x: -3.7 + i * 1.42, z: -Z + 1.94, ry: 0, r: 0.75, at: [0, 1.06], i });
  M.push({ k: 'whack', x: 0.05, z: -Z + 0.56, ry: 0, r: 0.8, at: [0, 0.86] });
  for (let i = 0; i < 3; i++) M.push({ k: 'claw', x: X - 0.52, z: -2.1 + i * 1.1, ry: -PI / 2, r: 0.7, at: [0.15, 0.95], i });
}
const NAMES = { plow: 'Mayfly Plow', rat: 'River Rat Run', rood: 'James Roodhouse Town 5', skee: 'skee-ball', hoops: 'Levee Hoops', whack: 'Whack-A-Carp', claw: 'the claw machine' };
const PC = { x: 5.6, z: -4.55, L: 6.6 }; // the prize counter (faces +z), the snack bar (faces -z)
const SB = { x: 7.6, z: Z - 1.5, L: 4.6 };

function build(site) {
  if (R) return R;
  const y = W.groundHeight(site.x, site.z) - DEPTH, owner = site.owner, boxes = [], g = new THREE.Group(); g.position.set(site.x, y, site.z); C.scene.add(g);
  const solidL = (x, z, sx, sz, h) => boxes.push(makeBox(site.x + x, site.z + z, 1, 0, sx / 2, sz / 2, y - 1, h + 1));
  const turned = (x, z, ry, sx, sz, h) => { const q = Math.abs(Math.sin(ry)) > 0.5; solidL(x, z, q ? sz : sx, q ? sx : sz, h); };
  solidL(0, -HD, HW * 2, 0.3, CH); solidL(0, HD, HW * 2, 0.3, CH); solidL(-HW, 0, 0.3, HD * 2, CH); solidL(HW, 0, 0.3, HD * 2, CH); // (no gap at the door: E takes you out)
  const F = new Fit(), rnd = seed(41); A = new fa.Art(F); SCREENS.length = 0;
  F.shell({ w: X * 2, d: Z * 2, h: CH, floor: null, sides: 'nsew', wall: { all: ['plaster', 0x6a4fc8], s: ['plaster', 0x5a42b0] }, ceil: ['ceiling', 0x2b2740], base: ['powder', 0x0c0b12], dado: [1.05, 'carpet', 0x35257c, undefined, ['steel', 0x6a7078]] });
  const cabCol = [0x141c3c, 0x2a0f34, 0x12301a], cabNeon = [N.or, N.pk, N.gn];
  for (const m of M) F.at(m.x, m.z, m.ry, () => {
    const c = kinds.indexOf(m.k);
    if (c >= 0) { fa.cabinet(F, A, m.k, cabCol[c], cabNeon[c]); const p = F.pt(...fa.CAB.scr); SCREENS.push([p[0], p[1], p[2], m.ry, fa.CAB.sw, fa.CAB.sh, fa.CAB.rx, c]); turned(m.x, m.z, m.ry, 0.72, 0.8, 1.9); }
    else if (m.k === 'skee') { fa.skee(F, A, [N.yl, N.cy, N.pk, N.gn][m.i]); turned(m.x, m.z - 0.34, 0, 0.98, 3.6, 2.4); }
    else if (m.k === 'hoops') { fa.hoops(F, A, m.i ? N.cy : N.or); turned(m.x, m.z - 0.64, 0, 1.28, 2.54, 3); }
    else if (m.k === 'whack') { fa.whack(F, A, N.cy); turned(m.x, m.z, 0, 1.32, 1.0, 2); }
    else { fa.claw(F, A, [N.pk, N.cy, N.yl][m.i]); turned(m.x, m.z, m.ry, 0.98, 0.94, 2); }
  });
  // the middle of the floor: air hockey, two racers side by side, the ticket muncher, the change machine, the photo booth
  F.at(1.6, 0.4, 0, () => fa.hockey(F, A)); solidL(1.6, 0.4, 2.3, 1.2, 0.9);
  for (const s of [0, 1]) { const x = X - 0.9, z = 1.75 + s * 0.98; F.at(x, z, -PI / 2, () => { fa.racer(F, A, s ? N.cy : N.or); const p = F.pt(0, 1.24, -0.4135); SCREENS.push([p[0], p[1], p[2], -PI / 2, 0.6, 0.48, 0, 3]); }); solidL(x, z, 1.76, 0.8, 1.2); }
  F.at(-1.9, Z - 0.27, PI, () => fa.muncher(F, A, 'm:tick', 0x1f5a2a, N.gn)); solidL(-1.9, Z - 0.27, 0.66, 0.54, 1.8); F.at(-2.75, Z - 0.27, PI, () => fa.muncher(F, A, 'm:change', 0x24302a, N.gn)); solidL(-2.75, Z - 0.27, 0.66, 0.54, 1.8);
  F.at(-5.4, Z - 0.44, PI, () => fa.photo(F, A)); solidL(-5.76, Z - 0.44, 2.0, 0.86, 2.1);
  // the prize corner: the counter with its glass front, the wall of prizes behind
  F.at(PC.x, PC.z, 0, () => {
    const L = PC.L; F.box(0, 0.09, 0, L, 0.18, 0.72, 'powder', 0x17142c, { bevel: 0.01 }).box(0, 0.22, 0, L, 0.05, 0.74, 'powder', 0x8a1f6a, { bevel: 0.01 }).box(0, 1.02, 0, L, 0.05, 0.78, 'powder', 0x8a1f6a, { bevel: 0.014 }).box(0, 0.62, -0.36, L, 0.76, 0.03, 'powder', 0x17142c, { bevel: 0 }).glowBox(0, 0.985, 0.396, L - 0.06, 0.018, 0.012, N.pk).glowBox(0, 0.1, 0.366, L - 0.1, 0.016, 0.012, N.cy);
    for (const s of [-1, 1]) F.box(s * (L / 2 - 0.02), 0.62, 0, 0.04, 0.78, 0.72, 'powder', 0x17142c, { bevel: 0.005 }); F.box(0, 0.6, 0.0, L - 0.08, 0.014, 0.6, 'steel', 0x8a8f96, { bevel: 0 }); F.pane(0, 0.62, 0.365, L - 0.08, 0.74);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 25; i++) { const x = -L / 2 + 0.24 + i * ((L - 0.48) / 24), yy = r ? 0.61 : 0.25, k = (i * 7 + r * 3) % 6; if (k === 0) F.ball(x, yy + 0.05, 0.12, 0.045, 'powder', [N.pk, N.cy, N.yl][i % 3], { seg: 12, seg2: 9 }); else if (k === 1) F.pack(x, yy + 0.07, 0.1, 0.1, 0.14, 0.05, 'po:chipsad', 0xffffff, N.vi); else if (k === 2) F.cyl(x, yy + 0.045, 0.1, 0.035, 0.09, 'powder', [N.gn, N.or, N.pk][i % 3], { r2: 0.015, seg: 12 }); else if (k === 3) F.geo(new THREE.TorusGeometry(0.04, 0.012, 6, 16), x, yy + 0.014, 0.1, 'powder', [N.yl, N.cy, N.gn][i % 3], { rx: PI / 2 }); else if (k === 4) F.box(x, yy + 0.03, 0.1, 0.09, 0.06, 0.12, 'powder', [0xd42a2a, 0x2a6fe0, 0x3fae5a][i % 3], { bevel: 0.015 }); else for (let q = 0; q < 3; q++) F.cyl(x - 0.03 + q * 0.03, yy + 0.05, 0.1, 0.009, 0.1, 'powder', [N.pk, N.yl, N.cy][q], { seg: 8 }); }
    fs.till(F, 2.2, 1.045, 0); F.box(0.6, 1.1, 0, 0.36, 0.11, 0.26, 'powder', 0x2a2d31, { bevel: 0.02 }).lit(0.6, 1.11, 0.132, 0.24, 0.05, 'white', N.gn).print(0.6, 1.1585, -0.02, 0.18, 0.12, 'white', 0xffb84a, 0, -PI / 2);
  }, 0); solidL(PC.x, PC.z, PC.L, 0.8, 1.1); solidL(PC.x - PC.L / 2 + 0.05, (PC.z - Z) / 2, 0.1, Z + PC.z, 1.1); // (you stay on the customers' side)
  F.box(PC.x - PC.L / 2 + 0.05, 0.52, (PC.z - Z) / 2 - 0.2, 0.08, 1.04, Z + PC.z - 0.4, 'powder', 0x17142c, { bevel: 0.01 });
  F.at(PC.x + 0.4, -Z, 0, () => { // the wall: slat board, plush on the shelves, the big ones over them, hats and glasses on pegs
    const L = 7.6; F.box(0, 1.95, 0.02, L, 2.7, 0.04, 'powder', 0x4a1a6a, { bevel: 0 }); for (let i = 0; i < 13; i++) F.box(0, 0.75 + i * 0.2, 0.043, L, 0.012, 0.008, 'powder', 0x2a0f40, { bevel: 0 });
    for (let r = 0; r < 3; r++) { const yy = 0.85 + r * 0.52; F.box(-0.9, yy, 0.2, L - 1.9, 0.024, 0.34, 'powder', 0xe8e4f2, { bevel: 0.004 }).glowBox(-0.9, yy - 0.016, 0.372, L - 1.94, 0.012, 0.008, [N.cy, N.pk, N.yl][r]); for (let i = 0; i < 15; i++) fa.plush(F, (i * 5 + r * 2) % 6, -0.9 - (L - 1.9) / 2 + 0.22 + i * ((L - 2.34) / 14), yy + 0.012, 0.2, 1.25 + (i % 3) * 0.12, (rnd() - 0.5) * 0.5, true); }
    for (let i = 0; i < 7; i++) fa.plush(F, (i * 5 + 1) % 6, -3.3 + i * 0.86, 2.44, 0.22, 2.3, (rnd() - 0.5) * 0.3); F.box(-0.9, 2.43, 0.22, L - 1.9, 0.024, 0.4, 'powder', 0xe8e4f2, { bevel: 0.004 });
    for (let r = 0; r < 5; r++) for (let c = 0; c < 2; c++) { const x = 2.55 + c * 0.6, yy = 1.0 + r * 0.42; if (r % 2) F.at(x, 0.12, 0, () => { F.box(0, yy, 0, 0.17, 0.05, 0.02, 'powder', [N.pk, N.cy, N.yl, 0x111111][r + c - 1], { bevel: 0.01 }).rod([-0.08, yy, 0], [-0.08, yy, -0.1], 0.004, 'steel').rod([0.08, yy, 0], [0.08, yy, -0.1], 0.004, 'steel'); for (const s of [-1, 1]) F.box(s * 0.042, yy, 0.012, 0.062, 0.04, 0.004, 'powder', 0x0a0a0c, { bevel: 0.002 }); }); else F.at(x, 0.17, 0, () => F.ball(0, yy, 0, 0.105, 'fabric', [0xd42a2a, 0x2a6fe0, 0xffe14a, 0x3fae5a, 0xf4f4f4, 0xff8a2a][r + c], { sy: 0.8, seg: 14, seg2: 9 }).box(0, yy - 0.04, 0.12, 0.16, 0.014, 0.13, 'fabric', 0x17171a, { bevel: 0.004 })); }
    for (let i = 0; i < 5; i++) F.glowBox(-3.2 + i * 1.6, 3.28, 0.3, 1.1, 0.02, 0.05, 0xfff4ff).box(-3.2 + i * 1.6, 3.28, 0.155, 0.04, 0.03, 0.25, 'steel', 0x3a3d44, { bevel: 0 }); F.lamp(-2.4, 3.0, 0.9, 0xffe6ff, 1.0, 2.2); F.lamp(0.4, 3.0, 0.9, 0xffe6ff, 1.0, 2.2); F.lamp(2.8, 3.0, 0.9, 0xffe6ff, 0.8, 2.0);
    F.box(-0.4, 3.66, 0.12, 4.0, 0.62, 0.2, 'powder', 0x17142c, { bevel: 0.02 }); A.pic('m:prize', -0.4, 3.66, 0.2245, 2.3, 0.56, 1.15); for (const s of [-1, 1]) A.pic('m:rules', -0.4 + s * 1.56, 3.66, 0.2245, 0.8, 0.2, 1.1);
  });
  // the snack bar and its tables
  F.at(SB.x, SB.z, PI, () => { fs.counter(F, SB.L, { h: 1.08, d: 0.8, front: ['powder', 0xc8401a], top: ['terrazzo', 0xe8e2ea] }); fs.till(F, -1.75, 1.09, 0.05); fb.snackBar(F); F.glowBox(0, 1.03, 0.412, SB.L - 0.1, 0.018, 0.012, N.yl); }); solidL(SB.x, SB.z, SB.L, 0.8, 1.1); solidL(SB.x - SB.L / 2 + 0.05, (SB.z + Z) / 2, 0.1, Z - SB.z, 1.1); F.box(SB.x - SB.L / 2 + 0.05, 0.54, (SB.z + Z) / 2 + 0.2, 0.08, 1.08, Z - SB.z - 0.4, 'powder', 0xc8401a, { bevel: 0.01 });
  F.at(SB.x + 0.3, Z, PI, () => { fs.cooler(F, 2.4, rnd, { h: 2.1 }); F.at(2.1, 0.0, 0, () => fs.wallShelf(F, 1.4, rnd, [[0.3, 'chips'], [0.72, 'chips'], [1.14, 'candy'], [1.48, 'candy']], { d: 0.3, h: 1.9 })); }); F.at(SB.x, Z, PI, () => { F.box(0, 2.95, 0.1, 3.4, 0.72, 0.16, 'powder', 0x17142c, { bevel: 0.02 }); A.pic('m:snack', 0, 2.95, 0.1845, 2.7, 0.64, 1.1); }); F.lamp(SB.x, 2.9, Z - 1.1, 0xffe8c8, 1.0, 2.4);
  for (const [x, z] of [[4.1, 3.6], [5.7, 4.35], [3.5, 5.6]]) { fs.roundTable(F, x, z, 0.4, 0.75, ['powder', 0xe8e2ea]); solidL(x, z, 0.7, 0.7, 0.8); for (let k = 0; k < 3; k++) { const a = k * 2.09 + x; fs.chair(F, x + Math.sin(a) * 0.62, z + Math.cos(a) * 0.62, a + PI, 0x2a2438, [N.pk, N.cy, N.yl][k]); } F.can(x + 0.12, 0.755, z - 0.08, 0.035, 0.12, 'white', N.pk).box(x - 0.1, 0.762, z + 0.06, 0.2, 0.012, 0.13, 'powder', 0xf4f1e8, { bevel: 0 }); }
  // murals, neon, the best-scores screen, posters, plants, bins
  A.pic('mu:zap', -X + 0.004, 2.75, 1.6, 6.4, 1.6, [0.62, 0.62, 0.8, 0.8], PI / 2); A.pic('mu:river', -6.6, 3.2, -Z + 0.004, 6.4, 1.6, [0.7, 0.7, 0.9, 0.9]); A.pic('mu:river', X - 0.004, 2.95, -0.2, 5.6, 1.4, [0.62, 0.62, 0.8, 0.8], -PI / 2);
  F.at(0.05, -Z, 0, () => { F.box(0, 3.2, 0.05, 1.9, 1.2, 0.09, 'powder', 0x0c0b12, { bevel: 0.015 }); SCREENS.push([0.05, 3.2, -Z + 0.0975, 0, 1.76, 1.06, 0, 4]); });
  for (const [x, cell] of [[-8.4, 'po:chipsad'], [-9.4, 'po:speed']]) fs.poster(F, x, 1.9, Z, cell, 0.7, 0.9, PI, 0x3a2a6a);
  F.at(-7.35, Z - 0.35, PI, () => { F.box(0, 0.24, 0, 1.0, 0.1, 0.42, 'leather', 0xb01c6a, { bevel: 0.03 }); for (const s of [-1, 1]) F.box(s * 0.4, 0.1, 0, 0.05, 0.2, 0.34, 'steel', 0x3a3d44, { bevel: 0 }); }); fs.trashCan(F, 2.05, Z - 0.35); fs.plant(F, -9.9, Z - 0.5, 1.2); fs.plant(F, X - 0.45, 3.65, 1.1);
  F.at(0, Z, PI, () => { for (const s of [-1, 1]) F.at(s * 0.5, 0, 0, () => fs.roomDoor(F, 0x2a2440, 0x9aa0a8, { w: 0.98, h: 2.12, steel: true, metal: 0xc9cdd1 })); F.glowBox(0, 2.42, 0.05, 0.62, 0.26, 0.07, 0xffffff, 'exit'); });
  // the ceiling: black tiles, bars of neon tube, cans over the aisles
  for (let k = 0; k < 5; k++) { const x = -8.6 + k * 4.3, c = [N.pk, N.cy, N.vi, N.pk, N.cy][k]; F.box(x, CH - 0.03, 0, 0.14, 0.05, 13.6, 'powder', 0x0c0b12, { bevel: 0 }).glowBox(x, CH - 0.068, 0, 0.06, 0.028, 13.4, c); for (let z = -5.4; z <= 5.5; z += 3.6) F.lamp(x, CH - 0.5, z, c, 0.62, 2.8); }
  for (const z of [-3.2, 3.1, 6.2]) for (const x of [-7.6, -3.4, 0.9, 5.2]) F.spot(x, CH, z, 0xf0e2ff, 0.5);
  A2 = { g, F, site, y, owner, boxes };
  const amb = 0.72; F.done(g, { amb }); A.carpet(X * 2, Z * 2, 3.1, F.run); A.done(g); A = null;
  const ne = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.95), D2.neonMat(site.short.toUpperCase(), site.sign[1])); ne.position.set(0, 3.25, Z - 0.02); ne.rotation.y = PI; ne.renderOrder = 3; g.add(ne);
  buildLive(g); // screens, rims, claws and their toys: the things that move
  const people = buildPeople(g, site, y);
  addBoxes(owner, boxes);
  R = { kind: 'arcade', under: true, site, store: { name: site.n, alarmed: false, alarm: false, progress: 0, cooldown: 0 }, group: g, owner, people: [], crowd: people, x: site.x, y, z: site.z, w: HW * 2, d: HD * 2, cs: 1, sn: 0,
    exit: { x: site.x, z: site.z + HD - 1.2 }, ceil: CH - 0.2, half: [HW, HD], lx: site.x, ly: 3.3, lz: site.z, light: [0xe6d8ff, 13],
    onLeave() { removeBoxes(owner); for (const p of people) disposeCharacter(p.ch); g.parent?.remove(g); g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); scrMat?.map.dispose(); scrMat?.dispose(); scrMat = null; fa.freeArt(); live = null; R = null; } };
  return R;
}
let A2 = null;

// ---------- what moves: the screens, the hoops' rims, the claws ----------
let live = null, scrMat = null, cv = null, G = null, scrT = 0, demos = null;
const CELL = 320, ROW = 240; // the sheet: five screens in a row
function buildLive(g) {
  cv = document.createElement('canvas'); cv.width = CELL * 5; cv.height = ROW; G = cv.getContext('2d'); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  scrMat = new THREE.MeshBasicMaterial({ map: t }); scrMat.name = 'arcade:screens'; const P = [], U = [], I = [];
  for (const [x, y, z, ry, w, h, rx, c] of SCREENS) { const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), k = P.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const px = (a * w) / 2, yy = (b * h) / 2 * cx, zz = (b * h) / 2 * sx; P.push(x + px * cy + zz * sy, y + yy, z - px * sy + zz * cy); U.push((c + (a > 0 ? 0.997 : 0.003)) / 5, b > 0 ? 0.996 : 0.004); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.setIndex(I); const m = new THREE.Mesh(q, scrMat); m.name = 'screens'; g.add(m);
  demos = [new Plow(), new Rat()]; for (const d of demos) for (let i = 0; i < 400; i++) d.step(1 / 30, d.demo()); drawScreens(0);
  live = { rims: [], claws: [] };
  for (const mc of M) {
    if (mc.k === 'hoops') { const b = new Batch(); fa.rim(b, 0); const o = b.mesh({ object: true }); o.position.set(mc.x, 0, mc.z); o.rotation.y = mc.ry; g.add(o); live.rims[mc.i] = o; }
    if (mc.k === 'claw') { const rnd = seed(7 + mc.i * 31), list = []; for (let i = 0; i < 9; i++) { let x, z, ok = 0; for (let t2 = 0; t2 < 40 && !ok; t2++) { x = (rnd() - 0.5) * 0.66; z = (rnd() - 0.5) * 0.58; ok = !(x < -0.02 && z > -0.02) && list.every((o) => Math.hypot(o.x - x, o.z - z) > 0.17); } if (ok) list.push({ k: (i * 5 + mc.i * 2) % 6, x, z, ry: rnd() * 6 }); } live.claws[mc.i] = { m: mc, toys: list, o: null }; clawIdle(mc.i, g); }
  }
}
// the claw machine nobody's playing: its toys, trolley and claw in one draw
export function clawIdle(i, g = R?.group) { const c = live?.claws[i]; if (!c || !g) return; if (c.o) { g.remove(c.o); c.o.geometry.dispose(); } const b = new Batch(); for (const t of c.toys) toyInto(b, t); b.at = null; const k0 = b.parts.length; fa.clawHead(b); for (let f = 0; f < 3; f++) { const a = (f / 3) * PI * 2, n0 = b.parts.length; fa.clawFinger(b); spin(b.parts, n0, a); } for (let k = k0; k < b.parts.length; k++) { const P = b.parts[k].P; for (let j = 0; j < P.length; j += 3) { P[j + 1] += 1.6; P[j + 2] -= 0.1; } } b.cyl(0, 1.7, -0.1, 0.006, 0.18, 'steel').box(0, 1.8, -0.1, 0.09, 0.05, 0.74, 'steel', 0x8a8f96); c.o = b.mesh({ object: true }); c.o.position.set(c.m.x, 0, c.m.z); c.o.rotation.y = c.m.ry; g.add(c.o); }
function spin(parts, k0, a) { const c = Math.cos(a), s = Math.sin(a); for (let k = k0; k < parts.length; k++) for (const V of [parts[k].P, parts[k].Q]) for (let j = 0; j < V.length; j += 3) { const x = V[j], z = V[j + 2]; V[j] = x * c + z * s; V[j + 2] = -x * s + z * c; } }
function toyInto(b, t) { const k0 = b.parts.length, m = 0.62; fa.plushParts(t.k, (x, y, z, r, col, sx = 1, sy = 1, sz = 1) => b.ball(x * m, y * m, z * m, r * m, 'carpetDeep', col, { sx, sy, sz, seg: r > 0.04 ? 10 : 6, seg2: r > 0.04 ? 7 : 4 })); spin(b.parts, k0, t.ry); for (let k = k0; k < b.parts.length; k++) { const P = b.parts[k].P; for (let j = 0; j < P.length; j += 3) { P[j] += t.x; P[j + 1] += fa.CL.floor - 0.02; P[j + 2] += t.z; } } }
export const toyMesh = (t) => { const b = new Batch(); toyInto(b, { ...t, x: 0, z: 0, ry: 0 }); for (const p of b.parts) for (let j = 1; j < p.P.length; j += 3) p.P[j] -= fa.CL.floor - 0.02; return b.mesh({ object: true }); };
function drawScreens(t) {
  if (!G) return; const cell = (i, fn) => { G.save(); G.translate(i * CELL, 0); G.beginPath(); G.rect(0, 0, CELL, ROW); G.clip(); G.scale(CELL / SW, ROW / SH); fn(G); G.restore(); };
  cell(0, (g) => { demos[0].draw(g); if (t % 14 < 4) title(g, 'MAYFLY PLOW', 'INSERT $2', t); }); cell(1, (g) => { demos[1].draw(g); if ((t + 7) % 14 < 4) title(g, 'RIVER RAT RUN', 'INSERT $2', t); }); cell(2, (g) => { roodCard(g, t); if ((t + 3) % 12 < 6) title(g, 'ROODHOUSE TOWN 5', 'INSERT $2', t); });
  cell(3, (g) => { // Combine Derby: a gravel road between corn rows, out of order today
    g.fillStyle = '#ffb45a'; g.fillRect(0, 0, 320, 110); g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(160, 100, 26, 0, 7); g.fill(); g.fillStyle = '#5a7a2a'; g.fillRect(0, 106, 320, 134); const b = Math.sin(t * 0.7) * 40; for (let i = 0; i < 26; i++) { const p = ((i / 26 + t * 0.5) % 1) ** 2.2, yy = 108 + p * 132, w = 6 + p * 190, cx = 160 + b * (1 - p); g.fillStyle = Math.floor(i) % 2 ? '#b89a6a' : '#a88a5c'; g.fillRect(cx - w, yy, w * 2, 3 + p * 12); for (const s of [-1, 1]) { g.fillStyle = '#3f6a1e'; g.fillRect(cx + s * (w + 8 + p * 30) - 3 - p * 12, yy - 10 - p * 60, 6 + p * 24, 10 + p * 62); g.fillStyle = '#ffd23f'; g.fillRect(cx + s * (w + 8 + p * 30) - 1 - p * 3, yy - 5 - p * 34, 2 + p * 6, 3 + p * 12); } }
    g.fillStyle = '#2e8a34'; g.fillRect(124, 176, 72, 44); g.fillStyle = '#ffd23f'; g.fillRect(118, 214, 14, 18); g.fillRect(188, 214, 14, 18); g.fillStyle = '#9fdcff'; g.fillRect(138, 160, 44, 20); g.fillStyle = '#111'; g.fillRect(114, 206, 10, 26); g.fillRect(196, 206, 10, 26); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, 320, 24); g.font = '900 16px Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe14a'; g.fillText(Math.sin(t * 3) > 0 ? 'COMBINE DERBY' : 'SORRY: OUT OF ORDER', 160, 13); });
  cell(4, (g) => { // your bests
    g.fillStyle = '#0a0620'; g.fillRect(0, 0, 320, 240); g.strokeStyle = '#ff3fa4'; g.lineWidth = 4; g.strokeRect(5, 5, 310, 230); g.font = '900 25px Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe14a'; g.fillText('YOUR BEST SCORES', 160, 28); g.font = '800 19px "Barlow Condensed", sans-serif';
    [['Mayfly Plow', 'arc:plow'], ['River Rat Run', 'arc:rat'], ['Alley Roll', 'arc:skee'], ['Levee Hoops', 'arc:hoops'], ['Whack-A-Carp', 'arc:whack'], ['Toys clawed', 'arc:toys']].forEach(([n, id], i) => { const yy = 60 + i * 27; g.textAlign = 'left'; g.fillStyle = ['#2ee6ff', '#ff3fa4', '#5cff6a'][i % 3]; g.fillText(n, 22, yy); g.textAlign = 'right'; g.fillStyle = '#fff'; g.fillText((best(id) ?? 0).toLocaleString('en-US'), 298, yy); }); g.textAlign = 'center'; g.fillStyle = '#ffb84a'; g.fillText(`TICKETS  ${tickets().toLocaleString('en-US')}`, 160, 222); });
  if (scrMat) scrMat.map.needsUpdate = true;
}

// ---------- the people: kids and teens at the machines, somebody at each counter (not in R.people: nobody shoots kids) ----------
function buildPeople(g, site, y) {
  const L = [], put = (x, z, ry, look, s, st, spd = 1) => { const ch = makeCharacter(look, { now: 1 }); ch.g.position.set(x, 0, z); ch.g.rotation.y = ry; ch.g.scale.setScalar(s); g.add(ch.g); L.push({ ch, st, x, z, spd }); boxHead(ch, s); };
  const kid = (sd, girl) => { const r = seed(sd + (site === ARCADES[0] ? 0 : 500)), l = randomLook(r, { female: girl, old: false }); l[1] = girl ? 3 : 0; l[2] = girl ? 11 : 10; l[4] = girl ? [8, 11, 18, 9][sd % 4] : [1, 4, 22, 14][sd % 4]; l[5] = [2, 5, 1, 3, 6][sd % 5]; l[6] = [1, 6, 7, 1][sd % 4] || l[6]; l[7] = sd % 12; l[16] = 0; l[17] = 0; return l; };
  const play = (i, sd, girl, s, act = 'joystick') => { const m = M[i], [x, z] = at(m, act === 'claw' ? 0.12 : 0, s < 0.85 ? 0.68 : 0.74); put(x, z, m.ry + PI, kid(sd, girl), s, () => ({ act: { n: act, k: 0 } })); m.taken = true; };
  play(1, 3, false, 0.86); play(4, 8, true, 0.8); play(5, 12, false, 0.9); play(9, 5, true, 0.92); play(12, 21, false, 0.78); play(15, 30, false, 0.88);
  { const m = M.find((q) => q.k === 'claw' && q.i === 2), [x, z] = at(m, 0.12, 0.8); put(x, z, m.ry + PI, kid(14, true), 0.82, () => ({ act: { n: 'claw', k: 0 } })); m.taken = true; }
  { const m = M.find((q) => q.k === 'skee' && q.i === 0), [x, z] = at(m, 0, 1.8); let t = 2; put(x, z, PI, kid(17, false), 0.84, (dt) => { t += dt; const k = t % 4.2; return { act: { n: 'skee', k: k < 1.3 ? k / 1.3 : 0 } }; }); m.taken = true; }
  put(1.6 - 1.5, 0.4, PI / 2, kid(24, true), 0.88, () => ({ act: { n: 'joystick', k: 0 } })); put(1.6 + 1.5, 0.4, -PI / 2, kid(27, false), 0.9, () => ({ act: { n: 'joystick', k: 0 } }));
  put(-0.5, 4.3, 0.9, kid(33, true), 0.93, () => ({ chat: true })); put(0.3, 4.95, 0.9 + PI, kid(35, false), 0.95, () => ({ chat: true }));
  const staff = (sd, col) => { const l = normLook(roleLook('clerk', seed(sd))).slice(); l[6] = 3; l[7] = col; l[13] = HATS.indexOf('cap'); l[14] = col; return l; };
  put(PC.x + 0.6, PC.z - 0.85, 0, staff(5 + site.x % 7, 9), 1, () => ({ look: Math.sin(performance.now() / 1300) * 0.5 })); put(SB.x + 0.9, SB.z + 0.75, PI, staff(9 + site.x % 5, 7), 1, () => ({ look: Math.sin(performance.now() / 1500 + 2) * 0.5 }));
  put(6.4, 2.95, -2.5, randomLook(seed(77)), 1, () => ({ phone: true, look: 0.2 }));
  return L;
}
const boxHead = (ch, s) => { if (s < 0.95 && ch.bones?.head) ch.bones.head.scale.setScalar(1 + (0.95 - s) * 0.9); }; // (a child's head is bigger for their height)

// ---------- the fronts on the street ----------
function buildFront(site) {
  const [x, z] = site.front, h = site === ARCADES[0] ? 0 : site.face - PI, y = W.groundHeight(x + Math.sin(h) * 1.2, z + Math.cos(h) * 1.2);
  zone({ id: site.owner + '-f', x: site.x, z: site.z, near: 420, far: 620, build(g) {
    const F = new Fit(), o = new THREE.Group(); o.position.set(x, y, z); o.rotation.y = h; o.userData.live = true; const wd = 9.6, ink = parseInt(site.sign[2].slice(1), 16), ne = parseInt(site.sign[1].slice(1), 16);
    F.box(0, 1.9, -0.02, wd, 5.0, 0.24, 'powder', ink, { bevel: 0.02 }).box(0, 4.44, 0.1, wd + 0.2, 0.14, 0.44, 'steel', 0x8a8f96).box(0, 0.05, 0.12, wd, 0.5, 0.08, 'concrete', 0x8a8780, { bevel: 0.01 });
    for (const s of [-1, 1]) { F.box(s * 0.52, 1.3, 0.12, 0.98, 2.4, 0.05, 'steel', 0x3a3d44, { bevel: 0.006 }).box(s * 0.52, 1.36, 0.148, 0.8, 2.1, 0.008, 'powder', 0x160b30, { bevel: 0 }).rod([s * 0.13, 1.0, 0.2], [s * 0.13, 1.5, 0.2], 0.016, 'steel').box(s * 1.1, 1.36, 0.16, 0.1, 2.6, 0.12, 'steel', 0x8a8f96); F.box(s * 2.98, 1.62, 0.12, 3.3, 2.0, 0.05, 'steel', 0x3a3d44, { bevel: 0.006 }).box(s * 2.98, 1.62, 0.148, 3.14, 1.84, 0.008, 'powder', 0x1a0c3a, { bevel: 0 }); F.glowBox(s * 4.72, 1.95, 0.13, 0.07, 4.5, 0.05, ne).glowBox(s * 2.98, 2.72, 0.17, 3.2, 0.035, 0.03, ne); F.glowBox(s * 1.1, 1.36, 0.232, 0.03, 2.5, 0.02, ne); }
    F.box(0, 2.72, 0.16, 2.3, 0.1, 0.14, 'steel', 0x8a8f96); F.done(o); g.add(o);
    const pl = (tex, w, hh, px, py, pz) => { const m = new THREE.MeshBasicMaterial({ map: tex }); m.userData.own = true; const q = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), m); q.position.set(px, py, pz); o.add(q); };
    pl(canvasTex(1024, 176, (c) => { const gr = c.createLinearGradient(0, 0, 0, 176); gr.addColorStop(0, '#0c0622'); gr.addColorStop(1, site.sign[2]); c.fillStyle = gr; c.fillRect(0, 0, 1024, 176); c.font = '900 120px Impact, "Arial Black", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = '#ff3fa4'; c.lineWidth = 16; c.strokeText(site.sign[0], 512, 80, 940); c.fillStyle = site.sign[1]; c.fillText(site.sign[0], 512, 80, 940); c.font = '800 30px "Barlow Condensed", Arial, sans-serif'; c.fillStyle = '#fff'; c.fillText(site === ARCADES[0] ? 'FAMILY FUN CENTER · GAMES · PRIZES · SNACKS' : 'GAMES · PRIZES · SNACKS · OPEN LATE', 512, 154, 900); for (let i = 0; i < 40; i++) { c.fillStyle = i % 2 ? '#ffe9a0' : '#ff9ad0'; for (const yy of [8, 168]) { c.beginPath(); c.arc(14 + i * 25.5, yy, 5, 0, 7); c.fill(); } } }), 8.0, 1.375, 0, 3.6, 0.13);
    // through the windows: the glow of the machines
    const win = canvasTex(512, 300, (c) => { c.fillStyle = '#12082c'; c.fillRect(0, 0, 512, 300); for (let i = 0; i < 9; i++) { const px = 8 + i * 56, k = ['#ff8a2a', '#ff3fa4', '#5cff6a', '#2ee6ff'][i % 4]; c.fillStyle = '#07040f'; c.fillRect(px, 70, 46, 230); c.fillStyle = k; c.fillRect(px + 3, 76, 40, 18); const q = c.createRadialGradient(px + 23, 128, 2, px + 23, 128, 40); q.addColorStop(0, k); q.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = 0.55; c.fillStyle = q; c.fillRect(px - 20, 86, 86, 90); c.globalAlpha = 1; c.fillStyle = ['#8fd0ff', '#ffd06a', '#7ae08a'][i % 3]; c.fillRect(px + 7, 108, 32, 26); c.fillStyle = k; c.fillRect(px + 2, 100, 2, 190); } c.fillStyle = '#05030c'; for (const [a, b] of [[90, 1], [250, 0.86], [400, 0.94]]) { c.beginPath(); c.arc(a, 158 + (1 - b) * 90, 17 * b, 0, 7); c.fill(); c.fillRect(a - 20 * b, 176 + (1 - b) * 90, 40 * b, 130); } c.fillStyle = 'rgba(255,255,255,.07)'; c.beginPath(); c.moveTo(60, 0); c.lineTo(150, 0); c.lineTo(40, 300); c.lineTo(-50, 300); c.fill(); c.beginPath(); c.moveTo(330, 0); c.lineTo(370, 0); c.lineTo(250, 300); c.lineTo(210, 300); c.fill(); });
    for (const s of [-1, 1]) pl(win, 3.1, 1.8, s * 2.98, 1.62, 0.154); pl(canvasTex(256, 128, (c) => { c.fillStyle = '#0a0620'; c.fillRect(0, 0, 256, 128); c.strokeStyle = '#5cff6a'; c.lineWidth = 6; c.strokeRect(8, 8, 240, 112); c.font = '900 66px Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#5cff6a'; c.fillText('OPEN', 128, 68); }), 0.6, 0.3, 0.52, 1.75, 0.156);
    return [solid(x, z, wd / 2, 0.2, y - 1, y + 4.6, h)];
  } });
}

// ---------- in, near, play ----------
export function init(ctx, payOut) {
  C = ctx; pay = payOut; for (const s of ARCADES) { buildFront(s); }
  for (let k = 0; k < fa.PLUSH.length; k++) registerProp('plush' + k, ['forearmL', [0.02, -0.14, 0.1], [0, 0.4, 0]], () => fa.plushMesh(new Batch(), k, 1.15));
}
function enter(s) { C.enterRoom(() => build(s), { x: s.x, z: s.z + HD - 2.2, h: PI }, { x: s.x, z: s.z, h: s.face + PI }); }
export const inside = () => (R && interior.room === R ? R : null);
export function near(me) {
  if (!inside()) { if (C.room()) return null; for (const s of ARCADES) if (Math.hypot(me.x - s.x, me.z - s.z) < 2.6) return { kind: 'arcdoor', hint: `Press <kbd>E</kbd> to go into ${s.n}`, use: () => enter(s) }; return null; }
  if (playing) return null; const lx = me.x - R.x, lz = me.z - R.z;
  if (Math.abs(lx - PC.x) < PC.L / 2 && lz > PC.z && lz < PC.z + 1.6) return { kind: 'arc', hint: 'Press <kbd>E</kbd> to trade tickets for prizes', use: prizes };
  if (Math.abs(lx - SB.x) < SB.L / 2 && lz < SB.z && lz > SB.z - 1.5) return { kind: 'arc', hint: 'Press <kbd>E</kbd> to order at the snack bar', use: snacks };
  let b = null, bd = 9; for (const m of M) { const [x, z] = at(m, m.at[0], m.at[1]), d = Math.hypot(lx - x, lz - z); if (d < m.r + 0.12 && d < bd) { bd = d; b = m; } } if (!b) return null;
  if (b.taken) return { kind: 'arc', hint: 'Somebody is playing this one', use: () => C.flash('Somebody is playing this one: try the next') };
  return { kind: 'arc', hint: `Press <kbd>E</kbd> to play ${NAMES[b.k]} ($${PLAY})`, use: () => play(b) };
}
const GAME = { skee: 'skee', hoops: 'hoops', whack: 'whack', claw: 'claw', plow: 'cabinet', rat: 'cabinet' };
function play(m) {
  if (m.k === 'rood') { rood(m); return; }
  playing = m; const [sx, sz] = at(m, m.at[0], m.at[1]);
  const fr = frameOf(R.x + m.x, R.y, R.z + m.z, m.ry);
  C.start(GAME[m.k], { fr, group: R.group, m, live, price: PLAY, camera: C.camera, toyCount: () => best('arc:toys') || 0, stand: { x: R.x + sx, y: R.y, z: R.z + sz, h: m.ry + PI }, title: { skee: 'Alley Roll', hoops: 'Levee Hoops', whack: 'Whack-A-Carp', claw: 'Catfish Claw', plow: 'Mayfly Plow', rat: 'River Rat Run' }[m.k], sub: R.site.n, clawIdle, toyMesh,
    best: best('arc:' + m.k), tickets, done: (score, n) => { const rec = score > 0 && record('arc:' + m.k, score); if (n > 0) addTickets(n); return { rec, best: best('arc:' + m.k), tickets: tickets() }; }, toy: (k) => { giveToy(k); record('arc:toys', (best('arc:toys') || 0) + 1); } }).catch((e) => console.warn('arcade', m.k, e)).finally(() => { playing = null; });
}
function rood(m) { // James Roodhouse Town 5, on the cabinet's own screen (main.js runs it like the TV at home)
  if (!C.roodhouse || !C.pay(PLAY, 'Arcade')) { C.flash(`It takes $${PLAY}`); return; }
  playing = m; const fr = frameOf(R.x + m.x, R.y, R.z + m.z, m.ry), S = fa.CAB, w = fr.pt(...S.scr), scr = new THREE.Mesh(new THREE.PlaneGeometry(S.sw, S.sh), new THREE.MeshBasicMaterial({ color: 0 })), n = Math.sin(-S.rx); scr.position.set(m.x + Math.sin(m.ry) * (S.scr[2] + 0.004), S.scr[1], m.z + Math.cos(m.ry) * (S.scr[2] + 0.004)); scr.rotation.set(0, m.ry, 0, 'YXZ'); scr.rotation.x = S.rx; R.group.add(scr);
  const [sx, sz] = at(m, -0.02, 0.76), c = fr.pt(0.05, S.scr[1] + 0.3, 0.72 + n * 0.2); shown(false);
  C.roodhouse(scr, { x: R.x + sx, y: R.y, z: R.z + sz, h: m.ry + PI, cam: c, look: [w[0], w[1] - 0.02, w[2]] }).then((cash) => { const t = Math.min(60, Math.round((cash || 0) / 60)); if (t > 0) { addTickets(t); C.feed(`🎟 ${t} tickets from James Roodhouse Town 5`); } record('arc:rood', cash || 0); }).finally(() => { playing = null; shown(true); scr.parent?.remove(scr); scr.geometry.dispose(); scr.material.dispose(); });
}
// ---------- the counters ----------
const T = (n) => `${n.toLocaleString('en-US')} 🎟`;
function prizes() {
  const list = () => {
    const have = tickets(), me = C.me(), L = normLook(me.look), row = (label, sub, n, fn, ok = () => true) => ({ label, sub: have < n ? `${sub ? sub + ' · ' : ''}${T(n - have)} more needed` : sub, tag: T(n), ok: () => have >= n && ok(), act: () => { if (tickets() < n) return; if (fn() === false) return; addTickets(-n); C.chime?.(); } });
    const wear = (label, n, set) => row(label, 'You put it on', n, () => { const l = normLook(C.me().look).slice(); for (const [k, v] of set) l[k] = v; C.setLook(l); }, () => set.some(([k, v]) => L[k] !== v));
    const cash = (n, amt) => row(`Gift card: $${amt}`, `Cash it here. $${pay.left()} left to win today`, n, () => { const p = pay.out(amt); if (!p) { C.flash('No more gift cards today: come back tomorrow'); return false; } }, () => pay.left() > 0);
    return [row('Sour gummy catfish', 'A little health back', 25, () => { me.hp = Math.min(100, me.hp + 12); }, () => me.hp < 100), ...fa.PLUSH.map((n, k) => row(`Plush ${n.toLowerCase()}`, 'Carry it from the I menu, Arcade toys', 220, () => giveToy(k))),
      wear('Arcade cap', 180, [[13, HATS.indexOf('cap')], [14, 9]]), wear('Bucket hat', 260, [[13, HATS.indexOf('bucket')], [14, 13]]), wear('Trucker hat', 260, [[13, HATS.indexOf('trucker')], [14, 5]]), wear('Cowboy hat', 420, [[13, HATS.indexOf('cowboy')], [14, 12]]), wear('Neon shades', 150, [[15, GLASSES.indexOf('shades')]]),
      cash(250, 20), cash(1000, 100), cash(2200, 250), ...toyList().filter((t) => t.n > 1 || !t.on).map((t) => ({ label: `Trade in a plush ${t.name.toLowerCase()}`, sub: `You have ${t.n}`, tag: `+${T(90)}`, act: () => { const o = toys(); if (!(o.n[t.k] > 0)) return; o.n[t.k]--; if (o.c === t.k && !o.n[t.k]) o.c = -1; write('tat-plush', o); held = -2; addTickets(90); C.chime?.(); } }))];
  };
  C.shop('Prize counter', list(), () => { const s = document.querySelector('#shop .shopSub span'); if (s) s.textContent = `You have ${T(tickets())}`; return list(); }, { sub: `You have ${T(tickets())}`, close: 'Leave' });
}
function snacks() {
  const heal = (n) => () => { const me = C.me(); me.hp = Math.min(100, me.hp + n); C.act?.('eat', 1.6); };
  const it = () => [['Slice of taco pizza', 'A Quad Cities kind of slice', 6, 40], ['Walking taco', 'Chili and cheese in the chip bag', 5, 35], ['Soft pretzel', 'With mustard', 4, 25], ['Blue slush', 'Turns your tongue blue', 3, 15], ['Popcorn', 'A big paper bag of it', 3, 12]].map(([label, sub, price, h]) => ({ label, sub: `${sub} · +${h} health`, price, ok: () => C.me().hp < 100, buy: heal(h) }));
  C.shop('Snack Shack', it(), it, { sub: 'Health back while you wait for a machine', cash: true });
}
export function tick(dt, me) {
  holdToy(me); if (!inside()) return; const t = performance.now() / 1000; scrT -= dt;
  const slow = plainShapes ? 0.25 : 0.1; if (scrT <= 0) { for (const d of demos) { d.step(slow > 0.2 ? 0.1 : slow, d.demo()); if (d.over) d.reset(); } scrT = slow; drawScreens(t); }
  for (const p of R.crowd) { const dd = Math.hypot(me.x - R.x - p.x, me.z - R.z - p.z); p.acc = (p.acc || 0) + dt; if (dd > 9 && p.acc < 0.05) continue; animateCharacter(p.ch, p.acc, p.st(p.acc)); boxHead(p.ch, p.ch.g.scale.x); p.acc = 0; }
}
export const busy = () => !!playing;
export const lostToys = () => { held = -2; };
export const machines = () => M, spots = { prize: [PC.x, PC.z + 0.8], snack: [SB.x, SB.z - 0.8] };
export const buildRoom = (site, scene) => { C ||= { scene }; return build(site); }; // (scene: the look checker builds it before play)
