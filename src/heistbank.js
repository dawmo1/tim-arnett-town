// The bank heist's place (src/heist.js runs the job): the Davenport Bank Building's banking hall on 3rd St at Main (the
// hall bankhall.js builds: 27 x 26 m, the door in the middle of the north wall, the
// teller line down the west side, four columns and three writing desks), plus what the heist adds to it:
// - a steel staff door in the south-east corner ("STAFF ONLY"): the stairs down to the vault
// - two security cameras high in the corners, and the power box outside on the Main St wall (cut it: cameras off)
// - the vault level, built out of sight under the bank like the other rooms (interiors.enterOwn): a stair landing, the
//   antechamber with its own camera, the round vault door on the south wall (drilled open), the vault behind it with
//   eight cash trolleys and walls of deposit boxes
// Everything that moves is worked out from the shared clock (guards walk set beats, cameras sweep), so every game in
// the crew sees the same thing without sending it. Coordinates: game x east, z south; the vault's local x/z are from
// its middle, its floor DEPTH m under the street.
import * as THREE from 'three';
import * as W from './world.js';
import { addBoxes, removeBoxes, makeBox } from './city/collide.js';
import { mat } from './character.js';
import { textTexture } from './util.js';
import * as interior from './interiors.js';
import { setLandmarkCut } from './landmarks.js';
import * as hall from './bankhall.js';
import { mergeStatic, dropStatic } from './city/kit.js';

export const BANK = { x: 141, z: 157, name: 'Davenport Bank' };
export const HALL = { x0: 127.5, x1: 154.5, z0: 144, z1: 170 };
export const DOOR = { x: 141, z: 143.2 };     // just outside the front door (3rd St)
export const INSIDE = { x: 141, z: 145.6 };   // just inside it
export const STAIRS = { x: 151.6, z: 168.9 }; // in front of the staff door (inside the hall)
export const POWER = { x: 156.22, z: 176.5 }; // the power box on the Main St wall (outside: x = the wall's face), and where you stand to cut it
export const POWER_AT = { x: 157.4, z: 176.5 };
export const CAR = { x: 161.5, z: 160 };      // the getaway car waits round here (Main St, beside the bank)
export const NEAR = 180;                      // the heist's props are built within this of the bank
// what blocks a guard's or a camera's view in the hall (columns full height; the counter and desks only when you crouch)
const COLS = [[136.5, 150], [136.5, 164], [148.5, 150], [148.5, 164]];
const HBLOCK = COLS.map(([x, z]) => [x - 0.6, z - 0.6, x + 0.6, z + 0.6]);
const HLOW = [[130.5, 150, 131.5, 167], ...[152, 157, 162].map((z) => [139, z - 0.5, 142, z + 0.5])];
export const inHall = (x, z) => x > HALL.x0 && x < HALL.x1 && z > HALL.z0 && z < HALL.z1;
// the hall's floor height (the landmark's own room, else the ground)
export function hallY() { for (const R of interior.halls) if (R.store?.name === BANK.name && Number.isFinite(R.y)) return R.y; return W.groundHeight(BANK.x, BANK.z); }

// ---------- people's beats (game coordinates for the hall, local for the vault) ----------
// a beat: points [x, z, wait s, look heading while waiting]; walked at 1.3 m/s, round and round
export const HALL_GUARDS = [
  [[132.8, 147.2, 3, Math.PI * 0.75], [151.5, 147.2, 2.5, -Math.PI * 0.75], [151.5, 156.5, 3, -Math.PI / 2], [151.5, 147.2, 0]],
  [[133.8, 152.5, 2.5, Math.PI], [133.8, 167.4, 3, Math.PI / 2], [145.2, 167.4, 2, 0], [145.2, 159.6, 3.5, Math.PI], [133.8, 159.6, 0]],
];
export const VAULT_GUARDS = [[[-4.6, -8.4, 3, 0], [4.6, -8.4, 2.5, 0], [4.6, -1.8, 3, Math.PI], [-4.6, -1.8, 2.5, Math.PI]]];
// loud: the people in the hall when you storm it (tellers behind the counter, customers out front), and where they kneel
export const HOSTAGES = [[129.2, 153.5, Math.PI / 2, 'cashier'], [129.2, 158.6, Math.PI / 2, 'cashier'], [129.2, 163.4, Math.PI / 2, 'office'],
  [140.6, 155.4, 0, 'suit'], [143.4, 160.1, Math.PI, 'jeans'], [146.5, 152.8, -Math.PI / 2, 'elderly']];
const SPEED = 1.3;
function beatLen(B) { let L = 0; for (let i = 0; i < B.length; i++) { const a = B[i], b = B[(i + 1) % B.length]; L += Math.hypot(b[0] - a[0], b[1] - a[1]) / SPEED + a[2]; } return L; }
// where a beat puts its walker t seconds in: { x, z, h, walking }
export function onBeat(B, t, off = 0) {
  let s = (((t + off) % beatLen(B)) + beatLen(B)) % beatLen(B);
  for (let i = 0; i < B.length; i++) {
    const a = B[i], b = B[(i + 1) % B.length];
    if (s < a[2]) return { x: a[0], z: a[1], h: a[3] + Math.sin((t + i) * 0.8) * 0.55, walking: false };
    s -= a[2];
    const leg = Math.hypot(b[0] - a[0], b[1] - a[1]) / SPEED;
    if (s < leg) { const k = s / leg; return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, h: Math.atan2(b[0] - a[0], b[1] - a[1]), walking: true }; }
    s -= leg;
  }
  return { x: B[0][0], z: B[0][1], h: 0, walking: false };
}

// ---------- cameras: [x, z, base heading, height]; they sweep ±0.6 rad over 9 s ----------
export const HALL_CAMS = [[154.0, 144.5, Math.atan2(-1, 1.1), 5.2], [128.0, 169.5, Math.atan2(1, -1.1), 5.2]];
export const VAULT_CAMS = [[5.6, -10.6, Math.atan2(-1, 1.2), 2.7]];
export const CAM_RANGE = 15, CAM_HALF = 0.5;
export const camHeading = (c, t, i) => c[2] + Math.sin(t * 0.7 + i * 2.1) * 0.6;

// can someone at a see b? (rects: full-height blockers; low: also the waist-high ones, the target is crouched)
const inRect = (x, z, r) => x > r[0] && x < r[2] && z > r[1] && z < r[3];
function clear(ax, az, bx, bz, full, low, crouched) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 0.25);
  for (let i = 1; i < n; i++) {
    const k = i / n, x = ax + (bx - ax) * k, z = az + (bz - az) * k;
    for (const r of full) if (inRect(x, z, r)) return false;
    if (crouched && i < n - 2) for (const r of low) if (inRect(x, z, r)) return false;
  }
  return true;
}
export const seesHall = (ax, az, bx, bz, crouched) => clear(ax, az, bx, bz, HBLOCK, HLOW, crouched);
export const seesVault = (ax, az, bx, bz, crouched) => clear(ax, az, bx, bz, VBLOCK, VLOW, crouched);
// in someone's view cone: how strongly (0 none .. 1 close and straight ahead)
export function inCone(ax, az, h, bx, bz, range, half) {
  const d = Math.hypot(bx - ax, bz - az); if (d > range || d < 0.01) return 0;
  let a = Math.atan2(bx - ax, bz - az) - h; a = Math.atan2(Math.sin(a), Math.cos(a));
  if (Math.abs(a) > half) return d < 1.4 ? 0.6 : 0; // (bumping into someone from the side)
  return 1 - (d / range) * 0.6;
}

