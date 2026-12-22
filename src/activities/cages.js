// Batting cages, outdoors where the real ones are: Crow Creek Park (Bettendorf) and Junge Park (Davenport). A row of netted
// cages on turf with their pitching machines, a token booth, the bat rack and helmets, benches. minigames/batting.js plays.
import * as THREE from 'three';
import * as W from '../world.js';
import { addDoor } from '../city/doors.js';
import { Fit } from '../fit.js';
import { floorsOf, addFloors, removeFloors } from '../modelfloors.js';
import { zone, sign, solid, canvasTex } from './kit.js';

export const CAGES = [
  { id: 'crow', n: 'Crow Creek Batting Cages', x: 8453, z: -4501, a: Math.PI, k: 4, c: 0x1f5a34 },
  { id: 'junge', n: 'Junge Park Batting Cages', x: -222, z: -3380, a: Math.PI, k: 3, c: 0x1c3f7a },
];
const CW = 4.2, LEN = 17.5, H = 3.7, PLATE = 2.4, D = 14; // a cage: width, length, height; the plate's place in it and how far the machine is
let C = null, netMat = null;
const net = () => { if (netMat) return netMat; const t = canvasTex(64, 64, (c) => { c.clearRect(0, 0, 64, 64); c.strokeStyle = 'rgba(16,18,20,1)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(64, 64); c.moveTo(64, 0); c.lineTo(0, 64); c.stroke(); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; netMat = new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false, roughness: 0.95 }); netMat.name = 'net'; return netMat; };
export const warmMats = () => [net()];
const at = (S, x, z) => { const c = Math.cos(S.a), s = Math.sin(S.a); return [S.x + x * c + z * s, S.z - x * s + z * c]; }; // (the row's frame: z from the gates towards the machines)
const laneX = (S, i) => (i - (S.k - 1) / 2) * CW;
const level = (S) => { let h = -1e9; for (let x = -S.k * CW / 2 - 2; x <= S.k * CW / 2 + 2; x += 2) for (let z = -4; z <= LEN; z += 2) h = Math.max(h, W.groundHeight(...at(S, x, z))); return h + 0.06; };

export function init(ctx) {
  C = ctx;
  for (const S of CAGES) { for (let x = -S.k * CW / 2 - 1; x <= S.k * CW / 2 + 5; x += 5) for (let z = -4; z <= LEN + 2; z += 5) addDoor(...at(S, x, z), 4.5); zone({ id: 'cage-' + S.id, x: S.x, z: S.z, near: 260, far: 380, build: (g) => build(g, S), drop: () => { S.y = null; removeFloors('cage-' + S.id); } }); }
}
function build(g0, S) {
  const y = (S.y = level(S)), g = new THREE.Group(), F = new Fit(), w = S.k * CW, x0 = -w / 2, x1 = w / 2, ST = ['steel', 0x9aa1a8]; g.position.set(S.x, y, S.z); g.rotation.y = S.a; g0.add(g);
  F.box(0, -0.75, LEN / 2 - 1.75, w + 5, 1.5, LEN + 4.5, 'concrete', 0xb9b6ae, { bevel: 0.02 }).box(0, 0.008, LEN / 2, w - 0.1, 0.05, LEN, 'fabric', 0x26502c, { bevel: 0.004 }); // the slab, the turf
  for (let i = 0; i <= S.k; i++) { const x = x0 + i * CW; for (let k = 0; k <= 4; k++) F.cyl(x, H / 2, k * LEN / 4, 0.04, H, ...ST, { seg: 10 }).cyl(x, 0.02, k * LEN / 4, 0.09, 0.05, 'powder', 0x55595e, { seg: 10 }); F.rod([x, H, 0], [x, H, LEN], 0.03, ...ST, 8).rod([x, 0.12, 0], [x, 0.12, LEN], 0.014, ...ST, 6); }
  for (let k = 0; k <= 4; k++) F.rod([x0, H, k * LEN / 4], [x1, H, k * LEN / 4], 0.03, ...ST, 8);
  const P = [], U = [], quad = (a, b, c, d, lu, lv) => { P.push(...a, ...b, ...c, ...a, ...c, ...d); const u = lu / 0.09, v = lv / 0.09; U.push(0, 0, u, 0, u, v, 0, 0, u, v, 0, v); };
  for (let i = 0; i <= S.k; i++) { const x = x0 + i * CW; quad([x, 0.05, 0], [x, 0.05, LEN], [x, H, LEN], [x, H, 0], LEN, H); }
  quad([x0, H, 0], [x1, H, 0], [x1, H, LEN], [x0, H, LEN], w, LEN); quad([x0, 0.05, LEN], [x1, 0.05, LEN], [x1, H, LEN], [x0, H, LEN], w, H);
  for (let i = 0; i < S.k; i++) { const x = laneX(S, i), gx = x + 1.15; // the front: net with a gate standing open on the right
    quad([x - CW / 2, 0.05, 0], [gx - 0.55, 0.05, 0], [gx - 0.55, H, 0], [x - CW / 2, H, 0], CW / 2 + 0.6, H); quad([gx + 0.55, 0.05, 0], [x + CW / 2, 0.05, 0], [x + CW / 2, H, 0], [gx + 0.55, H, 0], 0.4, H); quad([gx - 0.55, 2.2, 0], [gx + 0.55, 2.2, 0], [gx + 0.55, H, 0], [gx - 0.55, H, 0], 1.1, H - 2.2);
    for (const s of [-1, 1]) F.cyl(gx + s * 0.55, H / 2, 0, 0.03, H, ...ST, { seg: 8 }); F.rod([gx - 0.55, 2.2, 0], [gx + 0.55, 2.2, 0], 0.025, ...ST, 8); const q = 1.95; for (const [a, b] of [[[0, 0.1], [0, 2.1]], [[1, 0.1], [1, 2.1]], [[0, 0.1], [1, 0.1]], [[0, 2.1], [1, 2.1]]]) { const p = ([u, v]) => [gx + 0.55 + Math.cos(q) * -u * 1.05 * -1 * 0.4, v, -Math.sin(q) * u * 1.05]; F.rod(p(a), p(b), 0.022, ...ST, 8); } quad([gx + 0.55, 0.1, 0], [gx + 0.55 - 0.155, 0.1, -0.975], [gx + 0.55 - 0.155, 2.1, -0.975], [gx + 0.55, 2.1, 0], 1, 2);
    // the plate and the two batter's boxes
    const sh = new THREE.Shape([[-0.216, 0.216], [0.216, 0.216], [0.216, 0], [0, -0.216], [-0.216, 0]].map(([a, b]) => new THREE.Vector2(a, -b))); F.geo(new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: false }).rotateX(Math.PI / 2), x, 0.054, PLATE, 'powder', 0xf4f4f0);
    for (const s of [-1, 1]) { const bx = x + s * 0.9, L = (a, b, l, d) => F.box(a, 0.04, b, l, 0.012, d, 'powder', 0xf0f0ec, { bevel: 0 }); L(bx - 0.5, PLATE, 0.05, 1.7); L(bx + 0.5, PLATE, 0.05, 1.7); L(bx, PLATE - 0.83, 1.05, 0.05); L(bx, PLATE + 0.83, 1.05, 0.05); }
    F.box(x, 0.9, 0.12, 1.3, 1.5, 0.05, 'leather', 0x1a1c20, { bevel: 0.02 }).box(x, 0.9, 0.15, 0.62, 0.72, 0.02, 'fabric', 0x2c3038); // the pad behind the plate
    machine(F, x, PLATE + D, S.c); F.box(x - 1.72, 1.15, 0.0, 0.3, 0.44, 0.18, 'powder', S.c, { bevel: 0.012 }).box(x - 1.72, 1.22, -0.095, 0.2, 0.14, 0.012, 'steel', 0xd5dade).box(x - 1.72, 1.03, -0.097, 0.05, 0.012, 0.016, 'powder', 0x0b0b0c).cyl(x - 1.72, 0.48, 0, 0.035, 0.94, 'powder', 0x33373c, { seg: 10 }); // the token box
    for (let b = 0; b < 9; b++) F.ball(x - 1.6 + ((b * 7) % 9) * 0.4, 0.075, 5 + ((b * 5) % 8) * 1.2, 0.0375, 'powder', 0xf2d21c, { seg: 10, seg2: 8 });
  }
  const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ng.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); ng.computeVertexNormals(); const nm = new THREE.Mesh(ng, net()); nm.renderOrder = 1; g.add(nm);
  // out front: the bat rack, the helmets, benches, the token booth, a light at each end
  const bx = x0 + 1.4; F.box(bx, 0.55, -1.6, 1.5, 0.05, 0.3, 'wood', 0x8a5a30).box(bx, 0.95, -1.6, 1.5, 0.05, 0.3, 'wood', 0x8a5a30).box(bx - 0.74, 0.52, -1.6, 0.05, 1.04, 0.34, 'wood', 0x6b4322).box(bx + 0.74, 0.52, -1.6, 0.05, 1.04, 0.34, 'wood', 0x6b4322); for (let i = 0; i < 7; i++) F.at(bx - 0.6 + i * 0.2, -1.6, 0, () => F.lathe([[0.001, 0], [0.026, 0.004], [0.033, 0.03], [0.033, 0.16], [0.02, 0.42], [0.0125, 0.6], [0.0125, 0.82], [0.025, 0.83], [0.001, 0.845]], 0, 0.05, 0, i % 3 ? 'wood' : 'steel', i % 3 ? [0xc99a5b, 0x2a1a12][i % 2] : 0x9098a0, { seg: 12 }));
  const hx = bx + 2.0; F.box(hx, 0.8, -1.65, 1.3, 1.6, 0.36, 'wood', 0x7a4f2a, { bevel: 0.01 }); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const px = hx - 0.42 + c * 0.42, py = 0.28 + r * 0.5; F.box(px, py + 0.02, -1.84, 0.37, 0.42, 0.03, 'powder', 0x15110d, { bevel: 0 }); F.geo(new THREE.SphereGeometry(0.125, 18, 10, 0, 6.2832, 0, 1.8).scale(0.96, 1, 1.12), px, py - 0.05, -1.95, 'powder', [0x14305e, 0xa01c1c, 0x17181a][(r + c) % 3], {}); F.box(px, py - 0.195, -1.96, 0.38, 0.022, 0.26, 'wood', 0x7a4f2a); }
  for (const px of [x1 - 1.2, x1 - 3.4]) { for (const q of [-0.13, 0.13]) F.box(px, 0.45, -2.6 + q, 1.8, 0.04, 0.2, 'wood', 0xa9743f, { bevel: 0.008 }); for (const s of [-1, 1]) F.box(px + s * 0.7, 0.22, -2.6, 0.06, 0.42, 0.4, 'steel', 0x50555b); }
  const kx = x1 + 1.35; F.box(kx, 1.15, 0.6, 1.9, 2.3, 1.9, 'planks', 0xe8e2d2, { bevel: 0.01 }).box(kx, 2.42, 0.55, 2.4, 0.14, 2.5, 'powder', S.c, { bevel: 0.02 }).box(kx, 1.4, -0.36, 1.2, 0.8, 0.05, 'powder', 0x14181c).box(kx, 0.97, -0.5, 1.4, 0.05, 0.34, 'wood', 0x7a4f2a); F.box(kx, 1.4, -0.39, 1.06, 0.66, 0.012, 'steel', 0x39434c);
  for (const s of [-1, 1]) F.cyl(s * (w / 2 + (s > 0 ? 0.25 : 0.6)), 3.2, -0.9, 0.07, 6.4, 'steel', 0x767c83, { seg: 10 }).box(s * (w / 2 + (s > 0 ? 0.25 : 0.6)), 6.35, -0.7, 0.9, 0.3, 0.3, 'powder', 0x2b2e33, { rx: 0.5 }).box(s * (w / 2 + (s > 0 ? 0.25 : 0.6)), 6.25, -0.56, 0.8, 0.22, 0.03, 'powder', 0xf4f2e4, { rx: 0.5 });
  { const f = new THREE.Mesh(new THREE.BoxGeometry(w + 5, 0.1, LEN + 4.5).translate(0, -0.02, LEN / 2 - 1.75)); f.position.copy(g.position); f.rotation.copy(g.rotation); f.updateMatrixWorld(true); addFloors('cage-' + S.id, floorsOf([f])); f.geometry.dispose(); } // (you stand on the slab)
  const m = F.b.mesh({ cast: true }); g.add(m);
  sign(g, [S.n.replace(' Batting Cages', '').toUpperCase(), 'BATTING CAGES'], 4.6, 1.15, 0, H + 0.62, -0.04, Math.PI, { bg: S.c === 0x1f5a34 ? '#143d23' : '#132b55', fg: '#ffffff', sub: '#ffd23f' }); sign(g, ['TOKENS $5', 'HELMETS ON, PLEASE'], 1.3, 0.42, kx, 2.02, -0.37, Math.PI, { bg: '#f4f1e6', fg: '#a01c1c', sub: '#333333' });
  for (let i = 0; i < S.k; i++) sign(g, [String(i + 1)], 0.42, 0.42, laneX(S, i) - 0.4, 3.2, -0.05, Math.PI, { bg: '#111418' });
  // what's in the way: the netting between the cages, the front and back, the rack, the benches, the booth, the machines
  const B = [], so = (x, z, hw, hd, h) => { const [a, b] = at(S, x, z); B.push(solid(a, b, hw, hd, y - 1, h + 1, S.a)); }; for (let i = 0; i <= S.k; i++) so(x0 + i * CW, LEN / 2, 0.06, LEN / 2, H); so(0, LEN, w / 2, 0.08, H); for (let i = 0; i < S.k; i++) { const x = laneX(S, i); so(x - 0.77, 0, 1.33, 0.06, H); so(x + 1.9, 0, 0.2, 0.06, H); so(x, PLATE + D, 0.4, 0.5, 1.6); }
  so(bx, -1.6, 0.8, 0.2, 1); so(hx, -1.7, 0.7, 0.3, 1.6); so(x1 - 2.3, -2.6, 2.0, 0.25, 0.5); so(kx, 0.6, 0.95, 0.95, 2.4); return B;
}
function machine(F, x, z, c) { F.at(x, z, Math.PI, () => { // two wheels on a stand, the ball chute and its hopper (front = towards the plate)
  for (const [a, b] of [[-0.42, 0.35], [0.42, 0.35], [0, -0.55]]) F.rod([a, 0.04, b], [0, 0.95, 0], 0.028, 'powder', 0x2b2e33, 8); F.box(0, 1.0, -0.06, 0.26, 0.1, 0.62, 'powder', c, { bevel: 0.012 }); for (const s of [-1, 1]) F.cyl(s * 0.2, 1.36, 0.16, 0.19, 0.09, 'rubber', 0x17181a, { seg: 26 }).cyl(s * 0.2, 1.36, 0.16, 0.12, 0.1, 'powder', c, { seg: 20 }).box(s * 0.2, 1.16, 0.14, 0.13, 0.3, 0.13, 'powder', 0x3a3e44);
  F.box(0, 1.33, -0.3, 0.1, 0.02, 0.7, 'steel', 0xb9c0c6).rod([0, 1.35, -0.6], [0, 1.95, -0.62], 0.05, 'steel', 0xb9c0c6, 12); F.lathe([[0.06, 0], [0.32, 0.26], [0.33, 0.27], [0.33, 0.44], [0.34, 0.45]], 0, 1.93, -0.62, 'powder', c, { seg: 20 }); for (let i = 0; i < 14; i++) F.ball(Math.cos(i * 2.4) * 0.05 * Math.sqrt(i) * 1.35, 2.3, -0.62 + Math.sin(i * 2.4) * 0.05 * Math.sqrt(i) * 1.35, 0.0375, 'powder', 0xf2d21c, { seg: 10, seg2: 8 });
  F.box(0.42, 1.3, 0.35, 0.05, 0.62, 0.05, 'powder', 0x2b2e33).box(0.42, 1.62, 0.33, 0.22, 0.3, 0.06, 'powder', 0x14161a, { bevel: 0.01 });
}); }
export function near(me) {
  if (me.veh) return null;
  for (const S of CAGES) { if (S.y == null || Math.hypot(me.x - S.x, me.z - S.z) > 40) continue; const c = Math.cos(S.a), s = Math.sin(S.a), dx = me.x - S.x, dz = me.z - S.z, lx = dx * c - dz * s, lz = dx * s + dz * c; if (lz < -0.2 || lz > 5) continue;
    for (let i = 0; i < S.k; i++) if (Math.abs(lx - laneX(S, i)) < CW / 2 - 0.2) { const [x, z] = at(S, laneX(S, i), PLATE); return { kind: 'bat', hint: 'Press <kbd>E</kbd> to step into the batting cage', use: () => C.start('batting', { cage: { x, y: S.y + 0.03, z, a: S.a, d: D }, sub: S.n, done: S.done }).catch((e) => console.warn('activity', e)) }; } }
  return null;
}
export const onDone = (fn) => { for (const S of CAGES) S.done = fn; };
export const blips = () => CAGES.map((S) => ({ x: S.x, z: S.z, type: 'bat', name: S.n }));
