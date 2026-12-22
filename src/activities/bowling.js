// Highland Park Bowl (Moline, an independent alley, so its real name): E at its door walks you into the alley, a room built
// 400 m under the street like the casino rooms (interiors.js enterOwn): six lanes with pins, ball returns, the score
// monitors, a counter and the neon sign. E on a lane's approach plays a game (src/minigames/bowling.js); the exit by the
// door takes you back out (main.js useStore -> leaveRoom).
import * as THREE from 'three';
import * as W from '../world.js';
import { addBoxes, removeBoxes, makeBox } from '../city/collide.js';
import { addDoor } from '../city/doors.js';
import * as interior from '../interiors.js';
import { canvasTex } from './kit.js';
import * as D2 from '../decor.js';
import { Fit, seed } from '../fit.js';
import * as fs from '../fitshop.js';
import * as fb from '../fitbiz.js';
import { bowlDone } from './index.js';

// the door: the front of the alley's building on 24th Ave's north side (the map's POI sits in its lot)
export const DOOR = { x: 8317, z: 3847, face: 0, n: 'Highland Park Bowl' }; // (the building's north face is z 3850; face: the way you look walking in, south)
const DEPTH = 400, HW = 13, HD = 16, CH = 4.2, LANES = 6;
let C = null, R = null, playing = false;
export function init(ctx) { C = ctx; addDoor(DOOR.x, DOOR.z, 3); }

const laneX = (i) => -HW + 3 + i * ((HW * 2 - 6) / (LANES - 1)); // lane i's middle (local x)
const APPROACH_Z = HD - 7.5; // the foul line area (local z); the pins are towards -z

