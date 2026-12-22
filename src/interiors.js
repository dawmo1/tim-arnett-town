// Walk-in stores: corner stores and gas stations (rob the clerk), Arnett Arms (the gun counter) and Tim's Threads
// are real buildings on their own lot by the street (economy.js plans the lot, city/data.js clears it). Each is
// built while you're near and removed when you're far; you just walk in through the door.
// Bars (kind 'bar', on real OSM bar / pub spots) use the same lots; venues.js runs their drinks, games and regulars.
// The Arnett Belle casino floor is a room built out of sight under the riverboat when you press E at the gangway.
// Inside, the police can't see you (they wait outside and search), so hiding in a shop sheds stars.
import * as THREE from 'three';
import * as W from './world.js';
import { addBoxes, removeBoxes, makeBox } from './city/collide.js';
import { makeCharacter, randomLook, animateCharacter, placeCharacter, mat, disposeCharacter } from './character.js';
import { textTexture } from './util.js';
import { buildCarMesh, freeCarMesh, needType } from './carmodel.js';
import { stores, hallStore } from './economy.js';
import { buildShop } from './walkin.js';
import { furnish, BRANDS } from './furnstore.js';
import { mergeStatic, dropStatic } from './city/kit.js';
import { setAudioRoom } from './sound.js';

const DEPTH = 400; // the casino room sits this far under the street
const NEAR = 130, FAR = 170; // storefronts are built within NEAR m of you and removed past FAR
let scene = null, light = null;
// Story scenes outdoors at night (a truck's cab) borrow the one pooled light while no room is using it: setFill(x, y, z,
// intensity, colour) every frame it should follow something, setFill(null) to hand it back.
let fill = null;
export function setFill(x, y, z, i = 1, c = 0xfff0dc) { fill = x == null ? null : { x, y, z, i, c }; }
export let room = null; // the room you're in: {kind, store, group, x, y, z, w, d, cs, sn, clerk, people, exit, counter, under}
const built = new Set(); // storefronts standing right now
export function initInteriors(s) {
  scene = s;
  // one shop light, always in the scene and moved to the shop you're at (adding a light later recompiles every material)
  light = new THREE.PointLight(0xfff4e0, 0, 40, 1.6); scene.add(light);
}

const box = (g, c, sx, sy, sz, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m || mat(c)); b.position.set(x, y, z); b.castShadow = false; b.receiveShadow = true; g.add(b); return b; };
const sign = (g, text, w, h, x, y, z, ry, bg, fg) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTexture(text, { w: 512, h: Math.round((512 * h) / w), bg, fg, size: 56 }) })); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m; };
const SIZES = { casino: [40, 30], cologne: [14, 12], rob: [16, 12] }; // (cologne: Eau Bro, story mode's cologne shop at SouthPark Mall)
// shared materials (cached so building and removing shops doesn't leak them)
const basics = new Map(), basic = (c) => basics.get(c) || basics.set(c, new THREE.MeshBasicMaterial({ color: c })).get(c);
const GLASS = new THREE.MeshStandardMaterial({ color: 0x9fc6d8, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.6, depthWrite: false });
const COOLER = new THREE.MeshStandardMaterial({ color: 0x81d4fa, transparent: true, opacity: 0.4, emissive: 0x29b6f6, emissiveIntensity: 0.4 });
const MIRROR = new THREE.MeshStandardMaterial({ color: 0xcfe8ff, roughness: 0.02, metalness: 0.9 });
const ROB_TEX = textTexture('$', { w: 128, h: 128, bg: '#2fbf4a', fg: '#ffffff', size: 100, border: '#ffffff' });
// outside: facade, awning, sign colours
const LOOK = { rob: [0xd8cfc0, 0xc62828, '#c62828'], guns: [0x6d5f52, 0x212121, '#b71c1c'], clothes: [0xeae2ec, 0xad1457, '#ad1457'], bar: [0x5a3a2a, 0x1b3d1f, '#14110f'], furniture: [0xe9e3d8, 0xd9622b, '#d9622b'] };
// Bar and casino props shared by every build (userData.keep: drop() leaves them alone), made on first use.
let S = null;
const keep = (x) => { x.userData.keep = true; return x; };
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return keep(t); }
// (main.js prewarmShaders: the shops' and casino's materials, compiled behind the loading pictures)
export const warmMats = () => [GLASS, COOLER, MIRROR, basic(0xffffff), mat(0xffffff), ...Object.values(shared()).filter((m) => m?.isMaterial)];
export const warmInst = () => [shared().glow];
function shared() {
  if (S) return S;
  const carpet = canvasTex(128, 128, (x) => {
    x.fillStyle = '#5a0f22'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#c9a23a'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(64, 10); x.lineTo(118, 64); x.lineTo(64, 118); x.lineTo(10, 64); x.closePath(); x.stroke();
    x.fillStyle = '#1d2f5c'; x.beginPath(); x.arc(64, 64, 15, 0, 7); x.fill(); x.fillStyle = '#c9a23a';
    for (const [a, b] of [[0, 0], [128, 0], [0, 128], [128, 128]]) { x.beginPath(); x.arc(a, b, 11, 0, 7); x.fill(); }
  });
  carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping; carpet.repeat.set(10, 7.5);
  const sectors = (x, n, cols, r0, r1) => { for (let i = 0; i < n; i++) { x.fillStyle = cols(i); x.beginPath(); x.moveTo(64, 64); x.arc(64, 64, r1, (i / n) * 6.283, ((i + 1) / n) * 6.283); x.fill(); } if (r0) { x.fillStyle = '#c9a23a'; x.beginPath(); x.arc(64, 64, r0, 0, 7); x.fill(); } };
  const board = canvasTex(128, 128, (x) => {
    x.fillStyle = '#111'; x.fillRect(0, 0, 128, 128);
    sectors(x, 20, (i) => (i % 2 ? '#c62828' : '#2e7d32'), 0, 60); sectors(x, 20, (i) => (i % 2 ? '#111' : '#f3e5c0'), 0, 54);
    sectors(x, 20, (i) => (i % 2 ? '#c62828' : '#2e7d32'), 0, 36); sectors(x, 20, (i) => (i % 2 ? '#111' : '#f3e5c0'), 0, 31);
    x.fillStyle = '#2e7d32'; x.beginPath(); x.arc(64, 64, 7, 0, 7); x.fill(); x.fillStyle = '#c62828'; x.beginPath(); x.arc(64, 64, 3.5, 0, 7); x.fill();
  });
  const wheel = canvasTex(128, 128, (x) => { x.clearRect(0, 0, 128, 128); sectors(x, 37, (i) => (i === 0 ? '#1b8a3a' : i % 2 ? '#b71c1c' : '#111'), 0, 63); x.fillStyle = '#4e2c1a'; x.beginPath(); x.arc(64, 64, 40, 0, 7); x.fill(); sectors(x, 8, () => '#c9a23a', 10, 0); });
  const std = (o) => keep(new THREE.MeshStandardMaterial(o));
  S = {
    carpet: std({ map: carpet, roughness: 1 }), felt: std({ color: 0x1f6b35, roughness: 1 }), gold: std({ color: 0xd4af37, metalness: 0.8, roughness: 0.3, emissive: 0x3a2a00 }),
    wood: std({ color: 0x3e2418, roughness: 0.6 }), red: std({ color: 0x8e1b2b, roughness: 0.8 }), slot: std({ color: 0x2a1450, metalness: 0.4, roughness: 0.4 }), chrome: std({ color: 0xcfd8dc, metalness: 0.9, roughness: 0.2 }),
    board: keep(new THREE.MeshBasicMaterial({ map: board })), wheel: keep(new THREE.MeshBasicMaterial({ map: wheel, transparent: true })), glow: keep(new THREE.MeshBasicMaterial({ color: 0xffffff })),
    ring: keep(new THREE.TorusGeometry(1.1, 0.07, 6, 24)), bulb: keep(new THREE.SphereGeometry(0.11, 8, 6)), crystal: keep(new THREE.OctahedronGeometry(0.35)), ball: keep(new THREE.SphereGeometry(0.045, 8, 6)),
    cab: keep(new THREE.BoxGeometry(1, 1.9, 0.9)), screen: keep(new THREE.PlaneGeometry(0.7, 0.6)), topper: keep(new THREE.BoxGeometry(0.9, 0.25, 0.8)), seat: keep(new THREE.CylinderGeometry(0.22, 0.2, 0.08, 10)), pole: keep(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 6)),
    bottle: keep(new THREE.CylinderGeometry(0.05, 0.06, 0.3, 6)), half: keep(new THREE.CylinderGeometry(1.7, 1.7, 0.1, 20, 1, false, Math.PI / 2, Math.PI)), halfBase: keep(new THREE.CylinderGeometry(1.5, 1.5, 0.8, 20, 1, false, Math.PI / 2, Math.PI)),
    disc: keep(new THREE.CircleGeometry(1, 32)),
    scent: std({ color: 0xffffff, roughness: 0.15, metalness: 0.2, emissive: 0x111111 }), // (Eau Bro's bottles: tinted per instance)
  };
  return S;
}
// the casino's moving parts, each frame while you're inside one (venues.js): LED strips cycling colour, the poker
// tables' rings, the roulette wheel turning, and the progressive jackpot board (the same climbing number for everyone:
// it's worked out from the clock)
let jpT = 0;
export function animateCasino(R, dt) {
  const sh = S; if (!sh) return;
  const t = performance.now() / 1000;
  sh.led2?.color.setHSL((t * 0.04) % 1, 1, 0.55);
  sh.led?.color.setHSL((t * 0.04 + 0.5) % 1, 0.9, 0.5);
  if (R?.spin) R.spin.rotation.z += dt * 0.6;
  if (R?.fx) {
    if (R.fx.turn) R.fx.turn.rotation.y += dt * 0.35;
    for (const b of R.fx.beams) { const a = t * b.s + b.p; b.m.rotation.set(Math.sin(a) * 0.55, 0, Math.cos(a * 0.8) * 0.55); }
    if (sh.beamMats) sh.beamMats.forEach((m, i) => { m.opacity = 0.08 + 0.07 * (0.5 + 0.5 * Math.sin(t * 1.3 + i)); });
  }
  jpT -= dt;
  if (sh.jpCv && jpT <= 0) {
    jpT = 0.25;
    const x = sh.jpCv.getContext('2d'), n = 250000 + Math.floor((Date.now() / 1000) % 86400 * 11.7);
    x.fillStyle = '#0a0014'; x.fillRect(0, 0, 512, 128);
    x.strokeStyle = (Math.floor(t * 2) % 2) ? '#ffd54f' : '#ff4081'; x.lineWidth = 6; x.strokeRect(5, 5, 502, 118);
    x.textAlign = 'center'; x.fillStyle = '#ff4081'; x.font = '700 30px "Barlow Condensed", "Arial Narrow", sans-serif'; x.fillText('PROGRESSIVE JACKPOT', 256, 40);
    x.fillStyle = '#ffd54f'; x.font = '400 62px "Pricedown Bl", Pricedown, Impact, sans-serif'; x.fillText('$' + n.toLocaleString('en-US'), 256, 106);
    sh.jpTex.needsUpdate = true;
  }
}
// many copies of one shape in one draw call: at = [[lx, ly, lz, rotY, colour?], ...]
function inst(g, geo, m, at) {
  const im = new THREE.InstancedMesh(geo, m, at.length), o = new THREE.Object3D(), c = new THREE.Color();
  at.forEach(([x, y, z, ry = 0, col], i) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); if (col !== undefined) im.setColorAt(i, c.setHex(col)); });
  im.receiveShadow = true; g.add(im); return im;
}
// a glowing neon sign (cached per text, shared by every bar)
const neonTex = new Map();
function neon(g, text, col, w, x, y, z, ry) {
  let m = neonTex.get(text + col);
  if (!m) {
    const t = canvasTex(512, 160, (c) => { c.font = 'italic 700 92px "Brush Script MT", "Segoe Script", cursive'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = col; c.shadowBlur = 22; c.fillStyle = col; c.fillText(text, 256, 82, 490); c.shadowBlur = 6; c.fillStyle = '#fff8'; c.fillText(text, 256, 82, 490); });
    neonTex.set(text + col, (m = keep(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }))));
  }
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.31), m); p.position.set(x, y, z); p.rotation.y = ry; g.add(p); return p;
}
const NEONS = [['Cold Beer', '#ff4f9a'], ['Hawks', '#ffd23f'], ['Busch-ish Light', '#3fc8ff'], ['Pabst Blue Ripoff', '#4f8bff'], ['Miller Time-ish', '#ffcf3f'], ['Live Bait', '#7dff6a'], ['Cocktails', '#ff6ae0'], ['Karaoke Tues', '#b388ff']];