// ---------- shared textures / materials ----------
let T = null;
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
export function tex() {
  if (T) return T;
  const cash = canvasTex(64, 32, (x) => { x.fillStyle = '#5f8f5a'; x.fillRect(0, 0, 64, 32); x.fillStyle = '#d9e6c8'; x.fillRect(26, 0, 12, 32); x.strokeStyle = '#2e4a2a'; x.strokeRect(2, 2, 60, 28); });
  const boxes = canvasTex(128, 128, (x) => {
    x.fillStyle = '#8b8f94'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#a7abb0' : '#9a9ea3'; x.fillRect(i * 32 + 2, j * 32 + 2, 28, 28); x.fillStyle = '#d4b55a'; x.fillRect(i * 32 + 13, j * 32 + 14, 6, 4); }
  });
  boxes.wrapS = boxes.wrapT = THREE.RepeatWrapping;
  const plate = canvasTex(256, 256, (x) => {
    const g = x.createRadialGradient(128, 128, 20, 128, 128, 128); g.addColorStop(0, '#c9cdd2'); g.addColorStop(0.7, '#9aa0a6'); g.addColorStop(1, '#6d7278'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = '#5a5f65'; x.lineWidth = 6; for (const r of [118, 90, 40]) { x.beginPath(); x.arc(128, 128, r, 0, 7); x.stroke(); }
    x.lineWidth = 10; for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; x.beginPath(); x.moveTo(128 + Math.cos(a) * 44, 128 + Math.sin(a) * 44); x.lineTo(128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86); x.stroke(); }
    x.fillStyle = '#3f4449'; x.font = 'bold 20px sans-serif'; x.textAlign = 'center'; x.fillText('DAVENPORT BANK', 128, 70); x.fillText('1927', 128, 200);
  });
  T = {
    cash: new THREE.MeshStandardMaterial({ map: cash, roughness: 0.9 }), boxes: new THREE.MeshStandardMaterial({ map: boxes, roughness: 0.5, metalness: 0.5 }),
    plate: new THREE.MeshStandardMaterial({ map: plate, roughness: 0.35, metalness: 0.8 }), steel: new THREE.MeshStandardMaterial({ color: 0x8e959c, roughness: 0.35, metalness: 0.85 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.5, metalness: 0.6 }), gold: new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.9, roughness: 0.25, emissive: 0x2a1e00 }),
    red: new THREE.MeshBasicMaterial({ color: 0xff2a2a }), green: new THREE.MeshBasicMaterial({ color: 0x2aff6a }), lamp: new THREE.MeshBasicMaterial({ color: 0xfff3d6 }),
    cone: new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide }),
    sign: new THREE.MeshBasicMaterial({ map: textTexture(['STAFF ONLY', 'VAULT LEVEL'], { w: 256, h: 128, bg: '#b71c1c', fg: '#ffffff', size: 40 }) }),
    well: new THREE.MeshBasicMaterial({ map: canvasTex(128, 256, (x, w, h) => { // a stairwell going down, lit from below
      const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a2c2f'); gr.addColorStop(1, '#8d8a80'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) { const yy = 90 + i * 19, sh = 40 + i * 14; x.fillStyle = `rgb(${sh},${sh},${sh - 6})`; x.fillRect(8 + i * 2, yy, w - 16 - i * 4, 7); }
      x.fillStyle = '#ffe9a8'; x.fillRect(50, 20, 28, 8); x.fillStyle = '#2c2c2c'; x.fillRect(4, 60, 6, h); x.fillRect(w - 10, 60, 6, h);
    }) }),
    glass: new THREE.MeshStandardMaterial({ color: 0xa9c8d2, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.3, depthWrite: false, side: THREE.DoubleSide }),
    bronze: new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 0.35, metalness: 0.85 }),
    walnut: new THREE.MeshStandardMaterial({ color: 0x4a2e1a, roughness: 0.55 }),
    marble: new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.3 }),
    plaque: new THREE.MeshBasicMaterial({ map: textTexture(['DAVENPORT BANK'], { w: 512, h: 96, bg: '#1d1a14', fg: '#e3c26a', size: 52 }) }),
    vsign: new THREE.MeshBasicMaterial({ map: textTexture(['STREET LEVEL', 'EXIT'], { w: 256, h: 128, bg: '#1b5e20', fg: '#ffffff', size: 38 }) }),
    vplate: new THREE.MeshStandardMaterial({ color: 0x6e757c, roughness: 0.45, metalness: 0.75 }),
    vsleeve: new THREE.MeshStandardMaterial({ color: 0x9ba2a9, roughness: 0.3, metalness: 0.85, side: THREE.BackSide }),
    vname: new THREE.MeshBasicMaterial({ map: canvasTex(512, 80, (x, w, h) => { x.fillStyle = '#b8954a'; x.fillRect(0, 0, w, h); x.fillStyle = '#2a2116'; x.fillRect(5, 5, w - 10, h - 10); x.fillStyle = '#e3c26a'; x.font = '700 40px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('VAULT  No. 1', w / 2, h / 2 + 2); }) }),
    vdoor: new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.85, map: canvasTex(512, 512, (x, w) => { // the door's face: machined rings, the name round the top, the year round the bottom
      const c = w / 2, g = x.createRadialGradient(c, c * 0.8, 20, c, c, c); g.addColorStop(0, '#e2e6ea'); g.addColorStop(0.6, '#b3b9bf'); g.addColorStop(1, '#8c9399'); x.fillStyle = g; x.fillRect(0, 0, w, w);
      for (let r = 40; r < c; r += 9) { x.strokeStyle = r % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.07)'; x.lineWidth = 3; x.beginPath(); x.arc(c, c, r, 0, 7); x.stroke(); }
      x.strokeStyle = '#5d6369'; x.lineWidth = 5; for (const r of [244, 180, 120]) { x.beginPath(); x.arc(c, c, r, 0, 7); x.stroke(); }
      const arc = (txt, r, top) => { x.save(); x.translate(c, c); const n = txt.length, span = Math.min(2.4, n * 0.115); for (let i = 0; i < n; i++) { const a = (top ? -Math.PI / 2 : Math.PI / 2) + (top ? 1 : -1) * (i - (n - 1) / 2) * (span / n); x.save(); x.rotate(a + (top ? Math.PI / 2 : -Math.PI / 2)); x.fillText(txt[i], 0, top ? -r : r); x.restore(); } x.restore(); };
      x.fillStyle = '#3f454a'; x.font = '700 34px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; arc('DAVENPORT BANK', 212, true); arc('EST. 1927', 212, false);
      x.fillStyle = '#5d6369'; for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; x.beginPath(); x.arc(c + Math.cos(a) * 150, c + Math.sin(a) * 150, 7, 0, 7); x.fill(); }
    }) }),
    pbox: new THREE.MeshBasicMaterial({ map: textTexture(['DANGER', 'HIGH VOLTAGE'], { w: 256, h: 160, bg: '#fdd835', fg: '#111111', size: 44, border: '#111111' }) }),
  };
  for (const m of Object.values(T)) if (m.map) m.map.userData.keep = true; // (shared: a room's drop() leaves them be)
  return T;
}
const geo = { box: new THREE.BoxGeometry(1, 1, 1) }; geo.box.userData.keep = true;
export function bx(g, m, sx, sy, sz, x, y, z) { const b = new THREE.Mesh(geo.box, typeof m === 'number' ? mat(m) : m); b.scale.set(sx, sy, sz); b.position.set(x, y + sy / 2, z); b.receiveShadow = true; g.add(b); return b; }
// a security camera: a bracket, a body, a red light; turns about y (returns the swivel)
export function camMesh(g, x, y, z, wallH) {
  const t = tex(), arm = new THREE.Group(); arm.position.set(x, y, z); g.add(arm);
  bx(arm, t.dark, 0.08, 0.3, 0.08, 0, 0, 0);
  const sw = new THREE.Group(); sw.position.y = -0.05; arm.add(sw);
  const body = bx(sw, 0xe9e9e6, 0.22, 0.18, 0.46, 0, -0.18, 0.18); body.rotation.x = 0.35;
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.06, 10), t.dark); lens.rotation.x = Math.PI / 2 - 0.35; lens.position.set(0, -0.2, 0.43); sw.add(lens);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), t.red); led.position.set(0.07, -0.05, 0.38); sw.add(led);
  sw.rotation.y = wallH; sw.userData.led = led;
  return sw;
}
// the view cone on the floor in front of a camera (shown while it's live)
export function coneMesh(g, x, y, z) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(CAM_RANGE, 20, Math.PI / 2 - CAM_HALF, CAM_HALF * 2), tex().cone);
  m.rotation.x = -Math.PI / 2; const piv = new THREE.Group(); piv.position.set(x, y + 0.03, z); piv.add(m); g.add(piv);
  m.rotation.z = 0; return piv;
}

