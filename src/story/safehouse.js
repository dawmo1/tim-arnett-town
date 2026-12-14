// Mission 5's inside of 313 East Pearl St, Geneseo (the WaterTwerks safehouse). The house on the street is a solid shell
// (region model 313-e-pearl-st), so its rooms are built out of sight under it like your own place (property.js) and
// entered through interiors.enterOwn: a kitchen across the back (the back door), the living room at the front (the front
// door, a guard watching TV) and the garage down the east side, where the shipping table stands by the water heater.
// Local coordinates: x east, z south, from the middle of the house; the floor is 400 m under the street.
import * as THREE from 'three';
import * as W from '../world.js';
import { addBoxes, removeBoxes, makeBox } from '../city/collide.js';
import { mat } from '../character.js';
import { textTexture } from '../util.js';
import * as interior from '../interiors.js';

export const HOUSE = { x: 35471.9, z: 8184.45, hw: 5, hd: 8.5 }; // (the shell's collision box: middle and half-sizes)
export const DEPTH = 400;
const HW = 6, HD = 9, CH = 3.0; // the rooms' half-width / half-depth and the ceiling
// walls as [x1, z1, x2, z2] with the doorways left out (built from runs with gaps)
const WALLS = [];
function run(ax, az, bx, bz, gaps = []) { // a straight wall from a to b, with gaps [from, to] along it
  const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
  let s = 0;
  for (const [g0, g1] of [...gaps, [L, L]]) { if (g0 > s) WALLS.push([ax + ux * s, az + uz * s, ax + ux * g0, az + uz * g0]); s = g1; }
}
run(-HW, -HD, HW, -HD, [[HW - 0.6, HW + 0.6]]);            // north (the back door in the middle)
run(-HW, HD, HW, HD, [[HW - 3.5, HW - 2.3]]);              // south (the front door, into the living room)
run(-HW, -HD, -HW, HD); run(HW, -HD, HW, HD);              // west, east
run(-HW, -3, HW, -3, [[HW - 3.2, HW - 1.8], [HW + 2.6, HW + 4.0]]); // kitchen | living room, garage
run(1, -3, 1, HD, [[7.4, 8.8]]);                           // living room | garage (a doorway near the front)
export const BACK = { x: 0, z: -HD + 0.7 }, FRONT = { x: -2.9, z: HD - 0.7 }; // just inside each door
export const HEATER = { x: 5.25, z: 7.9 }, PLANT = { x: 4.55, z: 7.75 };   // the water heater; where you stand to plant
export const TV = { x: -5.85, z: 2.2 };
// what blocks a guard's view: the walls, and the big things (low: only when you're crouched behind them)
const BLOCK = [], LOW = [];

let R = null; // the built room (interiors.enterOwn's shape)
const toW = (lx, lz) => ({ x: HOUSE.x + lx, z: HOUSE.z + lz });
export const local = (x, z) => ({ x: x - HOUSE.x, z: z - HOUSE.z });
export const world = toW;
export const room = () => R;

