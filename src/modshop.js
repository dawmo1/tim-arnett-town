// Drive-in mod shops, Los Santos Customs style (Dain, 2026-12-08: "make all mechanic shops work and have it when you
// pull up with your car the garage opens up and you drive in"). Every real car repair / tyre shop on the map (OSM, with
// parody names for the national chains) plus Arnett Auto has a roll-up door on its building, on the face that looks
// onto its lot / street (tools/plan-modshops.mjs picks it). Pull up to the door, facing it: the door rolls up, the car
// rolls in on its own (camera outside), fade, and you're in a workshop built in code out of sight under the street (the
// property rooms' trick, through interiors.enterOwn) with the car on a turntable and the mod menu (garage.js) open.
// Leaving the menu: fade, the door rolls up and the car drives out onto the lot facing away from the building.
// Wanted: the door stays shut while the cops can see you; go in once they've lost sight of you and a respray
// (any paint) clears the stars, like GTA. Police, emergency and military vehicles, aircraft and boats aren't serviced.
import * as THREE from 'three';
import * as W from './world.js';
import * as ui from './ui.js';
import * as interior from './interiors.js';
import { makeVehicle, V } from './vehicles.js';
import { freeCarMesh } from './carmodel.js';
import { makeBox, addBoxes, removeBoxes } from './city/collide.js';
import { wanted, resetWanted, copSees } from './wanted.js';

// [name, door x, door z, outward heading (atan2 of the face's normal), 1 = its building is a region model]
// from `node tools/plan-modshops.mjs` (the door on the building's street side; of the 44 OSM shops one is a duplicate point)
const SHOPS = [
  ['Arnett Auto', 0.8, -1403.6, 0], // West 16th Street
  ['Lindquist Ford', 8306.2, -3598.5, -0.81],
  ['Jiffy Tube', 6332.9, -3003, -0.79],
  ['Dale’s Service Center', -4543.2, -1620.8, 0.01], // West Locust Street
  ["Wes's Auto Body", -560.3, 210.3, -1.56], // Brown Street
  ['Precision Collision', -1122.5, 244.9, -0.01], // West 2nd Street
  ["Ricky's Auto Body", -25.7, 1702, -2.85], // 4th Avenue
  ['Trinity Automotive Repair', 8213.3, 1441.1, -0.01], // 5th Avenue
  ['Wally World Auto Care', 14684.6, 3249.6, 1.55],
  ['Camfield and Sons', 5331.7, 3253, 1.57], // 16th Street
  ['Goodnear Auto Service', 8263.2, 3689.4, 0.01],
  ['Mydas', 8744.1, 3766.2, 1.57],
  ['Tirestone', 311.8, -4136.4, -3.1],
  ['Calibur Collision', -141.1, -4376.8, 2.14],
  ['Discount Tim Tire', 4098, -6215, -3.12],
  ['Meanike', 4319.1, -4969.1, -1.18],
  ['Valvo-Lean', 7854.6, -3154.7, -1.58], // Devils Glen Road
  ['Jiffy Tube', 804.3, -5522.4, -1.44],
  ['Lujack Collision Center', -291.8, -3778.8, -1.58],
  ['Lujack Kia-Mazda Service', -125.8, -3691.4, 0],
  ['QC Auto Service', 0.5, -3934.8, -1.32], // Harrison Street
  ['Patriot Lincoln of Davenport', -300.6, -4147.6, 3.13],
  ['Valvo-Lean', -2787, -4074.6, -1.59],
  ['Complete Auto Care', -2077.2, -4056.3, 0],
  ['Discount Tim Tire', -3981.8, -4115, -1.57],
  ["Al's Transmission Services", -559.9, 156.6, -1.57], // Brown Street
  ['MD Auto Clinic', -3389.2, -1650.9, 3.14],
  ['Car-Why', 7786.3, -2938.3, 3.14],
  ['Tires Minus', 690.6, -4016, -3.09], // East Kimberly Road
  ['Duck Creek Tire', 8432.3, -3647.7, -1.04],
  ['Leclaire Auto Service', 19471.8, -9050.8, -1.56], // North Cody Road
  ['Automotive Central', -2837.7, -2561.9, -2.36],
  ["Monte's Brake and Alignment", -1707.1, -4089.4, -1.59],
  ['Wallicks Auto Repair', -2021.1, -1740.8, 3.11], // West Pleasant Street
  ['Tirestone', 5932.8, 6437.3, 3.14],
  ['Take 6 Oil Change', 8215.7, 5845.1, -0.16], // 41st Avenue Drive
  ['Safebite AutoGlass', 6736.1, 3435.1, 1.57], // 29th Street
  ["McCarty's Autopro", 18496.7, -5989.4, -3], // 2nd Avenue Frontage
  ['Take 6 Oil Change', 4350.9, 5836.4, 0], // 41st Avenue Drive
  ["George's Auto Service", 7.2, 1692.2, -2.86], // 4th Avenue
  ['Pro/Tech Auto Body', 33874.6, 8458, -1.57, 1], // Hanford Street (Geneseo)
  ['Hodgson Auto Body Shop', 33960.2, 8435.6, 3.14, 1], // West Main Street (Geneseo)
  ["Pinks' Paint & Body", 33820, 8608, 1.54, 1], // Hanford Street (Geneseo)
  ['Tires Minus', 7514.8, 5768.3, 3.13], // 39th Avenue Drive
];
export const shops = SHOPS.map(([name, x, z, h, model], i) => ({ i, name, x, z, h, nx: Math.sin(h), nz: Math.cos(h), model: !!model, door: null, open: 0, want: 0 }));
const DW = 4.2, DH = 3.7; // the door opening (a bus or a garbage truck fits; a semi or a combine doesn't)
const DEPTH = 420; // the workshop is built this far under the door (property rooms: 400)
const NEAR = 220, FAR = 280; // doors are built within NEAR m and dropped past FAR

