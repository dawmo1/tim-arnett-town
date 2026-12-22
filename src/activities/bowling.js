// Highland Park Bowl (Moline, an independent alley, so its real name): E at its door walks you into the alley, a room built
// 400 m under the street like the casino rooms (interiors.js enterOwn): six lanes with pins, ball returns, the score
// monitors, a counter and the neon sign. E on a lane's approach plays a game (src/minigames/bowling.js); the exit by the
// door takes you back out (main.js useStore -> leaveRoom).
import * as THREE from 'three';
import * as W from '../world.js';
import { addBoxes, removeBoxes, makeBox } from '../city/collide.js';
import { addDoor } from '../city/doors.js';
import * as interior from '../interiors.js';
import { mergeStatic } from '../city/kit.js';
import { mat, glow, canvasTex } from './kit.js';
import { bowlDone } from './index.js';

// the door: the front of the alley's building on 24th Ave's north side (the map's POI sits in its lot)
export const DOOR = { x: 8317, z: 3847, face: 0, n: 'Highland Park Bowl' }; // (the building's north face is z 3850; face: the way you look walking in, south)
const DEPTH = 400, HW = 13, HD = 16, CH = 4.2, LANES = 6;
let C = null, R = null, playing = false;
export function init(ctx) { C = ctx; addDoor(DOOR.x, DOOR.z, 3); }

const laneX = (i) => -HW + 3 + i * ((HW * 2 - 6) / (LANES - 1)); // lane i's middle (local x)
const APPROACH_Z = HD - 7.5; // the foul line area (local z); the pins are towards -z

