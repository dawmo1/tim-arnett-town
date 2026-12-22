// Doors that open onto something (Dain, 2026-12-22: "a door opening but a duplicate door staying in place ... pieces of it
// stay behind", "show it actually rolling into the garage or the shop"). The buildings are solid boxes with their doors
// painted or modelled on the wall, so an opening here is drawn as a hole: first the room behind it and whatever goes
// through it (order ROOM), then a pane over the opening that only fills the depth buffer (order PANE), then the rest of
// the world. The wall, the building's own fixed door and the ground inside are all behind the pane, so nothing of them
// shows through an open door; the wall still hides what's beside the opening.
//   opening(scene, { x, gy, z, h, w, dh, kind, room }) -> { g, set(open 0..1), dispose() }
//     kind: 'roll' (a slatted curtain), 'section' (a house's garage door on tracks), 'leaf' (a front door swinging in),
//           null (the caller moves its own door: a hangar)
//     room: 'garage' | 'shop' | 'hangar' | null (dark: a front door)
//   through(root, on): puts a car or a person in the first pass while they go through an opening
import * as THREE from 'three';
import { Fit, fitMats } from './fit.js';
import { surfLit } from './matlib.js';
import { std, slatTex, ease, tex } from './cutscene.js';

export const ROOM = -20, PANE = -10;
let PM = null, DARK = null, PR = null;
const paneMat = () => (PM ||= new THREE.MeshBasicMaterial({ colorWrite: false }));
const darkMat = () => (DARK ||= new THREE.MeshBasicMaterial({ color: 0x07080a }));
const printMat = () => (PR ||= Object.assign(new THREE.MeshBasicMaterial({ map: fitMats().print.map, vertexColors: true }), { name: 'door:print' }));
// Only what you'd see looking in through the opening is drawn: a room bigger than the building it's in (a low roof, a door
// near a corner) never shows outside it. A copy of the material for each opening; they share their compiled shaders.
function clipped(m, U) {
  const c = m.clone(); c.userData = {}; c.name = m.name;
  c.onBeforeCompile = (sh, r) => {
    m.onBeforeCompile(sh, r); Object.assign(sh.uniforms, U);
    sh.vertexShader = 'uniform vec3 dwO; varying vec3 dwP;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  dwP = (modelMatrix * vec4(transformed, 1.0)).xyz - dwO;');
    sh.fragmentShader = 'uniform vec3 dwO; uniform vec4 dwS; varying vec3 dwP;\n' + sh.fragmentShader.replace(/void main\(\)\s*\{/, `void main() {
  { vec3 c = cameraPosition - dwO; float cz = dot(c.xz, dwS.xy), pz = dot(dwP.xz, dwS.xy); if (pz < -0.004) { if (cz <= 0.0) discard; vec3 q = mix(c, dwP, cz / (cz - pz)); if (abs(q.x * dwS.y - q.z * dwS.x) > dwS.z || q.y > dwS.w) discard; } }`);
  };
  const key = m.customProgramCacheKey(); c.customProgramCacheKey = () => key + '|door'; return c;
}
const clipU = (o) => ({ dwO: { value: new THREE.Vector3(o.x, o.gy, o.z) }, dwS: { value: new THREE.Vector4(Math.sin(o.h), Math.cos(o.h), o.w / 2 + 0.03, o.dh + 0.03) } });
let WARM = null;
export const warmDoorway = () => (WARM ||= [paneMat(), ...[darkMat(), printMat(), surfLit(), std(0x9aa1a8, 0.4, 0.6), new THREE.MeshStandardMaterial({ map: panelTex() })].map((m) => clipped(m, clipU({ x: 0, gy: 0, z: 0, h: 0, w: 1, dh: 1 })))]);