const fsAt = (F, x, fn) => F.at(x, 0, 0, fn);
export function build() {
  if (R) return R;
  const y = W.groundHeight(DOOR.x, DOOR.z) - DEPTH, owner = 'act-bowl', boxes = [];
  const g = new THREE.Group(); g.position.set(DOOR.x, y, DOOR.z); C.scene.add(g);
  const solid = (x, z, sx, sz, h) => boxes.push(makeBox(DOOR.x + x, DOOR.z + z, 1, 0, sx / 2, sz / 2, y - 1, h + 1));
  const wall = (sx, sz, x, z) => solid(x, z, sx, sz, CH);
  wall(HW * 2, 0.3, 0, -HD); wall(0.3, HD * 2, -HW, 0); wall(0.3, HD * 2, HW, 0); wall(HW - 1, 0.3, -(HW + 1) / 2, HD); wall(HW - 1, 0.3, (HW + 1) / 2, HD); // (the door's gap in the middle of the front wall)
  const F = new Fit(), PI = Math.PI, WX = HW - 0.15, D = HD - 0.15, rnd = seed(9), PK = 0xff3fa4, CY = 0x2ee6ff, VI = 0x7a4cff, len = HD * 2 - 10, z1 = 6; // (the lanes run from the back wall to z1)
  F.shell({ w: WX * 2, d: D * 2, h: CH, floor: null, sides: 'nsew', wall: { all: ['plaster', 0x3a3170], n: ['powder', 0x0e0e14] }, ceil: ['ceiling', 0x2a2a38], base: ['powder', 0x15151c], dado: [1.0, 'carpet', 0x241c50, undefined, ['steel', 0x9aa0a8]] });
  F.sheet([-WX, 0, D], [WX * 2, 0, 0], [0, 0, -(D - 8.9)], 'carpetDeep', 0x2c2468); F.sheet([-WX, 0, 8.9], [WX * 2, 0, 0], [0, 0, -2.9], 'woodFloor', 0xb98a55); F.sheet([-WX, -0.09, z1], [WX * 2, 0, 0], [0, 0, -(z1 + D)], 'powder', 0x14141c); // carpet, the approaches, the pit the lanes stand in
  F.box(0, 0.006, 8.9, WX * 2, 0.012, 0.06, 'steel', 0x9aa0a8, { bevel: 0 });
const cn = Math.floor(WX * 1.96 / 0.62), cm = Math.floor((D - 9.5) / 0.62); for (let i = 0; i < cn * cm; i++) { const x = -WX * 0.98 + (i % cn + 0.5 + (rnd() - 0.5) * 0.45) * 0.62, z = 9.2 + (Math.floor(i / cn) + 0.5 + (rnd() - 0.5) * 0.45) * 0.62, c = [PK, CY, 0xffe14a, VI, 0x3ad08a][i % 5], q = 0.03 + rnd() * 0.06, h = 0.005 + (i % 3) * 0.002; if (i % 3) F.cyl(x, h / 2, z, q, h, 'carpet', c, { seg: 9 }); else F.box(x, h / 2, z, q * 4, h, 0.03, 'carpet', c, { ry: rnd() * 3, bevel: 0 }); } // the carpet's confetti
  // the lanes: boards, arrows and dots, gutters, caps between them with LED lines, the pin decks and the pins
  const pin = new THREE.LatheGeometry([[0.001, 0], [0.026, 0], [0.034, 0.03], [0.058, 0.115], [0.055, 0.17], [0.03, 0.245], [0.0235, 0.275], [0.032, 0.335], [0.026, 0.37], [0.001, 0.382]].map((q) => new THREE.Vector2(...q)), 12);
  const cap = (x0, x1) => { const m = (x0 + x1) / 2, w = x1 - x0; if (w < 0.02) return; F.box(m, 0.03, (z1 - D) / 2, w, 0.2, z1 + D, 'powder', 0x1d1a36, { bevel: 0.008 }); if (w > 0.7) for (const s of [-1, 1]) F.glowBox(m + s * (w / 2 - 0.12), 0.137, (z1 - D) / 2, 0.035, 0.014, z1 + D - 0.2, s > 0 ? CY : PK); };
  cap(-WX, laneX(0) - 0.79); for (let i = 0; i < LANES; i++) cap(laneX(i) + 0.79, i < LANES - 1 ? laneX(i + 1) - 0.79 : WX);
  for (let i = 0; i < LANES; i++) {
    const x = laneX(i), zc = -HD + len / 2; F.box(x, -0.02, (z1 - D) / 2, 1.06, 0.12, z1 + D, 'woodFloor', 0xd2a468, { bevel: 0.004, ry: 0 });
    for (const s of [-1, 1]) F.box(x + s * 0.66, -0.055, (z1 - D) / 2, 0.23, 0.03, z1 + D, 'powder', 0x24252c, { bevel: 0 }).box(x + s * 0.545, 0.0, (z1 - D) / 2, 0.012, 0.09, z1 + D, 'wood', 0x6a4526, { bevel: 0 });
    F.box(x, 0.041, z1 - 0.06, 1.06, 0.004, 0.05, 'powder', 0x141414, { bevel: 0 }); for (let k = 0; k < 7; k++) { const q = Math.abs(k - 3), ax = x + (k - 3) * 0.13, az = z1 - 4.9 + q * 0.26; for (const s of [-1, 1]) F.box(ax + s * 0.018, 0.0415, az, 0.02, 0.003, 0.14, 'powder', 0x5a2408, { bevel: 0, ry: s * 0.28 }); if (k !== 3) F.cyl(ax, 0.0415, z1 - 2.2, 0.014, 0.003, 'powder', 0x5a2408, { seg: 10 }); F.cyl(ax, 0.0015, z1 + 1.4, 0.016, 0.003, 'powder', 0x5a2408, { seg: 10 }); }
    solid(x, zc - 1, 1.6, len - 2, 0.15); // (you can't walk down the lane)
    F.box(x, 0.044, -HD + 1.2, 1.05, 0.008, 1.7, 'wood', 0xe0c08c, { bevel: 0 }); for (let r = 0; r < 4; r++) for (let k = 0; k <= r; k++) { const px = x + (k - r / 2) * 0.3, pz = -HD + 1.75 - r * 0.26; F.geo(pin, px, 0.047, pz, 'powder', 0xf6f5ef); for (const q of [0.262, 0.292]) F.cyl(px, 0.047 + q, pz, 0.0275, 0.011, 'powder', 0xc62828, { seg: 12 }); }
    F.box(x, 0.75, -HD + 0.35, 1.5, 1.4, 0.05, 'fabric', 0x101014).lamp(x, 1.25, -HD + 1.9, 0xf6f0ff, 0.9, 1.5).glowBox(x, 1.62, -HD + 2.0, 1.3, 0.05, 0.08, 0xffffff);
  }
  // the masking units over the pin decks: a painted river at sunset with the bridges, one wall-wide print
  for (let i = 0; i <= LANES; i++) { const x0 = i ? laneX(i - 1) + 0.8 : -WX, x1 = i < LANES ? laneX(i) - 0.8 : WX; F.box((x0 + x1) / 2, 0.75, -HD + 2.5, x1 - x0, 1.3, 0.9, 'powder', 0x17142c, { bevel: 0.01 }); }
  F.box(0, 2.42, -HD + 2.5, WX * 2, 2.05, 0.9, 'powder', 0x17142c, { bevel: 0 }).glowBox(0, 1.372, -HD + 2.97, WX * 2, 0.035, 0.03, PK).glowBox(0, 3.47, -HD + 2.97, WX * 2, 0.035, 0.03, CY); F.box(0, 3.75, -HD + 2.5, WX * 2, 0.6, 0.9, 'powder', 0x0e0d1a, { bevel: 0 });
  const plane = (m, w, h, x, yy, z, ry) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, yy, z); o.rotation.y = ry; g.add(o); return o; };
  const art = canvasTex(1024, 82, (c) => { const s = c.createLinearGradient(0, 0, 0, 82); s.addColorStop(0, '#2a1060'); s.addColorStop(0.45, '#c0357a'); s.addColorStop(0.62, '#ffae52'); s.addColorStop(0.63, '#25124e'); s.addColorStop(1, '#0e0a2a'); c.fillStyle = s; c.fillRect(0, 0, 1024, 82); c.fillStyle = '#ffe9a0'; c.beginPath(); c.arc(512, 51, 19, PI, 0); c.fill(); c.fillStyle = 'rgba(255,190,110,.55)'; for (let i = 0; i < 8; i++) c.fillRect(490 + i * 2, 54 + i * 3.4, 44 - i * 4, 1.4); c.strokeStyle = '#120828'; c.lineWidth = 2.4; for (const bx of [200, 330, 694, 824]) { c.beginPath(); c.arc(bx, 60, 40, PI * 1.08, PI * 1.92); c.stroke(); for (let k = -30; k <= 30; k += 10) { c.lineWidth = 1; c.beginPath(); c.moveTo(bx + k, 51); c.lineTo(bx + k, 60 - Math.sqrt(Math.max(0, 1600 - k * k))); c.stroke(); } c.lineWidth = 2.4; } c.fillStyle = '#120828'; c.fillRect(140, 50, 270, 3); c.fillRect(634, 50, 270, 3); for (let i = 0; i < 60; i++) { const w = 6 + ((i * 7) % 9), h = 4 + ((i * 13) % 17); if (i < 11 || i > 48) c.fillRect(i * 17.2, 52 - h, w + 4, h); } c.fillStyle = '#fff'; for (let i = 0; i < 70; i++) c.fillRect((i * 97) % 1024, (i * 31) % 24, 1.2, 1.2); });
  plane(new THREE.MeshBasicMaterial({ map: art }), WX * 2, 2.02, 0, 2.42, -HD + 2.955, 0);
  // a score screen hung over each approach
  const mon = canvasTex(256, 768, (c) => { for (let i = 0; i < LANES; i++) { const o = i * 128; c.fillStyle = '#04122b'; c.fillRect(0, o, 256, 128); c.fillStyle = i % 2 ? '#7a1f6a' : '#14507a'; c.fillRect(0, o, 256, 34); c.fillStyle = '#fff'; c.font = '900 26px "Barlow Condensed", sans-serif'; c.textAlign = 'left'; c.fillText(`LANE ${i + 1}`, 10, o + 26); c.textAlign = 'right'; c.fillText('OPEN BOWL', 246, o + 26); for (let k = 0; k < 10; k++) for (let r = 0; r < 2; r++) { c.strokeStyle = '#3a6a9a'; c.lineWidth = 1.5; c.strokeRect(40 + k * 21, o + 44 + r * 38, 20, 30); c.fillStyle = '#ffe14a'; c.font = '700 13px sans-serif'; c.textAlign = 'center'; if ((k * 7 + r * 3 + i) % 11 > 2 && k < 7) c.fillText(['X', '9/', '8-', '7/', '72', '9-'][(k * 5 + r + i) % 6], 50 + k * 21, o + 64 + r * 38); } c.fillStyle = '#8fd0ff'; c.font = '800 13px sans-serif'; c.textAlign = 'left'; ['AL', 'DEB'].forEach((n, r) => c.fillText(n, 8, o + 64 + r * 38)); } });
  const mm = new THREE.MeshBasicMaterial({ map: mon }); for (let i = 0; i < LANES; i++) { const x = laneX(i), z = APPROACH_Z + 0.2; const o = plane(mm, 1.4, 0.7, x, CH - 1.0, z + 0.052, 0), U = o.geometry.attributes.uv; for (let k = 0; k < 4; k++) U.setY(k, 1 - (i + 1 - U.getY(k)) / LANES); F.box(x, CH - 1.0, z, 1.5, 0.8, 0.09, 'powder', 0x101116, { bevel: 0.01 }); for (const s of [-0.5, 0.5]) F.rod([x + s, CH - 0.6, z], [x + s, CH, z], 0.014, 'steel', 0x5a5f66, 6); }
  // a ball return between each pair of lanes
  for (let i = 0; i < LANES; i += 2) { const rx = (laneX(i) + laneX(i + 1)) / 2, z = APPROACH_Z + 1.5; solid(rx, z, 0.6, 2.2, 0.9);
    F.box(rx, 0.32, z, 0.5, 0.64, 1.9, 'powder', 0x221d44, { bevel: 0.05 }).box(rx, 0.7, z, 0.62, 0.12, 2.15, 'steel', 0x9aa0a8, { bevel: 0.03 }).box(rx, 0.86, z - 0.9, 0.56, 0.36, 0.36, 'powder', 0x221d44, { bevel: 0.06 }).glowBox(rx, 0.45, z + 0.965, 0.34, 0.06, 0.02, PK); for (const s of [-1, 1]) { F.rod([rx + s * 0.2, 0.79, z - 0.7], [rx + s * 0.2, 0.79, z + 1.02], 0.018, 'steel', null, 8).glowBox(rx + s * 0.256, 0.45, z, 0.02, 0.05, 1.6, CY); }
    for (let k = 0; k < 10; k++) { const c = [0x1565c0, 0xc62828, 0x6a1b9a, 0xe08a1a, 0x1b8f5a, 0x202026, 0xd81b7a, 0x00a0b0, 0x8a1520, 0x3a3ac0][(k + i * 3) % 10], bx = rx + (k % 2 ? 0.115 : -0.115), bz = z - 0.55 + Math.floor(k / 2) * 0.225 + (k % 2) * 0.02; F.ball(bx, 0.862, bz, 0.107, 'marble', c, { seg: 20, seg2: 14 }); for (const [a, q] of [[0, 0], [0.034, 0.01], [0.014, 0.04]]) F.cyl(bx + a - 0.01, 0.964, bz + q - 0.01, 0.009, 0.008, 'powder', 0x08080a, { seg: 8 }); } }
  // the settees round each pair of lanes, with a table
  for (let i = 0; i < LANES; i += 2) { const x = (laneX(i) + laneX(i + 1)) / 2; solid(x, APPROACH_Z + 4.2, 3.4, 0.8, 0.5); F.at(x, APPROACH_Z + 4.25, PI, () => { for (const s of [-1, 0, 1]) fsAt(F, s * 1.12, () => { F.box(0, 0.18, 0, 1.1, 0.36, 0.72, 'powder', 0x17142c, { bevel: 0.02 }).box(0, 0.41, 0.03, 1.1, 0.13, 0.76, 'leather', s ? 0xd8327f : 0x3a2f90, { bevel: 0.045 }).box(0, 0.72, -0.31, 1.1, 0.56, 0.15, 'leather', s ? 0xd8327f : 0x3a2f90, { bevel: 0.05, rx: -0.12 }).box(0, 0.7, -0.4, 1.12, 0.6, 0.04, 'powder', 0x17142c, { rx: -0.12 }); }); F.glowBox(0, 0.05, 0.37, 3.3, 0.02, 0.02, PK); }); }
  // the counter: shoes in their pigeonholes behind it, the till, balls to borrow on a rack, a snack bar, a trophy case
  { const cx = -HW + 4, cz = HD - 2.2; solid(cx, cz, 6, 1, 1.1);
    F.at(cx, cz, PI, () => { fs.counter(F, 6, { h: 1.08, d: 0.95, front: ['wood', 0x4a2c80], top: ['terrazzo', 0xd8d2e0] }); fs.till(F, 1.2, 1.09, 0); F.glowBox(0, 0.1, 0.462, 5.8, 0.03, 0.02, CY); for (let k = 0; k < 4; k++) F.box(-2.4 + k * 0.32, 1.12, 0.1, 0.09, 0.06, 0.26, 'leather', [0xc62828, 0x1565c0][k % 2], { bevel: 0.02 }); });
    F.at(cx - 0.35, D, PI, () => { fs.cubby(F, 5.0, rnd, { h: 2.1, d: 0.38, shoes: true }); }); F.lamp(cx, 3.1, HD - 1.4, 0xfff0e0, 0.9, 2.4); for (const s of [-2, 0, 2]) F.pendant(cx + s, CH, cz, 2.3, 0x2a1f60, 0.2, 0xffe0c0, 0.5);
    F.at(WX - 0.3, 12.6, -PI / 2, () => { for (let r = 0; r < 3; r++) { const yy = 0.3 + r * 0.36, zz = 0.1 - r * 0.1; for (const q of [-0.07, 0.07]) F.rod([-1.5, yy, zz + q], [1.5, yy, zz + q], 0.014, 'steel', null, 8); for (let k = 0; k < 11; k++) F.ball(-1.35 + k * 0.27, yy + 0.095, zz, 0.107, 'marble', [0xc62828, 0x1565c0, 0x202026, 0xe08a1a, 0x1b8f5a, 0x6a1b9a, 0x00a0b0][(k * 3 + r) % 7], { seg: 18, seg2: 12 }); } for (const s of [-1.5, 0, 1.5]) F.rod([s, 0, 0.2], [s, 1.2, -0.16], 0.024, 'steel', 0x5a5f66, 8).rod([s, 0, -0.16], [s, 1.2, -0.16], 0.024, 'steel', 0x5a5f66, 8); }); solid(WX - 0.32, 12.6, 0.6, 3.1, 1.2);
    F.at(6.2, D - 0.42, PI, () => fs.counter(F, 5.2, { h: 1.08, d: 0.8, front: ['wood', 0x8a1f5c], top: ['terrazzo', 0xd8d2e0] })); solid(6.2, D - 0.42, 5.2, 0.8, 1.1); F.at(6.2, D - 0.42, PI, () => { fs.till(F, -1.9, 1.09, 0.05); fb.snackBar(F); }); F.lamp(6.2, 2.6, D - 1.2, 0xffe0c0, 0.9, 2.2); fs.signBoard(F, 6.2, 2.75, D, PI, 4.6, 0.95, 0x17142c); plane(D2.signMat('bowlmenu', ['HOT DOG 3.50 · NACHOS 5 · PIZZA SLICE 4', 'SHOES 4 · GAME 6 · PITCHER 12'], '#17142c', '#ffe14a', 512, 96, false, '800 24px "Barlow Condensed", Arial'), 4.4, 0.82, 6.2, 2.75, D - 0.07, PI);
    F.at(-WX + 0.02, 11.6, PI / 2, () => fb.trophyShelf(F, 2.6)); F.at(WX - 0.5, 9.9, -PI / 2, () => fb.arcade(F)); solid(WX - 0.5, 9.9, 0.9, 0.8, 1.9); fs.plant(F, 1.75, D - 0.45, 1.3); fs.plant(F, -1.75, D - 0.45, 1.3); }
  // the way out, lights: cans over the concourse, coloured tubes down the lanes
  F.at(0, D, PI, () => { for (const s of [-1, 1]) F.at(s * 0.5, 0, 0, () => fs.roomDoor(F, 0x2a2440, 0x9aa0a8, { w: 0.98, h: 2.12, steel: true, metal: 0xc9cdd1 })); F.glowBox(0, 2.42, 0.04, 0.6, 0.2, 0.05, 0xff3a3a); });
  for (const z of [7.6, 9.6, 12, 14.4]) for (let x = -10.5; x <= 10.5; x += 3.5) F.spot(x, CH, z, z < 9 ? 0xf0e6ff : 0xffe8d0, 0.55);
  for (let k = 0; k < 6; k++) { const x = -HW + 2 + k * ((HW * 2 - 4) / 5), c = [PK, CY, VI][k % 3]; F.box(x, CH - 0.03, -4.6, 0.16, 0.05, 19.4, 'powder', 0x101116, { bevel: 0 }).glowBox(x, CH - 0.07, -4.6, 0.07, 0.03, 19.2, c); for (let z = -12; z < 5; z += 3.4) F.lamp(x, CH - 0.4, z, c, 0.45, 2.6); }
  const ne = plane(D2.neonMat('HIGHLAND PARK BOWL', '#ff5fb4'), 6.4, 1.2, 0, CH - 0.95, D - 0.02, PI); ne.renderOrder = 3;
  F.done(g, { amb: 0.56 });
  addBoxes(owner, boxes);
  R = { kind: 'bowl', under: true, store: { name: DOOR.n, alarmed: false, alarm: false, progress: 0, cooldown: 0 },
    group: g, owner, people: [], x: DOOR.x, y, z: DOOR.z, w: HW * 2, d: HD * 2, cs: 1, sn: 0,
    exit: { x: DOOR.x, z: DOOR.z + HD - 1.2 }, ceil: CH - 0.2, half: [HW, HD],
    lx: DOOR.x, ly: 3.4, lz: DOOR.z, light: [0xffe6ff, 14],
    onLeave() { removeBoxes(owner); g.parent?.remove(g); g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); R = null; } };
  return R;
}
function enter() {
  C.enterRoom(build, { x: DOOR.x, z: DOOR.z + HD - 2.4, h: Math.PI }, { x: DOOR.x, z: DOOR.z, h: DOOR.face + Math.PI });
}
// what E would do: outside at the door, inside on a lane's approach
export function near(me) {
  if (R && interior.room === R) {
    if (playing) return null;
    const lx = me.x - DOOR.x, lz = me.z - DOOR.z;
    if (Math.abs(lz - APPROACH_Z) > 1.8) return null;
    for (let i = 0; i < LANES; i++) if (Math.abs(lx - laneX(i)) < 0.8) return { kind: 'bowl', hint: `Press <kbd>E</kbd> to bowl on lane ${i + 1}`, use: () => play(i + 1) };
    return null;
  }
  if (!C.room() && Math.hypot(me.x - DOOR.x, me.z - DOOR.z) < 2.6) return { kind: 'bowldoor', hint: `Press <kbd>E</kbd> to go into ${DOOR.n}`, use: enter };
  return null;
}
function play(lane) {
  playing = true;
  C.start('bowling', { lane, done: (score) => bowlDone(score) }).catch(() => {}).finally(() => { playing = false; });
}
export function tick() { /* the room is static */ }
export const busy = () => playing;
export function blips() { return [{ x: DOOR.x, z: DOOR.z, type: 'bowl', name: DOOR.n }]; }
