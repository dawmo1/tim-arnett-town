// Inside GBC (Geneseo Brewing Co., State St) for Lisa's revenge after Mission 5. The brewery on the map is a solid
// building, so its taproom is built out of sight under it like the WaterTwerks safehouse (safehouse.js) and entered with
// interiors.enterOwn: exposed brick, a long bar down the east wall with the tap tower, steel brew tanks behind glass at the
// back, high-tops along the front windows, string lights. The middle of the floor is left open (the fight).
// Local coordinates: x east, z south, from the brewery's front point (tae.js GBC); the floor is 400 m under the street.
import * as THREE from 'three';
import * as W from '../world.js';
import { addBoxes, removeBoxes, makeBox } from '../city/collide.js';
import { mat } from '../character.js';
import * as interior from '../interiors.js';

export const SPOT = { x: 35173, z: 7826 }; // (the middle of the taproom, under GBC's front on State St)
export const DEPTH = 400;
const HW = 8, HD = 6, CH = 3.6;
export const DOOR = { x: -HW + 0.8, z: 0 }; // just inside the front door (west wall, onto State St)
export const BAR = { x: 4.4, z: -0.6 };     // the customer side of the bar, by the taps
export const BEHIND = { x: 6.3, z: -0.4 };  // behind the bar

let R = null;
export const world = (lx, lz) => ({ x: SPOT.x + lx, z: SPOT.z + lz });
export const local = (x, z) => ({ x: x - SPOT.x, z: z - SPOT.z });
export const room = () => R;

function canvasTex(w, h, draw, rep = null) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
const brick = (rx, ry) => canvasTex(128, 128, (x) => {
  x.fillStyle = '#5b3226'; x.fillRect(0, 0, 128, 128);
  for (let r = 0; r < 8; r++) for (let c = -1; c < 5; c++) {
    const o = r % 2 ? 16 : 0, v = 120 + ((r * 7 + c * 13) % 5) * 9;
    x.fillStyle = `rgb(${v + 20}, ${Math.round(v * 0.52)}, ${Math.round(v * 0.38)})`;
    x.fillRect(c * 32 + o + 1, r * 16 + 1, 30, 14);
  }
}, [rx, ry]);
const planks = () => canvasTex(128, 128, (x) => {
  for (let i = 0; i < 8; i++) { const v = 96 + ((i * 37) % 5) * 8; x.fillStyle = `rgb(${v + 20}, ${Math.round(v * 0.68)}, ${Math.round(v * 0.42)})`; x.fillRect(0, i * 16, 128, 15); x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(((i * 53) % 96) + 16, i * 16, 2, 15); }
}, [6, 5]);