// ---------- the power box on the Main St wall (always there; the heist cuts it) ----------
let PB = null;
function buildPower(scene) {
  const t = tex(), pg = new THREE.Group(); scene.add(pg);
  // the power box on the Main St wall outside, bolted to it: a backplate, the cabinet, its door (swings open when it's
  // cut), conduit up the wall and into it, a meter, the warning sign, a status lamp
  const py = W.groundHeight(POWER_AT.x, POWER_AT.z), wx = POWER.x, pz = POWER.z;
  bx(pg, 0x3a3f43, 0.04, 1.75, 1.3, wx + 0.02, py + 0.25, pz); // backplate
  bx(pg, 0x5f6a70, 0.34, 1.35, 1.0, wx + 0.04 + 0.17, py + 0.45, pz); // cabinet
  bx(pg, 0x4b5459, 0.38, 0.06, 1.06, wx + 0.04 + 0.19, py + 1.8, pz); // its hood
  const pdoor = new THREE.Group(); pdoor.position.set(wx + 0.39, py + 0.5, pz + 0.48); pg.add(pdoor); // (hinged on its south edge)
  bx(pdoor, 0x6f7b82, 0.04, 1.25, 0.94, 0.0, 0, -0.47); bx(pdoor, 0x222222, 0.06, 0.12, 0.04, 0.03, 0.6, -0.85); // the leaf, the handle
  const ps = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.38), t.pbox); ps.position.set(0.025, 0.85, -0.47); ps.rotation.y = Math.PI / 2; pdoor.add(ps);
  bx(pg, 0x22272b, 0.3, 1.2, 0.86, wx + 0.2, py + 0.52, pz); // the inside (seen with the door open): breakers
  for (let i = 0; i < 6; i++) bx(pg, i % 2 ? 0xb71c1c : 0x2e7d32, 0.04, 0.12, 0.08, wx + 0.36, py + 0.75 + (i >> 1) * 0.3, pz - 0.2 + (i % 2) * 0.4);
  bx(pg, 0x3a3f43, 0.1, 2.9, 0.1, wx + 0.05, py + 1.85, pz - 0.32); bx(pg, 0x3a3f43, 0.1, 2.9, 0.1, wx + 0.05, py + 1.85, pz + 0.32); // conduit up the wall
  bx(pg, 0x3a3f43, 0.16, 0.06, 0.16, wx + 0.05, py + 4.6, pz - 0.32); bx(pg, 0x3a3f43, 0.16, 0.06, 0.16, wx + 0.05, py + 4.6, pz + 0.32); // (into the wall)
  bx(pg, 0x8e959c, 0.12, 0.3, 0.3, wx + 0.06, py + 2.1, pz + 0.75); const mf = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), t.glass); mf.position.set(wx + 0.125, py + 2.25, pz + 0.75); mf.rotation.y = Math.PI / 2; pg.add(mf); // the meter
  for (const dy of [0.5, 1.6]) bx(pg, 0x2b2f33, 0.06, 0.06, 1.16, wx + 0.03, py + dy, pz); // the brackets
  const plamp = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), t.green); plamp.position.set(wx + 0.42, py + 1.66, pz - 0.3); pg.add(plamp);
  addBoxes('bank-power', [makeBox(wx + 0.2, pz, 1, 0, 0.2, 0.55, py - 1, 3)]);
  pg.name = 'bank-power'; mergeStatic(pg, { keep: [plamp] }); // (one mesh per material; the door swings in its own group, the lamp changes colour)
  PB = { g: pg, pdoor, plamp, py };
}
function dropPower() { if (!PB) return; removeBoxes('bank-power'); dropStatic(PB.g); PB.g.parent?.remove(PB.g); PB.g.traverse((m) => { if (m.geometry && !m.geometry.userData.keep) m.geometry.dispose(); }); PB = null; }
export function powerState(cut) { if (!PB) return; PB.plamp.material = cut ? tex().red : tex().green; PB.pdoor.rotation.y = cut ? 1.9 : 0; } // (the door swings out on its south hinge)

// ---------- the hall's additions (built near the bank while a heist or a scouting job needs them) ----------
let H = null;
export const hallBuilt = () => !!H;
export function buildHall(scene) {
  if (H && Math.abs(H.y - hallY()) < 0.3) return H;
  if (H) dropHall(); // (built before the bank's hall room was known: at street height, so again at the floor's)
  const y = hallY(), g = new THREE.Group(); scene.add(g);
  const t = tex(), boxes = [];
  // the staff door in the south wall's east end: a steel door in a frame, a keypad, the sign
  const dz = HALL.z1 - 0.06;
  bx(g, t.dark, 0.2, 2.6, 0.22, STAIRS.x - 0.75, y, dz - 0.05); bx(g, t.dark, 0.2, 2.6, 0.22, STAIRS.x + 0.75, y, dz - 0.05); bx(g, t.dark, 1.7, 0.25, 0.22, STAIRS.x, y + 2.35, dz - 0.05); // the frame
  const well = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.35), t.well); well.position.set(STAIRS.x, y + 1.175, dz - 0.01); well.rotation.y = Math.PI; g.add(well); // the stairs down behind it
  const door = new THREE.Group(); door.position.set(STAIRS.x + 0.65, y, dz - 0.1); g.add(door); // (hinged on its east side, opens into the hall)
  bx(door, t.steel, 1.3, 2.33, 0.08, -0.65, 0, 0); bx(door, 0x6f767d, 1.1, 0.06, 0.1, -0.65, 1.0, 0); bx(door, 0x222222, 0.06, 0.06, 0.24, -1.15, 1.0, -0.05); // the leaf, a kick rail, the handle
  bx(g, 0x222222, 0.04, 0.3, 0.05, STAIRS.x - 0.5, y + 1.0, dz - 0.25);
  const pad = bx(g, 0x1b1d20, 0.16, 0.24, 0.05, STAIRS.x + 1.05, y + 1.2, dz - 0.1);
  const padLed = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), t.red); padLed.position.set(STAIRS.x + 1.05, y + 1.4, dz - 0.14); g.add(padLed);
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), t.sign); sg.position.set(STAIRS.x, y + 2.85, dz - 0.16); sg.rotation.y = Math.PI; g.add(sg);
  void pad;
  // cameras up in two corners, with their cones
  const cams = HALL_CAMS.map(([x, z, h, ch]) => ({ sw: camMesh(g, x, y + ch, z, h), cone: coneMesh(g, x, y, z) }));
  addBoxes('heist-hall', boxes);
  H = { g, door, padLed, cams, y };
  hall.staffDoor(false);
  return H;
}
export function dropHall() { if (!H) return; hall.staffDoor(true); powerState(false); removeBoxes('heist-hall'); H.g.parent?.remove(H.g); H.g.traverse((m) => { if (m.geometry && !m.geometry.userData.keep) m.geometry.dispose(); }); H = null; }
// each frame: t (s since the job began), what's on (power cut, door open, cameras live)
export function hallState(t, o) {
  if (!H) return;
  H.cams.forEach((c, i) => {
    const live = !o.power, h = camHeading(HALL_CAMS[i], t, i);
    c.sw.rotation.y = h; c.cone.rotation.y = h; c.cone.visible = live && o.cones; c.sw.userData.led.material = live ? tex().red : tex().dark;
  });
  powerState(o.power);
  H.padLed.material = o.door ? tex().green : tex().red;
  H.doorK = (H.doorK || 0) + ((o.door ? 1 : 0) - (H.doorK || 0)) * Math.min(1, (o.dt || 0.016) * 3);
  H.door.rotation.y = -H.doorK * 1.6; // (swings open into the hall)
}

