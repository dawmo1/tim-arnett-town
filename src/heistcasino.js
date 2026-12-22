// The casino heist's place (src/cheist.js runs the job): The Lucky Arnett (the Isle Casino's hall in Bettendorf,
// landmarks.js: inside 5832..5916 x -4..38, the front door on the east wall at z 24..32), plus what the heist adds:
// - on the casino floor (always there near the casino, never only during a job): a green steel STAFF ONLY door in the
//   north-west corner with a keycard reader, and two security cameras on the north wall
// - the back of house, built out of sight under the casino like the other rooms (interiors.enterOwn): the stairs down,
//   a corridor with a security room (the operator at his monitors; the console turns every camera and laser off) and
//   the counting room on either side, a laser curtain across the corridor, the vault anteroom with two keycard readers
//   (swiped together by two of the crew) and the round vault door, and the vault: eight cash carts, four gold pallets
//   and the Lucky Arnett itself, a solid gold horseshoe in a laser case
// One list of walls feeds the meshes, the collision and the guards' line of sight (the bank's had drifted apart).
// Everything that moves (guards, cameras, lasers) runs off the shared clock, so every game in the crew sees the same.
// Coordinates: game x east, z south; the back of house's local x/z are from BOH, its floor DEPTH m under the street.
import * as THREE from 'three';
import * as W from './world.js';
import { addBoxes, removeBoxes, makeBox } from './city/collide.js';
import { textTexture } from './util.js';
import * as interior from './interiors.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Fit, seed } from './fit.js';
import * as FT from './fitshop.js';
import * as FB from './fitbiz.js';
import * as FC from './fitcasino.js';
import * as fh from './fitheist.js';
import { onBeat as beatAt, inCone as coneAt, camHeading as camAt, bx, camMesh, coneMesh, tex as btex } from './heistbank.js';

export const CASINO = { x: 5874, z: 17, name: 'The Lucky Arnett' };
export const HALL = { x0: 5832, x1: 5916, z0: -4, z1: 38 };
export const DOOR = { x: 5920, z: 28 };      // just outside the front door (east wall)
export const INSIDE = { x: 5913.6, z: 28 };  // just inside it
export const STAFF = { x: 5836.2, z: -3.1 }; // in front of the staff door (inside the hall, north-west corner)
const SDX = 5836.2, SDZ = -3.985;            // the staff door's face on the north wall
export const DOCK = { x: 5900, z: 171 };     // the getaway boat waits here on the river, south of the casino
export const NEAR = 200;
// the casino heist's drop-offs: the riverbank 2-3 km off along the Mississippi (a boat noses in, or walk down from the road)
export const DROPS = [{ x: 3500, z: -372, n: 'the riverbank in the East Village, Davenport' }, { x: 8000, z: 72, n: 'the riverbank in east Bettendorf' }, { x: 7500, z: 968, n: 'the riverbank off River Drive, Moline' }];
// the getaway boat's mooring: a few metres out from the bank south of the casino
export function dockSpot() {
  let z = DOCK.z;
  for (let zz = DOCK.z - 40; zz <= DOCK.z + 30; zz += 1) if (W.terrainHeight(DOCK.x, zz) <= W.WATER_Y + 0.05) { z = zz; break; }
  return { x: DOCK.x, z: z + 6, shore: z };
}
export const DEPTH = 400;
export const onBeat = beatAt, inCone = coneAt, camHeading = camAt;
export const CAM_RANGE = 15, CAM_HALF = 0.5;
export const inHall = (x, z) => x > HALL.x0 && x < HALL.x1 && z > HALL.z0 && z < HALL.z1;
export function hallY() { for (const R of interior.halls) if (R.store?.name === CASINO.name && Number.isFinite(R.y)) return R.y; return W.groundHeight(CASINO.x, CASINO.z); }

// ---------- the casino floor: beats, cameras, line of sight (game coordinates) ----------
// a beat: [x, z, wait s, heading while waiting], walked round and round (heistbank.js onBeat)
export const FLOOR_GUARDS = [
  [[5834.6, 35, 3, Math.PI / 2], [5834.6, 7.5, 2.5, Math.PI / 2], [5834.6, 0.4, 3.5, Math.PI * 0.75], [5834.6, 20, 0]],
  [[5852.5, -2.2, 3, -Math.PI / 2], [5852.5, 9, 3, Math.PI], [5852.5, 26, 2.5, -Math.PI / 2], [5852.5, 9, 0]],
];
export const FLOOR_CAMS = [[5833.2, -3.6, Math.PI * 0.3, 3.9], [5848.5, -3.6, -1.0, 3.9]]; // (the two sweeps leave about 2.4 s in every 9 when neither sees the staff door: time the swipe)
// gamblers on the floor when you go in loud, where they kneel
export const HOSTAGES = [[5839.5, 2.7, Math.PI, 'elderly'], [5844.5, 2.7, Math.PI, 'jeans'], [5841.5, 15.2, 0, 'suit'], [5846.5, 24.3, 0, 'office'],
  [5855.5, 6.5, -Math.PI / 2, 'cashier'], [5858, 18, -Math.PI / 2, 'jeans'], [5862, 3.2, Math.PI, 'suit']];
const FBLOCK = [4, 13, 22, 31].map((z) => [5837.6, z - 1.15, 5850.4, z + 1.15]), FLOW = [[5856, -2.8, 5872, 0.4]];
const inRect = (x, z, r) => x > r[0] && x < r[2] && z > r[1] && z < r[3];
function clear(ax, az, bx_, bz, full, low, crouched) {
  const L = Math.hypot(bx_ - ax, bz - az), n = Math.ceil(L / 0.25);
  for (let i = 1; i < n; i++) {
    const k = i / n, x = ax + (bx_ - ax) * k, z = az + (bz - az) * k;
    for (const r of full) if (inRect(x, z, r)) return false;
    if (crouched && i < n - 2) for (const r of low) if (inRect(x, z, r)) return false;
  }
  return true;
}
export const seesFloor = (ax, az, bx_, bz, crouched) => clear(ax, az, bx_, bz, FBLOCK, FLOW, crouched);