// Build a store's room at (x, y, z) turned by rot (local -z is the door side). under: the casino's hidden room.
// bare: furniture and people only (a landmark hall: the shell is modelled in the landmark's GLB).
function buildRoom(store, x, y, z, rot, under, bare) {
  const kind = store.kind, [w, d] = store.w ? [store.w, store.d] : store.size || SIZES[kind]; // (size: a business room, biz.js)
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot; scene.add(g);
  const cs = Math.cos(rot), sn = Math.sin(rot), wx = (lx, lz) => x + lx * cs + lz * sn, wz = (lx, lz) => z - lx * sn + lz * cs;
  const boxes = [];
  // a collision box given in room coordinates
  const cb = (lx, lz, ux, uz, hu, hv, h) => boxes.push(makeBox(wx(lx, lz), wz(lx, lz), ux * cs + uz * sn, -ux * sn + uz * cs, hu, hv, y - 1, h));
  const wall = (cx, cz, ux, uz, len) => cb(cx, cz, ux, uz, 0.4, len / 2, 6);
  // shell: floor, ceiling, four walls (the door is on the -z wall)
  // inside: a room inside a real building (a 1:1 town's region model, economy.js insideStore): no facade of its own, just the
  // walls' inner faces, a ceiling under the shop front's transom and a glazed doorway in the shop window cut out of the model
  const ins = store.inside, CH = ins ? 3.9 : 4.2;
  if (!bare) {
  const floorCol = kind === 'bar' ? 0x3b2619 : kind === 'guns' ? 0x5d5348 : 0x9c958a;
  box(g, floorCol, w, 0.2, d, 0, -0.1 + (ins ? 0.02 : 0), 0, kind === 'casino' ? shared().carpet : null); box(g, kind === 'casino' ? 0x2a0f18 : kind === 'bar' ? 0x22170f : 0xb9b8b2, w, 0.2, d, 0, CH, 0);
  const wallCol = kind === 'casino' ? 0x3b1222 : kind === 'bar' ? 0x5a3626 : kind === 'guns' ? 0x7a6f63 : kind === 'clothes' ? 0xc9b8cc : kind === 'cologne' ? 0x2b2630 : kind === 'furniture' ? 0xefece6 : 0xc7c1b4;
  box(g, wallCol, w, CH, 0.3, 0, CH / 2, d / 2); box(g, wallCol, 0.3, CH, d, w / 2, CH / 2, 0); box(g, wallCol, 0.3, CH, d, -w / 2, CH / 2, 0);
  if (!ins) { wall(0, d / 2 + 0.4, 0, -1, w); wall(w / 2 + 0.4, 0, -1, 0, d); wall(-w / 2 - 0.4, 0, 1, 0, d); }
  else { // thinner, round the corners, 0.2 m past the building's walls (a party wall's neighbour may be a walk-in shop too)
    cb(0, d / 2 + 0.2, 0, 1, 0.2, w / 2 + 0.4, 6); cb(w / 2 + 0.2, -0.225, 1, 0, 0.2, d / 2 + 0.425, 6); cb(-w / 2 - 0.2, -0.225, 1, 0, 0.2, d / 2 + 0.425, 6);
  }
  if (ins) {
    // the front: wall either side of the old shop window, which becomes a doorway between two glass side lights
    const dx = ins.door, bay = ins.bay, a = dx - bay, b = dx + bay, frame = 0x2b2622, fz = -d / 2 - 0.1;
    for (const [u0, u1] of [[-w / 2, a], [b, w / 2]]) if (u1 - u0 > 0.05) { box(g, wallCol, u1 - u0, CH, 0.3, (u0 + u1) / 2, CH / 2, -d / 2 + 0.15); cb((u0 + u1) / 2, -d / 2 - 0.15, 0, 1, 0.3, (u1 - u0) / 2, 6); }
    box(g, wallCol, b - a, CH - 2.9, 0.3, dx, (CH + 2.9) / 2, -d / 2 + 0.15); // over the doorway and lights (the model's transom shows outside)
    for (const side of [-1, 1]) {
      const l0 = dx + side * 0.62, l1 = dx + side * bay, lc = (l0 + l1) / 2, lw = Math.abs(l1 - l0);
      if (lw > 0.1) { box(g, frame, lw, 0.5, 0.12, lc, 0.25, fz); box(g, 0, lw, 2.4, 0.05, lc, 1.7, fz, GLASS); cb(lc, fz, 0, 1, 0.12, lw / 2, 6); }
      box(g, frame, 0.1, 2.9, 0.16, l0, 1.45, fz); box(g, frame, 0.1, 2.9, 0.16, l1 - side * 0.05, 1.45, fz); // door posts, end posts
    }
    box(g, frame, 2 * bay, 0.12, 0.16, dx, 2.36, fz); box(g, 0, 1.14, 0.5, 0.05, dx, 2.66, fz, GLASS); // header, the glass over the door
    const lintel = makeBox(wx(dx, fz), wz(dx, fz), sn, cs, 0.15, 0.7, y + 2.3, 3); lintel.high = true; boxes.push(lintel); // (stops the camera, not your head)
    box(g, frame, 0.06, 2.3, 1.0, dx - 0.55, 1.15, fz + 0.62); box(g, 0, 0.02, 1.5, 0.7, dx - 0.51, 1.3, fz + 0.62, GLASS); // the door, standing open inside
    box(g, 0x6b6b6b, 1.3, 0.03, 0.9, dx, 0.03, -d / 2 + 0.55); // door mat
  } else if (under) {
    box(g, wallCol, w, 4.2, 0.3, 0, 2.1, -d / 2); wall(0, -d / 2 - 0.4, 0, 1, w);
    box(g, 0x37474f, 2, 2.4, 0.1, 0, 1.2, -d / 2 + 0.2); // the door you came in by
    sign(g, 'EXIT', 1, 0.3, 0, 2.7, -d / 2 + 0.2, 0, '#2e7d32', '#ffffff');
  } else {
    // shop front: glass either side of an open doorway, a header with the sign, outer walls, roof and a foundation
    const [ext, awn, signBg] = (kind === 'furniture' && BRANDS[store.name]) || LOOK[kind], L = w / 2 - 1.1;
    for (const side of [-1, 1]) {
      const cx = side * (1.1 + L / 2);
      box(g, wallCol, L, 0.6, 0.3, cx, 0.3, -d / 2); box(g, 0, L, 2, 0.08, cx, 1.6, -d / 2, GLASS); box(g, wallCol, L, 1.6, 0.3, cx, 3.4, -d / 2);
      box(g, 0x37474f, 0.14, 2.6, 0.34, side * 1.1, 1.3, -d / 2); // door frame
      cb(cx, -d / 2 - 0.15, 0, 1, 0.3, L / 2, 6); // thinner than the others so the glass isn't fenced off outside
      box(g, ext, 0.6, 4.8, 0.4, side * (w / 2 + 0.3), 2.4, -d / 2 - 0.05); // corner pillar
    }
    box(g, wallCol, 2.2, 1.6, 0.3, 0, 3.4, -d / 2);
    // outer walls sit just inside the collision boxes (which run 0.8 m out from the inner walls)
    box(g, ext, w + 1.3, 2, 0.1, 0, 3.6, -d / 2 - 0.2); box(g, ext, w + 1.3, 4.8, 0.1, 0, 2.4, d / 2 + 0.6);
    box(g, ext, 0.1, 4.8, d + 1.2, w / 2 + 0.6, 2.4, 0.3); box(g, ext, 0.1, 4.8, d + 1.2, -w / 2 - 0.6, 2.4, 0.3);
    box(g, 0x4a4a4a, w + 1.6, 0.25, d + 1.6, 0, 4.85, 0.2); box(g, 0x8d8a84, w + 1.3, 3, d + 1.3, 0, -1.6, 0.2);
    box(g, awn, 3.2, 0.12, 1.3, 0, 2.75, -d / 2 - 0.85); // awning over the door
    sign(g, store.name.toUpperCase(), Math.min(w - 2, 9), 1.1, 0, 3.65, -d / 2 - 0.3, Math.PI, signBg, '#ffffff');
    if (kind === 'rob') { const t = new THREE.Sprite(new THREE.SpriteMaterial({ map: ROB_TEX, transparent: true, opacity: 0.9 })); t.scale.set(1.1, 1.1, 1); t.position.set(0, 5.8, -d / 2); g.add(t); store.tag = t; } // faded while the till is empty (economy.js)
  }
  }
  // ceiling lights (bars hang dim pendants, the casino chandeliers)
  if (bare && kind === 'casino') box(g, 0, w, 0.02, d, 0, 0.012, 0, shared().carpet); // (the hall's own floor is bare stone under the tables)
  if (kind !== 'bar' && kind !== 'casino' && kind !== 'biz') for (let i = -1; i <= 1; i++) box(g, 0, w * 0.25, 0.08, 0.5, i * w * 0.3, CH - 0.15, 0, basic(0xfffbe8)); // (a business lights itself: biz.js)
  // spots: where E does something (venues.js); seats: where the bar's regulars sit or stand (venues.js spawns them)
  // (lh: which way you face there, in room terms: venues.js turns you to the table or the machine)
  const spots = [], seats = [], spot = (lx, lz, r, act, lh) => spots.push({ x: wx(lx, lz), z: wz(lx, lz), r, act, h: lh === undefined ? undefined : rot + lh }), seat = (lx, lz, h, pose) => seats.push({ x: wx(lx, lz), z: wz(lx, lz), h: rot + h, pose });
  let spin = null, fx = null; // fx: the casino's moving show (prize car, light beams), animateCasino
  const people = [], person = (look, px, pz, h, pose) => { const ch = makeCharacter(look); g.add(ch.g); placeCharacter(ch, px, 0, pz, h); const p = { ch, x: wx(px, pz), z: wz(px, pz), lx: px, lz: pz, h, pose, y }; people.push(p); return p; };
  let clerk = null, counter = null;
  if (kind === 'rob' || kind === 'guns' || kind === 'clothes' || kind === 'furniture' || kind === 'cologne') {
    // counter across the back with the clerk behind it
    box(g, kind === 'guns' ? 0x4e342e : kind === 'cologne' ? 0x111015 : 0x8d6e63, w * 0.45, 1.05, 0.8, w * 0.18, 0.52, d / 2 - 2.6);
    box(g, 0x212121, 0.5, 0.35, 0.4, w * 0.22, 1.22, d / 2 - 2.6); // register
    cb(w * 0.18, d / 2 - 2.6, 0, 1, 0.45, w * 0.23, 2.1);
    clerk = person([0xe0ac69, kind === 'guns' ? 0x4e342e : kind === 'cologne' ? 0x111111 : kind === 'clothes' ? 0xad1457 : kind === 'furniture' ? 0x2b4a6b : 0xc62828, 0x263238, 0x3b2314, 8 | 64], w * 0.18, d / 2 - 1.7, Math.PI, 'stand');
    counter = { x: wx(w * 0.18, d / 2 - 3.4), z: wz(w * 0.18, d / 2 - 3.4), seg: [w * 0.18 - w * 0.225 + 0.3, w * 0.18 + w * 0.225 - 0.3, d / 2 - 3.45] }; // seg: [x0, x1, z] the line you stand on along its front
  }
  if (kind === 'rob' && !(store.sub === 'jewel' || store.sub === 'pawn')) { // (a jewellery store or pawn shop: robbery.js fits its own cases)
    // shelves of snacks, a drinks cooler down the side
    for (let r = 0; r < 3; r++) {
      const sx = -w / 2 + 3 + r * 2.6;
      box(g, 0xcfd8dc, 0.8, 1.7, d * 0.5, sx, 0.85, -0.5);
      for (let k = 0; k < 6; k++) box(g, [0xe53935, 0xffb300, 0x43a047, 0x1e88e5, 0x8e24aa, 0xff7043][(k + r) % 6], 0.82, 0.22, d * 0.5 / 6 - 0.1, sx, 0.4 + (k % 3) * 0.5, -0.5 - d * 0.25 + (k + 0.5) * (d * 0.5 / 6));
      cb(sx, -0.5, 1, 0, 0.45, d * 0.25, 3);
    }
    box(g, 0xb0bec5, 0.8, 2.2, d * 0.7, w / 2 - 0.6, 1.1, -0.5); box(g, 0x81d4fa, 0.05, 1.8, d * 0.68, w / 2 - 1.01, 1.2, -0.5, COOLER);
    sign(g, store.name.toUpperCase(), 6, 0.8, w * 0.18, 3.3, d / 2 - 0.2, Math.PI, '#c62828', '#ffffff');
    for (let i = 0; i < 1 + Math.floor(Math.random() * 2); i++) person(randomLook(), -w / 2 + 4.3 + i * 2.6, -1 + Math.random() * 2, Math.random() * 6, 'browse');
  } else if (kind === 'guns') {
    // the gun wall
    for (let i = 0; i < 9; i++) { box(g, 0x212121, 1.1, 0.14, 0.12, -w / 2 + 2 + i * 1.5, 2 + (i % 3) * 0.5, d / 2 - 0.3); box(g, 0x3e2723, 0.18, 0.2, 0.12, -w / 2 + 1.6 + i * 1.5, 1.92 + (i % 3) * 0.5, d / 2 - 0.3); }
    box(g, 0x6d4c41, w * 0.3, 1, 0.8, -w * 0.25, 0.5, -1); cb(-w * 0.25, -1, 0, 1, 0.45, w * 0.15, 2);
    for (let i = 0; i < 4; i++) box(g, 0x8bc34a, 0.3, 0.3, 0.5, -w * 0.25 - 1.5 + i, 1.15, -1); // ammo boxes
    sign(g, 'ARNETT ARMS', 6, 0.9, 0, 3.4, d / 2 - 0.2, Math.PI, '#b71c1c', '#ffffff');
  } else if (kind === 'clothes') {
    const RX = [-6.6, -3.6, 3.6, 6.6]; // racks either side of an aisle from the door to the counter
    for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) box(g, [0xe53935, 0x1e88e5, 0xfdd835, 0x43a047, 0x212121, 0xffffff, 0x8e24aa][(r + k) % 7], 0.3, 0.9, 0.5, RX[r], 1.3, -d / 2 + 3 + k * 0.6);
    for (let r = 0; r < 4; r++) { box(g, 0x9e9e9e, 0.05, 0.05, 4, RX[r], 1.85, -d / 2 + 4.5); cb(RX[r], -d / 2 + 4.5, 1, 0, 0.3, 2, 2); }
    box(g, 0xb0bec5, 1.4, 2.4, 0.05, w / 2 - 0.3, 1.3, 1, MIRROR); // mirror
    sign(g, store.name.toUpperCase(), 7, 0.9, 0, 3.4, d / 2 - 0.2, Math.PI, '#ad1457', '#ffffff');
    person(randomLook(), -w / 2 + 4.5, -d / 2 + 5, 1, 'browse');
  } else if (kind === 'cologne') { // Eau Bro: lit wall shelves of cologne all round, glass display tables down the middle, gold trim
    const sh = shared(), bottles = [], caps = [], COLS = [0xd4a017, 0x1565c0, 0x2e7d32, 0xb71c1c, 0x6a1b9a, 0x37474f, 0xf5f5f5, 0xff8f00, 0x00838f, 0x111111];
    const shelf = (x0, z0, ux, uz, len, nx, nz) => { // a lit wall unit: back panel against the wall, four shelves of bottles out from it (n: into the room)
      const n = Math.floor(len / 0.32), ry = Math.atan2(ux, uz);
      x0 += nx * 0.12; z0 += nz * 0.12;
      for (let k = 0; k < 4; k++) {
        const y = 0.55 + k * 0.5;
        box(g, 0xd9c48a, Math.abs(uz) > 0.5 ? 0.42 : len, 0.03, Math.abs(uz) > 0.5 ? len : 0.42, x0 + ux * len / 2, y, z0 + uz * len / 2); // (gold edge)
        for (let i = 0; i < n; i++) { const t = (i + 0.5) * len / n, c = COLS[(i * 7 + k * 3) % COLS.length]; bottles.push([x0 + ux * t, y + 0.17, z0 + uz * t, ry, c]); caps.push([x0 + ux * t, y + 0.36, z0 + uz * t, ry, 0xd4af37]); }
      }
      box(g, 0x17151a, Math.abs(uz) > 0.5 ? 0.12 : len, 2.6, Math.abs(uz) > 0.5 ? len : 0.12, x0 + ux * len / 2 - nx * 0.27, 1.5, z0 + uz * len / 2 - nz * 0.27); // back panel
    };
    shelf(-w / 2 + 0.45, -d / 2 + 1.2, 0, 1, d - 4.4, 1, 0); shelf(w / 2 - 0.45, -d / 2 + 1.2, 0, 1, d - 4.4, -1, 0); shelf(-w / 2 + 1.2, d / 2 - 0.45, 1, 0, w * 0.36, 0, -1);
    cb(-w / 2 + 0.45, 0, 1, 0, 0.35, d / 2, 3); cb(w / 2 - 0.45, 0, 1, 0, 0.35, d / 2, 3);
    for (const [tx, tz] of [[-2.2, -1.8], [2.2, -1.8], [-2.2, 1.0], [2.2, 1.0]]) { // display tables: a black plinth, a glass box, testers on top
      box(g, 0x111015, 1.6, 0.85, 1.0, tx, 0.43, tz); box(g, 0, 1.5, 0.4, 0.9, tx, 1.05, tz, GLASS); cb(tx, tz, 1, 0, 0.55, 0.85, 1.4);
      for (let i = 0; i < 5; i++) { bottles.push([tx - 0.6 + i * 0.3, 1.0, tz, 0, COLS[(i + Math.round(tx)) & 7]]); bottles.push([tx - 0.6 + i * 0.3, 1.43, tz + 0.2, 0, COLS[(i + 3) % COLS.length]]); }
    }
    inst(g, sh.bottle, sh.scent, bottles); inst(g, sh.ball, sh.gold, caps);
    for (const z of [-d / 2 + 2, 0, d / 2 - 3]) for (const x of [-w / 2 + 0.8, w / 2 - 0.8]) box(g, 0, 0.06, 2.4, 0.04, x, 1.5, z, basic(0xfff1c9)); // shelf strip lights
    box(g, 0, w - 1, 0.04, 0.2, 0, CH - 0.3, -d / 2 + 0.6, sh.gold); box(g, 0, w - 1, 0.04, 0.2, 0, CH - 0.3, d / 2 - 0.6, sh.gold);
    box(g, 0x0d0c10, 3.4, 0.02, d - 2, 0, 0.012, 0); // a black runner up the middle
    sign(g, 'EAU BRO', 5, 0.9, w * 0.18, 3.25, d / 2 - 0.2, Math.PI, '#111015', '#d4af37');
  } else if (kind === 'furniture') { // a showroom of room sets (furnstore.js)
    furnish(g, w, d, store, (lx, lz, hx, hz, h) => cb(lx, lz, 0, 1, hz, hx, h));
    person(randomLook(), -w / 2 + 6.5, -d / 2 + 4.2, 2.2, 'browse'); person(randomLook(), w / 2 - 6.2, -d / 2 + 5.0, -0.6, 'browse');
  } else if (kind === 'bar' && ins) {
    const f = fitBar(g, store, w, d, ins, CH, cb, spot, seat, person);
    clerk = f.clerk; counter = { x: wx(f.cx, f.cz), z: wz(f.cx, f.cz) };
  } else if (kind === 'bar') {
    const sh = shared(), W2 = w / 2, D2 = d / 2, bx = W2 - 2.6;
    // the bar: a long counter down the right side, bottles on the back bar, the bartender between them
    box(g, 0, 0.8, 1.05, 8, bx, 0.52, 1, sh.wood); box(g, 0x1c110b, 1.1, 0.08, 8.2, bx, 1.08, 1); box(g, 0, 0.06, 0.06, 8, bx - 0.5, 0.25, 1, sh.gold); // counter, top, brass foot rail
    for (let i = 0; i < 3; i++) box(g, 0, 0.08, 0.45, 0.08, bx + 0.1, 1.33, -1 + i * 0.25, sh.chrome); // beer taps
    cb(bx, 1, 1, 0, 0.55, 4.1, 2.1);
    box(g, 0x2a1a12, 0.5, 2.6, 8, W2 - 0.3, 1.3, 1); cb(W2 - 0.3, 1, 1, 0, 0.3, 4, 3);
    const bottles = [];
    for (let k = 0; k < 3; k++) { box(g, 0x5d4037, 0.55, 0.05, 7.98, W2 - 0.35, 1.15 + k * 0.55, 1); for (let i = 0; i < 16; i++) bottles.push([W2 - 0.4, 1.33 + k * 0.55, -2.7 + i * 0.49, 0, [0x2e7d32, 0x8d5524, 0xd7ccc8, 0x1565c0, 0xb71c1c, 0xffb300][(i * 7 + k) % 6]]); }
    inst(g, sh.bottle, sh.glow, bottles);
    sign(g, store.name.toUpperCase(), 5, 0.75, W2 - 0.17, 3.3, 1, -Math.PI / 2, '#14110f', '#ffb74d');
    clerk = person([0xc68642, 0x212121, 0x263238, 0x1b1b1b, 8 | 64], W2 - 1.4, 1, -Math.PI / 2, 'stand');
    counter = { x: wx(bx - 1, 1), z: wz(bx - 1, 1) };
    spot(bx - 1, 1, 1.7, 'drinks');
    // stools, with regulars standing at them
    const stoolZ = [-2.4, -1.2, 3.2, 4.4];
    inst(g, sh.seat, sh.red, stoolZ.map((z) => [bx - 0.85, 0.76, z])); inst(g, sh.pole, sh.chrome, stoolZ.map((z) => [bx - 0.85, 0.36, z]));
    for (const z of stoolZ) seat(bx - 1.2, z, Math.PI / 2, 'coffee');
    // two booths along the left wall
    for (const zc of [-2.2, 2.6]) {
      box(g, 0x4a2a1c, 1.0, 0.06, 0.9, -W2 + 1.3, 0.75, zc); box(g, 0x222222, 0.12, 0.72, 0.12, -W2 + 1.3, 0.37, zc);
      for (const sd of [-1, 1]) { box(g, 0, 1.8, 0.45, 0.6, -W2 + 1.0, 0.22, zc + sd * 1.0, sh.red); box(g, 0, 1.8, 1.2, 0.15, -W2 + 1.0, 0.75, zc + sd * 1.35, sh.red); }
      cb(-W2 + 1.1, zc, 1, 0, 1.0, 1.45, 1.4);
      seat(-W2 + 1.2, zc - 1.0, 0, 'sit'); seat(-W2 + 1.2, zc + 1.0, Math.PI, 'sit');
      box(g, 0, 0.3, 0.25, 0.3, -W2 + 1.3, 3.75, zc, basic(0xffb060)); // pendant
    }
    // pool table under its lamp
    const px = -1.8, pz = 1.2;
    box(g, 0, 1.45, 0.16, 2.6, px, 0.76, pz, sh.wood); box(g, 0, 1.2, 0.04, 2.3, px, 0.85, pz, sh.felt);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(g, 0, 0.14, 0.7, 0.14, px + a * 0.6, 0.35, pz + b * 1.15, sh.wood);
    inst(g, sh.ball, sh.glow, [0xffffff, 0xffd600, 0x1565c0, 0xc62828, 0x6a1b9a, 0xff6d00, 0x2e7d32, 0x111111].map((c, i) => [px - 0.3 + (i % 3) * 0.2, 0.92, pz - 0.6 + Math.floor(i / 3) * 0.45 + (i ? 0.5 : -0.3), 0, c]));
    box(g, 0x2e5d32, 1.1, 0.15, 0.4, px, 3.2, pz); box(g, 0, 1.0, 0.03, 0.34, px, 3.12, pz, basic(0xffcf80));
    cb(px, pz, 1, 0, 0.75, 1.3, 1);
    spot(px, pz, 2.2, 'pool');
    seat(px + 1.7, pz + 1.9, -2.4, 'chat'); seat(px - 1.6, pz - 2.1, 0.6, 'chat');
    // dartboard on the back wall with the throw line on the floor
    const dart = new THREE.Mesh(sh.disc, sh.board); dart.scale.setScalar(0.24); dart.position.set(-4.2, 1.73, D2 - 0.12); dart.rotation.y = Math.PI; g.add(dart);
    box(g, 0x1c110b, 0.75, 0.75, 0.06, -4.2, 1.73, D2 - 0.07); box(g, 0, 0.8, 0.01, 0.05, -4.2, 0.01, D2 - 2.37, basic(0xeeeeee));
    spot(-4.2, D2 - 2.6, 1.5, 'darts');
    seat(-2.6, D2 - 1.2, Math.PI + 0.6, 'chat');
    // jukebox in the back corner
    store.juke = [-W2 + 2.6, D2 - 0.6]; // (where its music comes from: main.js, radio.js)
    box(g, 0x5d2f1a, 0.9, 1.5, 0.6, -W2 + 2.6, 0.75, D2 - 0.45); box(g, 0, 0.7, 0.9, 0.02, -W2 + 2.6, 0.95, D2 - 0.76, basic(0xff7a2a)); box(g, 0, 0.8, 0.08, 0.03, -W2 + 2.6, 1.45, D2 - 0.77, basic(0x40c4ff));
    cb(-W2 + 2.6, D2 - 0.45, 1, 0, 0.5, 0.35, 1.6);
    // neon beer signs: back wall, left wall, over the back bar, and OPEN in the window
    const pickN = NEONS.slice().sort(() => Math.random() - 0.5);
    neon(g, pickN[0][0], pickN[0][1], 2.4, 0.6, 2.6, D2 - 0.16, Math.PI); neon(g, pickN[1][0], pickN[1][1], 2.2, -W2 + 0.16, 2.6, 0.2, Math.PI / 2); neon(g, pickN[2][0], pickN[2][1], 2.6, W2 - 0.16, 2.95, -2.6, -Math.PI / 2);
    neon(g, 'OPEN', '#ff2a2a', 1.4, -4, 2.1, -D2 + 0.12, Math.PI);
    for (let i = 0; i < 3; i++) box(g, 0, 0.3, 0.25, 0.3, bx - 0.4, 3.75, -1.5 + i * 2.5, basic(0xffb060)); // pendants over the counter
  } else if (kind === 'casino') {
    const sh = shared(), W2 = w / 2, D2 = d / 2;
    // chandeliers: gold rings of glowing bulbs (no extra lights: the one pooled shop light does the lighting)
    const CH = [[-8, -5], [8, -5], [-8, 6], [8, 6], [0, 0]];
    for (const [cx, cz] of CH) { const r = new THREE.Mesh(sh.ring, sh.gold); r.position.set(cx, 3.5, cz); r.rotation.x = Math.PI / 2; g.add(r); box(g, 0, 0.04, 0.6, 0.04, cx, 3.85, cz, sh.gold); }
    inst(g, sh.bulb, basic(0xfff1c4), CH.flatMap(([cx, cz]) => Array.from({ length: 10 }, (_, i) => [cx + Math.cos(i * 0.628) * 1.1, 3.47 - (i % 2) * 0.12, cz + Math.sin(i * 0.628) * 1.1])));
    inst(g, sh.crystal, basic(0xfff8e1), CH.map(([cx, cz]) => [cx, 3.1, cz]));
    // slot machines: a row down the left wall and a back-to-back island ([x, z, facing +x or -x])
    const slots = [];
    for (let i = 0; i < 11; i++) slots.push([-W2 + 0.8, -10 + i * 2, 1]);
    for (let i = 0; i < 9; i++) slots.push([-12.6, -8 + i * 2, -1], [-11.4, -8 + i * 2, 1]);
    const SC = [0xff4081, 0x40c4ff, 0xffeb3b, 0x69f0ae];
    inst(g, sh.cab, sh.slot, slots.map(([x, z, f]) => [x, 0.95, z, (f * Math.PI) / 2]));
    inst(g, sh.screen, sh.glow, slots.map(([x, z, f], i) => [x + f * 0.46, 1.35, z, (f * Math.PI) / 2, SC[i % 4]]));
    inst(g, sh.topper, sh.glow, slots.map(([x, z, f], i) => [x, 2.02, z, (f * Math.PI) / 2, SC[(i + 2) % 4]]));
    inst(g, sh.seat, sh.red, slots.map(([x, z, f]) => [x + f * 1.1, 0.62, z])); inst(g, sh.pole, sh.chrome, slots.map(([x, z, f]) => [x + f * 1.1, 0.3, z]));
    cb(-W2 + 0.8, 0, 1, 0, 0.5, 11.2, 2); cb(-12, 0, 1, 0, 1.1, 9.2, 2);
    for (const [x, z, f] of slots) {
      spot(x + f * 1.1, z, 0.95, 'slots', f > 0 ? -Math.PI / 2 : Math.PI / 2);
      if (people.length < 9 && Math.random() < 0.35) { person(randomLook(), x + f * 1.25, z, f > 0 ? -Math.PI / 2 : Math.PI / 2, 'stand'); spots[spots.length - 1].busy = true; } // (someone's playing that one)
    }
    // blackjack: half-moon tables, a dealer behind each
    const dealer = [0xffdbac, 0xffffff, 0x111111, 0x111111, 8 | 64];
    for (const [tx, tz] of [[1, -7], [8, -7], [1, 1.5]]) {
      const top = new THREE.Mesh(sh.half, sh.felt); top.position.set(tx, 0.85, tz); g.add(top);
      const base = new THREE.Mesh(sh.halfBase, sh.wood); base.position.set(tx, 0.4, tz); g.add(base);
      box(g, 0, 0.9, 0.08, 0.25, tx, 0.93, tz + 0.15, sh.gold); // chip tray
      for (let k = 0; k < 3; k++) box(g, 0, 0.12, 0.01, 0.17, tx - 0.6 + k * 0.6, 0.91, tz - 1.1, basic(0xffffff)); // cards
      cb(tx, tz - 0.8, 1, 0, 1.7, 0.85, 1.2);
      person(dealer, tx, tz + 0.6, Math.PI, 'chat');
      for (const a of [-0.9, 0.9]) if (Math.random() < 0.55) person(randomLook(), tx + Math.sin(a) * 2.2, tz - Math.cos(a) * 2.2, -a, 'stand'); // (the middle seat is kept for you)
      spot(tx, tz - 2.2, 1.6, 'blackjack', 0);
    }
    // roulette, its wheel turning
    const rx = 8, rz = 1.5;
    box(g, 0, 3.4, 0.8, 1.6, rx, 0.4, rz, sh.wood); box(g, 0, 3.2, 0.05, 1.4, rx - 0.3, 0.83, rz, sh.felt);
    box(g, 0, 1.3, 0.25, 1.3, rx + 1.1, 0.95, rz, sh.wood);
    spin = new THREE.Mesh(sh.disc, sh.wheel); spin.scale.setScalar(0.6); spin.rotation.x = -Math.PI / 2; spin.position.set(rx + 1.1, 1.085, rz); g.add(spin);
    cb(rx, rz, 1, 0, 1.75, 0.85, 1.2);
    person(dealer, rx, rz + 1.3, Math.PI, 'chat');
    for (const k of [0, 2]) if (Math.random() < 0.6) person(randomLook(), rx - 1.3 + k * 1.3, rz - 1.4, 0, 'stand');
    spot(rx, rz - 1.5, 1.6, 'roulette', 0);
    // the Lucky Wheel by the doors: a free spin a day (minigames/wheel.js)
    if (!sh.lucky) sh.lucky = keep(new THREE.MeshBasicMaterial({ map: canvasTex(256, 256, (x) => {
      const P = [25000, 100, 500, 250, 1000, 100, 2500, 250, 500, 100, 5000, 250, 1000, 100, 500, 250, 2500, 100, 1000, 500];
      const COL = { 100: '#3b6fb8', 250: '#2e8b57', 500: '#7a3fb0', 1000: '#c46a1b', 2500: '#b8141c', 5000: '#1b8a8a', 25000: '#d4af37' }, st = 6.2832 / 20;
      P.forEach((p, i) => { const a0 = -1.5708 + (i - 0.5) * st; x.fillStyle = COL[p]; x.beginPath(); x.moveTo(128, 128); x.arc(128, 128, 126, a0, a0 + st); x.closePath(); x.fill(); x.strokeStyle = '#f5e6b0'; x.lineWidth = 2; x.stroke(); });
      x.fillStyle = '#d4af37'; x.beginPath(); x.arc(128, 128, 30, 0, 7); x.fill();
    }) }));
    const lwx = -6, lwz = -D2 + 0.45;
    const face = new THREE.Mesh(sh.disc, sh.lucky); face.scale.setScalar(1.35); face.position.set(lwx, 2.15, lwz + 0.06); g.add(face);
    const rim = new THREE.Mesh(sh.ring, sh.gold); rim.scale.set(1.3, 1.3, 2); rim.position.set(lwx, 2.15, lwz + 0.06); g.add(rim);
    box(g, 0, 0.5, 0.8, 0.5, lwx, 0.4, lwz, sh.gold); box(g, 0, 0.16, 0.9, 0.1, lwx, 1.1, lwz, sh.gold); box(g, 0, 0.14, 0.3, 0.12, lwx, 3.6, lwz + 0.1, basic(0xffffff)); // stand and pointer
    cb(lwx, lwz, 1, 0, 0.9, 0.3, 3.6);
    spot(lwx, lwz + 1.9, 1.3, 'wheel', Math.PI);
    // the bar down the right wall
    const bx = W2 - 2.6;
    box(g, 0, 0.8, 1.05, 10, bx, 0.52, -6, sh.wood); box(g, 0, 1.1, 0.08, 10.2, bx, 1.08, -6, sh.gold);
    box(g, 0x2a1a12, 0.5, 2.6, 10, W2 - 0.3, 1.3, -6);
    const bottles = [];
    for (let k = 0; k < 3; k++) { box(g, 0x5d4037, 0.55, 0.05, 9.98, W2 - 0.35, 1.15 + k * 0.55, -6); for (let i = 0; i < 20; i++) bottles.push([W2 - 0.4, 1.33 + k * 0.55, -10.7 + i * 0.49, 0, [0x2e7d32, 0x8d5524, 0xd7ccc8, 0x1565c0, 0xb71c1c, 0xffb300][(i * 5 + k) % 6]]); }
    inst(g, sh.bottle, sh.glow, bottles);
    cb(bx, -6, 1, 0, 0.55, 5.1, 2.1); cb(W2 - 0.3, -6, 1, 0, 0.3, 5, 3);
    const stoolZ = [-10, -8, -4, -2];
    inst(g, sh.seat, sh.red, stoolZ.map((z) => [bx - 0.85, 0.76, z])); inst(g, sh.pole, sh.chrome, stoolZ.map((z) => [bx - 0.85, 0.36, z]));
    person([0xc68642, 0x111111, 0x111111, 0x1b1b1b, 8 | 64], W2 - 1.4, -6, -Math.PI / 2, 'stand');
    for (const z of stoolZ) if (Math.random() < 0.5) person(randomLook(), bx - 1.15, z, Math.PI / 2, 'chat');
    spot(bx - 1, -6, 1.8, 'drinks');
    // poker: two oval tables for player vs player hold'em (src/poker.js), the high-roller one behind a velvet rope
    if (!sh.pkTop) {
      sh.pkTop = keep(new THREE.CylinderGeometry(1, 1, 0.08, 32)); sh.pkRim = keep(new THREE.TorusGeometry(1, 0.09, 8, 40));
      const std2 = (o) => keep(new THREE.MeshStandardMaterial(o));
      sh.pkFelt = std2({ color: 0x0f5a3a, roughness: 1 }); sh.pkFeltHi = std2({ color: 0x5a0f1f, roughness: 1 });
      sh.pkLeather = std2({ color: 0x1b1110, roughness: 0.55 }); sh.chip = keep(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 10));
      sh.led = keep(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    }
    const pk = (tx, tz, hi) => {
      const top = new THREE.Mesh(sh.pkTop, hi ? sh.pkFeltHi : sh.pkFelt); top.scale.set(1.55, 1, 0.95); top.position.set(tx, 0.82, tz); g.add(top);
      const rim = new THREE.Mesh(sh.pkRim, sh.pkLeather); rim.scale.set(1.55, 0.95, 1); rim.rotation.x = Math.PI / 2; rim.position.set(tx, 0.86, tz); g.add(rim);
      const glow = new THREE.Mesh(sh.pkRim, sh.led); glow.scale.set(1.5, 0.9, 0.25); glow.rotation.x = Math.PI / 2; glow.position.set(tx, 0.62, tz); g.add(glow); // (an LED ring under the rail)
      box(g, 0, 0.9, 0.7, 0.5, tx, 0.4, tz, sh.wood);
      box(g, 0, 1.2, 0.05, 0.4, tx, 0.88, tz + 0.55, sh.gold); // the dealer's chip rack
      const chips = []; for (let k = 0; k < 18; k++) chips.push([tx - 0.5 + (k % 6) * 0.2, 0.9 + Math.floor(k / 6) * 0.022, tz + 0.55, 0, [0xc62828, 0x1565c0, 0x2e7d32, 0x111111, 0x6a1b9a, 0xffb300][k % 6]]);
      inst(g, sh.chip, sh.glow, chips);
      const seatsAt = [[-1.25, -0.2], [-0.75, -0.85], [0, -1.0], [0.75, -0.85], [1.25, -0.2]];
      inst(g, sh.seat, sh.red, seatsAt.map(([a, b]) => [tx + a * 1.35, 0.62, tz + b * 1.3])); inst(g, sh.pole, sh.chrome, seatsAt.map(([a, b]) => [tx + a * 1.35, 0.3, tz + b * 1.3]));
      cb(tx, tz, 1, 0, 1.6, 1.0, 1.1);
      person([0xf1c27d, 0xffffff, 0x111111, 0x111111, 8 | 64], tx, tz + 1.35, Math.PI, 'chat'); // the dealer
      spot(tx, tz - 1.55, 1.8, hi ? 'pokerhi' : 'poker', 0);
      if (hi) { // velvet rope posts
        const posts = [[-2.2, -1.9], [-1.1, -2.3], [1.1, -2.3], [2.2, -1.9]];
        for (const [a, b] of posts) { box(g, 0, 0.08, 1, 0.08, tx + a, 0.5, tz + b, sh.gold); box(g, 0, 0.16, 0.06, 0.16, tx + a, 1.02, tz + b, sh.gold); }
        for (let k = 0; k < 3; k++) if (k !== 1) { const [a0, b0] = posts[k], [a1, b1] = posts[k + 1], mx = (a0 + a1) / 2, mz = (b0 + b1) / 2, len = Math.hypot(a1 - a0, b1 - b0); const r = box(g, 0, len, 0.05, 0.05, tx + mx, 0.85, tz + mz, sh.red); r.rotation.y = -Math.atan2(b1 - b0, a1 - a0); }
      }
    };
    pk(-4, 6.4, false); pk(9.5, 7.6, true);
    neon(g, 'Poker', '#69f0ae', 3, -4, 3.05, D2 - 0.16, Math.PI); neon(g, 'High Rollers', '#ff5252', 3.6, 9.5, 3.05, D2 - 0.16, Math.PI);
    // LED strips along the top of every wall, slowly cycling colour (venues: updateCasino) and a jackpot board over the slots
    const strip = (len, x, z, ry) => { const m = box(g, 0, len, 0.08, 0.06, x, 3.95, z, sh.led2 || (sh.led2 = keep(new THREE.MeshBasicMaterial({ color: 0xff2bd6 })))); m.rotation.y = ry; return m; };
    strip(w - 0.4, 0, D2 - 0.1, 0); strip(w - 0.4, 0, -D2 + 0.1, 0); strip(d - 0.4, -W2 + 0.1, 0, Math.PI / 2); strip(d - 0.4, W2 - 0.1, 0, Math.PI / 2);
    if (!sh.jpTex) { sh.jpCv = document.createElement('canvas'); sh.jpCv.width = 512; sh.jpCv.height = 128; sh.jpTex = new THREE.CanvasTexture(sh.jpCv); sh.jpTex.colorSpace = THREE.SRGBColorSpace; sh.jpMat = keep(new THREE.MeshBasicMaterial({ map: sh.jpTex })); }
    const jp = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), sh.jpMat); jp.position.set(-W2 + 0.18, 3.15, -4); jp.rotation.y = Math.PI / 2; g.add(jp);
    box(g, 0, 0.1, 1.45, 5.35, -W2 + 0.12, 3.15, -4, sh.gold);
    // ---- the show ----
    if (!sh.beam) {
      sh.beam = keep(new THREE.ConeGeometry(1.1, 4, 20, 1, true)); sh.beam.translate(0, -2, 0); // (apex at the origin, pointing down)
      sh.beamMats = [0xff2bd6, 0x40c4ff, 0xffd54f, 0x69f0ae].map((c) => keep(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
      sh.halo = keep(new THREE.TorusGeometry(1, 0.06, 6, 64)); sh.star = keep(new THREE.SphereGeometry(0.035, 5, 4));
      sh.turn = keep(new THREE.CylinderGeometry(2.3, 2.45, 0.32, 40)); sh.turnTop = keep(new THREE.CylinderGeometry(2.2, 2.2, 0.02, 40));
      sh.mirror = keep(new THREE.MeshStandardMaterial({ color: 0x111116, roughness: 0.15, metalness: 0.9 }));
    }
    fx = { beams: [], car: null, turn: null };
    // a starry ceiling: hundreds of tiny lights, and a big LED halo round the middle chandelier
    if (!bare) { // (a landmark hall has its own ceiling and walls)
    const stars = []; for (let i = 0; i < 320; i++) stars.push([(Math.random() - 0.5) * (w - 1), 4.12, (Math.random() - 0.5) * (d - 1), 0, [0xffffff, 0xfff1c4, 0xffd54f, 0xff80df][i % 4]]);
    inst(g, sh.star, sh.glow, stars);
    for (const [r, y] of [[6.5, 3.98], [4.6, 3.9]]) { const h = new THREE.Mesh(new THREE.TorusGeometry(r, 0.045, 6, 96), r > 5 ? sh.led2 : sh.led); h.rotation.x = Math.PI / 2; h.position.set(0, y, 0); g.add(h); }
    // gold pilasters with wall lights down both long walls and the back
    const lamps = [];
    for (let x = -16; x <= 16; x += 4) for (const zz of [-D2 + 0.12, D2 - 0.12]) { if (zz > 0 && Math.abs(x) < 6) continue; box(g, 0, 0.32, 4, 0.12, x, 2, zz, sh.gold); lamps.push([x, 2.6, zz + (zz > 0 ? -0.12 : 0.12), 0, 0xffe0a0]); }
    for (let z = -12; z <= 12; z += 4) { box(g, 0, 0.12, 4, 0.32, W2 - 0.12, 2, z, sh.gold); }
    inst(g, sh.bulb, sh.glow, lamps);
    // sweeping light beams from the ceiling
    for (const [bx, bz, k] of [[-10, -9, 0], [10, -9, 1], [-10, 9, 2], [10, 9, 3], [0, -11, 1], [0, 11, 0]]) {
      const b = new THREE.Mesh(sh.beam, sh.beamMats[k]); b.position.set(bx, 4.15, bz); b.renderOrder = 5; g.add(b);
      fx.beams.push({ m: b, p: Math.random() * 6.28, s: 0.35 + Math.random() * 0.3 });
    }
    }
    // car of the week on a turntable, with glowing aisle lines round it
    const px = -5.5, pz = -3;
    const turn = new THREE.Mesh(sh.turn, sh.mirror); turn.position.set(px, 0.16, pz); g.add(turn);
    const ring = new THREE.Mesh(sh.halo, sh.led2); ring.scale.set(2.5, 2.5, 0.6); ring.rotation.x = Math.PI / 2; ring.position.set(px, 0.05, pz); g.add(ring);
    const ring2 = new THREE.Mesh(sh.halo, sh.gold); ring2.scale.set(2.27, 2.27, 0.5); ring2.rotation.x = Math.PI / 2; ring2.position.set(px, 0.33, pz); g.add(ring2);
    fx.turn = new THREE.Group(); fx.turn.position.set(px, 0.33, pz); g.add(fx.turn);
    const top = new THREE.Mesh(sh.turnTop, sh.mirror); fx.turn.add(top);
    try {
      const day = Math.floor(Date.now() / 86400000), COLS = [0xd4af37, 0xc8102e, 0x111111, 0xffffff, 0x1e5bd8, 0xff6d00, 0x7b1fa2];
      const put = () => { const car = buildCarMesh(32, COLS[day % COLS.length]); if (car) { car.position.y = 0.01; fx.turn.add(car); fx.car = car; } }, turn = fx.turn; // (the supercar, a new colour each day)
      needType(32).then(() => { let o = turn; while (o.parent) o = o.parent; if (o.isScene && !fx.car) put(); });
    } catch (e) { console.warn('casino car', e); }
    cb(px, pz, 1, 0, 2.5, 2.5, 1.6);
    neon(g, 'Car of the Week', '#ffd54f', 3.6, px, 3.2, pz - 0.01, 0);
    neon(g, 'Car of the Week', '#ffd54f', 3.6, px, 3.2, pz + 0.01, Math.PI);
    for (const [ax, az, len, ry] of [[px, pz - 3.4, 6, 0], [px, pz + 3.4, 6, 0], [px - 3.4, pz, 6, Math.PI / 2], [px + 3.4, pz, 6, Math.PI / 2]]) { const m = box(g, 0, len, 0.012, 0.07, ax, 0.02, az, sh.led); m.rotation.y = ry; }
    // cashier cage (rob it: aim at the cashier, main.js)
    box(g, 0x8d6e63, 10, 1.2, 1, 0, 0.6, D2 - 3); cb(0, D2 - 3, 0, 1, 0.5, 5, 2.2); cb(0, D2 - 3, 0, 1, 0.5, 5, 3); boxes[boxes.length - 1].thru = true; // (the bars over the counter: bullets go through)
    for (let i = -5; i <= 5; i += 0.5) box(g, 0xffd54f, 0.04, 2.6, 0.04, i, 2.5, D2 - 3);
    box(g, 0xffd54f, 10, 0.08, 0.08, 0, 3.8, D2 - 3);
    clerk = person([0xe0ac69, 0xffffff, 0x111111, 0x3b2314, 8 | 64], 0, D2 - 1.8, Math.PI, 'stand');
    counter = { x: wx(0, D2 - 4), z: wz(0, D2 - 4), seg: [-4.6, 4.6, D2 - 3.9] };
    sign(g, store.name.toUpperCase(), 10, 1.2, 0, 3.5, D2 - 0.2, Math.PI, '#1a0033', '#ffd54f');
    sign(g, 'CASHIER · CHIPS', 4.4, 0.6, 0, 0.66, D2 - 3.53, Math.PI, '#ffd54f', '#1a0033'); // (on the counter front: up on the bars it sat over the casino's name)
    spot(0, D2 - 4.1, 2.4, 'cage', 0); // buy and cash in chips (venues.js)
    neon(g, 'Slots', '#ff4081', 3, -W2 + 0.16, 3, 0, Math.PI / 2); neon(g, 'Blackjack', '#40c4ff', 3.4, -9, 3, D2 - 0.16, Math.PI); neon(g, bare ? 'Lone Wolf' : 'Belle Bar', '#ffd54f', 3, W2 - 0.16, 3.1, -6, -Math.PI / 2);
  } else if (store.fit) { // a room furnished by its owner module (biz.js: a business you own)
    let cars = null;
    ({ clerk = null, counter = null, cars = null } = store.fit({ g, box, cb, sign, basic, person, spot, wx, wz, w, d, CH }) || {});
    if (cars?.length) fx = { beams: [], car: null, turn: null, cars }; // (show cars: the crew hangout's garage floor, freed in drop)
  }
  const owner = `shop_${Math.round(x)}_${Math.round(y)}_${Math.round(z)}`;
  addBoxes(owner, boxes);
  // the shell, shelves, counter and trim: one mesh per material (city/kit.js); what moves or is swapped stays its own
  g.name = 'shop:' + kind;
  mergeStatic(g, { keep: [spin, store.tag, fx?.turn, fx?.car, ...(fx?.beams || []).map((b) => b.m)] });
  return { kind, store, group: g, owner, x, y, z, w, d, cs, sn, clerk, people, counter, spots, seats, spin, fx, under, exit: under ? { x: wx(0, -d / 2 + 1.4), z: wz(0, -d / 2 + 1.4) } : null, ly: ins ? CH - 0.4 : undefined };
}
// A bar fitted to a real building's room (from a 6 m wide shotgun bar to a wide corner tavern), the doorway at local x
// ins.door on the -z wall: the counter and back bar down the right (+x) wall from just inside the door, the bartender and
// stools; booths down the left wall where there's an aisle beside them (else a drink rail with standing room); the pool
// table, dartboard, jukebox and restrooms at the back (in a shallow room the pool table stands in the middle and two
// tables fill the front). The same spots and seats as the other bars (venues.js). Returns the bartender and where you
// stand to order (room coordinates).
function fitBar(g, store, w, d, ins, CH, cb, spot, seat, person) {
  const sh = shared(), W2 = w / 2, D2 = d / 2, bx = W2 - 2.6, narrow = w < 9, deep = d >= 16;
  const Lc = Math.max(5, Math.min(8, d * 0.42)), z0 = -D2 + 2.6, zc = z0 + Lc / 2, zEnd = z0 + Lc;
  const lamp = (lx, lz) => box(g, 0, 0.3, 0.25, 0.3, lx, CH - 0.45, lz, basic(0xffb060)); // a pendant
  // the counter, its top, the brass foot rail, beer taps; the back bar and its bottles; the bartender
  box(g, 0, 0.8, 1.05, Lc, bx, 0.52, zc, sh.wood); box(g, 0x1c110b, 1.1, 0.08, Lc + 0.2, bx, 1.08, zc); box(g, 0, 0.06, 0.06, Lc, bx - 0.5, 0.25, zc, sh.gold);
  for (let i = 0; i < 3; i++) box(g, 0, 0.08, 0.45, 0.08, bx + 0.1, 1.33, zc - 1.6 + i * 0.25, sh.chrome);
  cb(bx, zc, 1, 0, 0.55, Lc / 2 + 0.1, 2.1);
  box(g, 0x2a1a12, 0.5, 2.6, Lc, W2 - 0.3, 1.3, zc); cb(W2 - 0.3, zc, 1, 0, 0.3, Lc / 2, 3);
  const bottles = [], nb = Math.floor((Lc - 0.4) / 0.49);
  for (let k = 0; k < 3; k++) { box(g, 0x5d4037, 0.55, 0.05, Lc - 0.02, W2 - 0.35, 1.15 + k * 0.55, zc); for (let i = 0; i < nb; i++) bottles.push([W2 - 0.6, 1.33 + k * 0.55, zc - (nb - 1) * 0.245 + i * 0.49, 0, [0x2e7d32, 0x8d5524, 0xd7ccc8, 0x1565c0, 0xb71c1c, 0xffb300][(i * 7 + k) % 6]]); }
  inst(g, sh.bottle, sh.glow, bottles);
  sign(g, store.name.toUpperCase(), Math.min(5, Lc - 1), 0.75, W2 - 0.17, CH - 0.55, zc, -Math.PI / 2, '#14110f', '#ffb74d');
  const clerk = person([0xc68642, 0x212121, 0x263238, 0x1b1b1b, 8 | 64], W2 - 1.4, zc, -Math.PI / 2, 'stand');
  spot(bx - 1, zc, 1.7, 'drinks');
  const stoolZ = [-0.42, -0.27, 0.27, 0.42].map((k) => zc + k * Lc);
  inst(g, sh.seat, sh.red, stoolZ.map((z) => [bx - 0.85, 0.76, z])); inst(g, sh.pole, sh.chrome, stoolZ.map((z) => [bx - 0.85, 0.36, z]));
  for (const z of stoolZ) seat(bx - 1.2, z, Math.PI / 2, 'coffee');
  for (let i = 0; i < Math.round(Lc / 3); i++) lamp(bx - 0.4, zc - Lc / 2 + 1.5 + i * 3);
  // a booth against the left wall: a table between two red benches, centred at z
  const booth = (zb) => {
    box(g, 0x4a2a1c, 1.0, 0.06, 0.9, -W2 + 1.3, 0.75, zb); box(g, 0x222222, 0.12, 0.72, 0.12, -W2 + 1.3, 0.37, zb);
    for (const sd of [-1, 1]) { box(g, 0, 1.8, 0.45, 0.6, -W2 + 1.0, 0.22, zb + sd * 1.0, sh.red); box(g, 0, 1.8, 1.2, 0.15, -W2 + 1.0, 0.75, zb + sd * 1.35, sh.red); }
    cb(-W2 + 1.1, zb, 1, 0, 1.0, 1.45, 1.4);
    seat(-W2 + 1.2, zb - 1.0, 0, 'sit'); seat(-W2 + 1.2, zb + 1.0, Math.PI, 'sit');
    lamp(-W2 + 1.3, zb);
  };
  const px = narrow ? 0.6 : deep ? 0 : -1, pz = deep ? D2 - 5.8 : Math.min(D2 - 5.2, 1.5), dartX = narrow ? -W2 + 1.3 : -W2 + 3;
  // the left wall: booths beside the counter when an aisle is left, else a drink rail; in a narrow room booths behind it
  if (!narrow) for (let zb = z0 + 1.45; zb + 1.45 < (deep ? pz - 2.2 : D2 - 3.1); zb += 3) booth(zb);
  else {
    box(g, 0x3e2418, 0.3, 0.06, Lc, -W2 + 0.15, 1.1, zc, sh.wood); box(g, 0, 0.04, 0.04, Lc, -W2 + 0.3, 0.25, zc, sh.gold); // drink rail, foot rail
    for (const k of [-0.3, 0, 0.3]) seat(-W2 + 0.7, zc + k * Lc, -Math.PI / 2, 'chat');
    for (let zb = zEnd + 1.6; zb + 1.45 < D2 - 3.2; zb += 3) booth(zb);
  }
  if (!deep) for (const tx of [-W2 + 5, -W2 + 8.5]) if (tx + 1.6 < bx - 2) { // two tables with chairs in the front of a wide, shallow room
    const tz = z0 + 0.8;
    box(g, 0x4a2a1c, 0.9, 0.05, 0.9, tx, 0.76, tz); box(g, 0x222222, 0.1, 0.74, 0.1, tx, 0.37, tz); cb(tx, tz, 1, 0, 0.45, 0.45, 0.8);
    for (const sd of [-1, 1]) { box(g, 0x5d4037, 0.45, 0.06, 0.45, tx + sd * 0.8, 0.46, tz); box(g, 0x5d4037, 0.06, 0.5, 0.45, tx + sd * 1.02, 0.72, tz); seat(tx + sd * 0.8, tz, sd < 0 ? Math.PI / 2 : -Math.PI / 2, 'sit'); }
    lamp(tx, tz);
  }
  // the pool table under its lamp
  box(g, 0, 1.45, 0.16, 2.6, px, 0.76, pz, sh.wood); box(g, 0, 1.2, 0.04, 2.3, px, 0.85, pz, sh.felt);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(g, 0, 0.14, 0.7, 0.14, px + a * 0.6, 0.35, pz + b * 1.15, sh.wood);
  inst(g, sh.ball, sh.glow, [0xffffff, 0xffd600, 0x1565c0, 0xc62828, 0x6a1b9a, 0xff6d00, 0x2e7d32, 0x111111].map((c, i) => [px - 0.3 + (i % 3) * 0.2, 0.92, pz - 0.6 + Math.floor(i / 3) * 0.45 + (i ? 0.5 : -0.3), 0, c]));
  box(g, 0x2e5d32, 1.1, 0.15, 0.4, px, CH - 1, pz); box(g, 0, 1.0, 0.03, 0.34, px, CH - 1.08, pz, basic(0xffcf80)); box(g, 0, 0.02, 0.9, 0.02, px, CH - 0.48, pz, sh.chrome);
  cb(px, pz, 1, 0, 0.75, 1.3, 1);
  spot(px, pz, 2.2, 'pool');
  seat(px + (narrow ? -1.5 : 1.7), pz + 1.9, -2.4, 'chat'); if (!narrow) seat(px - 1.6, pz - 2.1, 0.6, 'chat');
  // the dartboard on the back wall and the throw line on the floor
  const dart = new THREE.Mesh(sh.disc, sh.board); dart.scale.setScalar(0.24); dart.position.set(dartX, 1.73, D2 - 0.19); dart.rotation.y = Math.PI; g.add(dart);
  box(g, 0x1c110b, 0.75, 0.75, 0.06, dartX, 1.73, D2 - 0.12); box(g, 0, 0.8, 0.01, 0.05, dartX, 0.01, D2 - 2.37, basic(0xeeeeee));
  spot(dartX, D2 - 2.6, 1.5, 'darts');
  seat(dartX + 1.4, D2 - 1.2, Math.PI + 0.6, 'chat');
  // the jukebox in the back corner on the bar's side, the restrooms' door between it and the darts
  store.juke = [W2 - 0.9, D2 - 0.6]; // (where its music comes from: main.js, radio.js)
  box(g, 0x5d2f1a, 0.9, 1.5, 0.6, W2 - 0.9, 0.75, D2 - 0.45); box(g, 0, 0.7, 0.9, 0.02, W2 - 0.9, 0.95, D2 - 0.76, basic(0xff7a2a)); box(g, 0, 0.8, 0.08, 0.03, W2 - 0.9, 1.45, D2 - 0.77, basic(0x40c4ff));
  cb(W2 - 0.9, D2 - 0.45, 1, 0, 0.5, 0.35, 1.6);
  const r0 = dartX + 2.2, r1 = W2 - 1.5;
  if (r1 - r0 > 1.1) { const rx = (r0 + r1) / 2; box(g, 0x3b2a20, 0.95, 2.1, 0.05, rx, 1.05, D2 - 0.17); sign(g, 'RESTROOMS', 1.1, 0.25, rx, 2.35, D2 - 0.17, Math.PI, '#1b1b1b', '#e0e0e0'); }
  // neon beer signs: back wall, left wall, over the back bar, OPEN in the side light by the door
  const pickN = NEONS.slice().sort(() => Math.random() - 0.5), ny = Math.min(2.6, CH - 1.2);
  neon(g, pickN[0][0], pickN[0][1], Math.min(2.4, w * 0.3), narrow ? 0.9 : 0.6, ny, D2 - 0.16, Math.PI);
  neon(g, pickN[1][0], pickN[1][1], 2.2, -W2 + 0.16, ny, narrow ? D2 - 4.5 : 0.2, Math.PI / 2);
  neon(g, pickN[2][0], pickN[2][1], Math.min(2.6, Lc - 1.5), W2 - 0.17, ny + 0.4, zc - Lc / 4, -Math.PI / 2);
  if (ins.bay > 0.9) neon(g, 'OPEN', '#ff2a2a', Math.min(0.9, ins.bay - 0.62), ins.door + (0.62 + ins.bay) / 2, 1.9, -D2 - 0.04, Math.PI);
  for (const [lx, lz] of [[-W2 / 2, -D2 / 2], [-W2 / 2, D2 / 2], [0, 0]]) lamp(lx, lz);
  return { clerk, cx: bx - 1, cz: zc };
}
function drop(R) {
  removeBoxes(R.owner);
  if (R.fx?.car) { R.fx.car.parent?.remove(R.fx.car); freeCarMesh(R.fx.car); R.fx.car = null; } // (shared car geometry and materials: not the room's to dispose)
  for (const c of R.fx?.cars || []) { c.parent?.remove(c); freeCarMesh(c); }
  if (R.fx?.cars) R.fx.cars = null;
  for (const p of R.people) { disposeCharacter(p.ch); R.group.remove(p.ch.g); }
  dropStatic(R.group); scene.remove(R.group);
  // free what this shop made: box geometry, sign textures, the $ sprite's material (shared materials and the $ texture stay)
  R.group.traverse((m) => {
    if (m.isSprite) m.material.dispose();
    else if (m.geometry) { if (m.isInstancedMesh) m.dispose(); if (!m.geometry.userData.keep) m.geometry.dispose(); for (const mt of Array.isArray(m.material) ? m.material : [m.material]) if (mt?.map && !mt.map.userData.keep) { mt.map.dispose(); mt.dispose(); } }
  });
  if (R.store.tag?.parent === R.group) R.store.tag = null;
}
// Landmark halls (landmarks.js): rooms modelled inside a landmark's GLB, added and removed with the model.
// Standing inside one makes it the room you're in (flat floor at h.y, the pooled light, out of police sight).
// A 'casino' hall also gets the casino floor (tables, slots, bar, cage) centred on h.fx/fz.
// A plain hall can also carry spots ([x, z, r, act, title, menu]: E opens something there, venues.js) and a crowd
// ([x, z, heading, pose, up, role]: townspeople venues.js puts there while you're near; up = floor height above h.y).
export const halls = new Set();
// A shop hall (h.shop: a region store with a room, walkin.js) is a whole walk-in store fitted inside a region model's building.
export function addHall(h) {
  const store = h.shop ? hallStore(h.shop) : { name: h.name, kind: h.kind, x: h.x, z: h.z, cooldown: 0, progress: 0, pid: h.pid }; // (pid: a casino's poker table ids, kept when its name changes)
  const R = h.shop ? shopRoom(store, h) : h.kind === 'casino' ? buildRoom(store, h.fx ?? h.x, h.y, h.fz ?? h.z, h.rot, false, true)
    : { kind: h.kind, store, group: null, owner: null, people: [], seats: [],
      spots: h.spots ? h.spots.map(([x, z, r, act, title, menu]) => ({ x, z, r, act, title, menu })) : null };
  if (h.kind === 'casino' && h.spots) R.spots.push(...h.spots.map(([x, z, r, act, hh]) => ({ x, z, r, act, h: hh }))); // (the machines modelled in the hall)
  Object.assign(R, { hall: true, x: h.x, y: h.y, z: h.z, w: h.w, d: h.d, cs: Math.cos(h.rot), sn: Math.sin(h.rot), lx: h.fx ?? h.x, lz: h.fz ?? h.z, ly: h.ly ?? 3.8, light: h.light, crowd: h.crowd || null,
    storey: !!h.storey, lvl: h.lvl || 0, y0: h.y, ramp: h.ramp || null });  halls.add(R);
  return R;
}
function shopRoom(store, h) {
  const P = buildShop(scene, store, h.shop), owner = `shop_${Math.round(h.x)}_${Math.round(h.y)}_${Math.round(h.z)}`;
  addBoxes(owner, P.boxes);
  if (h.kind === 'rob') { const t = new THREE.Sprite(new THREE.SpriteMaterial({ map: ROB_TEX, transparent: true, opacity: 0.9 })); t.scale.set(1.1, 1.1, 1); t.position.set(...P.tagAt); P.group.add(t); store.tag = t; }
  return { kind: h.kind, store, owner, shop: true, ...P };
}
export function removeHall(R) {
  if (R.group) drop(R);
  halls.delete(R);
  if (room === R) room = null;
}
// The casino: build its hidden room and return where to stand.
export function enter(store, groundY) {
  leave();
  room = buildRoom(store, store.x, groundY - DEPTH, store.z, 0, true);
  return { x: store.x, y: room.y, z: store.z - room.d / 2 + 1.6, h: 0 };
}
export function leave() {
  if (room?.under) { room.onLeave?.(); drop(room); }
  room = null;
}
// A room built elsewhere (property.js: your apartment, house or garage, out of sight under its door like the casino):
// it becomes the room you're in until leave(). R: { under: true, group, owner (its collision boxes), people: [], store,
// x, y, z, exit, light: [colour, intensity], lx, ly, lz, onLeave() }
export function enterOwn(R) { leave(); room = R; }
// A storefront on its lot; the floor sits on the highest ground under it, at most a step above the door.
function storefront(s) {
  if (s.inside) { // a room inside a real building: its floor over the ground in there (the map's ground runs on under the model), a step up at most
    const R = s.inside, cs = Math.cos(R.rot), sn = Math.sin(R.rot);
    let top = R.y;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const lx = (i / 4 - 0.5) * (R.w - 0.4), lz = (j / 4 - 0.5) * (R.d - 0.4); top = Math.max(top, W.groundHeight(R.x + lx * cs + lz * sn, R.z - lx * sn + lz * cs) + 0.03); }
    return buildRoom(s, s.cx, Math.min(top, W.groundHeight(s.x, s.z) + 0.4), s.cz, s.face, false);
  }
  const fx = Math.sin(s.face), fz = Math.cos(s.face), at = (lx, lz) => W.groundHeight(s.cx + lx * fz + lz * fx, s.cz - lx * fx + lz * fz);
  const g0 = at(0, -s.d / 2), y = Math.min(g0 + 0.45, Math.max(g0, at(0, 0), at(-s.w / 2, s.d / 2), at(s.w / 2, s.d / 2)));
  return buildRoom(s, s.cx, y, s.cz, s.face, false);
}
// A house's storeys (halls with storey: true, from a region model's rooms): you stand on the stairs (ramp: [axis 'u' or 'v'
// along the room's own x / z, from, to (metres from its centre), floor height at from, at to]) when you're on them, else
// on the highest floor at or under your feet (an upper floor only from a step below it), else not in the house.
function storeyAt(me) {
  let best = null, by = -Infinity, up = null, uy = Infinity; // up: a floor over your feet you'd step up onto (from the yard)
  for (const R of halls) {
    if (!R.storey) continue;
    const dx = me.x - R.x, dz = me.z - R.z, u = dx * R.cs - dz * R.sn, v = dx * R.sn + dz * R.cs;
    if (Math.abs(u) > R.w / 2 || Math.abs(v) > R.d / 2) continue;
    let fy = R.y0;
    if (R.ramp) {
      const [ax, a, b, y0, y1] = R.ramp, k = Math.max(0, Math.min(1, ((ax === 'u' ? u : v) - a) / (b - a)));
      fy = R.y0 + (y1 - y0) * k; // (R.y0: the bottom floor's height in the world)
      if (Math.abs(me.y - fy) < 0.8) { R.y = fy; return R; }
      continue;
    }
    // the floor you're on is the highest one at or just under your feet; one further up only when there's none under you
    // (from the yard onto a raised ground floor). main.js also stands you on the model's own drawn floors (modelfloors.js)
    if (me.y < fy + 3 && (R.lvl === 0 || me.y > fy - 0.7)) { if (fy <= me.y + 0.6) { if (fy > by) { best = R; by = fy; } } else if (fy < uy) { up = R; uy = fy; } }
  }
  return best || up;
}
let scanI = 0;
let audioRoom = null, audioStreet = 0;
// Per frame: build/remove storefronts around you, work out which shop you're standing in, animate the people.
export function updateRoom(dt, me, threat) {
  if (!scene) return;
  const px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z;
  const s = stores.length ? stores[(scanI = (scanI + 1) % stores.length)] : null; // one store a frame
  if (s && s.w) {
    const dd = Math.hypot(s.cx - px, s.cz - pz);
    // wait for the tile's data so the floor matches the detailed ground
    if (!s.room && dd < NEAR && W.tiles.has(`${Math.floor(s.cx / 200)}_${Math.floor(s.cz / 200)}`)) built.add((s.room = storefront(s)));
    else if (s.room && dd > FAR && s.room !== room) { drop(s.room); built.delete(s.room); s.room = null; }
  }
  if (!room?.under) {
    let inside = me.veh ? null : storeyAt(me);
    if (!me.veh && !inside) for (const set of [built, halls]) for (const R of set) {
      if (R.storey) continue;
      const dx = me.x - R.x, dz = me.z - R.z;
      if (Math.abs(dx * R.cs - dz * R.sn) < R.w / 2 && Math.abs(dx * R.sn + dz * R.cs) < R.d / 2 && me.y < R.y + 3) { inside = R; break; }
    }
    if (room && room !== inside) { Object.assign(room.store, { alarmed: false, alarm: false, progress: 0 }); room.held = false; room.eRob = false; } // walking out drops the robbery
    room = inside;
  }
  // the shop light follows the shop you're in, or the nearest one when you're outside
  let lit = room, ld = 40;
  if (!lit) for (const set of [built, halls]) for (const R of set) { if (set === halls && !R.shop) continue; const d = Math.hypot(R.x - px, R.z - pz); if (d < ld) { ld = d; lit = R; } }
  if (lit) { light.position.set(lit.lx ?? lit.x, lit.y + (lit.ly ?? 3.8), lit.lz ?? lit.z); light.color.setHex(lit.light?.[0] ?? (lit.kind === 'casino' ? 0xffc27a : lit.kind === 'bar' ? 0xff9a4a : 0xfff4e0)); }
  light.intensity = !lit ? 0 : lit.light ? lit.light[1] : lit.kind === 'casino' ? 30 : lit.kind === 'bar' ? 7 : 12;
  if (fill && !room) { light.position.set(fill.x, fill.y, fill.z); light.color.setHex(fill.c); light.intensity = fill.i; } // (a story scene's own lamp)
  if (room?.spin) room.spin.rotation.z += dt * 1.6;
  // sound.js: the street over a room under it isn't heard down there (and the room isn't heard up on the street)
  if (room !== audioRoom) { audioRoom = room; audioStreet = room ? W.groundHeight(room.x, room.z) : 0; }
  setAudioRoom(room, audioStreet);
  const act = new Set(built); if (room?.under || room?.hall) act.add(room);
  for (const R of halls) if (R.shop && Math.hypot(R.x - px, R.z - pz) < 60) act.add(R); // (the walk-in shops in region models)
  for (const R of act) {
  // a shop you're not in, over 45 m off: its people are posed a quarter as often (with the time they missed)
  const far = R !== room && Math.hypot(R.x - px, R.z - pz) > 45;
  for (const p of R.people) {
    let dtp = dt;
    if (far) { p.acc = (p.acc || 0) + dt; if ((p.tick = ((p.tick || 0) + 1) & 3)) continue; dtp = Math.min(0.2, p.acc); }
    p.acc = 0;
    // (in the casino a gun in your hand isn't enough: everyone walks round with one. Pointing it, or a robbery, is)
    const scared = threat && Math.hypot(threat.x - p.x, threat.z - p.z) < 30 && (R.kind !== 'casino' || threat.aiming || R.held || R.store.alarm);
    if (p.dead) { animateCharacter(p.ch, dtp, { dead: true }); continue; } // shot (main.js hurtShopper): lies where they fell
    let st = p === R.clerk && R.held ? clerkHeldUp(R) : scared && p !== R.clerk ? { cower: true } : p.pose === 'chat' ? { chat: true } : p.pose === 'browse' ? { look: Math.sin(performance.now() / 900 + p.lx) * 0.6 } : {};
    if (p === R.clerk && R.clerkAct) { const a = clerkAct(R); if (a) st = { act: a }; }
    if (p === R.clerk && R.clerkPose) st = R.clerkPose; // (robbery.js: a clerk ducking for the shotgun under the counter, aiming it) // taking your cash, handing the goods (or the bag) over
    animateCharacter(p.ch, dtp, st);
  }
  }
}
// held up: hands go up, then the clerk scoops the till into a bag, shaking
const clerkHeldUp = (R) => (R.store.progress > 0.12 ? { act: { n: 'fillBag', k: (performance.now() / 2400) % 1 }, scared: true } : { handsUp: true });
// R.clerkAct = { at: ms, seq: [[action, seconds], ...] } set by main.js at a sale or the end of a robbery
function clerkAct(R) {
  let t = (performance.now() - R.clerkAct.at) / 1000;
  for (const [n, d] of R.clerkAct.seq) { if (t < d) return { n, k: t / d }; t -= d; }
  R.clerkAct = null;
  return null;
}
export function nearExit(x, z) { return room && room.exit && Math.hypot(room.exit.x - x, room.exit.z - z) < 2.2; }
// at the counter: anywhere along its front (a shop counter is 7 m long), else within reach of its middle
export function nearCounter(x, z) {
  const c = room && room.counter;
  if (!c) return false;
  if (!c.seg) return Math.hypot(c.x - x, c.z - z) < 2.6;
  const dx = x - room.x, dz = z - room.z, lx = dx * room.cs - dz * room.sn, lz = dx * room.sn + dz * room.cs;
  return Math.hypot(lx - Math.max(c.seg[0], Math.min(c.seg[1], lx)), lz - c.seg[2]) < 1.3;
}