// a canvas texture (the WaterTwerks banner, the TV, the money)
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// Build the rooms under the house (once per entry); returns the room. people: put in by the mission (scripted, floorY).
export function build(scene) {
  if (R) return R;
  const y = W.groundHeight(HOUSE.x, HOUSE.z) - DEPTH, owner = 'story-safehouse', boxes = [];
  const g = new THREE.Group(); g.position.set(HOUSE.x, y, HOUSE.z); scene.add(g);
  const box = (c, sx, sy, sz, x, by, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m || mat(c)); b.position.set(x, by + sy / 2, z); b.receiveShadow = true; g.add(b); return b; };
  const solid = (x, z, sx, sz, h, list = h >= 1.5 ? BLOCK : h >= 0.85 ? LOW : null) => { boxes.push(makeBox(HOUSE.x + x, HOUSE.z + z, 1, 0, sx / 2, sz / 2, y - 1, h + 1)); list?.push([x - sx / 2, z - sz / 2, x + sx / 2, z + sz / 2]); };
  BLOCK.length = 0; LOW.length = 0;
  // floors: kitchen lino, living-room carpet, the garage's concrete
  box(0xcfc6b0, HW * 2, 0.2, 6, 0, -0.2, -6);
  box(0x6d6152, 7, 0.2, 12, -2.5, -0.2, 3);
  box(0x8d8d88, 5, 0.2, 12, 3.5, -0.2, 3);
  box(0x9b4f3a, 3.6, 0.02, 2.6, -3.4, 0, 2.2); // the living-room rug
  box(0xe9e4da, HW * 2, 0.2, HD * 2, 0, CH, 0); // ceiling
  // walls (with collision; a wall is in BLOCK for the guards' eyes)
  for (const [ax, az, bx, bz] of WALLS) {
    const L = Math.hypot(bx - ax, bz - az), cx = (ax + bx) / 2, cz = (az + bz) / 2, alongX = Math.abs(bx - ax) > Math.abs(bz - az);
    const sx = alongX ? L : 0.24, sz = alongX ? 0.24 : L, garage = cx > 1.05 && cz > -3.05;
    box(garage ? 0xb0aca2 : cz < -3.05 ? 0xe8dcc0 : 0xb7c4b0, sx, CH, sz, cx, 0, cz);
    boxes.push(makeBox(HOUSE.x + cx, HOUSE.z + cz, 1, 0, sx / 2, sz / 2, y - 1, CH + 1));
    BLOCK.push([cx - sx / 2, cz - sz / 2, cx + sx / 2, cz + sz / 2]);
  }
  // the doors themselves (shut: dark panels in the openings, with a knob)
  box(0x5d4030, 1.1, 2.1, 0.08, 0, 0, -HD + 0.02); box(0xc9a23a, 0.08, 0.08, 0.1, 0.4, 1.0, -HD + 0.1);
  box(0x5d4030, 1.1, 2.1, 0.08, -2.9, 0, HD - 0.02); box(0xc9a23a, 0.08, 0.08, 0.1, -2.5, 1.0, HD - 0.1);
  // ---- kitchen ----
  box(0xf2efe8, 5.2, 0.9, 0.62, -3.2, 0, -8.55); box(0x3e3a36, 5.3, 0.05, 0.66, -3.2, 0.9, -8.55); // counter, top
  box(0xe3ddd0, 5.2, 0.7, 0.36, -3.2, 1.6, -8.7); // upper cabinets
  box(0xd7dde0, 0.8, 1.85, 0.7, -5.5, 0, -6.6); solid(-5.5, -6.6, 0.8, 0.7, 1.85); // fridge
  box(0x9aa3a8, 0.6, 0.02, 0.4, -2.6, 0.93, -8.55); // the sink
  // the count table: cash in bands, a money counter, a laptop
  box(0x6b4a30, 1.6, 0.05, 1.0, 4.0, 0.76, -7.3); for (const [lx, lz] of [[-0.7, -0.4], [0.7, -0.4], [-0.7, 0.4], [0.7, 0.4]]) box(0x4a3322, 0.06, 0.76, 0.06, 4.0 + lx, 0, -7.3 + lz);
  solid(4.0, -7.3, 1.6, 1.0, 0.8);
  const cash = canvasTex(64, 32, (x) => { x.fillStyle = '#5f8f5a'; x.fillRect(0, 0, 64, 32); x.fillStyle = '#d9e6c8'; x.fillRect(26, 0, 12, 32); x.strokeStyle = '#2e4a2a'; x.strokeRect(2, 2, 60, 28); });
  const cashM = new THREE.MeshStandardMaterial({ map: cash, roughness: 0.9 });
  for (let i = 0; i < 9; i++) box(0, 0.16, 0.05 + (i % 3) * 0.03, 0.07, 3.55 + (i % 3) * 0.2, 0.81, -7.55 + Math.floor(i / 3) * 0.14, cashM);
  box(0x222326, 0.3, 0.16, 0.26, 4.4, 0.81, -7.5); box(0x1b1d22, 0.36, 0.02, 0.26, 4.25, 0.81, -7.05); // counter, laptop
  for (const [lx, lz] of [[-1.05, 0], [1.05, 0]]) { box(0x2b2b2b, 0.45, 0.45, 0.45, 4.0 + lx, 0, -7.3 + lz); box(0x2b2b2b, 0.45, 0.5, 0.06, 4.0 + lx * 1.2, 0.45, -7.3 + lz); }
  // ---- living room ----
  box(0x3a4a5a, 0.9, 0.45, 2.4, -3.9, 0, 2.2); box(0x3a4a5a, 0.25, 0.4, 2.4, -3.45, 0.45, 2.2); box(0x34414f, 0.9, 0.55, 0.22, -3.9, 0, 1.0); box(0x34414f, 0.9, 0.55, 0.22, -3.9, 0, 3.4); // couch (facing the TV)
  solid(-3.9, 2.2, 0.9, 2.6, 0.9);
  box(0x6b4a30, 0.6, 0.4, 1.1, -5.0, 0, 2.2); // coffee table
  box(0x2a2522, 0.4, 0.55, 1.8, -5.75, 0, TV.z); box(0x0c0c0e, 0.08, 0.75, 1.3, -5.8, 0.75, TV.z); // TV stand, TV
  const tvTex = canvasTex(256, 144, (x) => { const gr = x.createLinearGradient(0, 0, 0, 144); gr.addColorStop(0, '#1d5fa8'); gr.addColorStop(1, '#0b2a4a'); x.fillStyle = gr; x.fillRect(0, 0, 256, 144); x.fillStyle = '#e7f1ff'; x.font = 'bold 22px sans-serif'; x.fillText('HAWKEYES 17', 18, 44); x.fillText('BADGERS  14', 18, 74); x.fillStyle = '#ffd23f'; x.fillText('4TH  2:41', 18, 110); });
  const tv = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.68), new THREE.MeshBasicMaterial({ map: tvTex })); tv.position.set(-5.75, 1.12, TV.z); tv.rotation.y = Math.PI / 2; g.add(tv);
  // a WaterTwerks banner over the couch, and boxes of "car soap"
  const ban = canvasTex(512, 128, (x) => { x.fillStyle = '#0d5fa8'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#ffffff'; x.font = 'bold italic 64px sans-serif'; x.textAlign = 'center'; x.fillText('WaterTwerks', 256, 80); x.fillStyle = '#7fd3ff'; x.font = '20px sans-serif'; x.fillText('EMPLOYEE OF THE MONTH: NOBODY', 256, 112); });
  const bn = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: ban })); bn.position.set(-2.5, 2.2, HD - 0.14); bn.rotation.y = Math.PI; g.add(bn);
  box(0x0d5fa8, 0.5, 0.4, 0.4, -0.3, 0, 7.6); box(0x0d5fa8, 0.5, 0.4, 0.4, -0.3, 0.4, 7.7); box(0x0d5fa8, 0.5, 0.4, 0.4, 0.3, 0, 7.6);
  // ---- garage ----
  box(0x9e9a90, 0.06, 2.6, 4.6, HW - 0.14, 0, 3.0); for (let i = 0; i < 9; i++) box(0x8a867c, 0.07, 0.04, 4.6, HW - 0.18, 0.2 + i * 0.28, 3.0); // the roll-up door
  const crate = (x, z, sx, sz, h, c = 0xa27b4f) => { box(c, sx, h, sz, x, 0, z); box(0x7a5a38, sx + 0.02, 0.06, sz + 0.02, x, h * 0.5, z); solid(x, z, sx, sz, h); };
  crate(2.4, 0.6, 1.2, 1.2, 1.3); crate(2.4, 0.6, 0.9, 0.9, 0.7, 0xb58b5a); // (stacked)
  crate(4.9, -1.6, 1.0, 1.6, 1.15);
  crate(2.1, 5.6, 1.0, 1.0, 0.95);
  for (const [dx, dz] of [[5.45, -0.15], [5.5, 0.5]]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 12), mat(0x1565c0)); d.position.set(dx, 0.45, dz); g.add(d); } // soap drums
  solid(5.47, 0.18, 0.7, 1.3, 0.9);
  // the shipping table: boxes, tape, a scale, packing peanuts
  box(0x7d7d7d, 0.95, 0.05, 2.4, 5.2, 0.86, 3.6); for (const lz of [-1.1, 1.1]) for (const lx of [-0.4, 0.4]) box(0x555555, 0.05, 0.86, 0.05, 5.2 + lx, 0, 3.6 + lz);
  solid(5.2, 3.6, 0.95, 2.4, 0.9);
  box(0xc8a26e, 0.45, 0.35, 0.4, 5.2, 0.91, 2.8); box(0xc8a26e, 0.4, 0.3, 0.35, 5.25, 0.91, 3.4); box(0xc8a26e, 0.5, 0.25, 0.45, 5.15, 0.91, 4.3);
  box(0x2b2b2b, 0.3, 0.06, 0.3, 5.2, 0.91, 4.85); box(0xd0d0d0, 0.16, 0.03, 0.16, 5.2, 0.97, 4.85); // the scale
  box(0x6e6e6e, 0.1, 0.1, 0.1, 5.0, 0.91, 2.2); // tape
  // the water heater (the bomb goes on its front)
  const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 1.55, 16), mat(0xe8e8e2)); wh.position.set(HEATER.x, 0.78, HEATER.z); g.add(wh);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.33, 0.12, 16), mat(0xbdbdb5)); cap.position.set(HEATER.x, 1.61, HEATER.z); g.add(cap);
  box(0xb08040, 0.05, 0.9, 0.05, HEATER.x, 1.6, HEATER.z); // flue
  box(0x9e9e96, 0.06, 0.14, 0.2, HEATER.x - 0.32, 0.3, HEATER.z); // gas valve
  const lbl = canvasTex(64, 96, (x) => { x.fillStyle = '#f5f5f0'; x.fillRect(0, 0, 64, 96); x.fillStyle = '#c62828'; x.fillRect(4, 4, 56, 14); x.fillStyle = '#222'; x.font = 'bold 10px sans-serif'; x.fillText('50 GAL GAS', 6, 34); x.fillText('FLAMMABLE', 6, 50); });
  const lb = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.3), new THREE.MeshBasicMaterial({ map: lbl })); lb.position.set(HEATER.x - 0.335, 1.0, HEATER.z); lb.rotation.y = -Math.PI / 2; g.add(lb);
  solid(HEATER.x, HEATER.z, 0.7, 0.7, 1.6);
  // ceiling lights (the room's light is the one shop light; these are just the fittings)
  for (const [lx, lz] of [[-2.5, -6], [3.5, -6], [-2.5, 3], [3.5, 3]]) box(0xfffbe6, 0.5, 0.04, 0.5, lx, CH - 0.06, lz, new THREE.MeshBasicMaterial({ color: 0xfff6d8 }));
  addBoxes(owner, boxes);
  R = { kind: 'safehouse', under: true, story: true, store: { name: '313 E Pearl St', alarmed: false, alarm: false, progress: 0, cooldown: 0 },
    group: g, owner, people: [], x: HOUSE.x, y, z: HOUSE.z, w: HW * 2, d: HD * 2, cs: 1, sn: 0, exit: null, ceil: CH - 0.2, half: [HW, HD],
    lx: HOUSE.x + 0.5, ly: 2.6, lz: HOUSE.z, light: [0xffe6c0, 14],
    onLeave() { removeBoxes(owner); R = null; } };
  return R;
}
export function enter(scene) { const r = build(scene); interior.enterOwn(r); return r; }
export function leave() { if (interior.room === R && R) interior.leave(); else if (R) { R.onLeave(); R.group.parent?.remove(R.group); R = null; } }

