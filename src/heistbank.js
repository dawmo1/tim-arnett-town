// The bank heist's place (src/heist.js runs the job): the Davenport Bank Building's banking hall on 3rd St at Main (the
// landmark's own walk-in hall, landmarks.js banktower_int: 27 x 26 m, the door in the middle of the north wall, the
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

export const BANK = { x: 141, z: 157, name: 'Davenport Bank' };
export const HALL = { x0: 127.5, x1: 154.5, z0: 144, z1: 170 };
export const DOOR = { x: 141, z: 143.2 };     // just outside the front door (3rd St)
export const INSIDE = { x: 141, z: 145.6 };   // just inside it
export const STAIRS = { x: 151.6, z: 168.9 }; // in front of the staff door (inside the hall)
export const POWER = { x: 156.95, z: 176.5 }; // the power box on the Main St wall (outside), and where you stand to cut it
export const POWER_AT = { x: 157.9, z: 176.5 };
export const CAR = { x: 161.5, z: 160 };      // the getaway car waits round here (Main St, beside the bank)
export const NEAR = 180;                      // the heist's props are built within this of the bank
const CH = 13.5;                              // the hall's ceiling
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
function tex() {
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
    pbox: new THREE.MeshBasicMaterial({ map: textTexture(['DANGER', 'HIGH VOLTAGE'], { w: 256, h: 160, bg: '#fdd835', fg: '#111111', size: 44, border: '#111111' }) }),
  };
  for (const m of Object.values(T)) if (m.map) m.map.userData.keep = true; // (shared: a room's drop() leaves them be)
  return T;
}
const geo = { box: new THREE.BoxGeometry(1, 1, 1) }; geo.box.userData.keep = true;
function bx(g, m, sx, sy, sz, x, y, z) { const b = new THREE.Mesh(geo.box, typeof m === 'number' ? mat(m) : m); b.scale.set(sx, sy, sz); b.position.set(x, y + sy / 2, z); b.receiveShadow = true; g.add(b); return b; }
// a security camera: a bracket, a body, a red light; turns about y (returns the swivel)
function camMesh(g, x, y, z, wallH) {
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
function coneMesh(g, x, y, z) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(CAM_RANGE, 20, Math.PI / 2 - CAM_HALF, CAM_HALF * 2), tex().cone);
  m.rotation.x = -Math.PI / 2; const piv = new THREE.Group(); piv.position.set(x, y + 0.03, z); piv.add(m); g.add(piv);
  m.rotation.z = 0; return piv;
}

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
  // the power box on the Main St wall outside
  const py = W.groundHeight(POWER_AT.x, POWER_AT.z);
  bx(g, 0x5f6a70, 0.35, 1.3, 1.0, POWER.x + 0.1, py + 0.5, POWER.z);
  const pdoor = bx(g, 0x6f7b82, 0.05, 1.2, 0.92, POWER.x + 0.3, py + 0.55, POWER.z);
  const ps = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.38), t.pbox); ps.position.set(POWER.x + 0.335, py + 1.35, POWER.z); ps.rotation.y = Math.PI / 2; g.add(ps);
  bx(g, 0x3a3f43, 0.12, 2.6, 0.12, POWER.x + 0.12, py + 1.8, POWER.z - 0.3); // conduit up the wall
  const plamp = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), t.green); plamp.position.set(POWER.x + 0.34, py + 1.62, POWER.z + 0.3); g.add(plamp);
  boxes.push(makeBox(POWER.x + 0.1, POWER.z, 1, 0, 0.2, 0.5, py - 1, 3));
  addBoxes('heist-hall', boxes);
  H = { g, door, padLed, cams, pdoor, plamp, y };
  return H;
}
export function dropHall() { if (!H) return; removeBoxes('heist-hall'); H.g.parent?.remove(H.g); H.g.traverse((m) => { if (m.geometry && !m.geometry.userData.keep) m.geometry.dispose(); }); H = null; }
// each frame: t (s since the job began), what's on (power cut, door open, cameras live)
export function hallState(t, o) {
  if (!H) return;
  H.cams.forEach((c, i) => {
    const live = !o.power, h = camHeading(HALL_CAMS[i], t, i);
    c.sw.rotation.y = h; c.cone.rotation.y = h; c.cone.visible = live && o.cones; c.sw.userData.led.material = live ? tex().red : tex().dark;
  });
  H.plamp.material = o.power ? tex().red : tex().green;
  H.pdoor.rotation.y = o.power ? -1.2 : 0;
  H.padLed.material = o.door ? tex().green : tex().red;
  H.doorK = (H.doorK || 0) + ((o.door ? 1 : 0) - (H.doorK || 0)) * Math.min(1, (o.dt || 0.016) * 3);
  H.door.rotation.y = -H.doorK * 1.6; // (swings open into the hall)
}