// ---------- the back of house (local x/z from BOH) ----------
export const BOH = { x: 5850, z: 10 };
export const blocal = (x, z) => ({ x: x - BOH.x, z: z - BOH.z });
export const bworld = (lx, lz) => ({ x: BOH.x + lx, z: BOH.z + lz });
export const LANDING = { x: 0, z: -15.2 };   // where you come down
export const UPSTAIRS = { x: 0, z: -16.3 };  // the stairs back up
export const CONSOLE = { x: 7.3, z: -12.3 };  // stand here to hack the security console (the desk's north end, out of the corridor camera's sight through the doorway)
export const OPERATOR = { x: 7.6, z: -10.4, h: Math.PI / 2 }; // seated at his monitors, facing east
export const READERS = [{ x: -4.2, z: 5.25 }, { x: 4.2, z: 5.25 }];   // stand here to swipe (the readers on the vault wall)
export const THERMAL = [{ x: -0.85, z: 5.3 }, { x: 0.85, z: 5.3 }];  // loud: where the thermal charges go on the door
export const LASER_Z = -4, LASER_HALF = 0.32;  // the laser curtain across the corridor
// the loot: [key, x, z, reach]: c0-7 cash carts, n0-1 the counting tables, g0-3 gold pallets, s the Lucky Arnett
export const CARTS = [[-6.2, 10.6], [-3.6, 10.6], [3.6, 10.6], [6.2, 10.6], [-6.2, 13.9], [-3.6, 13.9], [3.6, 13.9], [6.2, 13.9]];
export const COUNTS = [[-5.4, -11.7], [-5.4, -8.3]];
export const GOLD = [[-6.1, 17.4], [-6.1, 20.0], [6.1, 17.4], [6.1, 20.0]];
export const STATUE = { x: 0, z: 18.6 };
export const LOOT = [...CARTS.map(([x, z], i) => ['c' + i, x, z, 1.35]), ...COUNTS.map(([x, z], i) => ['n' + i, x + 1.05, z, 1.3]), ...GOLD.map(([x, z], i) => ['g' + i, x + (x < 0 ? 1.15 : -1.15), z, 1.25]), ['s', STATUE.x, STATUE.z - 1.75, 1.2]];
export const BACK_GUARDS = [
  [[0, -13.6, 3, Math.PI], [0, -6.6, 2.5, 0], [0, -13.6, 0]],
  [[-5.4, 0.4, 3, Math.PI / 2], [5.4, 0.4, 3, -Math.PI / 2], [5.4, 4.2, 2, Math.PI], [-5.4, 4.2, 2, Math.PI]],
];
export const BACK_CAMS = [[-1.35, -12.6, 0.1, 3.1], [6.75, -1.75, Math.atan2(-1, 1), 3.1], [7.65, 7.6, Math.atan2(-1, 1), 3.7]]; // (the corridor camera watches south from past the stairs: you always arrive out of its sight)
const CH = 3.4, VCH = 4.2, VZ0 = 7.2, VZ1 = 21.5; // ceilings; the vault's front wall face (inside) and back wall
// walls: [x0, z0, x1, z1, h] (local; meshes, collision and sight all come from this one list)
const WALLS = [
  [-1.9, -19.2, -1.6, -11.2], [-1.9, -9.8, -1.6, -2], [1.6, -19.2, 1.9, -11.2], [1.6, -9.8, 1.9, -2], // the corridor (doorways at z -11.2..-9.8)
  [-1.9, -19.5, 1.9, -19.2],                                                                           // the stairwell's end
  [-1.6, -14.45, 0.5, -14.15],                                                                         // a screen wall at the foot of the stairs (walk round its east end): the corridor can't see you arrive
  [1.6, -14.3, 9.3, -14], [1.6, -6, 9.3, -5.7], [9, -14, 9.3, -6],                                     // the security room
  [-9.3, -14.3, -1.6, -14], [-9.3, -6, -1.6, -5.7], [-9.3, -14, -9, -6],                               // the counting room
  [-7.3, -2.3, -1.6, -2], [1.6, -2.3, 7.3, -2], [-7.3, -2, -7, 6], [7, -2, 7.3, 6],                    // the anteroom
  [-8.3, 6, -1.75, VZ0], [1.75, 6, 8.3, VZ0],                                                          // the vault's front wall (round door between)
  [-8.3, VZ0, -8, VZ1 + 0.3], [8, VZ0, 8.3, VZ1 + 0.3], [-8.3, VZ1, 8.3, VZ1 + 0.3],                    // the vault
];
const DOORBOX = [-1.75, 6, 1.75, VZ0]; // the shut vault door (collision and sight; gone once it's open)
const BLOCK = WALLS.map((w) => w.slice(0, 4)), LOW = [];
export const seesBack = (ax, az, bx_, bz, crouched) => clear(ax, az, bx_, bz, BLOCK, LOW, crouched);