// can a guard at (ax, az) see (bx, bz)? local coordinates; low: the target's crouched (behind waist-high things too)
const inRect = (x, z, r) => x > r[0] && x < r[2] && z > r[1] && z < r[3];
export function sees(ax, az, bx, bz, low) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 0.2);
  for (let i = 1; i < n; i++) {
    const k = i / n, x = ax + (bx - ax) * k, z = az + (bz - az) * k;
    for (const r of BLOCK) if (inRect(x, z, r)) return false;
    if (low && i < n - 2) for (const r of LOW) if (inRect(x, z, r)) return false;
  }
  return true;
}
// outside: the house itself (and the map's buildings) between a guard and you
export function seesOutside(ax, az, bx, bz, y) {
  const r = [HOUSE.x - HOUSE.hw, HOUSE.z - HOUSE.hd, HOUSE.x + HOUSE.hw, HOUSE.z + HOUSE.hd], L = Math.hypot(bx - ax, bz - az);
  for (let i = 1, n = Math.ceil(L / 0.3); i < n; i++) { const k = i / n; if (inRect(ax + (bx - ax) * k, az + (bz - az) * k, r)) return false; }
  const t = W.rayBuildings(ax, y + 1.4, az, (bx - ax) / L, 0, (bz - az) / L, L);
  return !(t < L - 0.5);
}