// main.js fills this: { open(v, o): the mod menu (garage.openModShop with the game paused), lock(): drop held keys and
// the mouse, fade(on), seat(v, dt): sit the driver in the car, camYaw(h), outside(o | null): where a save puts you while
// you're in, place(x, y, z, h): on foot there (the car was sold), pickup(name): the "your garage" menu on foot }
let scene = null, ctx = null;
export function initModshop(s, c) { scene = s; ctx = c; }

// ---------- what may go in ----------
function refuse(v) {
  const T = v.T;
  if (T.police || T.siren || T.mil) return "They don't touch emergency vehicles";
  if (T.plane || T.heli || T.boat) return null; // (no door for those at all)
  if (T.hgt > DH - 0.2 || T.wid > DW - 0.6) return "That won't fit through the door";
  if (v.exploded) return null;
  return '';
}
const fwd = (h) => [Math.sin(h), Math.cos(h)];

// ---------- shared looks ----------
const M = new Map();
const mk = (key, f) => { let o = M.get(key); if (!o) { o = f(); M.set(key, o); } return o; };
function tex(key, w, h, draw, rep) {
  return mk('t' + key, () => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.keep = true;
    if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  });
}
const std = (c, r = 0.7, m = 0) => mk(`s${c}_${r}_${m}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }));
const basic = (c) => mk(`b${c}`, () => new THREE.MeshBasicMaterial({ color: c }));
const ACCENT = [0x1f6fd1, 0xd23a2a, 0x1f9d55, 0xe0a21b, 0x7b3fc4, 0x1aa0a8];
const accentOf = (s) => (s.name === 'Arnett Auto' ? 0x1f6fd1 : ACCENT[[...s.name].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) % ACCENT.length]);
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
// corrugated roll-up door slats (one slat per 0.25 m; the door's own repeat keeps them the right size as it rolls up)
const slatTex = () => tex('slat', 64, 64, (g, w, h) => {
  g.fillStyle = '#c4c9ce'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) { g.fillStyle = '#8d949b'; g.fillRect(0, y + 13, w, 2); g.fillStyle = '#e4e7ea'; g.fillRect(0, y + 15, w, 1); g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(0, y + 6, w, 4); }
}, true);
// the dark inside seen through the open door: a lit strip on the ceiling, a floor fading into the dark
const holeMat = () => mk('hole', () => new THREE.MeshBasicMaterial({ map: tex('hole', 128, 128, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#101317'); gr.addColorStop(0.6, '#07080a'); gr.addColorStop(1, '#2a2e33'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = '#dfe9f5'; g.fillRect(w * 0.2, 8, w * 0.6, 3); g.fillStyle = 'rgba(223,233,245,.15)'; g.fillRect(w * 0.1, 11, w * 0.8, 14);
  g.fillStyle = '#c9a417'; g.fillRect(w * 0.47, h * 0.8, w * 0.06, h * 0.2);
}) }));
function signTex(s, big) {
  const a = accentOf(s);
  return tex(`sign_${s.name}_${big ? 1 : 0}`, big ? 1024 : 512, big ? 256 : 64, (g, w, h) => {
    g.fillStyle = hex(a); g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, h * 0.82, w, h * 0.18);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = big ? 110 : 40; g.font = `900 ${fs}px "Arial Black", Impact, sans-serif`;
    while (g.measureText(s.name.toUpperCase()).width > w * 0.92 && fs > 10) { fs -= 2; g.font = `900 ${fs}px "Arial Black", Impact, sans-serif`; }
    g.fillText(s.name.toUpperCase(), w / 2, big ? h * 0.4 : h * 0.44);
    if (big) { g.font = '700 38px Arial, sans-serif'; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText('CUSTOMS  ·  REPAIR  ·  PAINT  ·  TIRES', w / 2, h * 0.76); }
  });
}
// where to stop: a soft blue box with chevrons on the lot in front of the door
const padMat = () => mk('pad', () => new THREE.MeshBasicMaterial({ map: tex('pad', 128, 192, (g, w, h) => {
  g.strokeStyle = 'rgba(90,170,255,.9)'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8);
  g.fillStyle = 'rgba(90,170,255,.55)'; for (let k = 0; k < 3; k++) { const y = 30 + k * 40; g.beginPath(); g.moveTo(w * 0.25, y + 26); g.lineTo(w * 0.5, y); g.lineTo(w * 0.75, y + 26); g.lineTo(w * 0.75, y + 38); g.lineTo(w * 0.5, y + 12); g.lineTo(w * 0.25, y + 38); g.fill(); }
}), transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));

// ---------- the door on the building ----------
function buildDoor(s) {
  const gy = W.groundHeight(s.x + s.nx * 1.5, s.z + s.nz * 1.5), g = new THREE.Group();
  g.position.set(s.x, gy, s.z); g.rotation.y = s.h;
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = false; o.receiveShadow = true; g.add(o); return o; };
  const frame = std(0x2c3036, 0.5, 0.5);
  for (const sx of [-1, 1]) {
    add(new THREE.BoxGeometry(0.3, DH + 0.6, 0.26), frame, sx * (DW / 2 + 0.15), (DH + 0.6) / 2, 0.13);
    add(new THREE.BoxGeometry(0.32, 0.9, 0.28), std(0xe0b416, 0.6), sx * (DW / 2 + 0.15), 0.45, 0.13); // safety yellow at bumper height
  }
  add(new THREE.BoxGeometry(DW + 0.6, 0.6, 0.26), frame, 0, DH + 0.3, 0.13);
  const sign = add(new THREE.PlaneGeometry(DW + 0.4, 0.5), new THREE.MeshBasicMaterial({ map: signTex(s, false) }), 0, DH + 0.3, 0.265); sign.castShadow = false;
  add(new THREE.PlaneGeometry(DW, DH), holeMat(), 0, DH / 2, 0.03);
  // the curtain: hangs from the drum, its bottom edge rises as it opens (its slats move with it)
  const map = slatTex().clone(); map.needsUpdate = true; map.userData.keep = false;
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(DW, DH).translate(0, -DH / 2, 0), new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.35 }));
  curtain.position.set(0, DH, 0.08); g.add(curtain);
  add(new THREE.CylinderGeometry(0.24, 0.24, DW + 0.1, 16).rotateZ(Math.PI / 2), std(0x9aa1a8, 0.4, 0.6), 0, DH - 0.1, 0.36);
  const pad = add(new THREE.PlaneGeometry(3.4, 5.2).rotateX(-Math.PI / 2), padMat(), 0, 0.06, 3.4); pad.receiveShadow = false;
  // no building there in the end (a walk-in store's lot took it): a small garage shed round the door, with walls
  let owner = null;
  if (!s.model && W.buildingKindAt(s.x - s.nx * 1.2, s.z - s.nz * 1.2) < 0) {
    add(new THREE.BoxGeometry(DW + 2.4, DH + 1.2, 7), std(0x8e959b, 0.85), 0, (DH + 1.2) / 2, -3.52);
    owner = `modshop_${s.i}`; const c = Math.cos(s.h), n = Math.sin(s.h);
    addBoxes(owner, [makeBox(s.x - s.nx * 3.5, s.z - s.nz * 3.5, c, -n, (DW + 2.4) / 2, 3.5, gy - 1, DH + 2.2)]);
  }
  scene.add(g);
  return { g, curtain, map, owner, gy };
}
function dropDoor(s) {
  const d = s.door; if (!d) return;
  scene.remove(d.g); if (d.owner) removeBoxes(d.owner);
  d.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  d.curtain.material.dispose(); d.map.dispose();
  s.door = null;
}
function setOpen(s) {
  const d = s.door; if (!d) return;
  const k = Math.max(0.001, 1 - s.open);
  d.curtain.scale.y = k; d.map.repeat.set(DW / 2, (DH * k) / 0.25 / 4); // (4 slats per texture)
  d.curtain.visible = s.open < 0.995;
}

// ---------- the workshop ----------
const RW = 22, RD = 20, RH = 6;
function buildShop(s, v) {
  const gy = s.door ? s.door.gy : W.groundHeight(s.x, s.z), y = gy - DEPTH, a = accentOf(s);
  const g = new THREE.Group(); g.position.set(s.x, y, s.z); g.rotation.y = s.h + Math.PI; // local +z: the way the car faces, the door behind it
  const add = (geo, m, x, yy, z, p = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, yy, z); o.castShadow = false; o.receiveShadow = true; p.add(o); return o; };
  const box = (sx, sy, sz, x, yy, z, m, p) => add(new THREE.BoxGeometry(sx, sy, sz), m, x, yy, z, p);
  // shell: an epoxy floor with bay lines, ribbed walls with a painted band, a dark ceiling with strip lights
  const floor = mk('floor', () => new THREE.MeshStandardMaterial({ color: 0x5b636c, roughness: 0.32, metalness: 0.1 }));
  box(RW, 0.2, RD, 0, -0.1, 0, floor);
  const wallM = mk(`wall${a}`, () => { const t = tex(`wall${a}`, 256, 256, (c, w, h) => { c.fillStyle = '#d5d8db'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 16) { c.fillStyle = '#b9bdc1'; c.fillRect(x, 0, 3, h); } c.fillStyle = hex(a); c.fillRect(0, h * 0.62, w, h * 0.1); c.fillStyle = '#3a3f45'; c.fillRect(0, h * 0.72, w, h * 0.28); }, true); t.repeat.set(5, 1); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }); });
  for (const [sx, sz, x, z] of [[RW, 0.3, 0, -RD / 2], [RW, 0.3, 0, RD / 2], [0.3, RD, -RW / 2, 0], [0.3, RD, RW / 2, 0]]) box(sx, RH, sz, x, RH / 2, z, wallM);
  box(RW, 0.2, RD, 0, RH + 0.1, 0, std(0x2a2d31, 0.9));
  for (const x of [-6, 0, 6]) for (const z of [-5, 3]) box(3.2, 0.08, 0.32, x, RH - 0.06, z, basic(0xf4f8ff));
  const line = std(0xe0b416, 0.6);
  for (const x of [-4.2, 4.2]) box(0.12, 0.01, RD - 2, x, 0.006, 0, line);
  box(8.4, 0.01, 0.12, 0, 0.006, RD / 2 - 1, line);
  // the turntable the car stands on, its rim lit in the shop colour
  const r = Math.max(3, v.T.len * 0.58);
  add(new THREE.CylinderGeometry(r, r, 0.08, 48), std(0x2b2f35, 0.35, 0.6), 0, 0.04, 0);
  add(new THREE.TorusGeometry(r, 0.05, 6, 64).rotateX(Math.PI / 2), basic(a), 0, 0.085, 0);
  // the door you came in by (inside face) and the big sign on the wall the car looks at
  const slat = mk('slatM', () => { const t = slatTex().clone(); t.needsUpdate = true; t.userData.keep = true; t.repeat.set(DW / 2, DH / 0.25 / 4); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.35 }); });
  add(new THREE.PlaneGeometry(DW, DH), slat, 0, DH / 2, -RD / 2 + 0.16);
  for (const sx of [-1, 1]) box(0.3, DH + 0.3, 0.2, sx * (DW / 2 + 0.15), (DH + 0.3) / 2, -RD / 2 + 0.2, std(0xe0b416, 0.6));
  add(new THREE.PlaneGeometry(9, 2.25).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: signTex(s, true) }), 0, 4.1, RD / 2 - 0.16);
  // left: a two-post lift with a car up on it
  const post = std(0xc62828, 0.5, 0.3);
  for (const pz of [-1, 1]) { box(0.38, 4.4, 0.38, -7.2 + pz * 1.75, 2.2, -1, post); box(0.12, 0.08, 1.8, -7.2 + pz * 1.15, 1.62, -1, std(0x333333, 0.5, 0.5)); }
  box(3.9, 0.2, 0.3, -7.2, 4.35, -1, post);
  const showTi = [V.MUSCLE, V.SPORTS, V.SUV, V.HATCH, V.PICKUP][s.i % 5], show = makeVehicle(`modshow_${s.i}`, showTi, [0x2d2d2d, 0xe8e8e8, 0x9a1c1c, 0x1c3f9a][s.i % 4], { x: 0, z: 0, h: 0 });
  g.updateMatrixWorld(true); show.mesh.position.copy(g.localToWorld(new THREE.Vector3(-7.2, 1.68, -1))); show.mesh.rotation.y = g.rotation.y;
  show.mesh.traverse((o) => { o.castShadow = false; }); scene.add(show.mesh);
  // right wall: tool chests, a bench, the tyre rack; oil drums and a compressor in the corners
  const red = std(0xb3261e, 0.35, 0.4), drawers = mk('drawers', () => new THREE.MeshStandardMaterial({ map: tex('drawers', 64, 64, (c, w, h) => { c.fillStyle = '#b3261e'; c.fillRect(0, 0, w, h); for (let k = 0; k < 6; k++) { c.fillStyle = '#7d1913'; c.fillRect(0, k * 11 + 9, w, 2); c.fillStyle = '#d9d9d9'; c.fillRect(w * 0.3, k * 11 + 4, w * 0.4, 2); } }), roughness: 0.35, metalness: 0.4 }));
  for (let k = 0; k < 3; k++) { const z = -7 + k * 1.9; const o = box(0.65, 1.05, 1.7, RW / 2 - 0.6, 0.53, z, drawers); o.rotation.y = 0; box(0.55, 0.45, 1.6, RW / 2 - 0.6, 1.3, z, red); }
  box(0.9, 0.08, 3.2, RW / 2 - 0.65, 0.95, 0.6, std(0x6b4a2f, 0.7)); for (const z of [-0.8, 2]) box(0.08, 0.92, 0.08, RW / 2 - 0.65, 0.46, z, std(0x444444, 0.5, 0.5));
  box(0.25, 0.25, 0.4, RW / 2 - 0.65, 1.12, 1.4, std(0x3a5f8a, 0.4, 0.5)); // a vise
  box(0.05, 1.4, 3.2, RW / 2 - 0.2, 1.9, 0.6, mk('peg', () => new THREE.MeshStandardMaterial({ map: tex('peg', 64, 32, (c, w, h) => { c.fillStyle = '#c8b48c'; c.fillRect(0, 0, w, h); c.fillStyle = '#3a3a3a'; for (let k = 0; k < 9; k++) c.fillRect(4 + k * 6.5, 6 + (k % 3) * 7, 2, 10); }), roughness: 0.9 })));
  const rack = std(0x2f4f7f, 0.6, 0.4), rz = 5.4;
  for (const z of [rz - 1.6, rz + 1.6]) for (const yy of [1.1, 2.3]) box(0.7, 0.06, 0.06, RW / 2 - 0.55, yy, z, rack);
  for (const z of [rz - 1.6, rz + 1.6]) for (const xo of [-0.3, 0.3]) box(0.06, 2.8, 0.06, RW / 2 - 0.55 + xo, 1.4, z, rack);
  for (const yy of [1.1, 2.3]) for (const xo of [-0.3, 0.3]) box(0.05, 0.05, 3.3, RW / 2 - 0.55 + xo, yy, rz, rack);
  const tyreG = new THREE.TorusGeometry(0.31, 0.12, 8, 18), tyres = new THREE.InstancedMesh(tyreG, std(0x161616, 0.9), 20), q = new THREE.Object3D();
  let n = 0; for (const yy of [1.48, 2.68]) for (let k = 0; k < 8; k++) { q.position.set(RW / 2 - 0.55, yy, rz - 1.4 + k * 0.4); q.rotation.set(0, Math.PI / 2, 0); q.updateMatrix(); tyres.setMatrixAt(n++, q.matrix); }
  for (let k = 0; k < 4; k++) { q.position.set(-RW / 2 + 1.2, 0.12 + k * 0.24, RD / 2 - 1.4); q.rotation.set(Math.PI / 2, 0, 0); q.updateMatrix(); tyres.setMatrixAt(n++, q.matrix); }
  tyres.count = n; tyres.position.set(0, 0, 0); g.add(tyres);
  const drum = new THREE.CylinderGeometry(0.3, 0.3, 0.9, 16);
  for (const [x, z, c] of [[-RW / 2 + 0.6, -RD / 2 + 0.7, 0x1f5fa8], [-RW / 2 + 1.3, -RD / 2 + 0.7, 0x2e7d32], [-RW / 2 + 0.6, -RD / 2 + 1.4, 0x1f5fa8]]) add(drum, std(c, 0.5, 0.3), x, 0.45, z);
  add(new THREE.CylinderGeometry(0.35, 0.35, 1.3, 16).rotateZ(Math.PI / 2), std(0xd84315, 0.4, 0.4), RW / 2 - 1.2, 0.55, RD / 2 - 1.2); // compressor tank
  box(0.9, 1.0, 0.9, RW / 2 - 1.2, 0.5, -RD / 2 + 1.4, std(0x37474f, 0.5, 0.4)); add(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 20), std(0x9e9e9e, 0.4, 0.6), RW / 2 - 1.2, 1.05, -RD / 2 + 1.4); // tyre changer
  box(0.7, 0.18, 1.4, -3, 0.09, 6.5, std(0xc62828, 0.5, 0.3)); box(0.12, 0.8, 0.12, -3, 0.5, 7.15, std(0x333333, 0.5, 0.5)); // a trolley jack
  scene.add(g);
  const R = {
    kind: 'modshop', under: true, group: g, owner: `modshop_room`, people: [], store: { name: s.name, alarmed: false, alarm: false, progress: 0, cooldown: 0 },
    x: s.x, y, z: s.z, w: 60, d: 60, cs: 1, sn: 0, exit: null, light: [0xf2f6ff, 34], lx: s.x, ly: RH - 0.6, lz: s.z, ceil: RH - 0.3,
    onLeave() { scene.remove(show.mesh); freeCarMesh(show.mesh); tyreG.dispose(); drum.dispose(); },
  };
  return R;
}

// ---------- the drive in / out ----------
// A = { s, v, phase: 'in' | 'shop' | 'out' | 'sold', t, ... }
let A = null, skip = null, warnT = 0, bars = null;
export const active = () => !!A;
function letterbox(on) {
  if (!bars) {
    bars = document.createElement('div');
    bars.innerHTML = '<i></i><i></i>';
    Object.assign(bars.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '40' });
    for (const [k, b] of [...bars.children].entries()) Object.assign(b.style, { position: 'absolute', left: '0', right: '0', height: '11vh', background: '#000', transition: 'transform .45s', transform: `translateY(${k ? 100 : -100}%)`, [k ? 'bottom' : 'top']: '0' });
    document.body.append(bars);
  }
  for (const b of bars.children) b.style.transform = on ? 'translateY(0)' : `translateY(${b === bars.children[0] ? -100 : 100}%)`;
  ui.el.hud.style.visibility = on ? 'hidden' : ''; // (a cut-scene: no HUD)
}
// every key and click goes nowhere while the car drives itself
function swallow(e) { if (!A || A.phase === 'shop') return; e.stopImmediatePropagation(); e.preventDefault(); }
for (const t of ['keydown', 'keyup', 'mousedown', 'pointerdown', 'wheel']) addEventListener(t, swallow, { capture: true, passive: false });

function begin(s, v) {
  const [fx, fz] = fwd(v.h);
  A = { s, v, phase: 'in', t: 0, p0: { x: v.x, z: v.z, h: v.h }, sp: Math.max(1.5, Math.abs(v.speed || 0)), f0: [fx, fz], hot: wanted.stars > 0 };
  const L = v.T.len / 2, ax = s.x + s.nx * (L + 1.2), az = s.z + s.nz * (L + 1.2);
  A.a = { x: ax, z: az }; A.d1 = Math.hypot(ax - v.x, az - v.z); A.T1 = Math.min(1.8, Math.max(0.5, A.d1 / 3));
  A.b = { x: s.x - s.nx * (L + 1.5), z: s.z - s.nz * (L + 1.5) };
  A.cam = camSpot(s, v);
  s.want = 1; ctx.lock(); letterbox(true);
  v.vx = v.vz = 0;
}
// the cut-scene camera: out on the lot, off to one side, looking at the door
function camSpot(s, v) {
  const ux = s.nz, uz = -s.nx, side = (s.i % 2 ? 1 : -1), d = 8 + v.T.len * 0.6, gy = s.door ? s.door.gy : W.groundHeight(s.x, s.z);
  for (const k of [side, -side]) {
    const x = s.x + s.nx * d + ux * k * 4.5, z = s.z + s.nz * d + uz * k * 4.5;
    if (W.buildingKindAt(x, z) < 0) return { x, y: gy + 2.1, z, lx: s.x + s.nx * 1.5, ly: gy + 1.3, lz: s.z + s.nz * 1.5 };
  }
  return { x: s.x + s.nx * d, y: gy + 2.4, z: s.z + s.nz * d, lx: s.x, ly: gy + 1.3, lz: s.z };
}
const ease = (k) => k * k * (3 - 2 * k);
// main.js calls this instead of the driving code while a shop has the car: true = handled
export function drive(v, dt) {
  if (!A || A.v !== v) return false;
  const s = A.s, gy = s.door ? s.door.gy : W.groundHeight(s.x, s.z);
  A.t += dt;
  if (A.phase === 'in') {
    let x, z, h, sp;
    if (A.t < A.T1) { // round onto the door's line (a Hermite curve from where you were, nose to the door)
      const k = A.t / A.T1, k2 = k * k, k3 = k2 * k, m = A.d1 * 1.1, h1 = 2 * k3 - 3 * k2 + 1, h2 = k3 - 2 * k2 + k, h3 = -2 * k3 + 3 * k2, h4 = k3 - k2;
      x = h1 * A.p0.x + h2 * A.f0[0] * m + h3 * A.a.x + h4 * -s.nx * m;
      z = h1 * A.p0.z + h2 * A.f0[1] * m + h3 * A.a.z + h4 * -s.nz * m;
      const dx = 6 * k2 - 6 * k, ex = 3 * k2 - 4 * k + 1, fx_ = -6 * k2 + 6 * k, gx = 3 * k2 - 2 * k;
      const tx = dx * A.p0.x + ex * A.f0[0] * m + fx_ * A.a.x + gx * -s.nx * m, tz = dx * A.p0.z + ex * A.f0[1] * m + fx_ * A.a.z + gx * -s.nz * m;
      h = Math.atan2(tx, tz); sp = Math.hypot(tx, tz) / A.T1;
    } else { // through the door once it's most of the way up, slowing as it goes in
      const t2 = A.t - A.T1, wait = Math.max(0, 1.1 - A.T1), k = Math.max(0, Math.min(1, (t2 - wait) / 2.4)), e = k * (2 - k) * 0.5 + ease(k) * 0.5;
      x = A.a.x + (A.b.x - A.a.x) * e; z = A.a.z + (A.b.z - A.a.z) * e; h = s.h + Math.PI; sp = k < 1 ? 2.5 : 0;
      if (k > 0.62 && !A.faded) { A.faded = true; ctx.fade(true); }
      if (k >= 1 && A.t > A.T1 + 0.4 && !A.inside) { A.inside = true; setTimeout(() => enterShop(), 380); }
    }
    v.x = x; v.z = z; v.h = h; v.y = gy + 0.02; v.speed = sp || 0;
  } else if (A.phase === 'shop') {
    v.x = A.R.x; v.z = A.R.z; v.y = A.R.y + 0.08; v.h = s.h + Math.PI; v.speed = 0;
  } else if (A.phase === 'out') {
    const L = v.T.len / 2, k = Math.max(0, Math.min(1, (A.t - 0.5) / 2.3)), e = 0.3 * k * k + 0.7 * k; // rolling out, still moving at the end
    const from = -(L + 1.2), to = L + 3.2, d = from + (to - from) * e;
    v.x = s.x + s.nx * d; v.z = s.z + s.nz * d; v.y = gy + 0.02; v.h = s.h; v.speed = A.t > 0.5 ? ((0.6 * k + 0.7) * (to - from)) / 2.3 : 0;
    if (d > L + 0.5) s.want = 0;
    if (k >= 1) { finishOut(); }
  }
  v.vx = v.vz = 0;
  ctx.seat(v, dt);
  return true;
}
function enterShop() {
  if (!A) return;
  const s = A.s, v = A.v;
  if (ctx.myCar() !== v) { abort(); return; }
  A.R = buildShop(s, v);
  interior.enterOwn(A.R);
  ctx.outside({ x: s.x + s.nx * 3, z: s.z + s.nz * 3, y: A.s.door ? A.s.door.gy : W.groundHeight(s.x, s.z), h: s.h, exact: true });
  A.phase = 'shop'; A.t = 0;
  v.x = A.R.x; v.z = A.R.z; v.y = A.R.y + 0.08; v.h = s.h + Math.PI; v.vx = v.vz = v.speed = 0;
  letterbox(false);
  ctx.open(v, { name: s.name, bought, closed });
  setTimeout(() => ctx.fade(false), 120);
}
// a paint job while the cops are looking for you (they lost sight of you before you went in): they lose you
function bought(it) {
  if (!A || !A.hot || !wanted.stars || !String(it.path || '').startsWith('paint.')) return;
  resetWanted(); A.hot = false;
  ui.announce('WANTED LEVEL CLEARED', 'New paint, new car as far as the cops know', '#7cf29a');
}
function closed() {
  if (!A) return;
  A.phase = 'leaving'; ctx.lock(); ctx.fade(true);
  setTimeout(() => {
    if (!A) return;
    const s = A.s, v = A.v;
    interior.leave(); ctx.outside(null);
    s.open = 1; s.want = 1; setOpen(s);
    if (ctx.myCar() !== v || v.exploded) { // sold, or wrecked: you walk out of the door
      const gy = s.door ? s.door.gy : W.groundHeight(s.x, s.z);
      ctx.place(s.x + s.nx * 2.5, gy, s.z + s.nz * 2.5, s.h);
      A = null; s.want = 0; skip = s; ctx.fade(false);
      return;
    }
    A.phase = 'out'; A.t = 0; A.cam = camSpot(s, v); letterbox(true);
    drive(v, 0);
    setTimeout(() => ctx.fade(false), 80);
  }, 400);
}
function finishOut() {
  const s = A.s, v = A.v;
  const [fx, fz] = fwd(s.h);
  v.speed = 4; v.vx = fx * 4; v.vz = fz * 4;
  ctx.camYaw(s.h); letterbox(false);
  A = null; skip = s;
}
function abort() { if (A) { A.s.want = 0; if (A.R) { interior.leave(); ctx.outside(null); } } A = null; letterbox(false); ctx.fade(false); }

// ---------- per frame ----------
let scanT = 0;
export function update(dt, me) {
  if (!scene) return;
  const v = me.veh && !me.seat ? me.veh : null, px = v ? v.x : me.x, pz = v ? v.z : me.z;
  if ((scanT -= dt) <= 0) {
    scanT = 0.5;
    for (const s of shops) {
      const d = Math.hypot(s.x - px, s.z - pz);
      if (!s.door && d < NEAR && !interior.room && W.tiles.has(`${Math.floor(s.x / 200)}_${Math.floor(s.z / 200)}`)) { s.door = buildDoor(s); setOpen(s); }
      else if (s.door && d > FAR && A?.s !== s) dropDoor(s);
    }
  }
  for (const s of shops) if (s.door && s.open !== s.want) { s.open = s.want > s.open ? Math.min(1, s.open + dt / 1.3) : Math.max(0, s.open - dt / 1.6); setOpen(s); }
  if (A) { if (A.phase !== 'shop' && A.phase !== 'leaving' && (me.dead || me.veh !== A.v)) abort(); return; }
  if (skip && Math.hypot(skip.x - px, skip.z - pz) > 14) skip = null;
  if (!v || me.dead || interior.room) return;
  // pulled up at a door, facing it, slowly: in you go
  for (const s of shops) {
    if (s === skip || !s.door) continue;
    const dx = v.x - s.x, dz = v.z - s.z, out = dx * s.nx + dz * s.nz, lat = dx * s.nz - dz * s.nx, L = v.T.len / 2;
    if (out < L - 0.5 || out > L + 7 || Math.abs(lat) > 2.4) continue;
    const [fx, fz] = fwd(v.h);
    if (-(fx * s.nx + fz * s.nz) < 0.55 || Math.abs(v.speed || 0) > 9 || (v.speed || 0) < -1) continue;
    const why = refuse(v);
    if (why === null) continue;
    if (why || (wanted.stars > 0 && (!wanted.search || copSees(v.x, v.y + 1, v.z)))) {
      if (performance.now() > warnT) { warnT = performance.now() + 4000; ui.flashPrompt(why || 'Lose the cops first'); }
      continue;
    }
    begin(s, v);
    return;
  }
}
// the camera during the drive in / out (the workshop orbit is garage.shopCam's): true = handled
export function cam(camera) {
  if (!A || !A.cam || A.phase === 'shop') return false;
  const c = A.cam, v = A.v;
  camera.position.set(c.x, c.y, c.z);
  camera.lookAt(c.lx + (v.x - c.lx) * 0.35, c.ly, c.lz + (v.z - c.lz) * 0.35);
  return true;
}
// map: every shop, at all ranges
export function blips() { return shops.map((s) => ({ x: s.x + s.nx * 2, z: s.z + s.nz * 2, type: 'garage', name: s.name })); }
const doorAt = (x, z, r = 3) => shops.find((s) => Math.hypot(s.x + s.nx * 1.2 - x, s.z + s.nz * 1.2 - z) < r);
// on foot at a shop's door: E brings up your garage (a car delivered round to the street); the help box says so
export function footE(x, z) { const s = doorAt(x, z); if (!s) return false; ctx.pickup(s.name); return true; }
export function hint(x, z) { return doorAt(x, z) ? 'Press <kbd>E</kbd> to get a car from your garage' : ''; }
// (debug / tests) the shop nearest a point
export const nearest = (x, z) => shops.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