// ---------- the rooms (local: the opening's bottom middle is 0, +z out to the street, the room runs to -z) ----------
function garageRoom(F, w, dh, D) {
  const W = Math.max(w + 1.6, 5.4), H = Math.max(2.75, dh + 0.35), B = -D, wood = (x, y, z, a, b, c) => F.box(x, y, z, a, b, c, 'wood', 0xb58a58);
  F.at(0, -D / 2, 0, () => F.shell({ w: W, d: D, h: H, floor: ['concrete', 0xb9b6ae], wall: ['plaster', 0xd9d4c8], ceil: ['plaster', 0xe4e0d6], base: ['wood', 0xcfc8ba], sides: 'new' }));
  F.room.cz = -D / 2;
  for (const z of [-D * 0.3, -D * 0.72]) F.tubeLight(0, H - 0.1, z, 2.2, Math.PI / 2, 0xfff6e4, 1);
  F.box(0, H - 0.18, -D * 0.52, 0.09, 0.05, D * 0.8, 'steel', 0x9aa0a6); F.box(0, H - 0.24, -D * 0.86, 0.34, 0.2, 0.5, 'powder', 0x4a4f55); // the opener and its rail
  // the back wall: a bench with a pegboard, a water heater, the door through to the house
  const bx = -W / 2 + 1.25;
  wood(bx, 0.9, B + 0.36, 2.0, 0.06, 0.62); for (const s of [-0.92, 0.92]) for (const z of [0.12, 0.6]) wood(bx + s, 0.44, B + z, 0.09, 0.88, 0.09); wood(bx, 0.28, B + 0.36, 1.9, 0.04, 0.54);
  F.box(bx, 1.62, B + 0.03, 1.9, 0.95, 0.03, 'wood', 0xc9a97c);
  [[-0.7, 0.4, 0xa3372c], [-0.45, 0.34, 0x8d9298], [-0.22, 0.42, 0x8d9298], [0.05, 0.3, 0xd9a520], [0.32, 0.44, 0x2f5f94], [0.62, 0.36, 0x8d9298]].forEach(([x, h, c]) => F.box(bx + x, 1.68, B + 0.07, 0.07, h, 0.03, 'powder', c));
  F.box(bx - 0.5, 1.05, B + 0.34, 0.5, 0.24, 0.26, 'powder', 0xb02a22).box(bx + 0.35, 1.0, B + 0.36, 0.24, 0.14, 0.2, 'powder', 0x2b4c78).box(bx + 0.1, 0.42, B + 0.36, 0.5, 0.26, 0.36, 'powder', 0xb08d62).box(bx - 0.5, 0.4, B + 0.36, 0.4, 0.22, 0.36, 'powder', 0x35506e);
  F.cyl(W / 2 - 0.42, 0.78, B + 0.42, 0.27, 1.5, 'powder', 0xe9e9e6).cyl(W / 2 - 0.42, H - 0.6, B + 0.42, 0.06, 1.2, 'steel', 0xb9bec3);
  F.box(W / 2 - 1.45, 1.04, B + 0.03, 1.02, 2.08, 0.05, 'powder', 0xf0ece2).box(W / 2 - 1.45, 1.02, B + 0.06, 0.86, 2.0, 0.05, 'powder', 0x9c4a36).ball(W / 2 - 1.12, 0.98, B + 0.12, 0.035, 'steel', 0xd4af37);
  // along the walls: shelves of boxes, a bike's worth of clutter, tires, a mower's red deck
  const sx = -W / 2 + 0.24; for (const y of [0.35, 0.95, 1.55, 2.1]) F.box(sx, y, -D * 0.45, 0.42, 0.04, 2.1, 'steel', 0x868c92); for (const z of [-1, 0, 1]) F.box(sx + 0.18, 1.08, -D * 0.45 + z, 0.04, 2.1, 0.04, 'steel', 0x868c92);
  [[0.35, -0.7, 0.4, 0.34, null], [0.35, 0.1, 0.5, 0.3, 0x2f5f94], [0.95, -0.5, 0.46, 0.3, 0x3c6e47], [0.95, 0.5, 0.5, 0.34, null], [1.55, -0.6, 0.55, 0.3, null], [1.55, 0.35, 0.4, 0.26, 0xb5522c], [2.1, 0, 0.7, 0.24, null]].forEach(([y, z, l, h, c]) => F.box(sx, y + 0.02 + h / 2, -D * 0.45 + z, 0.34, h, l, 'powder', c ?? 0xb08d62));
  const rx = W / 2 - 0.36; for (let i = 0; i < 4; i++) F.geo(new THREE.TorusGeometry(0.23, 0.095, 8, 18).rotateX(Math.PI / 2), rx, 0.1 + i * 0.195, -D * 0.62, 'rubber', 0x1a1a1a);
  F.box(rx, 0.32, -D * 0.36, 0.46, 0.2, 0.62, 'powder', 0xa52820).box(rx, 0.5, -D * 0.36, 0.26, 0.2, 0.3, 'powder', 0x26282b); for (const s of [-0.2, 0.2]) F.rod([rx + s, 0.4, -D * 0.36 - 0.2], [rx + s, 1.05, -D * 0.36 - 0.85], 0.014, 'steel', 0x4a4f55);
  for (const s of [-1, 1]) F.box(s * (W / 2 - 0.03), 1.75, -D * 0.2, 0.03, 0.4, 0.55, 'powder', s > 0 ? 0x274d3a : 0x8c2f2a); // a couple of old signs
  F.flat(F.pr, 0.2, 0.008, -D * 0.5, 0.9, 1.3, 'white', 0x77746c);
}
function shopRoom(F, w, dh, D) {
  const W = w + 5, H = dh + 0.9, B = -D;
  F.at(0, -D / 2, 0, () => F.shell({ w: W, d: D, h: H, floor: ['concrete', 0x9da2a6], wall: ['concrete', 0xd5d8da], ceil: ['corrugated', 0x6d7379], base: ['rubber', 0x26282b], dado: [1.15, 'concrete', 0x3b5c86, undefined, ['powder', 0xd9a520]], sides: 'new' }));
  F.room.cz = -D / 2;
  for (const z of [-D * 0.2, -D * 0.5, -D * 0.8]) for (const s of [-1, 1]) F.tubeLight(s * W * 0.24, H - 0.12, z, 2.4, Math.PI / 2, 0xf4faff, 1);
  for (const s of [-1, 1]) F.flat(F.pr, s * (w / 2 - 0.25), 0.009, -D / 2, 0.12, D - 0.6, 'white', 0xe0b416); // the lane's yellow lines
  // the back wall: tool chests under a run of cupboards, a board of wrenches, a compressor
  for (let i = -1; i <= 1; i++) { const x = i * 1.62; F.box(x, 0.56, B + 0.36, 1.5, 0.95, 0.6, 'powder', i ? 0xa8231d : 0x24282d); for (let k = 0; k < 5; k++) F.box(x, 0.2 + k * 0.175, B + 0.675, 1.36, 0.02, 0.02, 'steel', 0xc9ced3); F.box(x, 1.05, B + 0.36, 1.56, 0.05, 0.66, 'wood', 0x9a7446); F.box(x, 2.55, B + 0.2, 1.5, 0.62, 0.36, 'powder', 0x3a4148); }
  F.box(0, 1.65, B + 0.03, 4.6, 0.9, 0.04, 'powder', 0xe8e8e4); for (let i = 0; i < 20; i++) F.box(-2.1 + i * 0.22, 1.68 - (i % 5) * 0.02, B + 0.07, 0.05, 0.28 + (i % 5) * 0.06, 0.02, 'steel', i % 4 ? 0xb9bec3 : 0xb02a22);
  const cx = W / 2 - 0.7; F.geo(new THREE.CylinderGeometry(0.3, 0.3, 1.5, 18), cx, 0.95, B + 0.7, 'powder', 0x2c5a94).box(cx, 1.85, B + 0.7, 0.4, 0.34, 0.5, 'powder', 0x26282b);
  // tires on a rack down one side, a two-post lift's columns and drums of oil on the other
  const tx = -W / 2 + 0.45; for (const y of [0.45, 1.25, 2.05]) { for (const e of [-0.2, 0.2]) F.box(tx + e, y - 0.3, -D * 0.55, 0.05, 0.05, 4, 'steel', 0x7d8389); for (let k = 0; k < 9; k++) F.geo(new THREE.TorusGeometry(0.25, 0.1, 8, 16), tx, y, -D * 0.55 - 1.8 + k * 0.45, 'rubber', 0x1b1b1c, { ry: 0 }); }
  for (const z of [-2.05, 2.05]) F.box(tx, 1.2, -D * 0.55 + z, 0.5, 2.4, 0.06, 'steel', 0x7d8389);
  for (const z of [-D * 0.35, -D * 0.75]) F.box(W / 2 - 0.5, 1.6, z, 0.36, 3.2, 0.42, 'powder', 0x1f6fd1).box(W / 2 - 0.5, 0.03, z, 0.7, 0.06, 0.8, 'steel', 0x5b6168);
  for (const [z, c] of [[-0.9, 0x2d5b8a], [-1.6, 0x8c2f2a]]) F.cyl(W / 2 - 0.45, 0.44, z, 0.29, 0.88, 'powder', c, { seg: 18 });
}
function hangarRoom(F, w, dh, D) {
  const W = w + 3, H = dh + 1.4, B = -D, st = 0xdfe3e6;
  F.at(0, -D / 2, 0, () => F.shell({ w: W, d: D, h: H, floor: ['concrete', 0xc6cbcf], wall: ['corrugated', 0xcfd4d8], ceil: ['corrugated', 0xb9bfc4], base: ['concrete', 0x8d9196], baseH: 0.4, sides: 'new', step: 0.9, fstep: 0.8 }));
  F.room.cz = -D / 2;
  const n = Math.max(3, Math.round(D / 5)); // the steel: a frame every 5 m, purlins, high-bay lamps between
  for (let i = 0; i <= n; i++) { const z = -0.4 - (D - 0.8) * i / n; for (const s of [-1, 1]) F.box(s * (W / 2 - 0.2), H / 2, z, 0.3, H, 0.24, 'powder', st).geo(new THREE.BoxGeometry(1.7, 0.18, 0.14), s * (W / 2 - 0.85), H - 0.75, z, 'powder', st, { rz: -s * 0.7 }); F.box(0, H - 0.28, z, W - 0.4, 0.42, 0.2, 'powder', st); }
  for (let i = -3; i <= 3; i++) F.box(i * W / 7.4, H - 0.05, -D / 2, 0.1, 0.14, D - 0.4, 'powder', 0xc3c8cc);
  for (let i = 0; i < n; i++) for (const s of [-1, 0, 1]) { const x = s * W * 0.32, z = -0.4 - (D - 0.8) * (i + 0.5) / n; F.cyl(x, H - 0.62, z, 0.28, 0.2, 'powder', 0x565c62, { seg: 16 }).disc(x, H - 0.725, z, 0.25, 0xfffaf0).lamp(x, H - 0.8, z, 0xfffaf0, 1, 5); }
  F.flat(F.pr, 0, 0.012, -D / 2, 0.16, D - 1, 'white', 0xe8b81c); for (const s of [-1, 1]) F.flat(F.pr, s * (w / 2 - 0.4), 0.012, -D / 2, 0.12, D - 1, 'white', 0xb8322a);
  // the back: an office with windows, benches and chests, drums, an engine on its stand, step ladders
  const ox = -W / 2 + 3.2; F.box(ox, 1.45, B + 1.3, 5.6, 2.9, 2.5, 'powder', 0xeceff1).box(ox, 2.96, B + 1.3, 5.9, 0.12, 2.8, 'powder', 0x1f4f8f); F.glowBox(ox - 0.9, 1.65, B + 2.56, 2.6, 1.05, 0.04, 0xffe9bd); for (const s of [-0.65, 0, 0.65]) F.box(ox - 0.9 + s * 2, 1.65, B + 2.6, 0.06, 1.1, 0.04, 'powder', 0x3b4046); F.box(ox + 1.7, 1.05, B + 2.58, 0.95, 2.1, 0.06, 'powder', 0x2d5b8a);
  for (let i = 0; i < 4; i++) { const x = W / 2 - 1.3 - i * 1.75; F.box(x, 0.5, B + 0.45, 1.6, 0.95, 0.7, 'powder', i % 2 ? 0x2f5f94 : 0xa8231d).box(x, 1.0, B + 0.45, 1.66, 0.06, 0.76, 'wood', 0x9a7446); for (let k = 0; k < 4; k++) F.box(x, 0.22 + k * 0.2, B + 0.82, 1.44, 0.02, 0.02, 'steel', 0xc9ced3); }
  F.box(W / 2 - 3.9, 2.1, B + 0.05, 6.6, 1.2, 0.05, 'powder', 0xe8e8e4); for (let i = 0; i < 24; i++) F.box(W / 2 - 6.9 + i * 0.26, 2.1 - (i % 6) * 0.02, B + 0.1, 0.06, 0.34 + (i % 6) * 0.08, 0.03, 'steel', i % 5 ? 0xb9bec3 : 0xb02a22);
  for (const [z, c] of [[-D * 0.45, 0x2d5b8a], [-D * 0.45 - 0.7, 0xd9a520], [-D * 0.45 - 1.4, 0x8c2f2a]]) F.cyl(W / 2 - 0.8, 0.44, z, 0.29, 0.88, 'powder', c, { seg: 16 });
  const ex = -W / 2 + 1.2, ez = -D * 0.42; F.cyl(ex, 1.1, ez, 0.42, 1.5, 'steel', 0xa9afb5, { rx: Math.PI / 2, seg: 20 }).cyl(ex, 1.1, ez + 0.82, 0.26, 0.24, 'steel', 0x6d7379, { rx: Math.PI / 2, seg: 16 }); for (const s of [-0.5, 0.5]) F.box(ex, 0.4, ez + s, 0.7, 0.8, 0.08, 'powder', 0xd9a520);
  const lx = W / 2 - 0.9, lz = -D * 0.2; for (let k = 0; k < 6; k++) F.box(lx, 0.3 + k * 0.3, lz - k * 0.2, 0.7, 0.04, 0.2, 'steel', 0xb9bec3); for (const s of [-0.36, 0.36]) F.rod([lx + s, 0.05, lz + 0.15], [lx + s, 1.95, lz - 1.15], 0.03, 'powder', 0xd9a520), F.rod([lx + s, 1.85, lz - 1.1], [lx + s, 0.05, lz - 1.3], 0.025, 'powder', 0xd9a520);
}
const ROOMS = { garage: [garageRoom, (o) => o.depth || 7.4], shop: [shopRoom, (o) => o.depth || 9.5], hangar: [hangarRoom, (o) => o.depth || 22] };
function buildRoom(kind, g, w, dh, o) {
  const [fn, dep] = ROOMS[kind], D = dep(o), F = new Fit(); fn(F, w, dh, D);
  // the wall's thickness round the opening
  for (const s of [-1, 1]) F.box(s * (w / 2 + 0.06), dh / 2, -0.14, 0.12, dh, 0.26, 'plaster', 0xc9c6be, { bevel: 0 });
  F.box(0, dh + 0.06, -0.14, w + 0.24, 0.12, 0.26, 'plaster', 0xc9c6be, { bevel: 0 });
  for (const m of F.done(g, { amb: 0.24, gain: 0.62 })) { m.renderOrder = ROOM; m.receiveShadow = false; if (m.name === 'fit') m.material = surfLit(); else if (m.material === fitMats().print) m.material = printMat(); }
}