// ---------- the vault level ----------
export const DEPTH = 400;
export const VAULT = { x: 146, z: 160 };    // its middle in game x/z (under the hall: close enough that the crew there see each other)
const VW = 6.5, VZ0 = -11.5, VZ1 = 10;     // half-width, north and south walls (local)
const VDOOR = 1.0;                          // the vault wall (local z) with the round door in the middle
const V_HR = 1.5, V_CY = 1.66;              // the round opening: radius, the height of its middle
const DOORZ0 = 0.275;                       // the shut door's collision starts here (its face stands proud of the wall)
export const LANDING = { x: 0, z: -9.8 };   // where you come down the stairs (local)
export const UPSTAIRS = { x: 0, z: -10.9 }; // the stairs back up
export const DRILL = { x: 0, z: -0.3 };     // in front of the vault door
export const TROLLEYS = [[-3.4, 3.6], [-1.15, 3.6], [1.15, 3.6], [3.4, 3.6], [-3.4, 7.1], [-1.15, 7.1], [1.15, 7.1], [3.4, 7.1]];
const VBLOCK = [], VLOW = [];
let R = null;
export const vlocal = (x, z) => ({ x: x - VAULT.x, z: z - VAULT.z });
export const vworld = (lx, lz) => ({ x: VAULT.x + lx, z: VAULT.z + lz });
export const vaultRoom = () => R;
export function buildVault(scene) {
  if (R) return R;
  const y = W.groundHeight(BANK.x, BANK.z) - DEPTH, owner = 'heist-vault', boxes = [], t = tex();
  const g = new THREE.Group(); g.position.set(VAULT.x, y, VAULT.z); scene.add(g);
  const solid = (x, z, sx, sz, h, list = h >= 1.5 ? VBLOCK : h >= 0.85 ? VLOW : null) => { boxes.push(makeBox(VAULT.x + x, VAULT.z + z, 1, 0, sx / 2, sz / 2, y - 1, h + 1)); list?.push([x - sx / 2, z - sz / 2, x + sx / 2, z + sz / 2]); };
  VBLOCK.length = 0; VLOW.length = 0;
  const VCH = 3.6;
  // floors: polished stone out front, steel plate in the vault; ceilings
  bx(g, 0xb9b2a4, VW * 2, 0.2, VDOOR - VZ0, 0, -0.2, (VZ0 + VDOOR) / 2);
  bx(g, 0x777d84, VW * 2 - 2, 0.2, VZ1 - VDOOR, 0, -0.2, (VDOOR + VZ1) / 2);
  bx(g, 0xe9e4d8, VW * 2, 0.2, VZ1 - VZ0, 0, VCH, (VZ0 + VZ1) / 2);
  const wall = (x, z, sx, sz, c = 0xd8cfbd) => { bx(g, c, sx, VCH, sz, x, 0, z); solid(x, z, sx, sz, VCH + 0.5); };
  // outer walls (the stairwell opening in the north wall)
  wall(-VW / 2 - 0.9, VZ0 - 0.12, VW - 1.8 + 0.01, 0.24); wall(VW / 2 + 0.9, VZ0 - 0.12, VW - 1.8 + 0.01, 0.24);
  wall(-VW - 0.12, (VZ0 + VDOOR) / 2, 0.24, VDOOR - VZ0); wall(VW + 0.12, (VZ0 + VDOOR) / 2, 0.24, VDOOR - VZ0);
  // the stairwell going up behind the opening (just looks: the E at the top of the landing takes you up)
  for (let i = 0; i < 6; i++) bx(g, 0xa79f90, 1.8, 0.25 + i * 0.3, 0.4, 0, 0, VZ0 - 0.4 - i * 0.4);
  bx(g, 0xd8cfbd, 0.2, VCH, 2.6, -1.0, 0, VZ0 - 1.3); bx(g, 0xd8cfbd, 0.2, VCH, 2.6, 1.0, 0, VZ0 - 1.3); solid(0, VZ0 - 1.4, 2.2, 0.3, VCH + 0.5);
  // the vault: thick walls of steel round the vault room, the round opening in the middle of the front wall
  const vc = 0x7e848a;
  wall(-(VW + 1.7) / 2, VDOOR, VW - 1.7, 0.9, vc); wall((VW + 1.7) / 2, VDOOR, VW - 1.7, 0.9, vc);
  wall(-VW + 0.6, (VDOOR + VZ1) / 2, 0.9, VZ1 - VDOOR, vc); wall(VW - 0.6, (VDOOR + VZ1) / 2, 0.9, VZ1 - VDOOR, vc);
  wall(0, VZ1 + 0.3, VW * 2, 0.6, vc);
  // deposit boxes lining the vault walls
  const dbm = t.boxes.clone(); dbm.map = t.boxes.map.clone(); dbm.map.userData = {}; dbm.map.needsUpdate = true; dbm.map.repeat.set(5, 2); // (its own copy: freed with the room, unlike the shared one)
  const dep = new THREE.Mesh(new THREE.PlaneGeometry(VZ1 - VDOOR - 1, 2.6), dbm);
  for (const sgn of [-1, 1]) { const m = dep.clone(); m.position.set(sgn * (VW - 1.06), 1.5, (VDOOR + VZ1) / 2 + 0.2); m.rotation.y = -sgn * Math.PI / 2; g.add(m); }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(VW * 2 - 2.4, 2.6), dbm); back.position.set(0, 1.5, VZ1 - 0.01); back.rotation.y = Math.PI; g.add(back);
  // the round door (Dain 2026-12-18: "fix up the vault door"): a steel wall face with a round opening and a polished
  // ring, the opening lined with steel all the way through, and the door itself: a thick drum with locking bolts round
  // its rim, a stepped face, a spoked wheel and a dial, swung on a big two-knuckle hinge to the east
  const HR = V_HR, CY = V_CY, DR = HR - 0.06, DT = 0.62, FZ = VDOOR - 0.57; // opening radius, its middle, door radius / thickness, the wall plate's front
  const holed = (w0, w1, h, r) => { const s = new THREE.Shape(); s.moveTo(w0, 0); s.lineTo(w1, 0); s.lineTo(w1, h); s.lineTo(w0, h); s.lineTo(w0, 0); const c = new THREE.Path(); c.absarc(0, CY, r, 0, Math.PI * 2, true); s.holes.push(c); return s; };
  const jamb = new THREE.Mesh(new THREE.ExtrudeGeometry(holed(-1.72, 1.72, VCH, HR), { depth: 0.9, bevelEnabled: false, curveSegments: 40 }), mat(vc)); jamb.position.set(0, 0, VDOOR - 0.45); g.add(jamb);
  const face = new THREE.Mesh(new THREE.ExtrudeGeometry(holed(-2.75, 2.75, VCH - 0.36, HR), { depth: 0.12, bevelEnabled: false, curveSegments: 40 }), t.vplate); face.position.set(0, 0, FZ); g.add(face);
  bx(g, t.vplate, 5.5, 0.36, 0.2, 0, VCH - 0.36, FZ + 0.06); // (the band over it, under the ceiling)
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(HR, HR, 1.05, 48, 1, true), t.vsleeve); sleeve.rotation.x = Math.PI / 2; sleeve.position.set(0, CY, VDOOR - 0.02); g.add(sleeve);
  for (const [r, tb, z] of [[HR + 0.32, 0.09, FZ - 0.01], [HR + 0.5, 0.035, FZ - 0.005]]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, tb, 10, 56), t.steel); ring.position.set(0, CY, z); g.add(ring); }
  const rivet = new THREE.CylinderGeometry(0.045, 0.05, 0.05, 10);
  for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2, m = new THREE.Mesh(rivet, t.steel); m.rotation.x = Math.PI / 2; m.position.set(Math.cos(a) * (HR + 0.66), CY + Math.sin(a) * (HR + 0.66), FZ - 0.02); if (m.position.y > 0.12 && m.position.y < VCH - 0.42) g.add(m); }
  for (const xx of [-2.55, 2.55]) for (let k = 0; k < 9; k++) { const m = new THREE.Mesh(rivet, t.steel); m.rotation.x = Math.PI / 2; m.position.set(xx, 0.25 + k * 0.35, FZ - 0.02); g.add(m); }
  const np = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.24), t.vname); np.position.set(0, VCH - 0.18, FZ + 0.06 - 0.101); np.rotation.y = Math.PI; g.add(np);
  // the hinge: two knuckles on the wall (they stay), arms on the door (they swing)
  const HX = HR + 0.36, HZ = FZ - 0.26;
  for (const dy of [-0.85, 0.85]) {
    const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.62, 16), t.steel); kn.position.set(HX, CY + dy, HZ); g.add(kn);
    bx(g, t.dark, 0.5, 0.7, 0.18, HX + 0.05, CY + dy - 0.35, FZ - 0.08);
    for (const e of [-0.31, 0.31]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 16), t.dark); cap.position.set(HX, CY + dy + e, HZ); g.add(cap); }
  }
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 10), t.dark); pin.position.set(HX, CY, HZ); g.add(pin);
  const hinge = new THREE.Group(); hinge.position.set(HX, 0, HZ); g.add(hinge);
  const door = new THREE.Group(); door.position.set(-HX, CY, (FZ - 0.13 + DT / 2) - HZ); hinge.add(door); // (its front 0.13 m proud of the wall plate)
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(DR, DR, DT, 56), t.steel); drum.rotation.x = Math.PI / 2; door.add(drum);
  for (let k = 0; k < 7; k++) { const grv = new THREE.Mesh(new THREE.TorusGeometry(DR + 0.001, 0.012, 4, 56), t.dark); grv.position.z = -DT / 2 + 0.1 + k * 0.07; door.add(grv); } // (machined grooves round the rim)
  const front = new THREE.Mesh(new THREE.CircleGeometry(DR - 0.08, 56), t.vdoor); front.position.z = -DT / 2 - 0.035; front.rotation.y = Math.PI; door.add(front);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(DR - 0.06, 0.05, 8, 56), t.steel); lip.position.z = -DT / 2 - 0.01; door.add(lip);
  // the door's front flange: wider than the opening, so shut it seals the ring round the drum (Dain 2026-12-19: "the vault
  // door has edges around it that let you see in the vault"); a stepped bezel on it, a dark seal behind
  const flange = new THREE.Mesh(new THREE.RingGeometry(DR - 0.1, HR + 0.2, 64), t.steel); flange.position.z = -DT / 2 - 0.004; flange.rotation.y = Math.PI; door.add(flange);
  const dseal = new THREE.Mesh(new THREE.RingGeometry(DR - 0.1, HR + 0.2, 64), t.dark); dseal.position.z = -DT / 2 + 0.03; door.add(dseal);
  const bez = new THREE.Mesh(new THREE.TorusGeometry(HR + 0.17, 0.045, 8, 64), t.steel); bez.position.z = -DT / 2 - 0.03; door.add(bez);
  for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2, rv = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.04, 8), t.steel); rv.rotation.x = Math.PI / 2; rv.position.set(Math.cos(a) * (HR + 0.05), Math.sin(a) * (HR + 0.05), -DT / 2 - 0.02); door.add(rv); }
  const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 1.02, 0.05, 48), t.steel); boss.rotation.x = Math.PI / 2; boss.position.z = -DT / 2 - 0.06; door.add(boss);
  for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2, b = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.3, 12), t.steel); b.position.set(Math.cos(a) * (DR + 0.1), Math.sin(a) * (DR + 0.1), 0.05); b.rotation.z = a - Math.PI / 2; door.add(b); } // locking bolts
  // the wheel: a hub and six spokes with knobs; a combination dial above it; the arms back to the hinge
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.26, 20), t.steel); hub.rotation.x = Math.PI / 2; hub.position.z = -DT / 2 - 0.2; door.add(hub);
  const hubc = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 16), t.gold); hubc.rotation.x = Math.PI / 2; hubc.position.z = -DT / 2 - 0.34; door.add(hubc);
  const wheel = new THREE.Group(); wheel.position.z = -DT / 2 - 0.26; door.add(wheel);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2, sp = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 8), t.steel); sp.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0); sp.rotation.z = a - Math.PI / 2; wheel.add(sp);
    const kb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), t.steel); kb.position.set(Math.cos(a) * 0.76, Math.sin(a) * 0.76, 0); wheel.add(kb);
  }
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.1, 24), t.dark); dial.rotation.x = Math.PI / 2; dial.position.set(0, 0.68, -DT / 2 - 0.12); door.add(dial);
  const dialR = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.02, 6, 24), t.gold); dialR.position.set(0, 0.68, -DT / 2 - 0.1); door.add(dialR);
  for (const dy of [-0.85, 0.85]) bx(door, t.steel, HX - 0.9, 0.26, 0.16, (HX + 0.9) / 2, dy - 0.13, HZ - (FZ - 0.13 + DT / 2)); // (strap arms from the face out to the knuckles)
  // the status light beside it (red shut, green open)
  bx(g, t.dark, 0.3, 0.3, 0.08, -2.2, 2.75, FZ - 0.05);
  const dl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), t.red); dl.position.set(-2.2, 2.9, FZ - 0.12); g.add(dl);
  const drill = new THREE.Group(); drill.position.set(0.55, 1.75, -0.02); drill.visible = false; g.add(drill);
  bx(drill, 0x1f5fbf, 0.5, 0.42, 0.6, 0, -0.21, 0); bx(drill, 0x333333, 0.1, 0.1, 0.2, 0, -0.05, 0.26); bx(drill, 0x333333, 0.08, 1.5, 0.08, 0.15, -1.65, -0.1);
  const bit = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 8), t.steel); bit.rotation.x = Math.PI / 2; bit.position.set(0, -0.05, 0.36); drill.add(bit);
  const dled = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), t.green); dled.position.set(0.18, 0.05, 0.1); drill.add(dled);
  const doorBox = [makeBox(VAULT.x, VAULT.z + (DOORZ0 + VDOOR + 0.45) / 2, 1, 0, 1.75, (VDOOR + 0.45 - DOORZ0) / 2, y - 1, VCH + 1)];
  addBoxes(owner + '-door', doorBox);
  VBLOCK.push([-1.75, DOORZ0, 1.75, VDOOR + 0.45]);
  // eight cash trolleys: a cart with stacks of bills on it (the stacks go when someone bags them)
  const carts = TROLLEYS.map(([x, z]) => {
    const c = new THREE.Group(); c.position.set(x, 0, z); g.add(c);
    bx(c, t.steel, 1.2, 0.05, 0.75, 0, 0.32, 0); bx(c, t.steel, 1.2, 0.05, 0.75, 0, 0.88, 0);
    for (const [ax, az] of [[-0.55, -0.32], [0.55, -0.32], [-0.55, 0.32], [0.55, 0.32]]) bx(c, t.dark, 0.04, 0.9, 0.04, ax, 0, az);
    const cash = new THREE.Group(); c.add(cash);
    for (let i = 0; i < 12; i++) bx(cash, t.cash, 0.34, 0.16, 0.18, -0.4 + (i % 3) * 0.4, 0.93 + Math.floor(i / 6) * 0.17, -0.2 + (Math.floor(i / 3) % 2) * 0.4);
    for (let i = 0; i < 6; i++) bx(cash, t.cash, 0.34, 0.16, 0.18, -0.4 + (i % 3) * 0.4, 0.37, -0.2 + Math.floor(i / 3) * 0.4);
    solid(x, z, 1.2, 0.75, 1.0);
    return { c, cash };
  });
  // the back table: gold bars (just looks)
  bx(g, 0x5a4636, 3.0, 0.9, 0.8, 0, 0, VZ1 - 0.9); solid(0, VZ1 - 0.9, 3.0, 0.8, 0.9);
  for (let i = 0; i < 10; i++) bx(g, t.gold, 0.26, 0.09, 0.12, -1.2 + (i % 5) * 0.6, 0.9 + Math.floor(i / 5) * 0.09, VZ1 - 0.9);
  // the antechamber: a guard's desk with monitors, a bench, a fire extinguisher, the camera
  bx(g, 0x4e3b2b, 0.8, 0.78, 1.8, -VW + 0.55, 0, -5.1); solid(-VW + 0.55, -5.1, 0.8, 1.8, 0.85);
  for (const dz of [-0.45, 0.45]) { const mon = bx(g, 0x111317, 0.06, 0.38, 0.6, -VW + 0.3, 0.85, -5.1 + dz); void mon; const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.3), t.green); scr.material = new THREE.MeshBasicMaterial({ color: 0x2d6a8a }); scr.position.set(-VW + 0.34, 1.04, -5.1 + dz); scr.rotation.y = Math.PI / 2; g.add(scr); }
  bx(g, 0x222428, 0.5, 0.5, 0.5, -VW + 1.3, 0, -5.1); // the chair
  bx(g, 0x6b5b4b, 0.5, 0.45, 2.0, VW - 0.4, 0, -5.0); solid(VW - 0.4, -5.0, 0.5, 2.0, 0.5);
  bx(g, 0xc62828, 0.18, 0.55, 0.18, -VW + 0.25, 0.4, -2.0);
  const cams = VAULT_CAMS.map(([x, z, h, ch]) => ({ sw: camMesh(g, x, ch, z, h), cone: coneMesh(g, x, 0, z) }));
  for (const [lx, lz] of [[-3, -8], [3, -8], [-3, -3], [3, -3], [0, 5.3]]) bx(g, t.lamp, 0.6, 0.04, 0.6, lx, VCH - 0.06, lz);
  // ---- structure (Dain 2026-12-18: "the vault has zero structure") ----
  // the antechamber: walnut wainscot with a brass rail, marble pilasters, beams across the ceiling, a border and a seal in the floor
  for (const sgn of [-1, 1]) {
    bx(g, t.walnut, 0.06, 1.1, VDOOR - VZ0 - 0.3, sgn * (VW - 0.03), 0, (VZ0 + VDOOR) / 2);
    bx(g, t.bronze, 0.08, 0.05, VDOOR - VZ0 - 0.3, sgn * (VW - 0.04), 1.1, (VZ0 + VDOOR) / 2);
    for (const z of [-9.5, -6.5, -3.5, -0.6]) { bx(g, t.marble, 0.3, VCH, 0.6, sgn * (VW - 0.15), 0, z); solid(sgn * (VW - 0.15), z, 0.3, 0.6, VCH); }
  }
  for (const sgn of [-1, 1]) { bx(g, t.walnut, VW - 1.8, 1.1, 0.06, sgn * (VW / 2 + 0.9), 0, VZ0 + 0.03); bx(g, t.walnut, VW - 1.7, 1.1, 0.06, sgn * (VW / 2 + 0.85), 0, VDOOR - 0.48); }
  for (const z of [-9.5, -6.5, -3.5, -0.6]) bx(g, 0xcfc4ad, VW * 2, 0.35, 0.4, 0, VCH - 0.35, z);
  bx(g, 0x8a7d66, VW * 2 - 0.6, 0.012, 0.18, 0, 0.0, VZ0 + 0.5); bx(g, 0x8a7d66, VW * 2 - 0.6, 0.012, 0.18, 0, 0.0, VDOOR - 1.2);
  for (const sgn of [-1, 1]) bx(g, 0x8a7d66, 0.18, 0.012, VDOOR - VZ0 - 1.7, sgn * (VW - 0.55), 0.0, (VZ0 + VDOOR) / 2 - 0.35);
  const seal = new THREE.Mesh(new THREE.CircleGeometry(1.3, 40), t.plate); seal.rotation.x = -Math.PI / 2; seal.position.set(0, 0.015, -5.6); g.add(seal);
  // the stairwell: side walls you can't walk through, a rail each side, the exit sign
  solid(-1.1, VZ0 - 1.3, 0.2, 2.6, VCH); solid(1.1, VZ0 - 1.3, 0.2, 2.6, VCH);
  for (const sgn of [-1, 1]) for (let i = 0; i < 3; i++) bx(g, t.bronze, 0.05, 0.05, 2.4, sgn * 0.85, 0.95 + i * 0.6, VZ0 - 1.3);
  const es = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), t.vsign); es.position.set(0, VCH - 0.45, VZ0 + 0.02); g.add(es);
  // the day gate behind the round door: steel bars that slide aside once the door's open
  const gate = new THREE.Group(); gate.position.set(0, 0, VDOOR + 0.55); g.add(gate);
  bx(gate, t.dark, 3.3, 0.08, 0.08, 0, 0.05, 0); bx(gate, t.dark, 3.3, 0.08, 0.08, 0, 3.05, 0); bx(gate, t.dark, 3.3, 0.06, 0.06, 0, 1.55, 0);
  for (let k = 0; k < 13; k++) bx(gate, t.steel, 0.045, 3.0, 0.045, -1.6 + k * 0.267, 0.1, 0);
  // inside the vault: steel columns in the corners, beams, caged lights, tread-plate seams
  for (const [x, z] of [[-VW + 1.35, VDOOR + 0.85], [VW - 1.35, VDOOR + 0.85], [-VW + 1.35, VZ1 - 0.4], [VW - 1.35, VZ1 - 0.4]]) { bx(g, t.steel, 0.4, VCH, 0.4, x, 0, z); solid(x, z, 0.4, 0.4, VCH); }
  for (const z of [3.0, 6.0, 9.0]) bx(g, 0x5e646a, VW * 2 - 2, 0.3, 0.25, 0, VCH - 0.3, z);
  for (const z of [2.4, 4.8, 7.2]) bx(g, 0x63696f, VW * 2 - 2.2, 0.01, 0.05, 0, 0.001, z);
  for (const [lx, lz] of [[-3, 4.5], [3, 4.5], [-3, 8], [3, 8]]) { bx(g, t.lamp, 0.5, 0.05, 0.5, lx, VCH - 0.42, lz); bx(g, t.dark, 0.55, 0.22, 0.03, lx, VCH - 0.62, lz - 0.27); bx(g, t.dark, 0.55, 0.22, 0.03, lx, VCH - 0.62, lz + 0.27); }
  // the antechamber dressed like the hall upstairs: checkered marble, ashlar over the wainscot, a coffered ceiling;
  // the vault itself gets a polished steel floor
  { const HM = hall.mats(), pl = (m, w, h, x, yy, z, ry, rx, su, sv) => { const ge = new THREE.PlaneGeometry(w, h), a = ge.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * su, a.getY(i) * sv); const me = new THREE.Mesh(ge, m); me.position.set(x, yy, z); me.rotation.set(rx, ry, 0, 'YXZ'); me.receiveShadow = true; g.add(me); return me; };
    const AZ0 = VZ0, AZ1 = VDOOR - 0.57, AL = AZ1 - AZ0, AM = (AZ0 + AZ1) / 2;
    pl(HM.floor, VW * 2, AL, 0, 0.003, AM, 0, -Math.PI / 2, VW, AL / 2);
    pl(HM.coffer, VW * 2, AL, 0, VCH - 0.004, AM, 0, Math.PI / 2, VW * 2 / 1.6, AL / 1.6);
    for (const sgn of [-1, 1]) pl(HM.ashlar, AL, VCH - 1.15, sgn * (VW - 0.005), 1.15 + (VCH - 1.15) / 2, AM, -sgn * Math.PI / 2, 0, AL / 2.4, (VCH - 1.15) / 2.4);
    for (const sgn of [-1, 1]) pl(HM.ashlar, VW - 1.8, VCH - 1.15, sgn * (VW / 2 + 0.9), 1.15 + (VCH - 1.15) / 2, AZ0 + 0.005, 0, 0, (VW - 1.8) / 2.4, (VCH - 1.15) / 2.4);
    const vf = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, roughness: 0.22, metalness: 0.8 });
    pl(vf, VW * 2 - 2, VZ1 - VDOOR - 0.45, 0, 0.003, (VDOOR + 0.45 + VZ1) / 2, 0, -Math.PI / 2, 1, 1);
  }
  addBoxes(owner, boxes);
  R = { kind: 'heistvault', under: true, store: { name: 'Bank vault', alarmed: false, alarm: false, progress: 0, cooldown: 0 },
    group: g, owner, people: [], x: VAULT.x, y, z: VAULT.z, w: VW * 2, d: VZ1 - VZ0, cs: 1, sn: 0, exit: null, ceil: VCH - 0.2, half: [VW, (VZ1 - VZ0) / 2], story: true,
    lx: VAULT.x, ly: 3.0, lz: VAULT.z - 2, light: [0xfff1dc, 16],
    hinge, wheel, drill, bit, dled, carts, cams, gate, dl, doorOpen: 0,
    onLeave() { removeBoxes(owner); removeBoxes(owner + '-door'); R = null; } };
  return R;
}
export function enterVault(scene) { const r = buildVault(scene); interior.enterOwn(r); return r; }
export function leaveVault() { const r = R; if (!r) return; if (interior.room === r) interior.leave(); else { r.onLeave(); r.group.parent?.remove(r.group); R = null; } }
// each frame: t, o = { power, open (0..1), drill: null | { p, jam }, taken: Set of trolley indexes }
export function vaultState(t, dt, o) {
  if (!R) return;
  R.cams.forEach((c, i) => { const live = !o.power, h = camHeading(VAULT_CAMS[i], t, i + 5); c.sw.rotation.y = h; c.cone.rotation.y = h; c.cone.visible = live && o.cones; c.sw.userData.led.material = live ? tex().red : tex().dark; });
  const want = o.open ? 1 : 0;
  if (R.doorOpen !== want) {
    R.doorOpen = want ? Math.min(1, R.doorOpen + dt * 0.25) : 0;
    R.hinge.rotation.y = -Math.max(0, R.doorOpen - 0.12) / 0.88 * 1.75; R.wheel.rotation.z = Math.min(1, R.doorOpen / 0.12) * Math.PI * 2; // (the wheel spins the bolts back, then it swings)
    R.gate.position.x = Math.max(0, Math.min(1, (R.doorOpen - 0.15) / 0.3)) * 3.2; R.dl.material = R.doorOpen > 0.3 ? tex().green : tex().red;
    if (R.doorOpen >= 0.35 && want) { removeBoxes(R.owner + '-door'); const i = VBLOCK.findIndex((b) => b[1] === DOORZ0); if (i >= 0) VBLOCK.splice(i, 1); }
  }
  R.drill.visible = !!o.drill && R.doorOpen < 0.05;
  if (o.drill) { if (!o.drill.jam) R.bit.rotation.z += dt * 30; R.dled.material = o.drill.jam ? tex().red : tex().green; }
  R.carts.forEach((c, i) => { c.cash.visible = !o.taken.has(i); });
}
// open at once (a game that joins after the vault was opened)
export function vaultOpenNow() { if (!R) return; R.doorOpen = 1; R.hinge.rotation.y = -1.75; R.wheel.rotation.z = Math.PI * 2; R.gate.position.x = 3.2; R.dl.material = tex().green; removeBoxes(R.owner + '-door'); const i = VBLOCK.findIndex((b) => b[1] === DOORZ0); if (i >= 0) VBLOCK.splice(i, 1); }