export function build() {
  if (R) return R;
  const y = W.groundHeight(DOOR.x, DOOR.z) - DEPTH, owner = 'act-bowl', boxes = [];
  const g = new THREE.Group(); g.position.set(DOOR.x, y, DOOR.z); C.scene.add(g);
  const B = (c, sx, sy, sz, x, by, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m || mat(c)); b.position.set(x, by + sy / 2, z); b.receiveShadow = true; g.add(b); return b; };
  const solid = (x, z, sx, sz, h) => boxes.push(makeBox(DOOR.x + x, DOOR.z + z, 1, 0, sx / 2, sz / 2, y - 1, h + 1));
  const carpet = new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (c) => { c.fillStyle = '#1a1046'; c.fillRect(0, 0, 128, 128); const cols = ['#ff3fa4', '#2ee6ff', '#ffe14a', '#7a4cff']; for (let i = 0; i < 46; i++) { c.fillStyle = cols[i % 4]; c.beginPath(); c.arc((i * 53) % 128, (i * 29) % 128, 3 + (i % 3) * 2, 0, 6.3); c.fill(); } }), roughness: 0.95 });
  carpet.map.wrapS = carpet.map.wrapT = THREE.RepeatWrapping; carpet.map.repeat.set(8, 4);
  B(0, HW * 2, 0.2, 10, 0, -0.2, HD - 5, carpet); // the carpeted concourse at the door end
  B(0x111111, HW * 2, 0.2, HD * 2, 0, CH, 0); // ceiling
  const wall = (sx, sz, x, z, c = 0x2a2440) => { B(c, sx, CH, sz, x, 0, z); solid(x, z, sx, sz, CH); };
  wall(HW * 2, 0.3, 0, -HD, 0x0e0e12); wall(0.3, HD * 2, -HW, 0); wall(0.3, HD * 2, HW, 0);
  wall(HW - 1, 0.3, -(HW + 1) / 2, HD); wall(HW - 1, 0.3, (HW + 1) / 2, HD); // (the door's gap in the middle of the front wall)
  B(0x2e2a26, 2, 2.4, 0.1, 0, 0, HD - 0.05); // the door
  // lanes: maple, gutters, the pin deck and the pins, a ball return between each pair
  const maple = new THREE.MeshStandardMaterial({ map: canvasTex(64, 256, (c) => { for (let i = 0; i < 16; i++) { const v = 200 + ((i * 37) % 5) * 8; c.fillStyle = `rgb(${v}, ${Math.round(v * 0.78)}, ${Math.round(v * 0.52)})`; c.fillRect(i * 4, 0, 4, 256); } c.fillStyle = '#6a2c0a'; for (let k = 0; k < 7; k++) { c.beginPath(); c.moveTo(14 + k * 6, 60); c.lineTo(17 + k * 6, 48); c.lineTo(20 + k * 6, 60); c.fill(); } }), roughness: 0.25, metalness: 0.05 });
  const pinM = mat(0xf4f4f0, { roughness: 0.3 }), red = mat(0xc62828), gut = mat(0x3a3a40, { roughness: 0.4, metalness: 0.4 });
  const pinGeo = new THREE.CylinderGeometry(0.06, 0.04, 0.38, 8);
  for (let i = 0; i < LANES; i++) {
    const x = laneX(i), len = HD * 2 - 10, zc = -HD + len / 2;
    B(0, 1.06, 0.05, len, x, 0, zc, maple); for (const s of [-1, 1]) B(0, 0.24, 0.03, len, x + s * 0.65, 0, zc, gut);
    solid(x, zc - 1, 1.6, len - 2, 0.15); // (you can't walk down the lane)
    for (let r = 0; r < 4; r++) for (let k = 0; k <= r; k++) { const p = new THREE.Mesh(pinGeo, pinM); p.position.set(x + (k - r / 2) * 0.3, 0.24, -HD + 1.6 - r * 0.26); g.add(p); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.04, 8), red); b.position.set(p.position.x, 0.34, p.position.z); g.add(b); }
    B(0x111118, 1.6, 1.1, 0.4, x, CH - 1.6, -HD + 3); // the pinsetter's mask
    const mon = canvasTex(256, 128, (c) => { c.fillStyle = '#04122b'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#2ee6ff'; c.font = '900 34px "Barlow Condensed", sans-serif'; c.fillText(`LANE ${i + 1}`, 14, 42); c.fillStyle = '#ffe14a'; c.font = '600 22px sans-serif'; c.fillText('1  2  3  4  5  6  7  8  9  10', 14, 90); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), new THREE.MeshBasicMaterial({ map: mon })); m.position.set(x, CH - 1.2, APPROACH_Z + 2.4); m.rotation.y = Math.PI; g.add(m);
    if (i % 2 === 0) { const rx = x + (laneX(i + 1) - x) / 2; B(0x1f2a44, 0.6, 0.8, 2.2, rx, 0, APPROACH_Z + 1.5); solid(rx, APPROACH_Z + 1.5, 0.6, 2.2, 0.9); for (let k = 0; k < 3; k++) { const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), mat([0x1565c0, 0xc62828, 0x6a1b9a][k], { roughness: 0.15 })); ball.position.set(rx, 0.92, APPROACH_Z + 0.9 + k * 0.4); g.add(ball); } }
  }
  B(0x08080c, HW * 2, 1.4, 0.2, 0, 0, -HD + 3.4); // the dark masking unit under the pinsetters
  // the concourse: seats, the counter with shoe cubbies, the neon
  for (let i = 0; i < LANES; i += 2) { const x = (laneX(i) + laneX(i + 1)) / 2; B(0xff3fa4, 3.4, 0.45, 0.8, x, 0, APPROACH_Z + 4.2); solid(x, APPROACH_Z + 4.2, 3.4, 0.8, 0.5); }
  B(0x3b2a1c, 6, 1.05, 1, -HW + 4, 0, HD - 2.2); B(0x1d1d1d, 6.2, 0.06, 1.1, -HW + 4, 1.05, HD - 2.2); solid(-HW + 4, HD - 2.2, 6, 1, 1.1);
  for (let k = 0; k < 12; k++) B([0x8d6e63, 0x5d4037, 0x3e2723][k % 3], 0.4, 0.3, 0.3, -HW + 1.6 + (k % 6) * 0.45, 1.6 + Math.floor(k / 6) * 0.4, HD - 0.4);
  const neon = canvasTex(512, 128, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, 512, 128); c.shadowColor = '#ff3fa4'; c.shadowBlur = 18; c.fillStyle = '#ff8fd0'; c.font = '900 58px "Barlow Condensed", sans-serif'; c.textAlign = 'center'; c.fillText('HIGHLAND PARK BOWL', 256, 82); });
  const ne = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.75), new THREE.MeshBasicMaterial({ map: neon, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); ne.position.set(0, CH - 0.9, HD - 0.2); ne.rotation.y = Math.PI; g.add(ne);
  for (let k = 0; k < 6; k++) B(0, 0.12, 0.06, HD * 2 - 2, -HW + 2 + k * ((HW * 2 - 4) / 5), CH - 0.08, 0, glow([0xff3fa4, 0x2ee6ff, 0x7a4cff][k % 3]));
  mergeStatic(g, { keep: [ne] });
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