// ---------- materials ----------
let T = null;
function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } t.userData.keep = true; return t; }
// the Lucky Arnett's horseshoe emblem
function horseshoe(x, cx, cy, r, col) {
  x.save(); x.strokeStyle = col; x.lineCap = 'round'; x.lineWidth = r * 0.42; x.beginPath(); x.arc(cx, cy, r, Math.PI * 0.82, Math.PI * 2.18, false); x.stroke();
  x.fillStyle = 'rgba(0,0,0,0.45)'; for (let k = 0; k < 7; k++) { const a = Math.PI * 0.9 + (k / 6) * Math.PI * 1.2; x.beginPath(); x.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, r * 0.06, 0, 7); x.fill(); }
  x.restore();
}
export const warmMats = () => Object.values(mats()).filter((m) => m?.isMaterial); // (main.js prewarmShaders)
function mats() {
  if (T) return T;
  const B = btex();
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const carpet = canvasTex(256, 256, (x, w) => { x.fillStyle = '#0f3b2a'; x.fillRect(0, 0, w, w); x.strokeStyle = '#c9a54a'; x.lineWidth = 3; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { x.beginPath(); x.arc(64 + i * 128, 64 + j * 128, 36, 0, 7); x.stroke(); horseshoe(x, 64 + i * 128, 66 + j * 128, 16, '#c9a54a'); } x.fillStyle = '#7a1f2b'; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { x.beginPath(); x.arc(i * 128, j * 128, 8, 0, 7); x.fill(); } }, true);
  const tile = canvasTex(256, 256, (x, w) => { x.fillStyle = '#9fa3a6'; x.fillRect(0, 0, w, w); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#a9adb0' : '#979b9e'; x.fillRect(i * 64 + 1, j * 64 + 1, 62, 62); } }, true);
  const plate = canvasTex(256, 256, (x, w) => { x.fillStyle = '#7d8388'; x.fillRect(0, 0, w, w); x.fillStyle = '#8e9499'; for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { x.save(); x.translate(i * 16 + 8, j * 16 + 8); x.rotate((i + j) % 2 ? 0.7 : -0.7); x.fillRect(-5, -1.5, 10, 3); x.restore(); } }, true);
  const wall = canvasTex(256, 256, (x, w) => { x.fillStyle = '#e7e1d2'; x.fillRect(0, 0, w, w); x.fillStyle = '#d9d1bf'; for (let j = 0; j < 8; j++) x.fillRect(0, j * 32, w, 2); }, true);
  const monitor = canvasTex(512, 256, (x, w, h) => { // the camera wall: a grid of grainy feeds
    x.fillStyle = '#05080a'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const X = 6 + i * 126, Y = 6 + j * 124, g = x.createLinearGradient(X, Y, X, Y + 116); g.addColorStop(0, '#203a34'); g.addColorStop(1, '#0f1d1a'); x.fillStyle = g; x.fillRect(X, Y, 120, 116);
      x.fillStyle = 'rgba(160,220,190,0.35)'; for (let k = 0; k < 5; k++) x.fillRect(X + 10 + k * 22, Y + 60 + ((i * 7 + k * 13 + j * 5) % 30), 14, 30);
      x.fillStyle = '#c7f5d9'; x.font = '12px monospace'; x.fillText(`CAM ${j * 4 + i + 1}`, X + 6, Y + 14); x.fillStyle = '#ff4b4b'; x.fillText('● REC', X + 70, Y + 14);
    }
  });
  const off = canvasTex(64, 32, (x, w, h) => { x.fillStyle = '#050505'; x.fillRect(0, 0, w, h); x.fillStyle = '#222'; x.fillRect(4, 14, w - 8, 3); });
  const emblem = canvasTex(256, 256, (x, w) => { x.fillStyle = '#0e3326'; x.beginPath(); x.arc(128, 128, 124, 0, 7); x.fill(); x.strokeStyle = '#d9b24c'; x.lineWidth = 8; x.beginPath(); x.arc(128, 128, 116, 0, 7); x.stroke(); horseshoe(x, 128, 140, 56, '#e8c35a'); x.fillStyle = '#e8c35a'; x.font = '700 26px Georgia, serif'; x.textAlign = 'center'; x.fillText('THE LUCKY ARNETT', 128, 236 - 24); });
  const vface = canvasTex(512, 512, (x, w) => {
    const c = w / 2, g = x.createRadialGradient(c, c * 0.8, 20, c, c, c); g.addColorStop(0, '#e6e2d6'); g.addColorStop(0.6, '#b9b4a6'); g.addColorStop(1, '#8f8a7c'); x.fillStyle = g; x.fillRect(0, 0, w, w);
    for (let r = 40; r < c; r += 9) { x.strokeStyle = r % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.07)'; x.lineWidth = 3; x.beginPath(); x.arc(c, c, r, 0, 7); x.stroke(); }
    x.fillStyle = '#0e3326'; x.beginPath(); x.arc(c, c, 120, 0, 7); x.fill(); horseshoe(x, c, c + 12, 62, '#d9b24c');
    x.strokeStyle = '#6b6557'; x.lineWidth = 6; for (const r of [244, 190, 124]) { x.beginPath(); x.arc(c, c, r, 0, 7); x.stroke(); }
    x.fillStyle = '#4a463c'; for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; x.beginPath(); x.arc(c + Math.cos(a) * 158, c + Math.sin(a) * 158, 8, 0, 7); x.fill(); }
  });
  T = {
    B, carpet: std({ map: carpet, roughness: 0.95 }), tile: std({ map: tile, roughness: 0.5 }), plate: std({ map: plate, roughness: 0.35, metalness: 0.7 }), wall: std({ map: wall, roughness: 0.85 }),
    ceil: std({ color: 0xd7d2c6, roughness: 0.9 }), green: std({ color: 0x14513a, roughness: 0.55 }), gold: B.gold, brass: std({ color: 0xb08d3c, roughness: 0.3, metalness: 0.9 }),
    walnut: B.walnut, steel: B.steel, dark: B.dark, cash: B.cash, red: B.red, grn: B.green, lamp: B.lamp, glass: B.glass,
    door: std({ color: 0x1f5c42, roughness: 0.45, metalness: 0.4 }), felt: std({ color: 0x1b6b43, roughness: 0.9 }),
    monitor: new THREE.MeshBasicMaterial({ map: monitor }), off: new THREE.MeshBasicMaterial({ map: off }),
    laser: new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
    glow: new THREE.MeshBasicMaterial({ color: 0xff8a1e, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
    emblem: new THREE.MeshBasicMaterial({ map: emblem, transparent: true }), vface: std({ map: vface, roughness: 0.3, metalness: 0.8 }),
    vring: std({ color: 0x9a9484, roughness: 0.3, metalness: 0.85 }), vsleeve: std({ color: 0xa29d8e, roughness: 0.3, metalness: 0.85, side: THREE.BackSide }),
    staff: new THREE.MeshBasicMaterial({ map: textTexture(['STAFF ONLY', 'AUTHORISED PERSONNEL'], { w: 256, h: 112, bg: '#0e3326', fg: '#e8c35a', size: 30 }) }),
    exit: new THREE.MeshBasicMaterial({ map: textTexture(['CASINO FLOOR', 'EXIT'], { w: 256, h: 128, bg: '#1b5e20', fg: '#ffffff', size: 38 }) }),
    sec: new THREE.MeshBasicMaterial({ map: textTexture(['SECURITY'], { w: 256, h: 64, bg: '#1d1a14', fg: '#e3c26a', size: 40 }) }),
    cnt: new THREE.MeshBasicMaterial({ map: textTexture(['COUNT ROOM'], { w: 256, h: 64, bg: '#1d1a14', fg: '#e3c26a', size: 40 }) }),
  };
  for (const m of Object.values(T)) if (m?.map) m.map.userData.keep = true; // (shared: nothing frees them)
  return T;
}
const P = (m, w, h, x, y, z, ry, rx, su = 1, sv = 1) => { const ge = new THREE.PlaneGeometry(w, h); if (su !== 1 || sv !== 1) { const a = ge.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * su, a.getY(i) * sv); } const me = new THREE.Mesh(ge, m); me.position.set(x, y, z); me.rotation.set(rx || 0, ry || 0, 0, 'YXZ'); me.receiveShadow = true; return me; };

// ---------- the staff door and cameras on the casino floor (always there while you're near; the job opens / blows it) ----------
let F = null;
export const floorBuilt = () => !!F;
function buildFloor(scene) {
  const y = hallY(), t = mats(), g = new THREE.Group(); g.name = 'casino-staff'; scene.add(g);
  // the door: a frame that overlaps the wall round the opening, the leaf (swings in, hinged west), a push bar, the sign,
  // the keycard reader with its lamp
  const fz = SDZ;
  bx(g, t.brass, 1.5, 0.12, 0.1, SDX, y + 2.32, fz + 0.04); for (const s of [-1, 1]) bx(g, t.brass, 0.12, 2.44, 0.1, SDX + s * 0.69, y, fz + 0.04);
  bx(g, t.dark, 1.3, 2.32, 0.02, SDX, y, fz + 0.005); // (the dark opening behind the leaf)
  const hinge = new THREE.Group(); hinge.position.set(SDX - 0.62, y, fz + 0.06); g.add(hinge);
  const leaf = bx(hinge, t.door, 1.22, 2.28, 0.06, 0.61, 0.02, 0); void leaf;
  bx(hinge, t.brass, 0.9, 0.06, 0.06, 0.66, 1.05, 0.06); bx(hinge, t.brass, 0.05, 0.05, 0.05, 1.12, 1.05, 0.04);
  const sign = P(t.staff, 0.8, 0.35, 0.61, 1.75, 0.035); hinge.add(sign);
  const rd = new THREE.Group(); rd.position.set(SDX + 0.95, y + 1.25, fz + 0.04); g.add(rd);
  bx(rd, t.dark, 0.14, 0.22, 0.05, 0, -0.11, 0); bx(rd, 0x111111, 0.1, 0.04, 0.052, 0, -0.03, 0.002);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), t.red); lamp.position.set(0, 0.06, 0.03); rd.add(lamp);
  // the breaching charge (loud, while it counts down) and the scorch once it's blown
  const charge = new THREE.Group(); charge.position.set(SDX + 0.35, y + 1.05, fz + 0.12); charge.visible = false; g.add(charge);
  bx(charge, 0x3b3f2a, 0.22, 0.14, 0.06, 0, -0.07, 0); const cled = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), t.red); cled.position.set(0.06, 0.03, 0.035); charge.add(cled);
  const scorch = P(new THREE.MeshBasicMaterial({ color: 0x0a0806, transparent: true, opacity: 0.7, depthWrite: false }), 2.2, 2.6, SDX, y + 1.2, fz + 0.03); scorch.visible = false; g.add(scorch);
  const cams = FLOOR_CAMS.map(([x, z, h, ch]) => ({ sw: camMesh(g, x, y + ch, z, h, [0, 0.12, SDZ - z]), cone: coneMesh(g, x, y, z) }));
  addBoxes('casino-staff', [makeBox(SDX, fz + 0.02, 1, 0, 0.7, 0.06, y - 0.5, 3)]);
  F = { g, hinge, lamp, charge, cled, scorch, cams, y, open: 0 };
}
function dropFloor() { if (!F) return; removeBoxes('casino-staff'); F.g.parent?.remove(F.g); F.g.traverse((m) => { if (m.geometry && !m.geometry.userData.keep) m.geometry.dispose(); }); F = null; }
// o = { power (cameras off), door (0 shut, 1 open, 2 blown), charge (0..1 the fuse, -1 none), cones }
export function floorState(t, dt, o) {
  if (!F) return;
  F.cams.forEach((c, i) => { const live = !o.power, h = camHeading(FLOOR_CAMS[i], t, i); c.sw.rotation.y = h; c.cone.rotation.y = h; c.cone.visible = live && o.cones; c.sw.userData.led.material = live ? mats().red : mats().dark; });
  const want = o.door ? 1 : 0;
  F.open += (want - F.open) * Math.min(1, dt * 3);
  F.hinge.rotation.y = o.door === 2 ? 0 : -F.open * 1.6; F.hinge.visible = o.door !== 2; F.scorch.visible = o.door === 2;
  F.lamp.material = o.door ? mats().grn : mats().red;
  F.charge.visible = o.charge >= 0 && o.door !== 2;
  if (F.charge.visible) F.cled.visible = Math.sin(performance.now() / (60 + (1 - o.charge) * 240)) > 0;
}
// near the casino: the door and cameras stand (main.js calls this every frame, through cheist.update)
export function floorTick(scene, me) {
  const near = Math.hypot(me.x - CASINO.x, me.z - CASINO.z) < NEAR && me.y > hallY() - 100;
  const want = near && interior.halls && [...interior.halls].some((R) => R.store?.name === CASINO.name);
  if (want && !F) buildFloor(scene); else if (!want && F) dropFloor();
  if (F && Math.abs(F.y - hallY()) > 0.02) { dropFloor(); buildFloor(scene); } // (the hall's floor height arrived after we built)
}

