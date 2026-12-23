// High Five Lanes: the bowling alley inside the TBK Bank Sports Complex in Bettendorf, in the real building's front hall
// (landmarks.js 'tbk', its second hall): 24 lanes under black light, a score screen over each, the shoe desk, the grill's
// bar, a pro shop, party tables, two pool tables, a few cabinets. The hall's own model brings the outside walls and the
// doors; everything inside is built here in steps when you come near, and dropped again. minigames/bowling.js plays.
import * as THREE from 'three';
import { STORY } from '../story/mode.js';
import { addBoxes, removeBoxes, makeBox } from '../city/collide.js';
import * as interior from '../interiors.js';
import { useVenue } from '../venues.js';
import { Fit, seed } from '../fit.js';
import * as fs from '../fitshop.js';
import * as fb from '../fitbiz.js';
import * as fsp from '../fitsport.js';
import * as D2 from '../decor.js';
import * as alley from './alley.js';
import { canvasTex, zone, sign } from './kit.js';
import * as W from '../world.js';

export const HALL = { n: 'High Five Lanes', x: 9421.5, z: -7605.5, door: { x: 9421.5, z: -7579 } };
const HW = 33.1, HD = 24.75, HN = 24.3, CH = 5.3, N = 24, PITCH = 1.98, FX = 12, OWNER = 'act-highfive'; // the room; the foul line's x (the lanes run east from it)
let C = null, done = null, S = null, job = null, playing = false;
export function init(ctx, onDone) { C = ctx; done = onDone; zone({ id: 'hifive', x: HALL.x, z: HALL.door.z, near: 400, far: 560, build(g) { const y = W.groundHeight(HALL.x, HALL.door.z); sign(g, ['HIGH FIVE LANES', 'BOWLING · GRILL · POOL'], 6.4, 1.5, HALL.x + 15.6, y + 4.9, HALL.door.z + 0.3, 0, { bg: '#14205a', fg: '#4de3ff', sub: '#ff8ac6' }); return []; } }); }
const xs = Array.from({ length: N }, (_, i) => (i - (N - 1) / 2) * PITCH);
const hallRoom = () => { for (const h of interior.halls) if (h.w === 67 && h.d === 50 && Math.abs(h.x - HALL.x) < 1) return h; return null; };