export function build(scene) {
  if (R) return R;
  const y = W.groundHeight(SPOT.x, SPOT.z) - DEPTH, owner = 'story-gbc', boxes = [];
  const g = new THREE.Group(); g.position.set(SPOT.x, y, SPOT.z); scene.add(g);
  const box = (c, sx, sy, sz, x, by, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m || mat(c)); b.position.set(x, by + sy / 2, z); b.receiveShadow = true; g.add(b); return b; };
  const solid = (x, z, sx, sz, h) => boxes.push(makeBox(SPOT.x + x, SPOT.z + z, 1, 0, sx / 2, sz / 2, y - 1, h + 1));
  const cyl = (c, r, h, x, by, z, m, seg = 18) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m || mat(c)); o.position.set(x, by + h / 2, z); g.add(o); return o; };
  const glow = (c) => new THREE.MeshBasicMaterial({ color: c });
  // floor, ceiling (dark, with the ducts), brick walls
  box(0, HW * 2, 0.2, HD * 2, 0, -0.2, 0, new THREE.MeshStandardMaterial({ map: planks(), roughness: 0.8 }));
  box(0x24262a, HW * 2, 0.2, HD * 2, 0, CH, 0);
  for (const z of [-2.2, 2.2]) cyl(0x8a8f94, 0.28, HW * 2 - 0.4, 0, CH - 0.55, z, null, 12).rotation.z = Math.PI / 2;
  const bm = new THREE.MeshStandardMaterial({ map: brick(5, 1.4), roughness: 0.95 }), bs = new THREE.MeshStandardMaterial({ map: brick(4, 1.4), roughness: 0.95 });
  const wall = (sx, sz, x, z, m) => { box(0, sx, CH, sz, x, 0, z, m); solid(x, z, sx, sz, CH); };
  wall(HW * 2, 0.3, 0, -HD, bm); wall(HW * 2, 0.3, 0, HD, bm); wall(0.3, HD * 2, HW, 0, bs);
  wall(0.3, HD - 0.8, -HW, -(HD + 0.8) / 2, bs); wall(0.3, HD - 0.8, -HW, (HD + 0.8) / 2, bs); // (the front door's gap in the middle)
  box(0x2e2a26, 0.1, 2.3, 1.5, -HW + 0.05, 0, 0); box(0x9fc6d8, 0.05, 1.6, 1.0, -HW + 0.11, 0.5, 0, new THREE.MeshStandardMaterial({ color: 0x9fc6d8, transparent: true, opacity: 0.35 }));
  box(0x0d0d0d, 0.1, 0.12, 1.5, -HW + 0.05, 2.3, 0); // (door frame top)
  // front windows (the street's night glow coming in)
  for (const z of [-3.6, 3.6]) box(0, 0.06, 1.5, 2.4, -HW + 0.17, 0.95, z, glow(0x2a3a52));
  // ---- the bar: east wall ----
  const top = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.35 });
  box(0x3b2a1c, 0.7, 1.04, 7.2, 5.2, 0, -0.4); box(0, 0.85, 0.06, 7.4, 5.15, 1.04, -0.4, top); solid(5.2, -0.4, 0.8, 7.4, 1.1);
  box(0xb08a3c, 0.04, 0.04, 7.2, 4.78, 0.22, -0.4); // brass foot rail
  // the tap tower: a row of handles in the brewery's colours
  box(0x9da3a8, 0.12, 0.42, 2.2, 5.2, 1.1, -0.6);
  const cols = [0xd4a017, 0x2e7d32, 0x8d2b1f, 0xe0e0e0, 0x1565c0, 0x6d4c41, 0xf57c00, 0x4a148c];
  for (let i = 0; i < 8; i++) { box(cols[i], 0.05, 0.2, 0.05, 5.08, 1.34, -1.55 + i * 0.27); box(0xc8c8c8, 0.06, 0.03, 0.03, 5.06, 1.2, -1.55 + i * 0.27); }
  // stools on the customer side
  for (let i = 0; i < 6; i++) { const z = -3.4 + i * 1.15; cyl(0x1d1d1d, 0.04, 0.72, 4.35, 0, z, null, 8); cyl(0x6b3e26, 0.2, 0.07, 4.35, 0.72, z); }
  // the back bar: shelves of bottles and growlers, a mirror
  box(0x2f2219, 0.45, 0.95, 7.0, 7.6, 0, -0.4); solid(7.6, -0.4, 0.5, 7.0, 1);
  box(0, 0.04, 1.1, 5.8, 7.8, 1.25, -0.4, new THREE.MeshStandardMaterial({ color: 0x8fa2ad, roughness: 0.1, metalness: 0.8 }));
  for (const sy of [1.2, 1.75]) box(0x4a3424, 0.32, 0.04, 6.6, 7.65, sy, -0.4);
  for (let i = 0; i < 22; i++) { const sy = i % 2 ? 1.75 : 1.2, z = -3.4 + (i >> 1) * 0.58, c = [0x5d3a12, 0x1b5e20, 0x795548, 0xbf8a30, 0x3e2723][i % 5]; cyl(c, 0.05, 0.26, 7.65, sy + 0.04, z, new THREE.MeshStandardMaterial({ color: c, roughness: 0.2, transparent: true, opacity: 0.9 }), 8); }
  for (let i = 0; i < 5; i++) cyl(0x8a5a2b, 0.11, 0.3, 7.62, 0.95, -2.8 + i * 1.2, new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.25 }), 10); // growlers
  // ---- the brewhouse: steel tanks behind a glass wall at the back ----
  const steel = new THREE.MeshStandardMaterial({ color: 0xc9cdd1, roughness: 0.28, metalness: 0.85 });
  for (const tx of [-1.2, 1.0, 3.2]) {
    cyl(0, 0.75, 2.3, tx, 0.45, -4.85, steel, 22);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.45, 22), steel); cone.position.set(tx, 2.98, -4.85); g.add(cone);
    const bot = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.45, 22), steel); bot.rotation.x = Math.PI; bot.position.set(tx, 0.22, -4.85); g.add(bot);
    for (const [lx, lz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) cyl(0x9ea3a8, 0.04, 0.5, tx + lx, 0, -4.85 + lz, steel, 6);
    box(0x222222, 0.18, 0.12, 0.04, tx, 1.5, -4.08); // a gauge
  }
  box(0, 7.2, 2.6, 0.06, 0.9, 0.05, -3.75, new THREE.MeshStandardMaterial({ color: 0xa8c8d8, transparent: true, opacity: 0.18, roughness: 0.05 }));
  box(0x1d1d1d, 7.2, 0.08, 0.1, 0.9, 2.65, -3.75); box(0x1d1d1d, 7.2, 0.08, 0.1, 0.9, 0.05, -3.75);
  solid(0.9, -4.8, 7.4, 2.2, CH);
  // the chalkboard over the bar and the neon over the tanks
  const board = canvasTex(256, 160, (x) => {
    x.fillStyle = '#1e2421'; x.fillRect(0, 0, 256, 160); x.strokeStyle = '#7a5a3a'; x.lineWidth = 8; x.strokeRect(0, 0, 256, 160);
    x.fillStyle = '#f1eee4'; x.font = 'bold 22px sans-serif'; x.fillText('ON TAP', 84, 30);
    x.font = '15px sans-serif'; ['Hog Tied Amber   6', 'Big Island IPA   7', 'Geneseo Gold   6', 'Prairie Porter   7', 'Wheat Kernel   6'].forEach((t, i) => x.fillText(t, 22, 58 + i * 20));
  });
  const bd = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.15), new THREE.MeshBasicMaterial({ map: board })); bd.position.set(HW - 0.17, 2.55, -0.4); bd.rotation.y = -Math.PI / 2; g.add(bd);
  const neon = canvasTex(256, 96, (x) => { x.fillStyle = '#000'; x.fillRect(0, 0, 256, 96); x.shadowColor = '#ffb347'; x.shadowBlur = 14; x.fillStyle = '#ffd38a'; x.font = 'bold 64px sans-serif'; x.fillText('GBC', 70, 70); });
  const ne = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.6), new THREE.MeshBasicMaterial({ map: neon, transparent: true, blending: THREE.AdditiveBlending })); ne.position.set(0.9, 3.05, -HD + 0.17); g.add(ne);
  // ---- tables: high-tops along the front, a long table by the south wall ----
  const wood = new THREE.MeshStandardMaterial({ color: 0x6d4a2e, roughness: 0.6 });
  for (const [tx, tz] of [[-6.2, -3.6], [-6.2, 3.6], [-3.6, 4.8]]) {
    cyl(0x1d1d1d, 0.05, 1.02, tx, 0, tz, null, 8); box(0, 0.8, 0.05, 0.8, tx, 1.02, tz, wood); solid(tx, tz, 0.8, 0.8, 1.05);
    for (const [sx, sz] of [[-0.6, 0], [0.6, 0]]) { cyl(0x1d1d1d, 0.035, 0.72, tx + sx, 0, tz + sz, null, 6); cyl(0x2b2b2b, 0.18, 0.06, tx + sx, 0.72, tz + sz); }
    cyl(0xd9a441, 0.035, 0.14, tx + 0.15, 1.07, tz, new THREE.MeshStandardMaterial({ color: 0xd9a441, transparent: true, opacity: 0.8 }), 8); // a pint
  }
  box(0, 3.4, 0.06, 0.9, 0.2, 0.74, 5.0, wood); for (const lx of [-1.5, 1.5]) box(0x2b2b2b, 0.08, 0.74, 0.7, 0.2 + lx, 0, 5.0); solid(0.2, 5.0, 3.4, 0.9, 0.8);
  for (const lx of [-1.2, 0, 1.2]) box(0x4a3424, 0.9, 0.45, 0.3, 0.2 + lx, 0, 4.25); // bench
  // string lights: warm bulbs on two runs across the room
  for (const z of [-1.5, 1.8]) for (let i = 0; i < 16; i++) { const x = -HW + 0.6 + i * 0.95, sag = Math.sin((i % 4) / 4 * Math.PI) * 0.18; const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), glow(0xffe2a0)); b.position.set(x, CH - 0.45 - sag, z); g.add(b); }
  // pendants over the bar
  for (let i = 0; i < 4; i++) { const z = -3 + i * 1.8; box(0x111111, 0.02, 0.8, 0.02, 5.2, CH - 0.8, z); const s = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.2, 12, 1, true), mat(0x1d1d1d)); s.position.set(5.2, CH - 0.9, z); g.add(s); const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), glow(0xfff0c8)); b.position.set(5.2, CH - 0.98, z); g.add(b); }
  addBoxes(owner, boxes);
  R = { kind: 'gbc', under: true, story: true, store: { name: 'GBC', alarmed: false, alarm: false, progress: 0, cooldown: 0 },
    group: g, owner, people: [], x: SPOT.x, y, z: SPOT.z, w: HW * 2, d: HD * 2, cs: 1, sn: 0, exit: null, ceil: CH - 0.2, half: [HW, HD],
    lx: SPOT.x + 1, ly: 2.9, lz: SPOT.z, light: [0xffd9a8, 13],
    onLeave() { removeBoxes(owner); R = null; } };
  return R;
}
export function enter(scene) { const r = build(scene); interior.enterOwn(r); return r; }
export function leave() { if (interior.room === R && R) interior.leave(); else if (R) { R.onLeave(); R.group.parent?.remove(R.group); R = null; } }