// ---------- the back of house ----------
let R = null;
export const backRoom = () => R;
export function buildBack(scene) {
  if (R) return R;
  const y = W.groundHeight(CASINO.x, CASINO.z) - DEPTH, owner = 'casino-back', boxes = [], t = mats();
  const g = new THREE.Group(); g.position.set(BOH.x, y, BOH.z); g.name = 'casino-back'; scene.add(g);
  const solid = (x0, z0, x1, z1, h = 6) => boxes.push(makeBox(BOH.x + (x0 + x1) / 2, BOH.z + (z0 + z1) / 2, 1, 0, (x1 - x0) / 2, (z1 - z0) / 2, y - 1, h + 1));
  const add = (m) => { g.add(m); return m; };
  const F = new Fit(), rnd = seed(63), GD = 0xb9923e, WD = 0x3f2414, cream = ['plaster', 0xddd3bd], low = [1.0, 'wood', WD, GD, 'steel', 0x4e2e1a], CW = { low, crown: 0xeee6d4 }, GW = { low: [1.1, 'wood', 0x12402e, GD, 'steel', 0x17503a], crown: 0xeee6d4 }, SW = { base: 0x1b1c1e };
  F.room = { W: 8.5, D: 20.4, h: VCH, y: 0, cx: 0, cz: 1 };
  for (const [x0, z0, x1, z1] of WALLS) solid(x0, z0, x1, z1, (z0 >= 6 ? VCH : CH) + 2); // (one list: collision and sight; the faces are drawn room by room below, on the same lines)
  // ---- the corridor: terrazzo, walnut panels, cream plaster; the stairs up behind the landing, the screen wall at their foot
  fh.floor(F, -1.6, -17, 1.6, -2, 'terrazzo', 0xd8d2c4); fh.ceil(F, -1.6, -17, 1.6, -2, CH, 'ceiling');
  for (const s of [-1, 1]) { const w = (a, b, o) => (s < 0 ? fh.run(F, -1.6, b, -1.6, a, CH, cream, o) : fh.run(F, 1.6, a, 1.6, b, CH, cream, o)); w(-17, -11.2, CW); w(-11.2, -9.8, { y0: 2.3 }); w(-9.8, -2, CW); fh.jamb(F, s * 1.75, -10.5, Math.PI / 2, 1.4, 2.3, 0.3, 'wood', WD); fh.floor(F, s < 0 ? -1.9 : 1.6, -11.2, s < 0 ? -1.6 : 1.9, -9.8, 'marbleDark', null, 0.004); }
  F.at(0, -17, 0, () => { fh.stairs(F, 3.2, 2.2, 8, 0.22, CH, ['plaster', 0xcfc6b2], ['marble', 0xcfc8ba], GD); F.box(0, 0.5, -0.02, 3.18, 0.05, 0.05, 'steel', GD, { bevel: 0.01 }); for (const s of [-1.2, 0, 1.2]) F.rod([s, 0, -0.02], [s, 0.5, -0.02], 0.02, 'steel', GD); }); solid(-1.6, -17.1, 1.6, -16.9, 4);
  F.box(-0.55, CH / 2, -14.3, 2.1, CH, 0.3, 'plaster', 0xddd3bd, { bevel: 0 }).box(-0.55, 0.5, -14.3, 2.13, 1.0, 0.34, 'wood', WD, { bevel: 0.006 }).box(-0.54, 1.02, -14.3, 2.15, 0.05, 0.38, 'steel', GD, { bevel: 0.008 }); F.at(-0.5, -14.15, 0, () => { F.box(0, 1.85, 0.02, 1.0, 1.0, 0.03, 'wood', 0x2a1a10, { bevel: 0.01 }).print(0, 1.85, 0.038, 0.86, 0.86, 'cs:roul'); });
  F.box(0, 0.005, -9.6, 1.5, 0.01, 8.6, 'carpet', 0x7a1424, { bevel: 0 }); for (const s of [-1, 1]) F.box(s * 0.78, 0.006, -9.6, 0.06, 0.012, 8.6, 'steel', GD, { bevel: 0 });
  for (const z of [-16, -12.6, -9, -5.5]) F.troffer(0, CH, z, 0.6, 0.6, 0xffeccb, 0.85); for (const s of [-1, 1]) for (const z of [-12.8, -7.6, -3]) F.at(s * 1.6, z, -s * Math.PI / 2, () => FC.sconce(F, 1.95));
  F.at(0, -16.98, 0, () => F.box(0, CH - 0.45, 0, 1.0, 0.5, 0.05, 'powder', 0x1b1c1e, { bevel: 0.008 }).rod([-0.4, CH - 0.2, 0], [-0.4, CH, 0], 0.008, 'steel').rod([0.4, CH - 0.2, 0], [0.4, CH, 0], 0.008, 'steel')); add(P(t.exit, 0.9, 0.42, 0, CH - 0.45, -16.95));
  for (const [s, m] of [[1, t.sec], [-1, t.cnt]]) { F.box(s * 1.575, 2.62, -10.5, 0.05, 0.36, 1.3, 'wood', WD, { bevel: 0.01 }); add(P(m, 1.15, 0.26, s * 1.545, 2.62, -10.5, -s * Math.PI / 2)); }
  // ---- the security room: the camera wall, the long desk, the console, the machine racks, the operator's chair
  const sec = ['plaster', 0x6f7a80]; fh.floor(F, 1.9, -14, 9, -6, 'carpetDeep', 0x3a4046); fh.ceil(F, 1.9, -14, 9, -6, CH, 'ceiling', 0x9aa0a4);
  fh.run(F, 1.9, -14, 9, -14, CH, sec, SW); fh.run(F, 9, -14, 9, -6, CH, sec, SW); fh.run(F, 9, -6, 1.9, -6, CH, sec, SW); fh.run(F, 1.9, -6, 1.9, -9.8, CH, sec, SW); fh.run(F, 1.9, -9.8, 1.9, -11.2, CH, sec, { y0: 2.3 }); fh.run(F, 1.9, -11.2, 1.9, -14, CH, sec, SW);
  for (const [x, z] of [[4, -8], [4, -12], [6.6, -8], [6.6, -12]]) F.troffer(x, CH, z, 1.2, 0.6, 0xdcefff, 0.55);
  const screens = []; for (const [z, w] of [[-7.9, 2.2], [-10.2, 2.2], [-12.3, 1.8]]) { F.box(8.95, 1.675, z, 0.1, 1.25, w + 0.1, 'powder', 0x101214, { bevel: 0.012 }); screens.push(add(P(t.monitor, w, 1.15, 8.895, 1.675, z, -Math.PI / 2))); }
  F.box(8.35, 0.755, -10.1, 0.9, 0.05, 5.6, 'wood', 0x4a2c1a, { bevel: 0.01 }).box(8.6, 0.38, -10.1, 0.36, 0.7, 5.5, 'powder', 0x24272b, { bevel: 0.01 }).box(7.99, 0.62, -10.1, 0.04, 0.2, 5.5, 'powder', 0x24272b, { bevel: 0.006 }); for (const z of [-12.8, -10.1, -7.4]) F.box(8.3, 0.37, z, 0.7, 0.74, 0.06, 'powder', 0x2c3035, { bevel: 0.006 }); F.block(8.35, -10.1, 0.45, 2.8, 0.78); solid(7.9, -12.9, 8.8, -7.3, 0.9); LOW.push([7.9, -12.9, 8.8, -7.3]);
  for (const z of [-7.8, -9.4, -11.0]) F.at(8.4, z, -Math.PI / 2, () => { F.box(0, 0.79, 0.2, 0.46, 0.016, 0.16, 'powder', 0x15181b, { bevel: 0.004 }).box(0, 0.79, -0.18, 0.22, 0.016, 0.16, 'powder', 0x15181b).rod([0, 0.78, -0.2], [0, 0.98, -0.2], 0.014, 'powder', 0x15181b); F.box(0, 1.0, -0.17, 0.52, 0.32, 0.03, 'powder', 0x101214, { bevel: 0.006 }).lit(0, 1.0, -0.153, 0.48, 0.28, 'cctv'); F.flat(F.pr, 0, 0.7995, 0.2, 0.43, 0.13, 'keys'); });
  for (const [x, z, c] of [[8.15, -8.6, 0xf2ede2], [8.2, -10.25, 0x8a1a22]]) F.cyl(x, 0.825, z, 0.036, 0.09, 'powder', c, { seg: 16, r2: 0.04 });
  // (the console: a raised panel with its own screen, at the desk's north end)
  F.at(8.35, CONSOLE.z, -Math.PI / 2, () => { F.box(0, 0.85, 0, 0.7, 0.14, 0.5, 'powder', 0x2a2e33, { bevel: 0.015 }).box(0, 1.1, -0.21, 0.62, 0.44, 0.06, 'powder', 0x101214, { bevel: 0.01 }); F.flat(F.pr, -0.08, 0.9235, 0.08, 0.42, 0.2, 'keys'); for (let i = 0; i < 6; i++) F.cyl(0.2 + (i % 2) * 0.07, 0.93, 0.0 + Math.floor(i / 2) * 0.08, 0.02, 0.02, 'powder', [0xc62828, 0xf2b01e, 0x2e7d32][i % 3], { seg: 12 }); });
  const cscr = P(new THREE.MeshBasicMaterial({ color: 0x1fe08a }), 0.54, 0.36, 8.169, 1.1, CONSOLE.z, -Math.PI / 2); g.add(cscr);
  for (let i = 0; i < 5; i++) F.at(2.35 + i * 1.03, -13.6, 0, () => fh.serverRack(F, rnd)); solid(1.8, -13.95, 7.1, -13.15, 2.3);
  F.box(4.4, 2.6, -13.75, 5.2, 0.05, 0.3, 'steel', 0x8d949a, { bevel: 0 }); for (let i = 0; i < 5; i++) { F.tube([[2.35 + i * 1.03, 2.08, -13.6], [2.4 + i * 1.03, 2.35, -13.66], [2.6 + i * 1.03, 2.6, -13.72]], 0.025, 'rubber', [0x1b1c1e, 0x1f5fbf, 0xb71c1c][i % 3], 10, 7); } for (const x of [2, 4.4, 6.8]) F.rod([x, 2.6, -13.75], [x, CH, -13.75], 0.01, 'steel');
  F.at(OPERATOR.x - 0.25, OPERATOR.z, Math.PI / 2, () => FT.officeChair(F, 0x24272b)); F.at(2.3, -6.32, Math.PI, () => FT.fileCabinet(F, 0.6, 1.3, 0.6)); solid(2.0, -6.65, 2.65, -6, 1.3); FT.trashCan(F, 7.6, -6.4); F.at(1.9, -8.6, Math.PI / 2, () => F.box(0, 1.6, 0.012, 1.5, 0.95, 0.024, 'wood', 0x8a6a4a, { bevel: 0.006 }).print(-0.36, 1.62, 0.0255, 0.62, 0.62, 'po:rights').print(0.36, 1.6, 0.0255, 0.56, 0.56, 'cs:rates'));
  // ---- the counting room: two felt tables with stacks (taken = gone), counting machines, wire shelves of bricks, a safe
  const cnt = ['plaster', 0xc9c2ae]; fh.floor(F, -9, -14, -1.9, -6, 'tile', 0xb8bcb8); fh.ceil(F, -9, -14, -1.9, -6, CH, 'ceiling');
  { const o = { low: [1.1, 'wood', 0x23483a, GD, 'steel', 0x2a5646] }; fh.run(F, -9, -14, -1.9, -14, CH, cnt, o); fh.run(F, -1.9, -14, -1.9, -11.2, CH, cnt, o); fh.run(F, -1.9, -11.2, -1.9, -9.8, CH, cnt, { y0: 2.3 }); fh.run(F, -1.9, -9.8, -1.9, -6, CH, cnt, o); fh.run(F, -1.9, -6, -9, -6, CH, cnt, o); fh.run(F, -9, -6, -9, -14, CH, cnt, o); }
  for (const z of [-11.7, -8.3]) { F.troffer(-5.4, CH, z, 1.2, 0.6, 0xfff6e2, 0.8); F.box(-5.4, 2.42, z, 1.3, 0.05, 0.3, 'powder', 0x14402c, { bevel: 0.01 }).flat(F.gl, -5.4, 2.392, z, 1.2, 0.22, 'white', 0xfff2d0, -1); for (const s of [-0.5, 0.5]) F.rod([-5.4 + s, 2.42, z], [-5.4 + s, CH, z], 0.008, 'steel'); F.lamp(-5.4, 2.3, z, 0xfff0cc, 0.5, 1.6); }
  const counts = COUNTS.map(([x, z], i) => {
    F.at(x, z, 0, () => { F.box(0, 0.8, 0, 1.6, 0.1, 1.0, 'wood', WD, { bevel: 0.012 }).box(0, 0.854, 0, 1.46, 0.008, 0.86, 'carpet', 0x1b6b43, { bevel: 0 }); for (const a of [-1, 1]) for (const b of [-1, 1]) F.box(a * 0.7, 0.375, b * 0.4, 0.09, 0.75, 0.09, 'wood', WD, { bevel: 0.01 }); F.box(0, 0.2, 0, 1.4, 0.03, 0.8, 'wood', WD); fh.counterMachine(F, -0.52, 0.858, -0.2); F.box(-0.52, 0.875, 0.26, 0.2, 0.03, 0.14, 'powder', 0x26282b, { bevel: 0.006 }); F.nb = true; fh.bricks(F, 0, 0.216, 0, 3, 2, 2, rnd); F.nb = false; F.block(0, 0, 0.8, 0.5, 0.86); });
    const cash = new THREE.Group(); cash.position.set(x, 0, z); g.add(cash); { const D = new Fit(), r = seed(5 + i); D.nb = true; fh.bricks(D, 0.25, 0.8585, 0.02, 3, 4, 3, r); D.done(cash); }
    F.at(x, z + 0.95, Math.PI, () => FT.stool(F, 0.3, 0, 0x14513a, 0.6));
    solid(x - 0.8, z - 0.5, x + 0.8, z + 0.5, 0.9); LOW.push([x - 0.8, z - 0.5, x + 0.8, z + 0.5]);
    return { cash };
  });
  F.at(-8.72, -10, Math.PI / 2, () => fh.brickShelf(F, 5.9, rnd)); solid(-9, -13, -8.4, -7, 2.3); F.at(-3.2, -13.52, 0, () => FB.floorSafe(F, 1.05, 1.55, 0.9, 0x1d4a38)); solid(-3.75, -14, -2.65, -13.05, 1.6); FT.trashCan(F, -2.3, -6.5);
  // ---- the laser curtain: two posts in the corridor walls and two beams that sweep up and down together
  const lasers = [];
  for (const dz of [-0.22, 0.22]) { const b = bx(g, t.laser, 3.18, 0.025, 0.025, 0, 0, LASER_Z + dz); b.castShadow = false; lasers.push(b); }
  for (const s of [-1, 1]) { F.box(s * 1.545, 1.15, LASER_Z, 0.1, 2.3, 0.66, 'steel', 0x26292d, { bevel: 0.015 }).box(s * 1.54, 2.33, LASER_Z, 0.13, 0.06, 0.72, 'steel', GD, { bevel: 0.01 }); for (const dz of [-0.22, 0.22]) F.lit(s * 1.492, 1.15, LASER_Z + dz, 0.035, 2.1, 'white', 0xff3030, -s * Math.PI / 2); }
  // ---- the anteroom: green carpet in a gold border, the emblem over the vault door, two keycard readers, benches, palms
  fh.floor(F, -7, -2, 7, 6, 'carpet', 0x0c3324); fh.ceil(F, -7, -2, 7, 6, CH, 'plaster', 0xe4dcc8); fh.floor(F, -1.6, -2.3, 1.6, -1.99, 'marbleDark', null, 0.004);
  { const o = GW, A = ['plaster', 0xdcd2ba]; fh.run(F, -7, -2, -1.6, -2, CH, A, o); fh.run(F, -1.6, -2, 1.6, -2, CH, A, { y0: 2.4, crown: 0xeee6d4 }); fh.run(F, 1.6, -2, 7, -2, CH, A, o); fh.run(F, 7, -2, 7, 6, CH, A, o); fh.run(F, 7, 6, 2.7, 6, CH, A, o); fh.run(F, -2.7, 6, -7, 6, CH, A, o); fh.run(F, -7, 6, -7, -2, CH, A, o); }
  fh.jamb(F, 0, -2.15, 0, 3.2, 2.4, 0.3, 'wood', WD);
  for (const z of [-0.7, 4.7]) F.box(0, 0.006, z, 11.4, 0.012, 0.09, 'steel', GD, { bevel: 0 }); for (const x of [-5.7, 5.7]) F.box(x, 0.005, 2, 0.09, 0.01, 5.5, 'steel', GD, { bevel: 0 });
  for (const x of [-4.67, -2.33, 0, 2.33, 4.67]) F.box(x, CH - 0.11, 2, 0.24, 0.22, 7.9, 'wood', WD, { bevel: 0.015 }); for (const z of [0, 2, 4]) F.box(0, CH - 0.1, z, 13.9, 0.2, 0.22, 'wood', WD, { bevel: 0.012 }); for (const x of [-3.5, 3.5]) for (const z of [-1, 1, 3, 5]) F.spot(x, CH, z, 0xffe6bc, 0.75); for (const z of [-1, 3]) F.spot(0, CH, z, 0xffe6bc, 0.6);
  for (const [x, z, ry] of [[-7, 1.4, 1], [-7, 4.6, 1], [7, 1.4, -1], [7, 4.6, -1]]) F.at(x, z, ry * Math.PI / 2, () => FC.sconce(F, 1.95)); for (const s of [-1, 1]) F.at(s * 4.3, -2, 0, () => { F.box(0, 1.95, 0.02, 1.5, 1.0, 0.04, 'steel', GD, { bevel: 0.012 }).print(0, 1.95, 0.0425, 1.36, 0.86, s < 0 ? 'cs:bj' : 'cs:poker'); });
  for (const x of [-4.2, 4.2]) { F.cyl(x, 2.2, 5.985, 0.5, 0.03, 'steel', GD, { rx: Math.PI / 2, seg: 40 }); }
  { const L = [-4.2, 4.2].map((x) => new THREE.PlaneGeometry(0.92, 0.92).rotateY(Math.PI).translate(x, 2.2, 5.966)); add(new THREE.Mesh(mergeGeometries(L), t.emblem)); for (const q of L) q.dispose(); }
  add(P(t.carpet, 11.2, 5.2, 0, 0.004, 2, 0, -Math.PI / 2, 7, 3.25));
  const readers = READERS.map((r) => {
    const q = new THREE.Group(); q.position.set(r.x, 1.25, 5.96); g.add(q);
    F.at(r.x, 5.988, Math.PI, () => { F.box(0, 1.25, 0.03, 0.34, 0.5, 0.06, 'steel', GD, { bevel: 0.015 }).box(0, 1.24, 0.062, 0.24, 0.34, 0.02, 'powder', 0x111214, { bevel: 0.006 }).box(0, 1.11, 0.08, 0.16, 0.03, 0.03, 'steel', 0x8d949a, { bevel: 0.004 }).print(0, 1.27, 0.0735, 0.13, 0.17, 'keypad'); });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), t.red); lamp.position.set(0, 0.2, -0.04); q.add(lamp);
    return { q, lamp };
  });
  for (const s of [-1, 1]) { F.at(s * 6.56, -0.2, -s * Math.PI / 2, () => FB.bench(F, 2.0, 0x6a1622)); solid(s * 6.5 - 0.25, -1.2, s * 6.5 + 0.25, 0.8, 0.5); FT.plant(F, s * 6.5, 2.8, 1.7, { pot: 0x1b1c1e, potR: 0.24 }); }
  // ---- the round vault door: the plate round it, the lined hole through the wall, the door on its hinge to the east
  const HR = 1.5, CY = 1.65, DR = 1.44, DT = 0.7, FZ = 5.98, HX = HR + 0.42, HZ = FZ - 0.3, ST = ['steel', 0xa7a18f];
  fh.roundHole(F, { HR, CY, FZ: 5.9, Z1: VZ0, w: 2.7, h: CH, hx: HX, hz: HZ, jw: 1.76, plate: 0x8f8a7a, trim: GD, rings: [[HR + 0.2, 0.045, 5.89]] });
  const vhinge = new THREE.Group(); vhinge.position.set(HX, 0, HZ); g.add(vhinge);
  const vdoor = new THREE.Group(); vdoor.position.set(-HX, CY, (FZ - 0.18 + DT / 2) - HZ); vhinge.add(vdoor); // (its front 0.1 m proud of the plate)
  fh.roundDoor(vdoor, { DR, HR, DT, hx: HX, sz: HZ - (FZ - 0.18 + DT / 2), trim: GD, face: t.vface });
  const wheel = new THREE.Group(); wheel.position.z = -DT / 2 - 0.3; vdoor.add(wheel); fh.doorWheel(wheel, GD, 5);
  F.box(-2.4, 2.95, 5.88, 0.3, 0.3, 0.08, 'steel', 0x2b2f33, { bevel: 0.015 }); const vlamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), t.red); vlamp.position.set(-2.4, 2.95, 5.82); g.add(vlamp);
  // thermal charges (loud): a box on the door face, glowing once lit
  const therm = THERMAL.map((p) => { const q = new THREE.Group(); q.position.set(p.x, CY, FZ - 0.34); q.visible = false; g.add(q); bx(q, 0x4a4f3a, 0.3, 0.3, 0.1, 0, -0.15, 0); const gl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), t.glow); gl.position.z = -0.06; gl.visible = false; q.add(gl); return { q, gl }; });
  const doorBoxes = [makeBox(BOH.x, BOH.z + (DOORBOX[1] + DOORBOX[3]) / 2 - 0.25, 1, 0, 1.8, 0.85, y - 1, VCH + 1)];
  addBoxes(owner + '-door', doorBoxes);
  BLOCK.push(DOORBOX);
  // ---- the vault: marble and tread plate, deposit boxes up the walls, gilt columns, eight cash carts, four gold pallets
  fh.floor(F, -8, VZ0, 8, VZ1, 'marbleDark'); F.box(0, 0.006, 12.25, 15, 0.012, 5.7, 'plate', 0xc4bda8, { bevel: 0 }); for (const z of [9.36, 15.14]) F.box(0, 0.008, z, 15, 0.016, 0.1, 'steel', GD, { bevel: 0 }); fh.ceil(F, -8, VZ0, 8, VZ1, VCH, 'steel', 0x9a9484);
  { const o = { base: null }; fh.run(F, -8, VZ0, -1.76, VZ0, VCH, ST, o); fh.run(F, -1.76, VZ0, 1.76, VZ0, VCH, ST, { y0: CH }); fh.run(F, 1.76, VZ0, 8, VZ0, VCH, ST, o); fh.run(F, 8, VZ0, 8, VZ1, VCH, ST, o); fh.run(F, 8, VZ1, -8, VZ1, VCH, ST, o); fh.run(F, -8, VZ1, -8, VZ0, VCH, ST, o); }
  { const rows = [0.42, 0.42, 0.3, 0.3, 0.3, 0.22, 0.22, 0.22, 0.16, 0.16], o = { col: 0xc9c2ae, rows }; for (const s of [-1, 1]) F.at(s * 8, (VZ0 + VZ1) / 2, -s * Math.PI / 2, () => fh.deposit(F, VZ1 - VZ0 - 1.4, 0.26, rnd, o)); F.at(0, VZ1, Math.PI, () => fh.deposit(F, 14.6, 0.26, rnd, o)); }
  for (const [x, z] of [[-7.6, VZ0 + 0.4], [7.6, VZ0 + 0.4], [-7.6, VZ1 - 0.4], [7.6, VZ1 - 0.4]]) F.box(x, VCH / 2, z, 0.5, VCH, 0.5, 'steel', 0x8f8a7a, { bevel: 0.03 }).box(x, 0.09, z, 0.64, 0.18, 0.64, 'marbleDark', null, { bevel: 0.015 }).box(x, VCH - 0.14, z, 0.64, 0.18, 0.64, 'steel', GD, { bevel: 0.03 }).box(x, 3.2, z, 0.54, 0.05, 0.54, 'steel', GD, { bevel: 0.006 });
  for (const z of [10, 14, 18]) F.box(0, VCH - 0.15, z, 16, 0.3, 0.06, 'steel', 0x6b665a, { bevel: 0 }).box(0, VCH - 0.29, z, 16, 0.03, 0.26, 'steel', GD, { bevel: 0 });
  for (const [x, z] of [[-4.9, 12.2], [0, 9], [4.9, 12.2], [-4.9, 16.4], [4.9, 16.4], [0, 12.6], [-4, 20], [4, 20]]) fh.cagedLight(F, x, z, VCH);
  const carts = CARTS.map(([x, z], i) => { fh.cart(F, x, z); const cash = fh.cartCash(i + 20); cash.position.set(x, 0, z); g.add(cash); solid(x - 0.63, z - 0.4, x + 0.63, z + 0.4, 1.0); LOW.push([x - 0.63, z - 0.4, x + 0.63, z + 0.4]); return { cash }; });
  const gold = GOLD.map(([x, z]) => { F.at(x, z, 0, () => FT.pallet(F)); F.block(x, z, 0.6, 0.5, 0.35); const bars = fh.palletGold(); bars.position.set(x, 0, z); g.add(bars); solid(x - 0.65, z - 0.55, x + 0.65, z + 0.55, 0.6); LOW.push([x - 0.65, z - 0.55, x + 0.65, z + 0.55]); return { bars }; });
  // the Lucky Arnett: a solid gold horseshoe on a marble plinth, under glass, in a cage of laser beams
  const sz = STATUE.z; F.cyl(0, 0.03, sz, 1.75, 0.06, 'marble', 0xe9e0ce, { seg: 56 }).cyl(0, 0.045, sz, 1.62, 0.09, 'steel', GD, { seg: 56 }).cyl(0, 0.06, sz, 1.56, 0.12, 'marble', 0xe9e0ce, { seg: 56 });
  F.box(0, 0.2, sz, 1.3, 0.18, 1.3, 'marbleDark', null, { bevel: 0.02 }).box(0, 0.63, sz, 1.1, 0.72, 1.1, 'marble', 0xf0e8d8, { bevel: 0.02 }).box(0, 1.03, sz, 1.28, 0.1, 1.28, 'steel', GD, { bevel: 0.025 }).box(0, 1.1, sz, 1.12, 0.05, 1.12, 'fabric', 0x12402e, { bevel: 0.015 }); for (const [dx, dz, ry] of [[0, -0.555, Math.PI], [0, 0.555, 0], [0.555, 0, Math.PI / 2], [-0.555, 0, -Math.PI / 2]]) F.at(dx, sz + dz, ry, () => { F.box(0, 0.65, 0.004, 0.7, 0.28, 0.016, 'steel', GD, { bevel: 0.005 }); });
  const st = new THREE.Group(); st.position.set(STATUE.x, 0, STATUE.z); g.add(st);
  const shoe = new THREE.Group(); shoe.position.y = 1.85; st.add(shoe);
  { const D = new Fit(); D.nb = true; const at = (u) => Math.PI * (0.77 + u * 1.46), S = new THREE.Shape(), n = 48, w = (u) => 0.15 - 0.05 * Math.abs(u - 0.5) * 2; for (let i = 0; i <= n; i++) { const u = i / n, a = at(u), r = 0.5 + w(u), X = Math.cos(a) * r, Y = Math.sin(a) * r * 1.08; if (i) S.lineTo(X, Y); else S.moveTo(X, Y); } for (let i = n; i >= 0; i--) { const u = i / n, a = at(u), r = 0.5 - w(u); S.lineTo(Math.cos(a) * r, Math.sin(a) * r * 1.08); }
    D.geo(new THREE.ExtrudeGeometry(S, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 8 }), 0, 0, -0.05, 'steel', 0xf5b82e); for (const s of [-1, 1]) for (let k = 0; k < 8; k++) { const a = at(k < 4 ? 0.08 + k * 0.1 : 0.62 + (k - 4) * 0.1); D.box(Math.cos(a) * 0.5, Math.sin(a) * 0.54, s * 0.081, 0.05, 0.026, 0.006, 'powder', 0x2a1c08, { rz: a, bevel: 0 }); } D.done(shoe); }
  F.pane(0, 1.83, sz - 0.56, 1.12, 1.4); F.pane(0, 1.83, sz + 0.56, 1.12, 1.4); F.pane(-0.56, 1.83, sz, 1.12, 1.4, Math.PI / 2); F.pane(0.56, 1.83, sz, 1.12, 1.4, Math.PI / 2); for (const a of [-1, 1]) for (const b of [-1, 1]) F.box(a * 0.565, 1.83, sz + b * 0.565, 0.025, 1.42, 0.025, 'steel', GD, { bevel: 0 }); F.box(0, 2.56, sz, 1.18, 0.05, 1.18, 'steel', GD, { bevel: 0.012 });
  const beams = new THREE.Group(); st.add(beams);
  { const L = []; const b = (w, h, d, x, yy, z, ry) => L.push(new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, yy, z)); for (let i = 0; i < 5; i++) { b(2.4, 0.015, 0.015, 0, 0.25 + i * 0.45, 1.1, 0.06); b(2.4, 0.015, 0.015, 0, 0.45 + i * 0.45, -1.1, -0.06); b(0.015, 0.015, 2.4, 1.1, 0.35 + i * 0.45, 0, 0.06); b(0.015, 0.015, 2.4, -1.1, 0.55 + i * 0.45, 0, -0.06); } beams.add(new THREE.Mesh(mergeGeometries(L), t.laser)); for (const x of L) x.dispose(); }
  for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) { F.box(x, 1.25, sz + z, 0.1, 2.5, 0.1, 'steel', 0x26292d, { bevel: 0.012 }).cyl(x, 0.03, sz + z, 0.13, 0.06, 'steel', GD, { seg: 24 }).ball(x, 2.54, sz + z, 0.07, 'steel', GD, { seg: 14, seg2: 10 }); }
  F.lamp(0, 3.4, sz, 0xffe2a0, 1.2, 2.2); F.block(0, sz, 0.65, 0.65, 1.1);
  solid(-1.25, STATUE.z - 1.25, 1.25, STATUE.z + 1.25, 2.5); LOW.push([-1.25, STATUE.z - 1.25, 1.25, STATUE.z + 1.25]);
  const spot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 1.1, VCH - 2.2, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  spot.position.set(STATUE.x, 2.2 + (VCH - 2.2) / 2, STATUE.z); g.add(spot);
  // the cameras (and their floor cones while live)
  const cams = BACK_CAMS.map(([x, z, h, ch]) => ({ sw: camMesh(g, x, ch, z, h, [0, (z > 7 ? VCH : CH) - ch, 0]), cone: coneMesh(g, x, 0, z) }));
  F.done(g, { amb: 0.5 });
  addBoxes(owner, boxes);
  R = { kind: 'heistvault', under: true, store: { name: 'Casino back of house', alarmed: false, alarm: false, progress: 0, cooldown: 0 },
    group: g, owner, people: [], x: BOH.x, y, z: BOH.z, w: 18.6, d: 41, cs: 1, sn: 0, exit: null, ceil: CH - 0.2, half: [9.3, 20.5], story: true,
    lx: BOH.x, ly: 3.9, lz: BOH.z + 13, light: [0xfff1dc, 13],
    views: [[1.2, -13.2, -0.4, -3], [3, -6.8, 8.6, -11], [-2.6, -6.8, -6.4, -11.5], [-5.8, -1.3, 2, 6], [5.8, 8.2, -1.5, 18]], // (where tools/look-check.cjs takes its pictures)
    screens, cscr, counts, lasers, readers, vhinge, wheel, vlamp, therm, carts, gold, beams, shoe, cams, doorOpen: 0,
    onLeave() { removeBoxes(owner); removeBoxes(owner + '-door'); const i = BLOCK.indexOf(DOORBOX); if (i >= 0) BLOCK.splice(i, 1); LOW.length = 0; R = null; } };
  return R;
}
export function enterBack(scene) { const r = buildBack(scene); interior.enterOwn(r); return r; }
export function leaveBack() { const r = R; if (!r) return; if (interior.room === r) interior.leave(); else { r.onLeave(); r.group.parent?.remove(r.group); r.group.traverse((m) => { if (m.geometry && !m.geometry.userData.keep) m.geometry.dispose(); }); R = null; } }
// where the laser curtain's beams are (0..1 of the way up its 0.12..2.15 m sweep), from the shared clock
export const laserY = (t) => 0.12 + (Math.sin(t * 1.05) * 0.5 + 0.5) * 2.03;
// each frame: o = { power (hacked: cameras, lasers off), cones, open, swiped: [bool, bool], thermal: [-1 none | 0 placed | 1 burning, ..],
//   taken: Set of loot keys, hacking: 0..1 }
export function backState(t, dt, o) {
  if (!R) return;
  const m = mats();
  R.cams.forEach((c, i) => { const live = !o.power, h = camHeading(BACK_CAMS[i], t, i + 3); c.sw.rotation.y = h; c.cone.rotation.y = h; c.cone.visible = live && o.cones; c.sw.userData.led.material = live ? m.red : m.dark; });
  for (const s of R.screens) s.material = o.power ? m.off : m.monitor;
  R.cscr.material.color.setHex(o.power ? 0x1fe08a : o.hacking > 0 ? (Math.sin(t * 20) > 0 ? 0x2aff9a : 0x0a5a3a) : 0x2a6fd0);
  const ly = laserY(t); for (const b of R.lasers) { b.visible = !o.power; b.position.y = ly; }
  R.beams.visible = !o.power && !o.taken.has('s');
  R.shoe.visible = !o.taken.has('s'); R.shoe.rotation.y += dt * 0.6;
  R.readers.forEach((r, i) => { r.lamp.material = o.swiped[i] || o.open ? m.grn : m.red; });
  R.therm.forEach((th, i) => { const s = o.thermal[i]; th.q.visible = s >= 0 && R.doorOpen < 0.05; th.gl.visible = s === 1; if (s === 1) th.gl.scale.setScalar(0.8 + Math.random() * 0.5); });
  const want = o.open ? 1 : 0;
  if (R.doorOpen !== want) {
    R.doorOpen = want ? Math.min(1, R.doorOpen + dt * 0.3) : 0;
    R.wheel.rotation.z = Math.min(1, R.doorOpen / 0.15) * Math.PI * 2; R.vhinge.rotation.y = -Math.max(0, R.doorOpen - 0.15) / 0.85 * 1.7;
    R.vlamp.material = R.doorOpen > 0.3 ? m.grn : m.red;
    if (R.doorOpen >= 0.4 && want) { removeBoxes(R.owner + '-door'); const i = BLOCK.indexOf(DOORBOX); if (i >= 0) BLOCK.splice(i, 1); }
  }
  R.carts.forEach((c, i) => { c.cash.visible = !o.taken.has('c' + i); });
  R.counts.forEach((c, i) => { c.cash.visible = !o.taken.has('n' + i); });
  R.gold.forEach((c, i) => { c.bars.visible = !o.taken.has('g' + i); });
}
export function backOpenNow() { if (!R) return; R.doorOpen = 1; R.wheel.rotation.z = Math.PI * 2; R.vhinge.rotation.y = -1.7; R.vlamp.material = mats().grn; removeBoxes(R.owner + '-door'); const i = BLOCK.indexOf(DOORBOX); if (i >= 0) BLOCK.splice(i, 1); }
// is a point in the laser curtain's slab (local)?
export const inCurtain = (lx, lz) => Math.abs(lx) < 1.6 && Math.abs(lz - LASER_Z) < LASER_HALF;
