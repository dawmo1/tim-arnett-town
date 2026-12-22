// Highland Park Bowl (Moline, an independent alley, so its real name): E at its door walks you into the alley, a room built
// 400 m under the street like the casino rooms (interiors.js enterOwn): ten lanes with pins, ball returns, the score
// monitors, a counter and the neon sign. E on a lane's approach plays a game (src/minigames/bowling.js); the exit by the
// door takes you back out (main.js useStore -> leaveRoom).
import * as THREE from 'three';
import * as W from '../world.js';
import { addBoxes, removeBoxes, makeBox } from '../city/collide.js';
import { addDoor } from '../city/doors.js';
import * as interior from '../interiors.js';
import { canvasTex, zone, sign } from './kit.js';
import * as alley from './alley.js';
import * as D2 from '../decor.js';
import { Fit, seed } from '../fit.js';
import * as fs from '../fitshop.js';
import * as fb from '../fitbiz.js';
import { bowlDone } from './index.js';

// the door: the front of the alley's building on 24th Ave's north side (the map's POI sits in its lot)
export const DOOR = { x: 8317, z: 3847, face: 0, n: 'Highland Park Bowl' }; // (the building's north face is z 3850; face: the way you look walking in, south)
const DEPTH = 400, HW = 13, HD = 16, CH = 4.2, LANES = 10, FOUL = 4.3;
let C = null, R = null, A = null, playing = false;
export function init(ctx) { C = ctx; addDoor(DOOR.x, DOOR.z, 3); zone({ id: 'bowl-f', x: DOOR.x, z: DOOR.z, near: 300, far: 420, build(g) { sign(g, ['HIGHLAND PARK BOWL', 'BOWLING · SNACKS · OPEN LATE'], 5.6, 1.3, DOOR.x, W.groundHeight(DOOR.x, DOOR.z + 2) + 3.9, DOOR.z + 2.86, Math.PI, { bg: '#5a1218', fg: '#ffe9c0', sub: '#9fe0ff' }); return []; } }); }

const laneX = (i) => (i - (LANES - 1) / 2) * 2.3; // lane i's middle (local x)
const APPROACH_Z = FOUL + 2.2; // the approach (local z); the pins are towards -z

