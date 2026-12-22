// Leisure Time Billiards & Sportsbar (Moline, an independent place, so its real name): E at its door walks you into the hall,
// a room built 400 m under the street like the bowling alley: eight tables, four dart boards, the bar, the league board.
// The regulars here are the league (minigames/rivals.js): each one you beat brings a better one to the table.
import * as THREE from 'three';
import * as W from '../world.js';
import { addBoxes, removeBoxes, makeBox } from '../city/collide.js';
import { addDoor } from '../city/doors.js';
import * as interior from '../interiors.js';
import { useVenue } from '../venues.js';
import { addScripted, dropScripted } from '../npc.js';
import { makeCharacter, placeCharacter, disposeCharacter } from '../character.js';
import { LEAGUE, rung } from '../minigames/rivals.js';
import { Fit, seed } from '../fit.js';
import * as fs from '../fitshop.js';
import * as fb from '../fitbiz.js';
import * as fsp from '../fitsport.js';
import * as D2 from '../decor.js';
import { canvasTex, zone, sign } from './kit.js';

export const DOOR = { x: 11365, z: 3652.3, face: Math.PI, n: 'Leisure Time Billiards & Sportsbar' };
const DEPTH = 400, HW = 16, HD = 11.5, CH = 3.9;
const TX = [-9.4, -4.2, 1.0, 6.2], TZ = [-3.6, 2.4], BX = [-11.4, -8.2, -5.0, -1.8]; // tables, boards along the north wall
const LINES = ['League night is Tuesday.', 'Rail first, then the eight. Watch.', 'Whose quarters are those?', 'He is a shark. Do not play him for money.', 'Another pitcher?', 'Table six rolls to the left.'];
let C = null, R = null, folk = null, board = null;
export function init(ctx) { C = ctx; addDoor(DOOR.x, DOOR.z, 3); zone({ id: 'poolhall', x: DOOR.x, z: DOOR.z, near: 260, far: 380, build: front }); }
// the way in from the street: a door and its canopy, the sign over them, on the building's own wall
function front(g) {
  const F = new Fit(), y = W.groundHeight(DOOR.x, DOOR.z), z = DOOR.z - 1.7; F.box(0, 1.25, 0, 2.3, 2.5, 0.14, 'powder', 0x1b1512, { bevel: 0.01 }); F.at(0, 0.075, 0, () => { for (const s of [-1, 1]) F.at(s * 0.5, 0, 0, () => fs.roomDoor(F, 0x3a1f14, 0xc9a45a, { w: 0.98, h: 2.12 })); });
  F.box(0, 2.78, 0.62, 3.4, 0.14, 1.36, 'powder', 0x14402c, { bevel: 0.02 }); for (const s of [-1, 1]) F.rod([s * 1.6, 3.5, 0.02], [s * 1.6, 2.86, 1.2], 0.014, 'steel', 0x8a8f94, 6).box(s * 1.75, 0.35, 0.45, 0.6, 0.7, 0.6, 'concrete', 0xa8a49a, { bevel: 0.02 }); F.box(0, 0.02, 0.75, 2.6, 0.06, 1.5, 'concrete', 0xb5b1a8);
  const m = F.b.mesh({ cast: true }); m.position.set(DOOR.x, y, z); g.add(m); sign(g, ['LEISURE TIME', 'BILLIARDS & SPORTSBAR'], 4.6, 1.2, DOOR.x, y + 4.15, z + 0.1, 0, { bg: '#123524', fg: '#ffd86a', sub: '#ffffff' }); return [];
}
function drawBoard(c, w, h) {
  c.fillStyle = '#12281c'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 60; i++) { c.beginPath(); c.moveTo((i * 97) % w, (i * 53) % h); c.lineTo((i * 97) % w + 90, (i * 53) % h + 14); c.stroke(); } const f = '"Permanent Marker", "Barlow Condensed", cursive'; c.fillStyle = '#f5f1e2'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 52px ${f}`; c.fillText('LEAGUE NIGHT', w / 2, 44); c.fillStyle = '#ffd86a'; c.fillRect(w * 0.12, 76, w * 0.76, 4);
  [['pool', 'POOL', 0], ['darts', 'DARTS', w / 2]].forEach(([k, t, x]) => { const n = rung(k); c.fillStyle = '#9fe0ff'; c.font = `700 38px ${f}`; c.textAlign = 'center'; c.fillText(t, x + w / 4, 108); c.font = `600 32px ${f}`; const L = [...LEAGUE[k].map((p, i) => ({ n: p.n, i }))]; L.splice(n, 0, { n: 'YOU', me: true }); L.reverse().forEach((p, i) => { const y = 152 + i * 47; c.textAlign = 'left'; c.fillStyle = p.me ? '#ffd86a' : p.i < n ? 'rgba(245,241,226,.45)' : '#f5f1e2'; c.fillText(`${i + 1}. ${p.n}`, x + 40, y, w / 2 - 60); if (!p.me && p.i < n) { c.fillRect(x + 36, y, Math.min(w / 2 - 80, c.measureText(`${i + 1}. ${p.n}`).width + 8), 3); } }); });
}
export function build() {
  if (R) return R; const y = W.groundHeight(DOOR.x, DOOR.z) - DEPTH, owner = 'act-poolhall', boxes = [], PI = Math.PI, g = new THREE.Group(); g.position.set(DOOR.x, y, DOOR.z); C.scene.add(g);
  const solid = (x, z, sx, sz, h) => boxes.push(makeBox(DOOR.x + x, DOOR.z + z, 1, 0, sx / 2, sz / 2, y - 1, h + 1)), F = new Fit(), rnd = seed(31), RM = { x: DOOR.x, y, z: DOOR.z, rot: 0 }, WX = HW - 0.15, D = HD - 0.15, spots = [], seats = [], WOOD = 0x6b4026;
  solid(0, -HD, HW * 2, 0.3, CH); solid(0, HD, HW * 2, 0.3, CH); solid(-HW, 0, 0.3, HD * 2, CH); solid(HW, 0, 0.3, HD * 2, CH); const at = (x, z) => ({ x: DOOR.x + x, z: DOOR.z + z });
  F.shell({ w: WX * 2, d: D * 2, h: CH, floor: ['woodFloor', 0xa87848], sides: 'nsew', wall: { all: ['plaster', 0x9a5a48], n: ['brick', 0xb98468] }, ceil: ['ceiling', 0xc4b8a8], base: ['wood', 0x2a1810], dado: [1.05, 'wood', WOOD, undefined, ['wood', 0x2a1810]] });
  F.sheet([TX[0] - 2.4, 0.007, TZ[1] + 2.5], [TX[3] - TX[0] + 4.8, 0, 0], [0, 0, -(TZ[1] - TZ[0] + 5)], 'carpetDeep', 0x2c5a44);
  // the tables, each under its own lamp, with the balls racked
  TZ.forEach((z, r) => TX.forEach((x, i) => { const T = fsp.playTable(Fit, F, g, RM, x, z, 0, [0x1c6a3e, 0x1f4f8f, 0x1c6a3e, 0x7a1b26][(i + r) % 4], { wood: r ? 0x5a3018 : 0x3a2014 }); fs.poolLamp(F, x, z, CH, 2.0); F.lamp(x, 1.9, z, 0xffe6bc, 1.2, 2.2); solid(x, z, 1.5, 2.62, 0.9); spots.push({ ...at(x, z), r: 2.1, act: 'pool', table: T, list: LEAGUE.pool, ladder: true }); }));
  // the dart lanes on the north wall, a low partition between them
  BX.forEach((x, i) => { const B = fsp.playBoard(F, g, RM, x, -D + 0.02, 0, { wood: 0x5e3822 }); spots.push({ ...at(x, -D + 2.75), r: 1.35, act: 'darts', board: B, list: LEAGUE.darts, ladder: true }); if (i) F.box(x - 1.6, 0.98, -D + 0.75, 0.07, 1.96, 1.5, 'wood', WOOD, { bevel: 0.012 }), solid(x - 1.6, -D + 0.75, 0.12, 1.5, 2); });
  // the bar on the east wall
  const Lb = 11; F.at(WX - 2.9, 0.4, -PI / 2, () => fs.barCounter(F, Lb, { tx: 2 })); solid(WX - 2.9, 0.4, 1.1, Lb + 0.2, 1.15); F.at(WX - 0.02, 0.4, -PI / 2, () => fs.backBar(F, Lb, rnd)); solid(WX - 0.25, 0.4, 0.6, Lb, 3); spots.push({ ...at(WX - 3.9, 0.4), r: 2.2, act: 'drinks' });
  for (let k = 0; k < 7; k++) { const z = -4.2 + k * 1.5; fs.stool(F, WX - 3.85, z); if (k % 2 === 0) { fs.beerGlass(F, WX - 3.1, 1.12, z + 0.1, 1); seats.push([WX - 4.1, z, PI / 2, 'coffee']); } } for (let k = 0; k < 5; k++) F.pendant(WX - 2.9, CH, -4 + k * 2.2, 2.2, 0x1f5a34, 0.18, 0xffc478, 1);
  fs.tv(F, WX - 0.02, 3.25, -2.6, -PI / 2, 1.7, 'tv:game'); fs.tv(F, WX - 0.02, 3.25, 3.2, -PI / 2, 1.7, 'tv:news'); fs.tv(F, -WX + 0.02, 2.75, -0.6, PI / 2, 2.0, 'tv:game');
  // high tables with stools between the tables and the door, booths on the west wall
  for (const x of [-6.8, -1.6, 3.6]) { const z = 7.0; fs.roundTable(F, x, z, 0.4, 1.05); solid(x, z, 0.8, 0.8, 1.05); fs.beerGlass(F, x + 0.12, 1.05, z + 0.05, 1); for (const s of [-1, 1]) fs.stool(F, x + s * 0.72, z, 0x2a2a2a); seats.push([x + 0.95, z, -PI / 2, 'chat']); F.pendant(x, CH, z, 2.15, 0x7a1a1a, 0.2, 0xffb870, 0.9); }
  for (const z of [-4.6, 3.6]) { F.at(-WX + 0.02, z, 0, () => fs.booth(F, 1.8)); solid(-WX + 0.95, z, 1.9, 2.9, 1.4); seats.push([-WX + 1.1, z - 1.0, 0, 'sit'], [-WX + 1.1, z + 1.0, PI, 'sit']); F.pendant(-WX + 1.1, CH, z, 1.8, 0x7a1a1a, 0.24, 0xffb870, 1.2); fs.poster(F, -WX + 0.02, 2.2, z, z < 0 ? 'po:beer1' : 'po:beer2', 0.8, 0.8, PI / 2, 0x3a1f12); }
  // cue racks, the jukebox, trophies, a couple of cabinets, plants, the way out
  for (const x of [4.4, 9.2]) F.at(x, -D + 0.01, 0, () => { F.box(0, 1.45, 0.03, 1.5, 0.12, 0.06, 'wood', 0x2a1810).box(0, 0.62, 0.06, 1.5, 0.08, 0.12, 'wood', 0x2a1810); for (let i = 0; i < 10; i++) F.geo(new THREE.CylinderGeometry(0.0065, 0.0145, 1.45, 8), -0.66 + i * 0.147, 1.39, 0.075, 'wood', [0xd8b070, 0x7a3a1a, 0x1b1b1d, 0x8a1f24][i % 4]); });
  F.at(6.8, -D + 0.01, 0, () => fb.trophyShelf(F, 2.6)); fs.jukebox(F, 11.4, -D + 0.32, 0); solid(11.4, -D + 0.32, 1, 0.7, 1.6); for (const x of [8.4, 9.5]) F.at(x, D - 0.45, PI, () => fb.arcade(F, x > 9 ? 0x401420 : 0x14305e, x > 9 ? 0xffd23f : 0x2ee6ff)); solid(8.95, D - 0.45, 2, 0.9, 1.9); fs.plant(F, 2.0, D - 0.5, 1.3); fs.plant(F, -2.0, D - 0.5, 1.3);
  F.at(0, D, PI, () => { for (const s of [-1, 1]) F.at(s * 0.5, 0, 0, () => fs.roomDoor(F, 0x3a1f14, 0xc9a45a, { w: 0.98, h: 2.12 })); F.glowBox(0, 2.42, 0.05, 0.62, 0.26, 0.07, 0xffffff, 'exit'); }); fs.mat(F, 0, D - 0.75, 2.2, 1.1);
  for (const x of [-10.5, -4.5, 1.5, 7.5]) F.spot(x, CH, 9.4, 0xffdcb0, 1.3).spot(x, CH, 4.9, 0xffdcb0, 0.9).spot(x, CH, -0.6, 0xffdcb0, 0.8).spot(x, CH, -8.2, 0xffdcb0, 1.3); for (const x of BX) F.lamp(x, 2.5, -D + 1.0, 0xffe6c0, 0.9, 1.8); for (const z of [-7, 0, 7]) F.lamp(-WX + 1.4, 2.9, z, 0xffc890, 0.8, 3).lamp(WX - 1.6, 2.9, z, 0xffc890, 0.9, 3); F.spot(12, CH, 8.5, 0xffd8a8, 0.8).spot(-13.6, CH, 8.5, 0xffd8a8, 0.8);
  // the league board, chalked fresh each time you walk in; the neon
  board = canvasTex(1024, 512, drawBoard); const plane = (m, w, h, x, yy, z, ry) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, yy, z); o.rotation.y = ry; g.add(o); return o; }; F.box(-6.2, 2.2, D - 0.02, 3.3, 1.75, 0.05, 'wood', 0x3a1f12, { bevel: 0.012 }); plane(new THREE.MeshStandardMaterial({ map: board, roughness: 0.95, emissive: 0xffffff, emissiveMap: board, emissiveIntensity: 0.35 }), 3.1, 1.55, -6.2, 2.2, D - 0.056, PI); F.lamp(-6.2, 3.1, D - 0.9, 0xffe6bc, 0.9, 1.8);
  plane(D2.neonMat('Leisure Time', '#ffb347'), 5.2, 1.15, 0, 3.15, D - 0.02, PI).renderOrder = 3; plane(D2.neonMat('Billiards', '#4de3a0'), 3.0, 0.8, 0.9, 2.7, -D + 0.02, 0).renderOrder = 3;
  F.done(g, { amb: 0.8 }); addBoxes(owner, boxes);
  const bar = makeCharacter([0xc68642, 0x212121, 0x263238, 0x1b1b1b, 8 | 64]); g.add(bar.g); placeCharacter(bar, WX - 1.5, 0, 0.4, -PI / 2); const clerk = { ch: bar, x: DOOR.x + WX - 1.5, z: DOOR.z + 0.4, lx: WX - 1.5, lz: 0.4, h: -PI / 2, pose: 'stand', y };
  folk = seats.map(([x, z, h, pose]) => { if (rnd() < 0.2) return null; const w = addScripted('bar', DOOR.x + x, DOOR.z + z, h); w.mode = 'fixed'; w.fixed = { x: DOOR.x + x, z: DOOR.z + z, h, pose, lines: LINES }; w.floorY = y; return w; }).filter(Boolean);
  R = { kind: 'poolhall', under: true, store: { name: DOOR.n, alarmed: false, alarm: false, progress: 0, cooldown: 0, juke: [11.4, -D + 0.4] }, group: g, owner, people: [clerk], spots, x: DOOR.x, y, z: DOOR.z, w: HW * 2, d: HD * 2, cs: 1, sn: 0, exit: { x: DOOR.x, z: DOOR.z + HD - 1.2 }, ceil: CH - 0.2, half: [HW, HD], lx: DOOR.x, ly: 2.3, lz: DOOR.z, light: [0xfff0dc, 18],
    onLeave() { removeBoxes(owner); for (const w of folk || []) dropScripted(w); folk = null; disposeCharacter(bar); g.parent?.remove(g); g.traverse((o) => { if (o.isMesh && !o.userData.shared) o.geometry.dispose(); }); board.dispose(); board = null; R = null; } };
  return R;
}
let bt = 0;
export function tick(dt) { if (!R || interior.room !== R) return; bt += dt; if (board && bt > 3) { bt = 0; const k = `${rung('pool')}|${rung('darts')}`; if (k !== board.userData.k) { board.userData.k = k; drawBoard(board.image.getContext('2d'), 1024, 512); board.needsUpdate = true; } } }
export function near(me) {
  if (R && interior.room === R) { let b = null, bd = 9; for (const s of R.spots) { const d = Math.hypot(me.x - s.x, me.z - s.z); if (d < s.r && d < bd) { bd = d; b = s; } } return b && { kind: 'venue', hint: `Press <kbd>E</kbd> ${b.act === 'pool' ? 'to play pool' : b.act === 'darts' ? 'to play darts' : 'to order a drink'}`, use: () => useVenue(me) }; }
  if (!C.room() && Math.hypot(me.x - DOOR.x, me.z - DOOR.z) < 2.6) return { kind: 'pooldoor', hint: `Press <kbd>E</kbd> to go into ${DOOR.n}`, use: () => C.enterRoom(build, { x: DOOR.x, z: DOOR.z + HD - 2.4, h: Math.PI }, { x: DOOR.x, z: DOOR.z, h: DOOR.face + Math.PI }) };
  return null;
}
export const busy = () => false;
export const blips = () => [{ x: DOOR.x, z: DOOR.z, type: 'poolhall', name: DOOR.n }];