// ---------- the entrance on 3rd St (Dain 2026-12-18: "fix the outside of the bank, make it better") ----------
// The landmark's facade ran straight across the doorway (a stone pier where the door is): the doorway is cut out of the
// model (landmarks.js setLandmarkCut) while this is built, and a vestibule lines the hole back to the hall's doors.
// In front of it: a granite portal (pilasters, the name on the lintel, a cornice, a bronze crest), a bronze grille over
// the door, wall lanterns, planters, a granite base along the front and two flags. Original design, nothing copied.
const FACADE_Z = 141.8; // the model's front face (3rd St side)
let FX = null; // the entrance's own textures (made once, kept)
function frontTex() {
  if (FX) return FX;
  const serif = (x, sz, w = 700) => { x.font = `${w} ${sz}px Georgia, "Times New Roman", serif`; };
  const name = canvasTex(1024, 144, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2d2a25'); g.addColorStop(1, '#1d1b17'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#a8873e'; x.lineWidth = 4; x.strokeRect(10, 10, w - 20, h - 20); x.lineWidth = 1.5; x.strokeRect(20, 20, w - 40, h - 40);
    x.textAlign = 'center'; x.textBaseline = 'middle'; serif(x, 74); x.fillStyle = '#5a4520'; x.fillText('DAVENPORT  BANK', w / 2 + 3, h / 2 + 3);
    const gg = x.createLinearGradient(0, 30, 0, 110); gg.addColorStop(0, '#f6df98'); gg.addColorStop(0.5, '#d4ab4c'); gg.addColorStop(1, '#a37a2c'); x.fillStyle = gg; x.fillText('DAVENPORT  BANK', w / 2, h / 2);
    x.fillStyle = '#c9a552'; for (const cx of [70, w - 70]) { x.beginPath(); x.moveTo(cx, h / 2 - 16); x.lineTo(cx + 12, h / 2); x.lineTo(cx, h / 2 + 16); x.lineTo(cx - 12, h / 2); x.fill(); }
  });
  const crest = canvasTex(256, 256, (x, w, h) => {
    const g = x.createRadialGradient(128, 110, 10, 128, 128, 128); g.addColorStop(0, '#d9b45a'); g.addColorStop(0.8, '#9c7530'); g.addColorStop(1, '#6b4f1f'); x.fillStyle = g; x.beginPath(); x.arc(128, 128, 126, 0, 7); x.fill();
    x.strokeStyle = '#4e3a17'; x.lineWidth = 6; for (const r of [116, 92]) { x.beginPath(); x.arc(128, 128, r, 0, 7); x.stroke(); }
    x.fillStyle = '#4e3a17'; for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; x.beginPath(); x.arc(128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104, 3, 0, 7); x.fill(); }
    x.textAlign = 'center'; x.textBaseline = 'middle'; serif(x, 88); x.fillStyle = '#3d2d10'; x.fillText('DB', 128, 122);
    serif(x, 22); x.fillText('1927', 128, 182);
  });
  const flag = canvasTex(256, 160, (x, w, h) => {
    x.fillStyle = '#16233f'; x.fillRect(0, 0, w, h); x.fillStyle = '#c9a552'; x.fillRect(0, 0, w, 10); x.fillRect(0, h - 10, w, 10);
    x.strokeStyle = '#d8b660'; x.lineWidth = 5; x.beginPath(); x.arc(w / 2, h / 2, 46, 0, 7); x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle'; serif(x, 50); x.fillStyle = '#e8c977'; x.fillText('DB', w / 2, h / 2 + 2);
  });
  const hours = canvasTex(256, 192, (x, w, h) => {
    x.fillStyle = '#b08a3e'; x.fillRect(0, 0, w, h); x.fillStyle = '#231f19'; x.fillRect(8, 8, w - 16, h - 16);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#e3c26a';
    serif(x, 30); x.fillText('BANKING HALL', w / 2, 52); serif(x, 22, 400); x.fillText('Monday - Friday', w / 2, 100); x.fillText('9 - 5', w / 2, 132);
    x.fillRect(60, 160, w - 120, 2);
  });
  const mosaic = canvasTex(256, 256, (x, w) => {
    x.fillStyle = '#e8e0cf'; x.fillRect(0, 0, w, w); x.strokeStyle = '#9a7a3c'; x.lineWidth = 10; x.beginPath(); x.arc(128, 128, 112, 0, 7); x.stroke();
    x.fillStyle = '#2b4a3a'; x.beginPath(); x.arc(128, 128, 96, 0, 7); x.fill();
    x.fillStyle = '#c9a552'; for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + Math.cos(a - 0.12) * 90, 128 + Math.sin(a - 0.12) * 90); x.lineTo(128 + Math.cos(a + 0.12) * 90, 128 + Math.sin(a + 0.12) * 90); x.fill(); }
    x.fillStyle = '#e8e0cf'; x.beginPath(); x.arc(128, 128, 30, 0, 7); x.fill();
  });
  const basic = (map, o = {}) => new THREE.MeshBasicMaterial({ map, ...o });
  FX = {
    name: basic(name), crest: new THREE.MeshStandardMaterial({ map: crest, metalness: 0.7, roughness: 0.35, transparent: true, alphaTest: 0.5 }),
    flag: new THREE.MeshStandardMaterial({ map: flag, roughness: 0.85, side: THREE.DoubleSide }), hours: basic(hours),
    mosaic: new THREE.MeshStandardMaterial({ map: mosaic, roughness: 0.3 }),
    granite: new THREE.MeshStandardMaterial({ color: 0x4a4540, roughness: 0.32, metalness: 0.05 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: 0.3 }),
    stone: new THREE.MeshStandardMaterial({ color: 0xd8d0bf, roughness: 0.6 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x2f5a2c, roughness: 0.9, flatShading: true }),
    pole: new THREE.MeshStandardMaterial({ color: 0xc9a552, metalness: 0.85, roughness: 0.3 }),
    pane: new THREE.MeshBasicMaterial({ color: 0xffe2a6 }),
  };
  for (const m of Object.values(FX)) if (m.map) m.map.userData.keep = true;
  return FX;
}
export const warmMats = () => [...Object.values(tex()), ...Object.values(frontTex())].filter((m) => m?.isMaterial); // (main.js prewarmShaders)
function buildPortal(g, y, gy, boxes) {
  const t = tex(), F = frontTex(), base = Math.min(gy, y), solid = (x, z, sx, sz, h, y0 = base) => boxes.push(makeBox(x, z, 1, 0, sx / 2, sz / 2, y0 - 0.5, h + 0.5));
  // the doorway out of the model: 4 m wide, up to the vestibule's ceiling, from just in front of the facade to the hall
  setLandmarkCut({ x0: 139.0, x1: 143.0, y0: base - 2, y1: y + 4.05, z0: FACADE_Z - 0.9, z1: HALL.z0 - 0.04 });
  // the vestibule: marble walls, a coffered ceiling with a lantern, a marble floor with a mosaic
  for (const sx of [138.9, 143.1]) { bx(g, t.marble, 0.2, 4.05, HALL.z0 - FACADE_Z + 0.9, sx, y, (HALL.z0 + FACADE_Z - 0.9) / 2); bx(g, t.walnut, 0.06, 1.0, HALL.z0 - FACADE_Z + 0.7, sx + (sx < 141 ? 0.12 : -0.12), y, (HALL.z0 + FACADE_Z - 0.9) / 2); solid(sx, (HALL.z0 + FACADE_Z - 0.9) / 2, 0.2, HALL.z0 - FACADE_Z + 0.9, 4.2, y); }
  bx(g, F.stone, 4.4, 0.25, HALL.z0 - FACADE_Z + 0.9, 141, y + 4.02, (HALL.z0 + FACADE_Z - 0.9) / 2);
  for (const zz of [141.6, 142.8]) bx(g, t.walnut, 4.0, 0.14, 0.12, 141, y + 3.88, zz);
  bx(g, t.bronze, 0.04, 0.5, 0.04, 141, y + 3.4, 142.9); const lan = bx(g, F.pane, 0.34, 0.42, 0.34, 141, y + 3.0, 142.9); void lan;
  bx(g, t.bronze, 0.42, 0.05, 0.42, 141, y + 3.42, 142.9); bx(g, t.bronze, 0.42, 0.05, 0.42, 141, y + 2.96, 142.9);
  bx(g, t.marble, 4.0, 0.03, HALL.z0 - FACADE_Z + 0.8, 141, y - 0.02, (HALL.z0 + FACADE_Z - 0.8) / 2);
  const mos = new THREE.Mesh(new THREE.CircleGeometry(1.1, 40), F.mosaic); mos.rotation.x = -Math.PI / 2; mos.position.set(141, y + 0.015, 142.6); g.add(mos);
  for (const sx of [139.15, 142.85]) bx(g, t.bronze, 0.05, 0.012, HALL.z0 - FACADE_Z + 0.7, sx, y + 0.01, (HALL.z0 + FACADE_Z - 0.9) / 2);
  // a granite step up to it and the threshold
  const sh = Math.max(0.06, y - gy);
  bx(g, F.granite, 7.2, sh + 0.25, 0.9, 141, gy - 0.25, FACADE_Z - 1.3); bx(g, t.bronze, 4.0, 0.02, 0.12, 141, y, FACADE_Z - 0.86);
  // the portal: pilasters on plinths, bronze capitals, the lintel with the name, a dentil cornice, the crest on top
  const PZ = FACADE_Z - 0.85; // its front face
  for (const px of [138.35, 143.65]) {
    bx(g, F.dark, 1.15, 0.55, 1.0, px, base - 0.05, FACADE_Z - 0.5); solid(px, FACADE_Z - 0.5, 1.15, 1.0, 5.0);
    bx(g, F.granite, 0.9, 4.25, 0.85, px, base + 0.5, FACADE_Z - 0.425);
    for (const dx of [-0.28, 0, 0.28]) bx(g, F.dark, 0.08, 3.6, 0.02, px + dx, base + 0.8, PZ - 0.005); // (fluting)
    bx(g, t.bronze, 1.0, 0.16, 0.95, px, base + 4.6, FACADE_Z - 0.475); bx(g, t.bronze, 0.95, 0.06, 0.9, px, base + 0.5, FACADE_Z - 0.45);
    // wall lantern on the pilaster's face
    bx(g, t.bronze, 0.08, 0.08, 0.42, px, base + 2.95, PZ - 0.21); bx(g, t.bronze, 0.38, 0.06, 0.38, px, base + 3.22, PZ - 0.55); bx(g, t.bronze, 0.38, 0.06, 0.38, px, base + 2.5, PZ - 0.55);
    bx(g, F.pane, 0.3, 0.66, 0.3, px, base + 2.56, PZ - 0.55); bx(g, t.bronze, 0.16, 0.14, 0.16, px, base + 3.28, PZ - 0.55);
    for (const [ox, oz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) bx(g, t.bronze, 0.035, 0.66, 0.035, px + ox, base + 2.56, PZ - 0.55 + oz);
  }
  const hp = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.46), F.hours); hp.position.set(143.65, base + 1.6, PZ - 0.012); hp.rotation.y = Math.PI; g.add(hp);
  bx(g, F.granite, 6.8, 1.05, 0.95, 141, base + 4.7, FACADE_Z - 0.475);
  const nm = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 0.82), F.name); nm.position.set(141, base + 5.22, FACADE_Z - 0.952); nm.rotation.y = Math.PI; g.add(nm);
  bx(g, F.stone, 7.2, 0.2, 1.15, 141, base + 5.75, FACADE_Z - 0.575); bx(g, F.stone, 7.5, 0.14, 1.3, 141, base + 5.95, FACADE_Z - 0.65);
  for (let i = 0; i < 18; i++) bx(g, F.stone, 0.16, 0.14, 0.12, 137.8 + i * 0.376, base + 5.61, FACADE_Z - 1.06);
  bx(g, F.stone, 2.2, 0.5, 0.5, 141, base + 6.09, FACADE_Z - 0.25);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.14, 40), t.bronze); disc.rotation.x = Math.PI / 2; disc.position.set(141, base + 7.05, FACADE_Z - 0.32); g.add(disc);
  const cr = new THREE.Mesh(new THREE.CircleGeometry(0.6, 40), F.crest); cr.position.set(141, base + 7.05, FACADE_Z - 0.395); cr.rotation.y = Math.PI; g.add(cr);
  // the bronze grille over the door: a frame, a glass fanlight, bars and a rosette
  const gz = FACADE_Z - 0.06, gy0 = y + 3.1, gh = base + 4.7 - gy0;
  bx(g, t.bronze, 4.4, 0.12, 0.12, 141, gy0, gz); bx(g, t.bronze, 4.4, 0.1, 0.12, 141, gy0 + gh - 0.1, gz);
  const fan = new THREE.Mesh(new THREE.PlaneGeometry(4.2, gh - 0.2), t.glass); fan.position.set(141, gy0 + gh / 2, gz + 0.03); g.add(fan);
  for (let i = 0; i <= 10; i++) bx(g, t.bronze, 0.04, gh, 0.05, 139.0 + i * 0.4, gy0, gz);
  bx(g, t.bronze, 4.2, 0.04, 0.05, 141, gy0 + gh * 0.5, gz);
  const ros = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 8, 24), t.bronze); ros.position.set(141, gy0 + gh * 0.5, gz - 0.03); g.add(ros);
  // a granite base along the front (the ground floor stands on it), stopping at the portal
  for (const [x0, x1] of [[125.9, 137.75], [144.25, 156.1]]) { bx(g, F.dark, x1 - x0, 0.75, 0.14, (x0 + x1) / 2, base - 0.1, FACADE_Z - 0.06); bx(g, F.granite, x1 - x0, 0.06, 0.2, (x0 + x1) / 2, base + 0.62, FACADE_Z - 0.09); }
  // planters either side, each with a clipped shrub
  for (const px of [135.6, 146.4]) {
    bx(g, F.granite, 1.5, 0.75, 0.8, px, base, FACADE_Z - 0.55); bx(g, F.dark, 1.6, 0.06, 0.9, px, base + 0.72, FACADE_Z - 0.55); solid(px, FACADE_Z - 0.55, 1.5, 0.8, 0.8);
    bx(g, 0x3b2a1e, 1.36, 0.04, 0.66, px, base + 0.7, FACADE_Z - 0.55);
    for (const dx of [-0.4, 0, 0.4]) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 0), F.leaf); s.scale.set(1, 0.85, 0.9); s.position.set(px + dx, base + 1.05 + (dx ? 0 : 0.12), FACADE_Z - 0.55); g.add(s); }
  }
  // two flags on poles out over the sidewalk, read from along 3rd St
  for (const fx of [131.4, 150.6]) {
    const pole = new THREE.Group(); pole.position.set(fx, base + 7.6, FACADE_Z - 0.05); pole.rotation.x = 0.55; g.add(pole); // (tilted out over the street)
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 3.4, 8), F.pole); p.rotation.x = Math.PI / 2; p.position.z = -1.7; pole.add(p);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), F.pole); ball.position.z = -3.42; pole.add(ball);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.15, 6, 1), F.flag); fl.rotation.set(-0.55, Math.PI / 2, 0); fl.position.set(0, -0.55, -2.45); // (hangs straight down, not along the pole) pole.add(fl);
    const P = fl.geometry.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin((P.getX(i) + 0.95) * 2.6) * 0.07 * (P.getX(i) + 0.95)); P.needsUpdate = true; fl.geometry.computeVertexNormals(); // (a ripple)
    bx(g, F.pole, 0.24, 0.24, 0.12, fx, base + 7.48, FACADE_Z - 0.06);
  }
}