// ---------- the vault level ----------
export const DEPTH = 400;
export const VAULT = { x: 146, z: 160 };    // its middle in game x/z (under the hall: close enough that the crew there see each other)
const VW = 6.5, VZ0 = -11.5, VZ1 = 10;     // half-width, north and south walls (local)
const VDOOR = 1.0;                          // the vault wall (local z) with the round door in the middle
export const LANDING = { x: 0, z: -9.8 };   // where you come down the stairs (local)
export const UPSTAIRS = { x: 0, z: -10.9 }; // the stairs back up
export const DRILL = { x: 0, z: 0.35 };     // in front of the vault door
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
  bx(g, vc, 3.2, VCH - 3.2, 0.9, 0, 3.2, VDOOR); // over the opening
  wall(-VW + 0.6, (VDOOR + VZ1) / 2, 0.9, VZ1 - VDOOR, vc); wall(VW - 0.6, (VDOOR + VZ1) / 2, 0.9, VZ1 - VDOOR, vc);
  wall(0, VZ1 + 0.3, VW * 2, 0.6, vc);
  // deposit boxes lining the vault walls
  const dbm = t.boxes.clone(); dbm.map = t.boxes.map.clone(); dbm.map.userData = {}; dbm.map.needsUpdate = true; dbm.map.repeat.set(5, 2); // (its own copy: freed with the room, unlike the shared one)
  const dep = new THREE.Mesh(new THREE.PlaneGeometry(VZ1 - VDOOR - 1, 2.6), dbm);
  for (const sgn of [-1, 1]) { const m = dep.clone(); m.position.set(sgn * (VW - 1.06), 1.5, (VDOOR + VZ1) / 2 + 0.2); m.rotation.y = -sgn * Math.PI / 2; g.add(m); }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(VW * 2 - 2.4, 2.6), dbm); back.position.set(0, 1.5, VZ1 - 0.01); back.rotation.y = Math.PI; g.add(back);
  // the round door: the frame ring, the door (hinged on its east side), the drill rig on its face
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.16, 10, 32), t.steel); ring.position.set(0, 1.62, VDOOR - 0.46); g.add(ring);
  const hinge = new THREE.Group(); hinge.position.set(1.62, 0, VDOOR - 0.5); g.add(hinge);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.56, 1.56, 0.55, 32), [t.steel, t.plate, t.plate]); plate.rotation.x = Math.PI / 2; plate.position.set(-1.62, 1.62, 0); hinge.add(plate);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.6, 8), t.steel); bolt.position.set(-1.62 + Math.cos(a) * 1.4, 1.62 + Math.sin(a) * 1.4, 0); bolt.rotation.x = Math.PI / 2; hinge.add(bolt); }
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 20), t.steel); wheel.position.set(-1.62, 1.62, -0.33); hinge.add(wheel);
  const drill = new THREE.Group(); drill.position.set(0.55, 1.75, VDOOR - 0.85); drill.visible = false; g.add(drill);
  bx(drill, 0x1f5fbf, 0.5, 0.42, 0.6, 0, -0.21, 0); bx(drill, 0x333333, 0.1, 0.1, 0.5, 0, -0.05, 0.42); bx(drill, 0x333333, 0.08, 1.5, 0.08, 0.15, -1.65, -0.1);
  const bit = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 8), t.steel); bit.rotation.x = Math.PI / 2; bit.position.set(0, -0.05, 0.75); drill.add(bit);
  const dled = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), t.green); dled.position.set(0.18, 0.05, 0.1); drill.add(dled);
  const doorBox = [makeBox(VAULT.x, VAULT.z + VDOOR, 1, 0, 1.7, 0.45, y - 1, VCH + 1)];
  addBoxes(owner + '-door', doorBox);
  VBLOCK.push([-1.7, VDOOR - 0.45, 1.7, VDOOR + 0.45]);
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
  // the vault door's surround: a square steel frame round the ring with bolt heads, and a lamp over it
  bx(g, t.steel, 4.4, 0.4, 0.3, 0, 3.25, VDOOR - 0.62); bx(g, t.steel, 0.45, 3.25, 0.3, -2.0, 0, VDOOR - 0.62); bx(g, t.steel, 0.45, 3.25, 0.3, 2.0, 0, VDOOR - 0.62);
  for (let k = 0; k < 10; k++) { const yy = 0.3 + k * 0.32; for (const xx of [-2.0, 2.0]) bx(g, t.dark, 0.08, 0.08, 0.05, xx, yy, VDOOR - 0.79); }
  const dl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), t.red); dl.position.set(0, 3.5, VDOOR - 0.8); g.add(dl);
  // the day gate behind the round door: steel bars that slide aside once the door's open
  const gate = new THREE.Group(); gate.position.set(0, 0, VDOOR + 0.55); g.add(gate);
  bx(gate, t.dark, 3.3, 0.08, 0.08, 0, 0.05, 0); bx(gate, t.dark, 3.3, 0.08, 0.08, 0, 3.05, 0); bx(gate, t.dark, 3.3, 0.06, 0.06, 0, 1.55, 0);
  for (let k = 0; k < 13; k++) bx(gate, t.steel, 0.045, 3.0, 0.045, -1.6 + k * 0.267, 0.1, 0);
  // inside the vault: steel columns in the corners, beams, caged lights, tread-plate seams
  for (const [x, z] of [[-VW + 1.35, VDOOR + 0.85], [VW - 1.35, VDOOR + 0.85], [-VW + 1.35, VZ1 - 0.4], [VW - 1.35, VZ1 - 0.4]]) { bx(g, t.steel, 0.4, VCH, 0.4, x, 0, z); solid(x, z, 0.4, 0.4, VCH); }
  for (const z of [3.0, 6.0, 9.0]) bx(g, 0x5e646a, VW * 2 - 2, 0.3, 0.25, 0, VCH - 0.3, z);
  for (const z of [2.4, 4.8, 7.2]) bx(g, 0x63696f, VW * 2 - 2.2, 0.01, 0.05, 0, 0.001, z);
  for (const [lx, lz] of [[-3, 4.5], [3, 4.5], [-3, 8], [3, 8]]) { bx(g, t.lamp, 0.5, 0.05, 0.5, lx, VCH - 0.42, lz); bx(g, t.dark, 0.55, 0.22, 0.03, lx, VCH - 0.62, lz - 0.27); bx(g, t.dark, 0.55, 0.22, 0.03, lx, VCH - 0.62, lz + 0.27); }
  addBoxes(owner, boxes);
  R = { kind: 'heistvault', under: true, store: { name: 'Bank vault', alarmed: false, alarm: false, progress: 0, cooldown: 0 },
    group: g, owner, people: [], x: VAULT.x, y, z: VAULT.z, w: VW * 2, d: VZ1 - VZ0, cs: 1, sn: 0, exit: null, ceil: VCH - 0.2, half: [VW, (VZ1 - VZ0) / 2], story: true,
    lx: VAULT.x, ly: 3.0, lz: VAULT.z - 2, light: [0xfff1dc, 16],
    hinge, drill, bit, dled, carts, cams, gate, dl, doorOpen: 0,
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
    R.hinge.rotation.y = -R.doorOpen * 1.75;
    R.gate.position.x = Math.max(0, Math.min(1, (R.doorOpen - 0.15) / 0.3)) * 3.2; R.dl.material = R.doorOpen > 0.3 ? tex().green : tex().red;
    if (R.doorOpen >= 0.35 && want) { removeBoxes(R.owner + '-door'); const i = VBLOCK.findIndex((b) => b[1] === VDOOR - 0.45); if (i >= 0) VBLOCK.splice(i, 1); }
  }
  R.drill.visible = !!o.drill && R.doorOpen < 0.05;
  if (o.drill) { if (!o.drill.jam) R.bit.rotation.z += dt * 30; R.dled.material = o.drill.jam ? tex().red : tex().green; }
  R.carts.forEach((c, i) => { c.cash.visible = !o.taken.has(i); });
}
// open at once (a game that joins after the vault was opened)
export function vaultOpenNow() { if (!R) return; R.doorOpen = 1; R.hinge.rotation.y = -1.75; R.gate.position.x = 3.2; R.dl.material = tex().green; removeBoxes(R.owner + '-door'); const i = VBLOCK.findIndex((b) => b[1] === VDOOR - 0.45); if (i >= 0) VBLOCK.splice(i, 1); }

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
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.62), t.plaque); pl.position.set(141, y + 4.45, FRONT_Z - 0.62); pl.rotation.y = Math.PI; g.add(pl);
  const gy = W.groundHeight(141, FRONT_Z - 1.2);
  bx(g, 0x3a2a22, 3.6, 0.03, 1.4, 141, Math.max(gy, y) + 0.005, FRONT_Z - 1.0); // a doormat outside
  return { g, L, R: Rl, y, k: 0 };
}
function dropFront() { if (!FD) return; FD.g.parent?.remove(FD.g); FD.g.traverse((m) => { if (m.geometry && !m.geometry.userData.keep) m.geometry.dispose(); }); FD = null; }
export function frontTick(scene, me, dt, others = []) {
  const mx = me.veh ? me.veh.x : me.x, mz = me.veh ? me.veh.z : me.z;
  if (!scene || Math.hypot(mx - 141, mz - FRONT_Z) > 150 || me.y < W.groundHeight(BANK.x, BANK.z) - 100) { dropFront(); return; }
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