const fsAt = (F, x, fn) => F.at(x, 0, 0, fn);
export function build() {
  if (R) return R;
  const y = W.groundHeight(DOOR.x, DOOR.z) - DEPTH, owner = 'act-bowl', boxes = [];
  const g = new THREE.Group(); g.position.set(DOOR.x, y, DOOR.z); C.scene.add(g);
  const solid = (x, z, sx, sz, h) => boxes.push(makeBox(DOOR.x + x, DOOR.z + z, 1, 0, sx / 2, sz / 2, y - 1, h + 1));
  const wall = (sx, sz, x, z) => solid(x, z, sx, sz, CH);
  wall(HW * 2, 0.3, 0, -HD); wall(0.3, HD * 2, -HW, 0); wall(0.3, HD * 2, HW, 0); wall(HW * 2, 0.3, 0, HD); // (no gap at the door: E takes you out, and the camera would swing out through one)
  const F = new Fit(), PI = Math.PI, WX = HW - 0.15, D = HD - 0.15, rnd = seed(9), PK = 0xff3fa4, CY = 0x2ee6ff, VI = 0x7a4cff, z1 = FOUL; // (the lanes run from the back wall to z1)
  F.shell({ w: WX * 2, d: D * 2, h: CH, floor: null, sides: 'nsew', wall: { all: ['plaster', 0x3a3170], n: ['powder', 0x0e0e14] }, ceil: ['ceiling', 0x2a2a38], base: ['powder', 0x15151c], dado: [1.0, 'carpet', 0x241c50, undefined, ['steel', 0x9aa0a8]] });
  F.sheet([-WX, 0, D], [WX * 2, 0, 0], [0, 0, -(D - 8.9)], 'carpetDeep', 0x2c2468); F.sheet([-WX, 0, 8.9], [WX * 2, 0, 0], [0, 0, z1 - 8.9], 'woodFloor', 0xb98a55); F.sheet([-WX, -0.14, z1], [WX * 2, 0, 0], [0, 0, -(z1 + D)], 'powder', 0x14141c); // carpet, the approaches, the pit the lanes stand in
  F.box(0, 0.006, 8.9, WX * 2, 0.012, 0.06, 'steel', 0x9aa0a8, { bevel: 0 });
const cn = Math.floor(WX * 1.96 / 0.62), cm = Math.floor((D - 9.5) / 0.62); for (let i = 0; i < cn * cm; i++) { const x = -WX * 0.98 + (i % cn + 0.5 + (rnd() - 0.5) * 0.45) * 0.62, z = 9.2 + (Math.floor(i / cn) + 0.5 + (rnd() - 0.5) * 0.45) * 0.62, c = [PK, CY, 0xffe14a, VI, 0x3ad08a][i % 5], q = 0.03 + rnd() * 0.06, h = 0.005 + (i % 3) * 0.002; if (i % 3) F.cyl(x, h / 2, z, q, h, 'carpet', c, { seg: 9 }); else F.box(x, h / 2, z, q * 4, h, 0.03, 'carpet', c, { ry: rnd() * 3, bevel: 0 }); } // the carpet's confetti
  // the lanes with everything on them (alley.js), a painted river at sunset over the pins
  const plane = (m, w, h, x, yy, z, ry) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, yy, z); o.rotation.y = ry; g.add(o); return o; };
  const art = canvasTex(1024, 82, (c) => { const s = c.createLinearGradient(0, 0, 0, 82); s.addColorStop(0, '#2a1060'); s.addColorStop(0.45, '#c0357a'); s.addColorStop(0.62, '#ffae52'); s.addColorStop(0.63, '#25124e'); s.addColorStop(1, '#0e0a2a'); c.fillStyle = s; c.fillRect(0, 0, 1024, 82); c.fillStyle = '#ffe9a0'; c.beginPath(); c.arc(512, 51, 19, PI, 0); c.fill(); c.fillStyle = 'rgba(255,190,110,.55)'; for (let i = 0; i < 8; i++) c.fillRect(490 + i * 2, 54 + i * 3.4, 44 - i * 4, 1.4); c.strokeStyle = '#120828'; c.lineWidth = 2.4; for (const bx of [200, 330, 694, 824]) { c.beginPath(); c.arc(bx, 60, 40, PI * 1.08, PI * 1.92); c.stroke(); for (let k = -30; k <= 30; k += 10) { c.lineWidth = 1; c.beginPath(); c.moveTo(bx + k, 51); c.lineTo(bx + k, 60 - Math.sqrt(Math.max(0, 1600 - k * k))); c.stroke(); } c.lineWidth = 2.4; } c.fillStyle = '#120828'; c.fillRect(140, 50, 270, 3); c.fillRect(634, 50, 270, 3); for (let i = 0; i < 60; i++) { const w = 6 + ((i * 7) % 9), h = 4 + ((i * 13) % 17); if (i < 11 || i > 48) c.fillRect(i * 17.2, 52 - h, w + 4, h); } c.fillStyle = '#fff'; for (let i = 0; i < 70; i++) c.fillRect((i * 97) % 1024, (i * 31) % 24, 1.2, 1.2); });
  A = alley.lanes(F, g, { ox: 0, oz: FOUL, a: Math.PI, xs: Array.from({ length: LANES }, (_, i) => laneX(i)), x0: -WX, x1: WX, name: 'HIGHLAND PARK', art, led: [CY, PK], h: 2.05, rnd, wx: DOOR.x, wy: y, wz: DOOR.z, screenY: CH - 1.0, busy: 1 });
  solid(0, (FOUL - 0.1 - HD) / 2, HW * 2, FOUL - 0.1 + HD, 1.4); // (you can't walk down the lanes)
  for (let i = 0; i < LANES; i += 2) { const x = (laneX(i) + laneX(i + 1)) / 2; solid(x, FOUL + 2.9, 0.66, 2.2, 0.9); solid(x, FOUL + 6.15, 2.8, 0.8, 0.9); }
  // the counter: shoes in their pigeonholes behind it, the till, balls to borrow on a rack, a snack bar, a trophy case
  { const cx = -HW + 4, cz = HD - 2.2; solid(cx, cz, 6, 1, 1.1);
    F.at(cx, cz, PI, () => { fs.counter(F, 6, { h: 1.08, d: 0.95, front: ['wood', 0x4a2c80], top: ['terrazzo', 0xd8d2e0] }); fs.till(F, 1.2, 1.09, 0); F.glowBox(0, 0.1, 0.462, 5.8, 0.03, 0.02, CY); for (let k = 0; k < 4; k++) F.box(-2.4 + k * 0.32, 1.12, 0.1, 0.09, 0.06, 0.26, 'leather', [0xc62828, 0x1565c0][k % 2], { bevel: 0.02 }); });
    F.at(cx - 0.35, D, PI, () => { fs.cubby(F, 5.0, rnd, { h: 2.1, d: 0.38, shoes: true }); }); F.lamp(cx, 3.1, HD - 1.4, 0xfff0e0, 0.9, 2.4); for (const s of [-2, 0, 2]) F.pendant(cx + s, CH, cz, 2.3, 0x2a1f60, 0.2, 0xffe0c0, 0.5);
    F.at(WX - 0.3, 12.6, -PI / 2, () => { for (let r = 0; r < 3; r++) { const yy = 0.3 + r * 0.36, zz = 0.1 - r * 0.1; for (const q of [-0.07, 0.07]) F.rod([-1.5, yy, zz + q], [1.5, yy, zz + q], 0.014, 'steel', null, 8); for (let k = 0; k < 11; k++) F.ball(-1.35 + k * 0.27, yy + 0.095, zz, 0.107, 'marble', [0xc62828, 0x1565c0, 0x202026, 0xe08a1a, 0x1b8f5a, 0x6a1b9a, 0x00a0b0][(k * 3 + r) % 7], { seg: 18, seg2: 12 }); } for (const s of [-1.5, 0, 1.5]) F.rod([s, 0, 0.2], [s, 1.2, -0.16], 0.024, 'steel', 0x5a5f66, 8).rod([s, 0, -0.16], [s, 1.2, -0.16], 0.024, 'steel', 0x5a5f66, 8); }); solid(WX - 0.32, 12.6, 0.6, 3.1, 1.2);
    F.at(6.2, D - 0.42, PI, () => fs.counter(F, 5.2, { h: 1.08, d: 0.8, front: ['wood', 0x8a1f5c], top: ['terrazzo', 0xd8d2e0] })); solid(6.2, D - 0.42, 5.2, 0.8, 1.1); F.at(6.2, D - 0.42, PI, () => { fs.till(F, -1.9, 1.09, 0.05); fb.snackBar(F); }); F.lamp(6.2, 2.6, D - 1.2, 0xffe0c0, 0.9, 2.2); fs.signBoard(F, 6.2, 2.75, D, PI, 4.6, 0.95, 0x17142c); plane(D2.signMat('bowlmenu', ['HOT DOG 3.50 · NACHOS 5 · PIZZA SLICE 4', 'SHOES 4 · GAME 6 · PITCHER 12'], '#17142c', '#ffe14a', 512, 96, false, '800 24px "Barlow Condensed", Arial'), 4.4, 0.82, 6.2, 2.75, D - 0.07, PI);
    F.at(-WX + 0.02, 11.6, PI / 2, () => fb.trophyShelf(F, 2.6)); F.at(WX - 0.5, 9.9, -PI / 2, () => fb.arcade(F)); solid(WX - 0.5, 9.9, 0.9, 0.8, 1.9); fs.plant(F, 1.75, D - 0.45, 1.3); fs.plant(F, -1.75, D - 0.45, 1.3); }
  // the way out, lights: cans over the concourse, coloured tubes down the lanes
  F.at(0, D, PI, () => { for (const s of [-1, 1]) F.at(s * 0.5, 0, 0, () => fs.roomDoor(F, 0x2a2440, 0x9aa0a8, { w: 0.98, h: 2.12, steel: true, metal: 0xc9cdd1 })); F.glowBox(0, 2.42, 0.05, 0.62, 0.26, 0.07, 0xffffff, 'exit'); });
  for (const z of [6.2, 8.2, 12, 14.4]) for (let x = -10.5; x <= 10.5; x += 3.5) F.spot(x, CH, z, z < 9 ? 0xf0e6ff : 0xffe8d0, 0.55);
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
    if (Math.abs(lz - APPROACH_Z) > 2.3) return null;
    for (let i = 0; i < LANES; i++) if (Math.abs(lx - laneX(i)) < 0.95) return { kind: 'bowl', hint: `Press <kbd>E</kbd> to bowl on lane ${i + 1}`, use: () => play(i + 1) };
    return null;
  }
  if (!C.room() && Math.hypot(me.x - DOOR.x, me.z - DOOR.z) < 2.6) return { kind: 'bowldoor', hint: `Press <kbd>E</kbd> to go into ${DOOR.n}`, use: enter };
  return null;
}
function play(lane) {
  playing = true;
  C.start('bowling', { lane: A.lanes[lane - 1], sub: DOOR.n, ball: lane, screen: A.lanes[lane - 1].screen, done: (score, n) => bowlDone(score, n) }).catch(() => {}).finally(() => { playing = false; });
}
export function tick() { /* the room is static */ }
export const busy = () => playing;
export function blips() { return [{ x: DOOR.x, z: DOOR.z, type: 'bowl', name: DOOR.n }]; }