// ---------- the front doors (3rd St): bronze-framed glass double doors that swing in as anyone walks up ----------
// Built whenever you're near the bank (heist.js update, every mode), not only during a job.
let FD = null;
const FRONT_Z = HALL.z0; // the hall's north wall (inside face): the doors hang in its 4 m opening, x 139-143
function buildFront(scene) {
  const t = tex(), y = hallY(), g = new THREE.Group(); scene.add(g);
  const leaf = (sgn) => { // sgn -1: the west leaf (hinged at x 139), +1: the east one (hinged at 143)
    const p = new THREE.Group(); p.position.set(141 + sgn * 2, y, FRONT_Z + 0.05); g.add(p);
    const o = -sgn; // (the leaf runs from the hinge towards the middle)
    bx(p, t.bronze, 0.09, 3.0, 0.07, o * 0.045, 0, 0); bx(p, t.bronze, 0.09, 3.0, 0.07, o * 1.935, 0, 0); // stiles
    bx(p, t.bronze, 1.98, 0.12, 0.07, o * 0.99, 0, 0); bx(p, t.bronze, 1.98, 0.09, 0.07, o * 0.99, 2.91, 0); bx(p, t.bronze, 1.98, 0.3, 0.075, o * 0.99, 0.12, 0); // rails, kick plate
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.5), t.glass); gl.position.set(o * 0.99, 1.67, 0); p.add(gl);
    for (const dz of [-0.07, 0.07]) bx(p, t.bronze, 0.04, 0.9, 0.04, o * 1.75, 0.6, dz); // pull handles, both sides
    return p;
  };
  const L = leaf(-1), Rl = leaf(1);
  // the frame round the opening, the transom over the doors and the name plaque outside
  bx(g, t.bronze, 0.16, 4.0, 0.2, 138.92, y, FRONT_Z); bx(g, t.bronze, 0.16, 4.0, 0.2, 143.08, y, FRONT_Z); bx(g, t.bronze, 4.32, 0.14, 0.2, 141, y + 3.0, FRONT_Z); bx(g, t.bronze, 4.32, 0.12, 0.2, 141, y + 3.9, FRONT_Z);
  const tr = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 0.76), t.glass); tr.position.set(141, y + 3.52, FRONT_Z); g.add(tr);
  for (const x of [140, 141, 142]) bx(g, t.bronze, 0.04, 0.76, 0.06, x, y + 3.14, FRONT_Z);
  const gy = W.groundHeight(141, FACADE_Z - 1.5), boxes = [];
  buildPortal(g, y, gy, boxes); addBoxes('bank-front', boxes);
  g.name = 'bank-front'; mergeStatic(g); // (one mesh per material: the door leaves and the flags hang in their own groups)
  for (const o of g.children) if (o.isGroup && o !== L && o !== Rl) mergeStatic(o); // (the flags on their poles)
  L.name = Rl.name = 'bank-doors'; mergeStatic(L, { moves: true }); mergeStatic(Rl, { moves: true }); // (each leaf swings whole: its frame, rails and handles one mesh)
  return { g, L, R: Rl, y, k: 0 };
}
function dropFront() { if (!FD) return; removeBoxes('bank-front'); setLandmarkCut(null); dropStatic(FD.g); FD.g.parent?.remove(FD.g); FD.g.traverse((m) => { if (m.geometry && !m.geometry.userData.keep) m.geometry.dispose(); }); FD = null; }
export function frontTick(scene, me, dt, others = []) {
  const mx = me.veh ? me.veh.x : me.x, mz = me.veh ? me.veh.z : me.z;
  if (!scene || Math.hypot(mx - 141, mz - FRONT_Z) > 150 || me.y < W.groundHeight(BANK.x, BANK.z) - 100) { dropFront(); if (!scene || Math.hypot(mx - 141, mz - FRONT_Z) > 170) { hall.drop(); dropPower(); } return; }
  if (!hall.built()) { hall.build(scene); if (!hall.built()) return; } // (the hall first: the doors hang at its floor)
  if (PB && Math.abs(PB.py - W.groundHeight(POWER_AT.x, POWER_AT.z)) > 0.3) dropPower();
  if (!PB) buildPower(scene);
  if (FD && Math.abs(FD.y - hallY()) > 0.3) dropFront(); // (the hall loaded after: its floor height)
  if (!FD) FD = buildFront(scene);
  const by = (p) => p && Math.abs(p.x - 141) < 3.4 && Math.abs(p.z - FRONT_Z) < 3.6 && Math.abs((p.y ?? FD.y) - FD.y) < 3;
  let want = !me.veh && by(me);
  if (!want) for (const o of others) if (by(o)) { want = true; break; }
  if (!want) for (const w of walkersNear()) if (by(w)) { want = true; break; }
  FD.k += ((want ? 1 : 0) - FD.k) * Math.min(1, dt * 4.5);
  FD.L.rotation.y = -FD.k * 1.45; FD.R.rotation.y = FD.k * 1.45; // (both swing in, into the hall)
}
let walkersNear = () => [];
export function setWalkers(fn) { walkersNear = fn; }