function* steps(H) {
  const y = H.y + 0.02, g = new THREE.Group(), F = new Fit(), rnd = seed(24), PI = Math.PI, PK = 0xff3fa4, CY = 0x2ee6ff, YE = 0xffd23f, OR = 0xff7a2a, boxes = [], RM = { x: HALL.x, y, z: HALL.z, rot: 0 };
  g.position.set(HALL.x, y, HALL.z); g.visible = false; C.scene.add(g); S = { g, H, ready: false }; const solid = (x, z, sx, sz, h) => boxes.push(makeBox(HALL.x + x, HALL.z + z, 1, 0, sx / 2, sz / 2, y - 1, h + 1));
  // the shell: dark walls with a band of colour, an open black ceiling; the south and north walls leave the doorways
  F.shell({ w: HW * 2, d: HD * 2, h: CH, floor: null, sides: 'ew', wall: { all: ['plaster', 0x6a70bc], e: ['powder', 0x0d0d13] }, ceil: ['ceiling', 0x74769c], base: ['powder', 0x101117], step: 0.85, dado: [1.05, 'carpet', 0x3f4690, undefined, ['steel', 0x9aa0a8]] });
  const wallRun = (z, ry, runs) => { for (const [a, b, y0 = 0] of runs) { const w = b - a, m = (a + b) / 2; F.box(m, (CH + y0) / 2, z, w, CH - y0, 0.12, 'plaster', 0x6a70bc, { bevel: 0 }); if (!y0) F.box(m, 0.52, z - Math.sign(z) * 0.075, w, 1.04, 0.03, 'carpet', 0x3f4690, { bevel: 0 }).box(m, 1.06, z - Math.sign(z) * 0.09, w, 0.05, 0.05, 'steel', 0x9aa0a8).box(m, 0.06, z - Math.sign(z) * 0.1, w, 0.12, 0.03, 'powder', 0x101117); } };
  wallRun(HD, PI, [[-HW, -7.6], [7.6, HW], [-7.6, 7.6, 3.24]]); vestibule(F); wallRun(-HN, 0, [[-HW, -11.6], [4.6, HW], [-11.6, 4.6, 3.6]]);
  F.sheet([2.6, 0, HD], [FX - 2.6, 0, 0], [0, 0, -(HD + HN)], 'woodFloor', 0xcf9d66, 0.7); F.sheet([FX, -0.14, HD], [HW - FX, 0, 0], [0, 0, -(HD + HN)], 'powder', 0x14141c, 1.6); F.box(2.6, 0.006, 0, 0.06, 0.012, (HD + HN), 'steel', 0x9aa0a8, { bevel: 0 });
  // the carpet: a black-light print, one cloth
  const rug = canvasTex(512, 512, (c) => { c.fillStyle = '#1b1c4a'; c.fillRect(0, 0, 512, 512); const put = (f) => { const x = rnd() * 512, z = rnd() * 512, a = rnd() * 6.3; for (const ox of [-512, 0, 512]) for (const oz of [-512, 0, 512]) { c.save(); c.translate(x + ox, z + oz); c.rotate(a); f(); c.restore(); } }, COL = ['#ff4fae', '#35e0ff', '#ffd74a', '#ff8436', '#9a6cff', '#46dd92'];
    for (let i = 0; i < 900; i++) { const g0 = `rgba(${120 + rnd() * 80},${110 + rnd() * 60},255,.10)`, q = 1 + rnd() * 2; put(() => { c.fillStyle = g0; c.fillRect(-q, -q, q * 2, q * 2); }); }
    for (let i = 0; i < 26; i++) { const col = COL[i % 6], q = 9 + rnd() * 16, k = i % 5; put(() => { c.strokeStyle = c.fillStyle = col; c.lineWidth = 4; c.beginPath(); if (k === 0) { c.arc(0, 0, q * 0.7, 0, 7); c.stroke(); } else if (k === 1) { for (let n = 0; n < 5; n++) { const b = n * 2.513; c.lineTo(Math.cos(b) * q, Math.sin(b) * q); } c.closePath(); c.fill(); } else if (k === 2) { c.moveTo(-q * 1.6, 0); c.bezierCurveTo(-q, -q, q, q, q * 1.6, 0); c.stroke(); } else if (k === 3) { c.ellipse(0, 4, q * 0.34, q * 0.8, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(0, -q * 0.75, q * 0.2, q * 0.38, 0, 0, 7); c.fill(); } else { c.moveTo(-q, q * 0.7); c.lineTo(q, q * 0.7); c.lineTo(0, -q); c.closePath(); c.stroke(); } }); }
    for (let i = 0; i < 70; i++) { const col = COL[i % 6], q = 1.5 + rnd() * 2.5; put(() => { c.fillStyle = col; c.beginPath(); c.arc(0, 0, q, 0, 7); c.fill(); }); } });
  rug.wrapS = rug.wrapT = THREE.RepeatWrapping; rug.repeat.set((HW + 2.6) / 3.2, (HD + HN) / 3.2); { const m = new THREE.Mesh(new THREE.PlaneGeometry(HW + 2.6, HD + HN).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: rug, emissiveMap: rug, emissive: 0xffffff, emissiveIntensity: 0.34, roughness: 0.96 })); m.position.set((2.6 - HW) / 2, 0.003, (HD - HN) / 2); m.receiveShadow = true; m.userData.own = 1; g.add(m); }
  yield;
  // the lanes, a mural of the I-80 bridge and a rocket of a ball over the pins
  const art = canvasTex(2048, 86, (c) => { const s = c.createLinearGradient(0, 0, 2048, 0); s.addColorStop(0, '#0a1238'); s.addColorStop(0.3, '#28116a'); s.addColorStop(0.55, '#a01f7a'); s.addColorStop(0.8, '#ff6a2a'); s.addColorStop(1, '#ffc23a'); c.fillStyle = s; c.fillRect(0, 0, 2048, 86); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(255,255,255,${0.15 + (i * 37 % 60) / 100})`; c.fillRect((i * 733) % 2048, (i * 389) % 86, 1.6, 1.6); }
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(255,255,255,${0.02 + i * 0.004})`; c.fillRect(300 + i * 12, 38 - i * 0.12, 620 - i * 12, 10 + i * 0.24); } c.fillStyle = '#101a5a'; c.beginPath(); c.arc(930, 43, 30, 0, 7); c.fill(); c.fillStyle = '#4d6cff'; c.beginPath(); c.arc(922, 34, 11, 0, 7); c.fill(); c.fillStyle = '#05060f'; for (const [a, b] of [[934, 34], [946, 38], [938, 46]]) { c.beginPath(); c.arc(a, b, 4, 0, 7); c.fill(); }
    for (let i = 0; i < 9; i++) { c.save(); c.translate(1130 + i * 34 + (i % 3) * 14, 46 + ((i * 29) % 40) - 18); c.rotate((i * 1.3) % 3 - 1.4); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, 6, 7, 15, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(0, -14, 4, 8, 0, 0, 7); c.fill(); c.fillStyle = '#e02038'; c.fillRect(-4, -8, 8, 2.5); c.restore(); } c.fillStyle = '#fff'; c.font = '900 64px "Barlow Condensed", Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('HIGH FIVE LANES', 1700, 46); c.fillText('HIGH FIVE LANES', 150 + 60, 46, 300); });
  const A = alley.lanes(F, g, { ox: FX, oz: 0, a: PI / 2, xs, x0: -HN + 0.07, x1: HD - 0.07, name: 'HIGH FIVE', art, led: [CY, PK], h: 2.2, rnd, wx: HALL.x, wy: y, wz: HALL.z, screenY: 3.2, seat: [0x2a62c8, 0x23264f], busy: 1 }); S.A = A;
  solid((FX + 0.1 + HW) / 2, 0, HW - FX - 0.1, (HD + HN), 1.4); for (let i = 0; i < N; i += 2) { const z = (xs[i] + xs[i + 1]) / 2; solid(FX - 2.9, z, 2.2, 0.66, 0.9); solid(FX - 6.15, z, 0.8, 2.6, 0.9); }
  for (let i = 0; i < N; i += 3) { const z = xs[i] + PITCH; F.box(22, CH - 0.05, z, 19.5, 0.06, 0.16, 'powder', 0x101116, { bevel: 0 }).glowBox(22, CH - 0.1, z, 19.3, 0.03, 0.07, [PK, CY, 0x7a4cff][(i / 3) % 3]); for (let x = 14; x < 32; x += 6) F.lamp(x, CH - 0.5, z, [PK, CY, 0x7a4cff][(i / 3) % 3], 0.5, 3.4); }
  for (let z = -21; z <= 21; z += 6) F.spot(9.6, CH, z, 0xf4ecff, 1.2).spot(5.6, CH, z + 3, 0xf4ecff, 1.1);
  yield;
  // the shoe desk by the south doors: pigeonholes, the till, balls to borrow
  F.at(-15.5, HD - 2.6, PI, () => { fs.counter(F, 8, { h: 1.08, d: 0.95, front: ['wood', 0x243a86], top: ['terrazzo', 0xd8d2e0] }); fs.till(F, 2.2, 1.09, 0); fs.till(F, -1.8, 1.09, 0); F.glowBox(0, 0.1, 0.462, 7.8, 0.03, 0.02, CY); for (let k = 0; k < 4; k++) F.box(-0.2 + k * 0.32, 1.12, 0.1, 0.09, 0.06, 0.26, 'leather', [0xc62828, 0x1565c0][k % 2], { bevel: 0.02 }); }); solid(-15.5, HD - 2.6, 8, 1, 1.1);
  F.at(-15.5, HD - 0.08, PI, () => fs.cubby(F, 7.6, rnd, { h: 2.1, d: 0.38, shoes: true })); for (const s of [-3, -1, 1, 3]) F.pendant(-15.5 + s, CH, HD - 2.6, 2.5, 0x1f3f9a, 0.22, 0xffe6c8, 0.7); F.lamp(-15.5, 3.2, HD - 1.4, 0xfff0e0, 1, 3);
  // the pro shop on the north wall: racks of balls, shirts, trophies
  for (const bx of [-28.5, -24.5, -20.5]) F.at(bx, -HN + 0.5, 0, () => { for (let r = 0; r < 4; r++) { const yy = 0.3 + r * 0.38, zz = 0.14 - r * 0.09; for (const q of [-0.07, 0.07]) F.rod([-1.6, yy, zz + q], [1.6, yy, zz + q], 0.014, 'steel', null, 8); for (let k = 0; k < 11; k++) F.ball(-1.42 + k * 0.284, yy + 0.095, zz, 0.107, 'marble', [0xc62828, 0x1565c0, 0x2aa05a, 0xf07a1a, 0x7a2ab0, 0x17181c, 0x18a0a8, 0xd8327f][(k * 3 + r * 5) % 8], { seg: 12, seg2: 8 }); } for (const s of [-1.62, 1.62]) F.box(s, 0.85, 0, 0.05, 1.7, 0.5, 'powder', 0x1b1d24, { bevel: 0.006 }); }), solid(bx, -HN + 0.5, 3.3, 0.7, 1.7);
  F.at(-16, -HN + 0.08, 0, () => fb.trophyShelf(F, 2.0)); F.lamp(-24.5, 3.4, -HN + 2, 0xfff0e0, 1, 3.4);
  yield;
  // the grill: a long bar down the west wall, stools, screens over it
  const Lb = 14; F.at(-HW + 3.2, -2, PI / 2, () => fs.barCounter(F, Lb, { wood: 0x3a2a6a, top: 0x15161c, tx: 2.4 })); solid(-HW + 3.2, -2, 1.0, Lb + 0.2, 1.15); F.at(-HW + 0.1, -2, PI / 2, () => fs.backBar(F, Lb, rnd, { wood: 0x2a2350 })); solid(-HW + 0.3, -2, 0.7, Lb, 3);
  for (let k = 0; k < 9; k++) { fs.stool(F, -HW + 4.15, -8 + k * 1.5, 0x2a62c8); if (k % 2) fs.beerGlass(F, -HW + 3.3, 1.12, -8 + k * 1.5, 1); } for (let k = 0; k < 7; k++) F.pendant(-HW + 3.2, CH, -8 + k * 2, 2.4, 0xc0357a, 0.18, 0xffd8a8, 0.8);
  for (const z of [-6, -2, 2]) fs.tv(F, -HW + 0.004, 3.62, z, PI / 2, 2.2, z ? 'tv:game' : 'tv:news'); F.at(-HW + 1.6, 8.6, PI / 2, () => fb.snackBar(F)); solid(-HW + 1.6, 8.6, 1.2, 4.4, 1.2); F.at(-HW + 1.6, 8.6, PI / 2, () => fs.counter(F, 4.6, { h: 1.08, d: 0.8, front: ['wood', 0x8a1f5c], top: ['terrazzo', 0xd8d2e0] }));
  // party tables, the two pool tables, cabinets along the south-west, plants by the doors
  for (const [tx, tz] of [[-24, -14], [-19.5, -14], [-15, -14], [-24, -9.4], [-19.5, -9.4], [-15, -9.4], [-24.5, 12.2], [-20, 12.2], [-15.5, 12.2], [-11, -18.8], [-15.5, -18.8]]) { fs.roundTable(F, tx, tz, 0.55, 0.76); solid(tx, tz, 1, 1, 0.8); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.6; fs.chair(F, tx + Math.sin(a) * 0.95, tz + Math.cos(a) * 0.95, a + PI, 0x2a2c33, [0x2a62c8, 0xc0357a][k % 2]); } fs.beerGlass(F, tx + 0.2, 0.76, tz + 0.1, 1); F.pendant(tx, CH, tz, 2.35, 0x1f3f9a, 0.24, 0xffe0c0, 0.9); }
  for (const [bx, bz, bl] of [[-8.7, -9.4, 9], [-8.7, 9.4, 7]]) { F.box(bx, 0.42, bz, 0.3, 0.84, bl, 'wood', 0x3a2a6a, { bevel: 0.012 }).box(bx, 0.87, bz, 0.4, 0.06, bl + 0.1, 'terrazzo', 0xd8d2e0).glowBox(bx + 0.153, 0.1, bz, 0.02, 0.03, bl - 0.2, CY); solid(bx, bz, 0.4, bl, 0.9); for (let k = 0; k < 3; k++) fs.plant(F, bx + 0.75, bz - bl / 2 + 0.7 + k * (bl / 2 - 0.7), 1.1); for (let k = 0; k * 2.2 < bl - 1; k++) F.at(bx - 0.3, bz - bl / 2 + 1.1 + k * 2.2, -PI / 2, () => F.box(0, 0.24, 0.3, 2.0, 0.42, 0.62, 'leather', k % 2 ? 0xc0357a : 0x2a62c8, { bevel: 0.05 }).box(0, 0.66, 0.06, 2.0, 0.5, 0.16, 'leather', k % 2 ? 0xc0357a : 0x2a62c8, { bevel: 0.05 })); solid(bx - 0.6, bz, 0.7, bl, 0.9); }
  const T = []; for (const tz of [-4.5, 2.5]) { T.push(fsp.playTable(Fit, F, g, RM, -18.5, tz, PI / 2, 0x3568c8, { wood: 0x24222e })); F.at(-18.5, tz, PI / 2, () => fs.poolLamp(F, 0, 0, CH)); solid(-18.5, tz, 2.62, 1.5, 0.9); } S.T = T;
  for (let k = 0; k < 5; k++) F.at(-31.6 + k * 1.05, HD - 0.62, PI, () => fb.arcade(F, [0x1c1440, 0x14305e, 0x401420][k % 3], [PK, CY, YE][k % 3])); solid(-29.5, HD - 0.6, 5.3, 0.9, 1.9); for (const [px, pz] of [[-8.6, HD - 0.8], [8.6, HD - 0.8], [-12.6, -HN + 0.8], [5.6, -HN + 0.8]]) fs.plant(F, px, pz, 1.4);
  yield;
  // the walkway between the doors: lights, the floor's arrow of LEDs, a rail with drink ledges behind the lanes' seats
  for (let z = -20; z <= 20; z += 5) { F.spot(-4.5, CH, z, 0xffe8d0, 1.4).spot(-11.5, CH, z + 2.5, 0xffe8d0, 1.3); } for (const x of [-27, -20]) for (let z = -18; z <= 18; z += 6) F.spot(x, CH, z, 0xffe8d0, 1.3);
  for (let i = 0; i < 6; i++) { const z = -19.8 + i * 7.92; F.box(3.4, 1.02, z, 0.34, 0.05, 4.6, 'wood', 0x3a2a6a, { bevel: 0.012 }); for (const s of [-2.1, 0, 2.1]) F.cyl(3.4, 0.5, z + s, 0.03, 1.0, 'steel', 0x9aa0a8, { seg: 10 }).cyl(3.4, 0.015, z + s, 0.12, 0.03, 'steel', 0x55595e, { seg: 14 }); solid(3.4, z, 0.4, 4.6, 1.05); }
  for (const s of [-1, 1]) for (const dz of [0]) { void dz; F.box(-3.5 * (s < 0 ? 1 : 0) + (s > 0 ? 0 : 0), s > 0 ? 3.27 : 3.63, s > 0 ? HD - 0.1 : 0.1 - HN, s > 0 ? 15 : 16, 0.06, 0.18, 'steel', 0x9aa0a8, { bevel: 0.004 }); }
  const plane = (m, w, h, x, yy, z, ry) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, yy, z); o.rotation.y = ry; o.renderOrder = 3; g.add(o); }; plane(D2.neonMat('High Five Lanes', '#4de3ff'), 8, 1.5, -15.5, 3.9, HD - 0.072, PI); plane(D2.neonMat('The Grill', '#ff5fb4'), 3.6, 0.9, -HW + 0.018, 4.7, -2, PI / 2); plane(D2.neonMat('Pro Shop', '#ffd23f'), 3.4, 0.85, -24.5, 3.3, -HN + 0.076, 0);
  yield* F.doneSteps(g, { amb: 1.2 }); addBoxes(OWNER, boxes); g.visible = true;
  // what E opens in here: the two pool tables, the grill's bar and its counter (venues.js)
  H.spots = T.map((t) => ({ x: t.x, z: t.z, r: 2.3, act: 'pool', table: t })); H.spots.push({ x: HALL.x - HW + 4.2, z: HALL.z - 2, r: 7, act: 'menu', title: 'The Grill', menu: 'grill' }, { x: HALL.x - HW + 3, z: HALL.z + 8.6, r: 2.2, act: 'menu', title: 'Snack bar', menu: 'concessions' }); H.lit = true; H.half2 = [HW, HD]; S.ready = true;
}
function drop() { if (!S) return; removeBoxes(OWNER); C.scene.remove(S.g); S.g.traverse((o) => { if (o.isMesh && !o.userData.shared) { o.geometry.dispose(); if (o.userData.own) { o.material.map.dispose(); o.material.dispose(); } if (o.material.map?.isCanvasTexture && !o.material.userData?.keep && o.material.type === 'MeshBasicMaterial' && o.name !== 'neon') o.material.map.dispose(); } }); if (S.H) { S.H.spots = null; S.H.lit = false; } S = null; job = null; }
export function tick(dt, me) {
  if (STORY) return; const px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z, d = Math.hypot(Math.max(0, Math.abs(px - HALL.x) - HW), Math.max(0, Math.abs(pz - HALL.z) - HD));
  if (S && (d > 190 || !interior.halls.has(S.H))) drop();
  if (!S && d < 130) { const H = hallRoom(); if (H) job = steps(H); }
  if (job) { const t0 = performance.now(), ms = interior.room === S?.H && S ? 40 : 5; do { if (job.next().done) { job = null; break; } } while (performance.now() - t0 < ms); }
  if (S?.ready) S.g.visible = d < 60;
}
export function near(me) {
  if (!S?.ready || playing || interior.room !== S.H) return null; const lx = me.x - HALL.x, lz = me.z - HALL.z;
  if (lx > FX - 4.6 && lx < FX + 0.3) for (let i = 0; i < N; i++) if (Math.abs(lz - xs[i]) < 0.9) { const n = i + 1; return { kind: 'bowl', hint: `Press <kbd>E</kbd> to bowl on lane ${n}`, use: () => { playing = true; const L = S.A.lanes[i]; C.start('bowling', { lane: L, sub: HALL.n, ball: i, screen: L.screen, done }).catch((e) => console.warn('bowling', e)).finally(() => { playing = false; }); } }; }
  for (const s of S.H.spots) if ((s.act === 'pool' ? Math.hypot(me.x - s.x, me.z - s.z) < 2.3 : Math.abs(me.x - s.x) < 1.3 && Math.abs(me.z - s.z) < s.r)) return { kind: 'venue', hint: `Press <kbd>E</kbd> ${s.act === 'pool' ? 'to play pool' : 'to order'}`, use: () => useVenue(me) };
  return null;
}
// between the hall's south wall and the front doors: a tiled porch, its walls and ceiling (there was bare ground in the gap)
function vestibule(F) {
  const z0 = HD - 0.06, z1 = 26.42, d = z1 - z0, zc = (z0 + z1) / 2, W = 7.6;
  F.box(0, -0.06, zc, W * 2, 0.13, d, 'terrazzo', 0x8a8d9c, { bevel: 0 }).box(0, 0.014, zc, 13.6, 0.014, d - 0.3, 'carpetDeep', 0x1b1d2c, { bevel: 0.004 });
  for (const s of [-1, 1]) F.box(s * (W + 0.06), 1.65, zc, 0.12, 3.3, d, 'plaster', 0x6a70bc, { bevel: 0 }).box(s * (W - 0.012), 0.53, zc, 0.03, 1.02, d, 'carpet', 0x3f4690, { bevel: 0 }).box(s * (W - 0.02), 1.06, zc, 0.05, 0.05, d, 'steel', 0x9aa0a8, { bevel: 0.004 });
  F.box(0, 3.31, zc, W * 2 + 0.24, 0.12, d, 'plaster', 0x8a8fc4, { bevel: 0 }); for (const x of [-4.8, 0, 4.8]) F.glowBox(x, 3.24, zc, 1.5, 0.03, 0.28, 0xfff4e0).lamp(x, 3.1, zc, 0xfff4e0, 0.7, 2);
}
export const busy = () => playing;
// tools/look-check.cjs: the inside built at once, away from its hall
export function lookRoom() { const old = S, H = { y: 0 }; for (const _ of steps(H)) void _; const r = S; S = old; removeBoxes(OWNER); return { group: r.g }; }
export const blips = () => [{ x: HALL.door.x, z: HALL.door.z + 2, type: 'bowl', name: HALL.n }];