// ---------- the opening ----------
const panelTex = () => tex('gpanel', 256, 64, (g, w, h) => { // one section of a house's garage door: pressed panels
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, h - 2, w, 2);
  for (let i = 0; i < 4; i++) { const x = i * 64 + 7; g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x, 10, 50, 2); g.fillRect(x, 10, 2, 42); g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(x + 2, 12, 48, 40); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(x, 52, 50, 2); }
});
export function opening(scene, o) {
  const { w, dh, kind } = o, g = new THREE.Group(); g.position.set(o.x, o.gy, o.z); g.rotation.y = o.h; scene.add(g);
  const mine = [], U = clipU(o), CM = new Map(), clip = (m) => { let c = CM.get(m); if (!c) CM.set(m, (c = clipped(m, U))); return c; };
  const add = (geo, m, x, y, z, par = g, ro = 0) => { const q = new THREE.Mesh(geo, ro === ROOM ? clip(m) : m); q.position.set(x, y, z); q.receiveShadow = true; q.renderOrder = ro; par.add(q); return q; };
  const hole = new THREE.Group(); g.add(hole); hole.visible = false; // (what's only there while it's open, or always when the building has no door of its own)
  add(new THREE.PlaneGeometry(w, dh), paneMat(), 0, dh / 2, o.proud ?? 0.12, hole, PANE).receiveShadow = false;
  const back = o.room ? null : add(new THREE.BoxGeometry(w + 1, dh + 0.6, 3), darkMat(), 0, dh / 2, -1.9, hole, ROOM); // (a front door: just dark in there)
  let room = null, move = () => {};
  if (kind === 'roll') { // the curtain winds up onto a drum behind the header
    const map = slatTex().clone(); map.needsUpdate = true; map.userData.keep = false; const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.35 }); mine.push(mat, map);
    const c = add(new THREE.PlaneGeometry(w, dh).translate(0, -dh / 2, 0), mat, 0, dh, 0, hole, ROOM), bar = add(new THREE.BoxGeometry(w - 0.04, 0.1, 0.07), std(0x3a3f45, 0.6, 0.4), 0, 0.05, 0, hole, ROOM);
    add(new THREE.CylinderGeometry(0.22, 0.22, w, 16).rotateZ(Math.PI / 2), std(0x9aa1a8, 0.4, 0.6), 0, dh + 0.12, -0.32, hole, ROOM);
    move = (k) => { const s = Math.max(0.001, 1 - k); c.scale.y = s; map.repeat.set(w / 2, (dh * s) / 0.25 / 4); bar.position.y = Math.min(dh - 0.02, dh * k + 0.05); };
  } else if (kind === 'section') { // four sections up the tracks and back under the ceiling
    const n = 4, ph = dh / n, r = 0.32, mat = new THREE.MeshStandardMaterial({ map: panelTex(), color: o.col ?? 0xe9e6de, roughness: 0.6 }); mine.push(mat); const P = [];
    for (let i = 0; i < n; i++) P.push(add(new THREE.BoxGeometry(w - 0.04, ph - 0.012, 0.045), mat, 0, 0, 0, hole, ROOM));
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.05, 0.05, dh), std(0x9aa1a8, 0.4, 0.6), s * (w / 2 - 0.02), dh + r - 0.06, -r - dh / 2, hole, ROOM);
    const top = dh - 0.1, arc = r * Math.PI / 2, at = (s) => (s <= top ? [s, 0] : s <= top + arc ? [top + r * Math.sin((s - top) / r), -r * (1 - Math.cos((s - top) / r))] : [top + r, -r - (s - top - arc)]);
    move = (k) => P.forEach((m, i) => { const s = i * ph + k * (dh + 0.15), a = at(s), b = at(s + ph); m.position.set(0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.03); m.rotation.x = -Math.atan2(a[1] - b[1], b[0] - a[0]); });
  } else if (kind === 'leaf') { // swings in, away from the camera's side
    const k0 = o.side || 1, hinge = new THREE.Group(); hinge.position.set(-k0 * w / 2, 0, 0); hole.add(hinge); const mat = std(o.col ?? 0x5b3a26, 0.55);
    if (o.glass) { // a shop's door: a frame round a pane
      const f = std(0x2b2e32, 0.4, 0.5); for (const s of [0.05, w - 0.05]) add(new THREE.BoxGeometry(0.1, dh, 0.05), f, k0 * s, dh / 2, 0, hinge, ROOM); for (const y of [0.12, dh - 0.06]) add(new THREE.BoxGeometry(w, y < 1 ? 0.24 : 0.12, 0.05), f, k0 * w / 2, y, 0, hinge, ROOM);
      add(new THREE.BoxGeometry(w - 0.2, dh - 0.36, 0.015), std(0x27343c, 0.12, 0.5), k0 * w / 2, dh / 2 + 0.06, 0, hinge, ROOM); add(new THREE.BoxGeometry(0.04, 0.5, 0.05), std(0xc9ced3, 0.3, 0.8), k0 * (w - 0.14), 1.05, 0.05, hinge, ROOM);
    } else {
      add(new THREE.BoxGeometry(w - 0.02, dh - 0.01, 0.05), mat, k0 * w / 2, dh / 2, 0, hinge, ROOM);
      for (const [y, h] of [[0.55, 0.72], [1.45, 0.85]]) for (const s of [0.28, 0.72]) add(new THREE.BoxGeometry(w * 0.34, h, 0.02), mat, k0 * w * s, y, 0.028, hinge, ROOM);
      add(new THREE.SphereGeometry(0.038, 10, 8), std(0xd4af37, 0.3, 0.8), k0 * (w - 0.09), 1.0, 0.06, hinge, ROOM);
    }
    move = (k) => { hinge.rotation.y = k0 * ease(k) * 1.75; };
  }
  return {
    g, add, w, dh, gy: o.gy,
    set(k) {
      hole.visible = k > 0.001 || !!o.always;
      if (k > 0.001 && o.room && !room) { room = new THREE.Group(); hole.add(room); buildRoom(o.room, room, w, dh, o); room.traverse((q) => { if (q.isMesh) q.material = clip(q.material); }); }
      if (room) room.visible = k > 0.001;
      if (back) back.visible = k > 0.001;
      move(k);
    },
    dispose() { scene.remove(g); g.traverse((q) => { if (q.isMesh) q.geometry.dispose(); }); for (const m of mine) m.dispose(); for (const m of CM.values()) m.dispose(); },
  };
}
// a car (or a person) going through: drawn before the pane, so the part inside the opening shows and the part behind the
// wall doesn't. Call it every frame while it's on (parts get swapped as detail levels change); off puts everything back.
const held = new Map();
export function through(root, on) {
  if (!root) return;
  let L = held.get(root); if (!on) { if (L) { for (const [m, r] of L) if (m.renderOrder === ROOM) m.renderOrder = r; held.delete(root); } return; }
  if (!L) held.set(root, (L = new Map()));
  root.traverse((m) => { if (m.isMesh && m.renderOrder !== ROOM && !(Array.isArray(m.material) ? m.material[0] : m.material)?.transparent) { L.set(m, m.renderOrder); m.renderOrder = ROOM; } });
}
