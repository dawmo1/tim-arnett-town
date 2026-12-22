// Walk-in stores: corner stores and gas stations (rob the clerk), Arnett Arms (the gun counter) and Tim's Threads
// are real buildings on their own lot by the street (economy.js plans the lot, city/data.js clears it). Each is
// built while you're near and removed when you're far; you just walk in through the door.
// Bars (kind 'bar', on real OSM bar / pub spots) use the same lots; venues.js runs their drinks, games and regulars.
// The Arnett Belle casino floor is a room built out of sight under the riverboat when you press E at the gangway.
// Inside, the police can't see you (they wait outside and search), so hiding in a shop sheds stars.
import { addEntry, removeEntry } from './entrydoors.js';
import * as THREE from 'three';
import * as W from './world.js';
import { addBoxes, removeBoxes, makeBox } from './city/collide.js';
import { makeCharacter, randomLook, animateCharacter, placeCharacter, mat, disposeCharacter } from './character.js';
import { textTexture } from './util.js';
import { buildCarMesh, freeCarMesh, needType } from './carmodel.js';
import { stores, hallStore } from './economy.js';
import { buildShop } from './walkin.js';
import { furnish, BRANDS } from './furnstore.js';
import { Fit, seed } from './fit.js';
import { warmDecor } from './decor.js';
import * as fs from './fitshop.js';
import * as fc from './fitcasino.js';
import * as fc2 from './fitcasino2.js';
import { STORY } from './story/mode.js';
import * as fsp from './fitsport.js';
import { barberRoom, inkRoom } from './fitsalon.js';
import * as fb from './fitbiz.js';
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
// a lettered board: the shop's name in raised-looking letters on a shaded panel with a thin rim
const sign = (g, text, w, h, x, y, z, ry, bg, fg) => {
  const c = document.createElement('canvas'), H = Math.round((768 * h) / w); c.width = 768; c.height = H; const q = c.getContext('2d'), gr = q.createLinearGradient(0, 0, 0, H);
  q.fillStyle = bg; q.fillRect(0, 0, 768, H); gr.addColorStop(0, 'rgba(255,255,255,.16)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.28)'); q.fillStyle = gr; q.fillRect(0, 0, 768, H); q.strokeStyle = fg; q.globalAlpha = 0.55; q.lineWidth = 3; q.strokeRect(8, 8, 752, H - 16); q.globalAlpha = 1;
  let px = H * 0.66; const F = (n) => `900 ${n}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; q.font = F(px); const m = q.measureText(text).width; if (m > 700) q.font = F((px = (px * 700) / m)); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = 'rgba(0,0,0,.5)'; q.fillText(text, 384 + px * 0.05, H / 2 + px * 0.09); q.fillStyle = fg; q.fillText(text, 384, H / 2 + px * 0.04);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t })); o.position.set(x, y, z); o.rotation.y = ry; g.add(o); return o;
};
// casino floors with a layout of their own (store.layout), filled by their modules (casinorhythm.js, casinobalmys.js): the whole room as a generator like roomSteps, given what it needs from here
export const LAYOUTS = {};
const KIT = { scene: null, prize: 15, shared, neon, sign, get basic() { return basic; }, makeBox, addBoxes, makeCharacter, placeCharacter, randomLook, buildCarMesh, needType, mergeStatic };
const SIZES = { casino: [40, 30], cologne: [14, 12], rob: [16, 12], barber: [9.6, 9], tattoo: [9.6, 9] }; // (cologne: Eau Bro, story mode's cologne shop at SouthPark Mall)
// shared materials (cached so building and removing shops doesn't leak them)
const basics = new Map(), basic = (c) => basics.get(c) || basics.set(c, new THREE.MeshBasicMaterial({ color: c })).get(c);
const GLASS = new THREE.MeshStandardMaterial({ color: 0x9fc6d8, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.6, depthWrite: false });
const ROB_TEX = textTexture('$', { w: 128, h: 128, bg: '#2fbf4a', fg: '#ffffff', size: 100, border: '#ffffff' });
// outside: facade, awning, sign colours
const LOOK = { rob: [0xd8cfc0, 0xc62828, '#c62828'], guns: [0x6d5f52, 0x212121, '#b71c1c'], clothes: [0xeae2ec, 0xad1457, '#ad1457'], bar: [0x5a3a2a, 0x1b3d1f, '#14110f'], furniture: [0xe9e3d8, 0xd9622b, '#d9622b'] };
// Bar and casino props shared by every build (userData.keep: drop() leaves them alone), made on first use.
let S = null;
const keep = (x) => { x.userData.keep = true; return x; };
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return keep(t); }
// (main.js prewarmShaders: the shops' and casino's materials, compiled behind the loading pictures)
export const warmMats = () => [...warmDecor(), GLASS, basic(0xffffff), mat(0xffffff), ...Object.values(shared()).filter((m) => m?.isMaterial), ...(STORY ? [] : fc2.warmScreens())];
export const warmInst = () => [shared().glow];
function shared() {
  if (S) return S;
  const carpet = canvasTex(512, 512, (x) => { // (4 m of it: scrolls and medallions on deep red)
    x.fillStyle = '#4a0d1c'; x.fillRect(0, 0, 512, 512); const med = (cx, cy, r, a, b, c) => { for (let i = 0; i < 12; i++) { x.save(); x.translate(cx, cy); x.rotate(i * 0.5236); x.fillStyle = i % 2 ? a : b; x.beginPath(); x.ellipse(0, -r * 0.62, r * 0.17, r * 0.38, 0, 0, 7); x.fill(); x.restore(); } x.strokeStyle = c; x.lineWidth = 5; for (const q of [1.08, 0.3]) { x.beginPath(); x.arc(cx, cy, r * q, 0, 7); x.stroke(); } x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r * 0.12, 0, 7); x.fill(); };
    x.strokeStyle = '#641828'; x.lineWidth = 26; for (const k of [0, 1]) { x.beginPath(); x.moveTo(256, -40 + k * 0); x.lineTo(k ? 552 : -40, 256); x.lineTo(256, 552); x.stroke(); } x.strokeStyle = '#8f7030'; x.lineWidth = 4; for (const o of [0, 20, -20]) { x.beginPath(); x.moveTo(256, o); x.lineTo(512 - o, 256); x.lineTo(256, 512 - o); x.lineTo(o, 256); x.closePath(); x.stroke(); }
    med(256, 256, 104, '#1c2a50', '#7a2032', '#a07a30'); for (const [a, b] of [[0, 0], [512, 0], [0, 512], [512, 512]]) med(a, b, 74, '#7a2032', '#1c2a50', '#a07a30');
    for (let i = 0; i < 14000; i++) { x.fillStyle = i % 2 ? 'rgba(255,220,200,.045)' : 'rgba(0,0,0,.09)'; x.fillRect((i * 193) % 512, (i * 71 + (i >> 3)) % 512, 2, 3); }
  });
  carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping; carpet.anisotropy = 8;
  const sectors = (x, n, cols, r0, r1) => { for (let i = 0; i < n; i++) { x.fillStyle = cols(i); x.beginPath(); x.moveTo(64, 64); x.arc(64, 64, r1, (i / n) * 6.283, ((i + 1) / n) * 6.283); x.fill(); } if (r0) { x.fillStyle = '#c9a23a'; x.beginPath(); x.arc(64, 64, r0, 0, 7); x.fill(); } };
  const board = canvasTex(128, 128, (x) => {
    x.fillStyle = '#111'; x.fillRect(0, 0, 128, 128);
    sectors(x, 20, (i) => (i % 2 ? '#c62828' : '#2e7d32'), 0, 60); sectors(x, 20, (i) => (i % 2 ? '#111' : '#f3e5c0'), 0, 54);
    sectors(x, 20, (i) => (i % 2 ? '#c62828' : '#2e7d32'), 0, 36); sectors(x, 20, (i) => (i % 2 ? '#111' : '#f3e5c0'), 0, 31);
    x.fillStyle = '#2e7d32'; x.beginPath(); x.arc(64, 64, 7, 0, 7); x.fill(); x.fillStyle = '#c62828'; x.beginPath(); x.arc(64, 64, 3.5, 0, 7); x.fill();
  });
  const wheel = canvasTex(512, 512, (x) => { x.clearRect(0, 0, 512, 512); x.scale(4, 4); sectors(x, 37, (i) => (i === 0 ? '#1b8a3a' : i % 2 ? '#b71c1c' : '#111'), 0, 63); x.strokeStyle = '#d9b45a'; x.lineWidth = 0.6; for (let i = 0; i < 37; i++) { const a = (i / 37) * 6.283; x.beginPath(); x.moveTo(64 + Math.cos(a) * 38, 64 + Math.sin(a) * 38); x.lineTo(64 + Math.cos(a) * 63, 64 + Math.sin(a) * 63); x.stroke(); }
    const N = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26]; x.fillStyle = '#fff'; x.font = '700 5.4px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; N.forEach((n, i) => { x.save(); x.translate(64, 64); x.rotate(((i + 0.5) / 37) * 6.283 + 1.5708); x.fillText(String(n), 0, -56); x.restore(); });
    x.fillStyle = '#d9b45a'; x.beginPath(); x.arc(64, 64, 41, 0, 7); x.fill(); x.fillStyle = '#5a2e1a'; x.beginPath(); x.arc(64, 64, 39, 0, 7); x.fill(); for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#6a3820' : '#4a2414'; x.beginPath(); x.moveTo(64, 64); x.arc(64, 64, 38, i * 0.3927, i * 0.3927 + 0.3927); x.fill(); } x.fillStyle = '#d9b45a'; x.beginPath(); x.arc(64, 64, 13, 0, 7); x.fill(); });
  const std = (o) => keep(new THREE.MeshStandardMaterial(o));
  S = {
    carpet: std({ map: carpet, roughness: 1, vertexColors: true }), felt: std({ color: 0x1f6b35, roughness: 1 }), gold: std({ color: 0xd4af37, metalness: 0.8, roughness: 0.3, emissive: 0x3a2a00 }),
    wood: std({ color: 0x3e2418, roughness: 0.6 }), red: std({ color: 0x8e1b2b, roughness: 0.8 }), slot: std({ color: 0x2a1450, metalness: 0.4, roughness: 0.4 }), chrome: std({ color: 0xcfd8dc, metalness: 0.9, roughness: 0.2 }),
    board: keep(new THREE.MeshBasicMaterial({ map: board })), wheel: keep(new THREE.MeshBasicMaterial({ map: wheel, transparent: true })), glow: keep(new THREE.MeshBasicMaterial({ color: 0xffffff })),
    ring: keep(new THREE.TorusGeometry(1.1, 0.07, 6, 24)), bulb: keep(new THREE.SphereGeometry(0.11, 8, 6)), crystal: keep(new THREE.OctahedronGeometry(0.35)), ball: keep(new THREE.SphereGeometry(0.045, 8, 6)),
    cab: keep(new THREE.BoxGeometry(1, 1.9, 0.9)), screen: keep(new THREE.PlaneGeometry(0.7, 0.6)), topper: keep(new THREE.BoxGeometry(0.9, 0.25, 0.8)), seat: keep(new THREE.CylinderGeometry(0.22, 0.2, 0.08, 10)), pole: keep(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 6)),
    bottle: keep(new THREE.CylinderGeometry(0.05, 0.06, 0.3, 6)), half: keep(new THREE.CylinderGeometry(1.7, 1.7, 0.1, 20, 1, false, Math.PI / 2, Math.PI)), halfBase: keep(new THREE.CylinderGeometry(1.5, 1.5, 0.8, 20, 1, false, Math.PI / 2, Math.PI)),
    disc: keep(new THREE.CircleGeometry(1, 48)), pkRim: keep(new THREE.TorusGeometry(1, 0.09, 8, 40)),
    // the Lucky Wheel's face: 20 prizes (minigames/wheel.js)
    lucky: keep(new THREE.MeshBasicMaterial({ map: canvasTex(512, 512, (x) => {
      const P = [25000, 100, 500, 250, 1000, 100, 2500, 250, 500, 100, 5000, 250, 1000, 100, 500, 250, 2500, 100, 1000, 500], COL = { 100: '#3b6fb8', 250: '#2e8b57', 500: '#7a3fb0', 1000: '#c46a1b', 2500: '#b8141c', 5000: '#1b8a8a', 25000: '#d4af37' }, st = 6.2832 / 20;
      P.forEach((p, i) => { const a0 = -1.5708 + (i - 0.5) * st; x.fillStyle = COL[p]; x.beginPath(); x.moveTo(256, 256); x.arc(256, 256, 254, a0, a0 + st); x.closePath(); x.fill(); x.strokeStyle = '#f5e6b0'; x.lineWidth = 4; x.stroke(); x.save(); x.translate(256, 256); x.rotate(a0 + st / 2); x.fillStyle = p === 25000 ? '#3a1a00' : '#fff'; x.font = '900 32px "Barlow Condensed", "Arial Narrow", Arial'; x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText('$' + p.toLocaleString('en-US'), 236, 2); x.restore(); });
      const q = x.createRadialGradient(236, 236, 10, 256, 256, 74); q.addColorStop(0, '#fff2c0'); q.addColorStop(1, '#a87a1c'); x.fillStyle = q; x.beginPath(); x.arc(256, 256, 72, 0, 7); x.fill(); x.fillStyle = '#5a0f1a'; x.font = '900 34px Georgia, serif'; x.textAlign = 'center'; x.fillText('LUCKY', 256, 240); x.fillText('WHEEL', 256, 276);
    }) })),
    scent: std({ color: 0xffffff, roughness: 0.15, metalness: 0.2, emissive: 0x111111 }), // (Eau Bro's bottles: tinted per instance)
  };
  return S;
}
// the casino's moving parts, each frame while you're inside one (venues.js): LED strips cycling colour, the poker
// tables' rings, the roulette wheel turning, and the progressive jackpot board (the same climbing number for everyone:
// it's worked out from the clock)
let jpT = 0;
export function animateCasino(R, dt) {
  R?.tick?.(dt); // (a layout's own show)
  const sh = S; if (!sh) return;
  fc2.animateScreens(dt);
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
// the casino's carpet, with the lamps' light worked into it (on a landmark hall's bare stone it lies on top)
function carpetFloor(g, I, w, d, y) {
  const q = new THREE.PlaneGeometry(w - 0.3, d - 0.3, Math.round(w / 0.8), Math.round(d / 0.8)).rotateX(-Math.PI / 2).translate(0, y, 0), P = q.attributes.position.array, N = q.attributes.normal.array, C = new Float32Array(P.length).fill(1.1), U = q.attributes.uv.array;
  for (let i = 0; i < P.length; i += 3) { I.run?.(P, N, C, i, i, true); U[(i / 3) * 2] = P[i] / 2.6; U[(i / 3) * 2 + 1] = -P[i + 2] / 2.6; }
  q.setAttribute('color', new THREE.BufferAttribute(C, 3)); const m = new THREE.Mesh(q, shared().carpet); m.receiveShadow = true; m.name = 'casino carpet'; g.add(m); return m;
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

// What each kind of shop's room is made of: [surface, colour] for the floor, walls (all, or by side: s = the back), ceiling;
// dado = a lower wall band; amb / gain: how much of the light is even, how bright the lamps are
const STYLE = {
  rob: { floor: ['tile', 0xc9c3b6], wall: { all: ['plaster', 0xf0ebe0], s: ['plaster', 0xd8433c] }, base: ['rubber', 0x2a2c30], amb: 0.62 },
  guns: { floor: ['woodFloor', 0x8a6a4c], wall: ['plaster', 0x77806a], dado: [1.05, 'planks', 0x6e4a2e, undefined, ['wood', 0x3c2414]], base: ['wood', 0x3c2414], amb: 0.5 },
  clothes: { floor: ['woodFloor', 0xd2b48c], wall: { all: ['plaster', 0xf4efe6], s: ['plaster', 0xb8566f] }, ceil: ['plaster', 0xfbf9f4], base: ['wood', 0xf6f2ea], crown: ['wood', 0xf6f2ea], amb: 0.52 },
  furniture: { floor: ['concrete', 0xc9c5bc], wall: ['plaster', 0xf2efe8], ceil: ['plaster', 0x3a3c40], base: ['wood', 0x2b2b2e], amb: 0.52 },
  cologne: { floor: ['marbleDark', null], wall: ['plaster', 0x2f2a34], ceil: ['plaster', 0x1d1a20], base: ['steel', 0xd9b45a], crown: ['steel', 0xd9b45a], amb: 0.45, gain: 1.15 },
  bar: { floor: ['planks', 0x7a5236], wall: ['brickOld', null], ceil: ['planks', 0x4a3324], dado: [1.15, 'planks', 0x54301c, undefined, ['wood', 0x3a1f12]], base: ['wood', 0x2a170d], amb: 0.42, gain: 1.05 },
  barber: { floor: ['woodFloor', 0x7c5e42], wall: ['plaster', 0xd9d2c0], ceil: ['ceiling', null], dado: [1.05, 'tileSmall', 0x2c5a4a, undefined, ['wood', 0x3a2418]], base: ['wood', 0x3a2418], amb: 0.5 },
  tattoo: { floor: ['concrete', 0x5a5c62], wall: { all: ['plaster', 0x3a3a42], w: ['brickOld', null] }, ceil: ['plaster', 0x26262c], base: ['powder', 0x111113], amb: 0.5, gain: 1.1 },
  casino: { wall: ['plaster', 0x5a1a2c], ceil: ['plaster', 0x23101a], dado: [1.2, 'wood', 0x4a2616, undefined, ['steel', 0xd9b45a]], base: ['steel', 0xd9b45a], crown: ['steel', 0xd9b45a], amb: 0.5 },
  jewel: { floor: ['marble', 0xa89f94], wall: { all: ['plaster', 0xb9b2bd], s: ['plaster', 0x26223a] }, ceil: ['plaster', 0xf4f0ea], dado: [0.95, 'wood', 0x2a1c22, undefined, ['steel', 0xd9b45a]], base: ['steel', 0xd9b45a], crown: ['steel', 0xd9b45a], amb: 0.52 },
  pawn: { floor: ['planks', 0x8a6446], wall: { all: ['plaster', 0xa99a72], s: ['plaster', 0x5a2a20] }, dado: [1.0, 'planks', 0x54361f, undefined, ['wood', 0x2e1a0e]], base: ['wood', 0x2e1a0e], amb: 0.52 },
  biz: { floor: ['concrete', null], wall: ['plaster', 0xd8d4ca], base: ['rubber', 0x2a2c30], amb: 0.52 },
};
// the shop's own way in: a door set that opens for whoever comes (entrydoors.js); x, z in the room, local -z is the street
function shopDoor(g, x, z, o) { const c = Math.cos(g.rotation.y), n = Math.sin(g.rotation.y), id = `st${Math.round(g.position.x * 10)}_${Math.round(g.position.z * 10)}`; g.userData.entry = addEntry({ id, x: g.position.x + x * c + z * n, z: g.position.z - x * n + z * c, h: g.rotation.y + Math.PI, y: g.position.y + 0.005, kind: 'swing', deep: 0.12, dz: -0.06, mat: false, ...o }); }
// The shop front on its own lot: masonry piers, a panelled stall riser, tall glazing, a transom, a lit fascia with the name,
// a canopy, lamps, a parapet with a coping; brick / block sides and back
function storefront1(F, g, store, kind, w, d, front, cb) {
  const [, awn, signBg] = (kind === 'furniture' && BRANDS[store.name]) || LOOK[kind], L = w / 2 - 1.1, z0 = -d / 2, v = Math.abs(Math.round(store.x * 3 + store.z * 5)) % 4;
  const wallM = kind === 'bar' ? ['brickOld', null] : kind === 'guns' ? ['brick', 0x8a7f74] : kind === 'clothes' || kind === 'furniture' ? ['plaster', [0xe9e2d4, 0xd9dcd8, 0xe4d6c4, 0xcfd4d6][v]] : [['brick', null], ['brick', 0xb99a7a], ['concrete', 0xd8d2c4], ['brick', 0x9a6a54]][v], trim = kind === 'bar' ? ['wood', 0x1f3a26] : kind === 'guns' ? ['wood', 0x2a1a10] : ['powder', 0x2b2e33];
  F.nb = true;
  for (const side of [-1, 1]) {
    const cx = side * (1.1 + L / 2), gx = side * (1.2 + (L - 0.1) / 2);
    F.box(cx, 0.29, z0 - 0.02, L, 0.58, 0.26, trim[0], trim[1], { bevel: 0.006 }); const n = Math.max(1, Math.round(L / 1.5)); for (let i = 0; i < n; i++) F.box(side * 1.1 + (side * (i + 0.5) * L) / n, 0.3, z0 - 0.155, L / n - 0.16, 0.36, 0.018, trim[0], trim[1], { bevel: 0.008 });
    F.box(cx, 0.6, z0 - 0.02, L, 0.05, 0.34, 'concrete', 0xb9b5aa, { bevel: 0.01 }); F.pane(gx, 1.62, z0, L - 0.1, 1.98); for (let i = 0; i <= n; i++) F.box(side * 1.15 + (side * i * (L - 0.1)) / n, 1.62, z0, 0.05, 2.0, 0.09, trim[0], trim[1], { bevel: 0.005 }); F.box(cx, 2.2, z0, L - 0.05, 0.045, 0.08, trim[0], trim[1], { bevel: 0.004 });
    front(Math.min(side * 1.1, side * (w / 2 - 0.15)), Math.max(side * 1.1, side * (w / 2 - 0.15)), 0, 0.58); front(Math.min(side * 1.1, side * (w / 2 - 0.15)), Math.max(side * 1.1, side * (w / 2 - 0.15)), 2.66, 4.1);
    F.box(side * 1.1, 1.3, z0, 0.12, 2.6, 0.34, trim[0], trim[1]); // door frame
    cb(cx, z0 - 0.15, 0, 1, 0.3, L / 2, 6); // thinner than the others so the glass isn't fenced off outside
    F.box(side * (w / 2 + 0.3), 2.42, z0 - 0.06, 0.62, 4.84, 0.44, wallM[0], wallM[1], { bevel: 0.012 }).box(side * (w / 2 + 0.3), 0.22, z0 - 0.07, 0.68, 0.44, 0.5, 'concrete', 0xb9b5aa, { bevel: 0.015 }).box(side * (w / 2 + 0.3), 4.6, z0 - 0.07, 0.7, 0.14, 0.52, 'concrete', 0xcfcabd, { bevel: 0.015 }); // corner piers
    F.tube([[side * (w / 2 - 1.6), 4.42, z0 - 0.3], [side * (w / 2 - 1.6), 4.62, z0 - 0.5], [side * (w / 2 - 1.6), 4.5, z0 - 0.78]], 0.018, 'powder', 0x1b1b1b, 10, 6).geo(new THREE.CylinderGeometry(0.05, 0.17, 0.16, 14, 1, true), side * (w / 2 - 1.6), 4.43, z0 - 0.8, 'powder', 0x1b1b1b).glowBall(side * (w / 2 - 1.6), 4.4, z0 - 0.8, 0.045, 0xffe2b0);
  }
  front(-1.1, 1.1, 2.66, 4.1); F.box(0, 2.63, z0, 2.32, 0.1, 0.34, trim[0], trim[1]);
  F.box(0, 3.62, z0 - 0.02, w - 0.02, 1.94, 0.28, wallM[0], wallM[1], { bevel: 0 }).box(0, 3.62, z0 - 0.2, w - 0.9, 1.3, 0.1, trim[0], trim[1], { bevel: 0.012 }).box(0, 2.72, z0 - 0.2, w - 0.1, 0.1, 0.2, 'concrete', 0xcfcabd, { bevel: 0.012 }); // over the glass: the wall, the fascia, a string course
  F.box(0, 2.42, d / 2 + 0.62, w + 1.3, 4.84, 0.12, wallM[0], wallM[1], { bevel: 0 }); for (const s of [-1, 1]) F.box(s * (w / 2 + 0.62), 2.42, 0.32, 0.12, 4.84, d + 0.44, wallM[0], wallM[1], { bevel: 0 });
  F.box(0, 4.85, 0.24, w + 1.2, 0.06, d + 0.7, 'gravel', 0x6f6d68, { bevel: 0 }); for (const s of [-1, 1]) F.box(s * (w / 2 + 0.6), 4.96, 0.22, 0.32, 0.12, d + 1.3, 'concrete', 0xcfcabd, { bevel: 0.012 }); F.box(0, 4.965, z0 - 0.1, w + 1.52, 0.13, 0.46, 'concrete', 0xcfcabd, { bevel: 0.012 }).box(0, 4.96, d / 2 + 0.62, w + 0.88, 0.12, 0.32, 'concrete', 0xcfcabd, { bevel: 0.012 }).box(0, 4.78, z0 - 0.03, w, 0.3, 0.26, wallM[0], wallM[1], { bevel: 0 });
  F.box(0, -1.55, 0.2, w + 1.3, 3.0, d + 1.0, 'concreteWorn', 0xa9a59b, { bevel: 0 }).box(0, -0.055, z0 - 0.38, 2.6, 0.09, 0.62, 'concrete', 0xb9b5aa, { bevel: 0.015 }); // foundation, the step at the door
  F.box(-w * 0.2, 5.25, d * 0.18, 1.5, 0.75, 1.2, 'corrugated', 0xc9ccce, { bevel: 0.01 }); // the air conditioner on the roof
  // the canopy over the door: a striped cloth on a frame
  const n = 9, aw = 3.3, C2 = kind === 'bar' || kind === 'guns' ? 0x2a2a2a : 0xf4efe4; for (let i = 0; i < n; i++) F.box(-aw / 2 + ((i + 0.5) * aw) / n, 2.98, z0 - 0.86, aw / n, 0.022, 1.36, 'fabric', i % 2 ? C2 : awn, { rx: -0.34, bevel: 0 }).box(-aw / 2 + ((i + 0.5) * aw) / n, 2.665, z0 - 1.505, aw / n, 0.18, 0.014, 'fabric', i % 2 ? C2 : awn, { bevel: 0 });
  shopDoor(g, 0, z0, { w: 2.08, dh: 2.46, col: trim[1], leaf: kind === 'bar' ? { col: 0x1f3a26, wood: true, metal: 0xc9a45a } : kind === 'guns' ? { col: 0x2a1a10, metal: 0xb0b4b8 } : null });
  if (kind === 'rob') { F.print(-1.75 - L * 0.1, 1.05, z0 - 0.012, 0.6, 0.6, 'po:fizz', 0xffffff, Math.PI).print(L * 0.5 + 1.1, 1.05, z0 - 0.012, 0.62, 0.62, 'po:chipsad', 0xffffff, Math.PI).print(-w / 2 + 0.9, 1.0, z0 - 0.012, 0.8, 0.4, 'lottosign', 0xffffff, Math.PI); }
  if (kind === 'clothes') F.print(-L * 0.5 - 1.1, 2.32, z0 - 0.012, 1.0, 0.2, 'sale', 0xffffff, Math.PI);
  F.nb = false;
  sign(g, store.name.toUpperCase(), Math.min(w - 2, 9), 1.02, 0, 3.62, z0 - 0.262, Math.PI, signBg, '#ffffff');
  if (kind === 'rob') { const t = new THREE.Sprite(new THREE.SpriteMaterial({ map: ROB_TEX, transparent: true, opacity: 0.9 })); t.scale.set(1.1, 1.1, 1); t.position.set(0, 5.8, z0); g.add(t); store.tag = t; } // faded while the till is empty (economy.js)
  fs.mat(F, 0, z0 + 0.85, 1.9, 1.1);
}
// the corner store: three runs of shelving, the coolers down the right wall, coffee at the back, magazines, an ice chest
function* robShop(I, store, w, d, rnd, S, solid, cxx, cL, back, person, sign, g) {
  const L = d * 0.5, liquor = store.sub === 'liquor' || /liquor/i.test(store.name || ''), sets = liquor ? [[['liquor', 'liquor'], ['beer', 'liquor']], [['liquor', 'chips'], ['liquor', 'liquor']], [['liquor', 'liquor'], ['chips', 'candy']]] : [[['chips', 'grocery', 'tins', 'grocery'], ['grocery', 'chips', 'grocery', 'tins']], [['candy', 'chips', 'grocery'], ['chips', 'candy', 'chips']], [['house', 'grocery', 'house'], ['auto', 'house', 'tins', 'chips']]];
  for (let r = 0; r < 3; r++) { const sx = -w / 2 + 3 + r * 2.6; S(sx, -0.5, Math.PI / 2, () => fs.gondola(I, L, sets[r], rnd)); S(sx, -0.5 - L / 2 - 0.02, Math.PI, () => fs.endcap(I, r === 1 ? 'candy' : 'chips', rnd, r === 1 ? 'sale' : 'lottosign')); solid(sx, -0.5, 0.45, L / 2, 2); } yield;
  S(w / 2 - 0.15, -0.5, -Math.PI / 2, () => fs.cooler(I, d * 0.7, rnd, { sign: liquor ? 'beercave' : 'cold', sets: liquor ? ['beer', 'beer', 'liquor'] : ['soda', 'soda', 'water', 'milk', 'beer', 'beer'] })); solid(w / 2 - 0.55, -0.5, 0.42, d * 0.35, 2.2); yield;
  S(cxx, back, Math.PI, () => fs.backWall(I, cL + 0.3, rnd, { set: liquor ? 'liquor' : 'cigs' })); solid(cxx, back - 0.2, cL / 2 + 0.15, 0.2, 1); yield;
  const cb0 = store.sub === 'fuel' ? -w / 2 + 2.05 : -w / 2 + 0.2, cb1 = cxx - cL / 2 - 0.35, bl = Math.min(3.8, cb1 - cb0 - 0.1), bxx = cb1 - bl / 2 - 0.05;
  if (!liquor && bl > 2) { S(bxx, back, Math.PI, () => fs.coffeeBar(I, bl, rnd)); solid(bxx, back - 0.32, bl / 2, 0.33, 1.4); } else if (liquor) { S(bxx, back, Math.PI, () => fs.wallShelf(I, bl, rnd, [[0.12, 'liquor'], [0.55, 'liquor'], [0.98, 'liquor'], [1.41, 'liquor']])); solid(bxx, back - 0.18, bl / 2, 0.18, 2); }
  S(-w / 2 + 0.15, -1.2, Math.PI / 2, () => fs.magRack(I, 3.0, rnd)); solid(-w / 2 + 0.3, -1.2, 0.16, 1.5, 1.5); S(-w / 2 + 0.15, 1.7, Math.PI / 2, () => fs.wallShelf(I, 2.2, rnd, [[0.12, 'house'], [0.55, 'auto'], [0.98, 'auto'], [1.41, 'gungear']], { name: 'powder', col: 0x3a3d42, back: 0xe7e3d8 })); solid(-w / 2 + 0.33, 1.7, 0.18, 1.1, 2); yield;
  S(3.4, -d / 2 + 0.2, 0, () => fs.iceChest(I, 1.7, rnd)); solid(3.4, -d / 2 + 0.55, 0.85, 0.36, 0.9); S(-3.4, -d / 2 + 0.2, 0, () => fs.sodaStack(I, rnd, 4, 5)); solid(-3.4, -d / 2 + 0.34, 0.85, 0.15, 0.7); yield;
  S(3.45, -2.3, 0.4, () => fs.iceTub(I, rnd)); solid(3.45, -2.3, 0.42, 0.42, 0.9); for (const r of [0, Math.PI]) S(3.45, 0.35 + (r ? 0.29 : -0.29) * 0, r, () => fs.sodaStack(I, rnd, 3, 6)); solid(3.45, 0.35, 0.65, 0.3, 0.9); yield;
  fs.trashCan(I, 1.75, -d / 2 + 0.5); yield;
  for (const [x, z, ry, c, pw, ph] of [[-w / 2 + 0.15, -1.2, Math.PI / 2, 'po:fizz', 0.9, 0.9], [-w / 2 + 0.15, 0.1, Math.PI / 2, 'po:chipsad', 0.9, 0.9], [-w / 2 + 0.15, -2.5, Math.PI / 2, 'po:beer1', 0.9, 0.9]]) fs.poster(I, x, 2.35 + (c === 'po:chipsad' ? 0.02 : 0), z, c, pw, ph, ry); yield;
  S(cxx - cL / 2 - 0.02, back, Math.PI, () => I.pack(0, 2.75, 0.025, 0.7, 0.35, 0.04, 'smile')); S(cxx + cL / 2 - 0.1, back, Math.PI, () => I.box(0, 2.72, 0.02, 0.44, 0.44, 0.04, 'powder', 0x1b1b1b).print(0, 2.72, 0.045, 0.38, 0.38, 'clock')); yield;
  sign(g, store.name.toUpperCase(), 5.4, 0.7, w * 0.18, 3.55, d / 2 - 0.17, Math.PI, '#c62828', '#ffffff'); yield;
  for (let i = 0; i < 1 + Math.floor(Math.random() * 2); i++) person(randomLook(), -w / 2 + 4.3 + i * 2.6, -1 + Math.random() * 2, Math.random() * 6, 'browse'); yield;
}
// the jeweller's and the pawn shop: robbery.js stands the cases that break; this is the room round them
function* pawnShop(I, store, w, d, rnd, S, solid, cxx, cL, back, sub) {
  if (sub === 'jewel') {
    S(cxx, back, Math.PI, () => { I.box(0, 1.6, 0.03, cL + 0.4, 2.6, 0.06, 'marble', null); for (let i = 0; i < 5; i++) { const x = -cL / 2 + ((i + 0.5) * cL) / 5; I.box(x, 1.75, 0.1, cL / 5 - 0.2, 1.3, 0.12, 'wood', 0x15100d, { bevel: 0.012 }).lit(x, 1.75, 0.163, cL / 5 - 0.32, 1.18, 'white', 0xf4e2bc); for (const y of [1.4, 1.75, 2.1]) { I.box(x, y, 0.2, cL / 5 - 0.32, 0.014, 0.08, 'steel', 0xd9b45a, { bevel: 0 }); for (let k = 0; k < 4; k++) I.lathe([[0.001, 0], [0.028, 0], [0.034, 0.09], [0.022, 0.14], [0.03, 0.16], [0.001, 0.17]], x - 0.24 + k * 0.16, y + 0.008, 0.2, 'fabric', 0x14161f, 10).geo(new THREE.TorusGeometry(0.03, 0.005, 5, 12), x - 0.24 + k * 0.16, y + 0.12, 0.228, 'steel', k % 2 ? 0xe8c45a : null, { rx: 0.4 }); } } }); yield;
    I.box(0, 0.008, -0.8, 2.4, 0.014, d - 4.2, 'carpetDeep', 0x23305a, { bevel: 0.004 }); for (const x of [-w / 2 + 0.6, w / 2 - 0.6]) { fs.plant(I, x, -d / 2 + 0.8, 1.7, { kind: 'spike', pot: 0x1b1b1f, potR: 0.22 }); solid(x, -d / 2 + 0.8, 0.22, 0.22, 0.5); } yield;
    for (const s of [-1, 1]) for (const z of [-3, 0.4]) S(s * (w / 2 - 0.15), z, -s * Math.PI / 2, () => { I.box(0, 1.9, 0.02, 1.5, 1.2, 0.04, 'steel', 0xd9b45a, { bevel: 0.01 }).print(0, 1.9, 0.046, 1.4, 1.1, s > 0 ? 'po:abstract' : 'po:lock'); }); yield;
    for (const [x, z] of [[-4.5, -1], [4.2, -1], [0, -2.5]]) { chand(I, x, z, 4.1); } yield;
  } else {
    S(cxx - 0.2, back, Math.PI, () => fs.wallShelf(I, cL + 0.2, rnd, [[0.12, 'shoes'], [0.62, 'auto'], [1.04, 'ammo'], [1.46, 'house']], { d: 0.34, h: 1.75 })); S(w / 2 - 0.15, -1.6, -Math.PI / 2, () => { fs.wallShelf(I, 5.6, rnd, [[0.12, 'house'], [0.55, 'shoes'], [0.98, 'gungear'], [1.41, 'mags']], { d: 0.42 }); }); solid(w / 2 - 0.36, -1.6, 0.22, 2.8, 2); yield;
    S(w / 2 - 0.15, -1.6, -Math.PI / 2, () => { for (let i = 0; i < 4; i++) fs.tv(I, -2 + i * 1.3, 2.55, 0, 0, 1.05, ['tv:news', 'tv:game', 'tv:menu', 'cctv'][i]); }); yield;
    for (let i = 0; i < 3; i++) S(-0.8 + i * 1.7, -2.4, 0, () => { fs.displayTable(I, 1.4, 0.8, rnd); solid(-0.8 + i * 1.7, -2.4, 0.7, 0.4, 0.85); }); yield;
    // (what came in this week, on a low stand: a jukebox, loudspeakers, a tool chest, a pressure washer, a compressor)
    I.box(-3.3, 0.05, 0.9, 2.9, 0.1, 2.3, 'wood', 0x3a2416, { bevel: 0.012 }).box(-3.3, 0.104, 0.9, 2.76, 0.012, 2.16, 'carpet', 0x7a1f26, { bevel: 0 }); I.at(0, 0, 0, () => { fs.jukebox(I, -3.3, 1.5, Math.PI); I.at(-4.35, 1.45, Math.PI, () => fb.speaker(I, 0.7, 1.9, 0.5)); I.at(-2.25, 1.45, Math.PI, () => fb.speaker(I, 0.7, 1.9, 0.5)); I.at(-4.2, 0.35, Math.PI, () => fs.toolChest(I, 0.9, 0xb3261e, { h: 0.85 })); I.at(-3.2, 0.35, 0.5, () => fb.pressureWasher(I)); fs.compressor(I, -2.3, 0.4, 0.2, 0x2a5fa8); }, 0.11); solid(-3.3, 0.9, 1.45, 1.15, 1.2); yield;
    for (const [z, c] of [[-3.2, 'po:jazz'], [-1.2, 'po:rights'], [0.8, 'po:deer']]) fs.poster(I, -w / 2 + 0.15, 2.3, z, c, 0.9, 0.9, Math.PI / 2, 0x6a4a1a); yield;
  }
}
function chand(I, x, z, top, r = 0.5, y = 2.95) { I.cyl(x, (top + y) / 2, z, 0.012, top - y, 'steel', 0xd9b45a, { seg: 8 }).cyl(x, top - 0.015, z, 0.09, 0.03, 'steel', 0xd9b45a, { seg: 16 }); for (const [k, yy] of [[1, y], [0.6, y + 0.22]]) { I.geo(new THREE.TorusGeometry(r * k, 0.022, 8, 32), x, yy, z, 'steel', 0xd9b45a, { rx: Math.PI / 2 }); const n = Math.round(12 * k); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; I.glowBall(x + Math.cos(a) * r * k, yy + 0.05, z + Math.sin(a) * r * k, 0.03, 0xfff0c8, 8).ball(x + Math.cos(a + 0.2) * r * k, yy - 0.06, z + Math.sin(a + 0.2) * r * k, 0.02, 'powder', 0xf4f8ff, { sy: 2, seg: 6, seg2: 4 }); } for (let i = 0; i < 4; i++) I.rod([x, yy + 0.16, z], [x + Math.cos(i * 1.571) * r * k, yy, z + Math.sin(i * 1.571) * r * k], 0.007, 'steel', 0xd9b45a, 5); } I.lamp(x, y - 0.1, z, 0xffe6b8, 1.1, 2.6); }
// the gun store: guns on every wall, glass cases, ammunition, a deer
function* gunShop(I, store, w, d, rnd, S, solid, cxx, cL, back, sign, g) {
  S(0, back, Math.PI, () => { I.at(-cxx, 0, 0, () => fs.gunWall(I, cL + 0.6, { y0: 1.2, H: 1.75 })); const L2 = w / 2 + cxx - cL / 2 - 0.9; I.at(w / 2 - 0.45 - L2 / 2, 0, 0, () => { fs.gunWall(I, L2, { y0: 1.2, H: 1.75, off: 5 }); fs.gunCase(I, 0.001 + L2, { off: 4 }); }); }); yield;
  // (the case under the left-hand wall of guns stands against the wall)
  const L2 = w / 2 + cxx - cL / 2 - 0.9, x2 = -(w / 2 - 0.45 - L2 / 2); void x2;
  S(-w * 0.25, -1, 0, () => fs.gunCase(I, w * 0.3)); solid(-w * 0.25, -1, w * 0.15, 0.45, 1.05); yield;
  S(w / 2 - 0.15, -1.2, -Math.PI / 2, () => { fs.wallShelf(I, 5.4, rnd, [[0.12, ['ammo', 'ammo']], [0.5, ['ammo', 'ammo']], [0.86, ['ammo', 'gungear']], [1.24, ['ammo', 'ammo']], [1.6, ['gungear', 'ammo']]], { d: 0.34, k: 1.15 }); fs.poster(I, -1.6, 2.6, 0, 'po:target', 0.85, 0.85); fs.poster(I, -0.4, 2.6, 0, 'po:bull', 0.85, 0.85); fs.poster(I, 1.6, 2.6, 0, 'po:rights', 0.95, 0.85); }); solid(w / 2 - 0.33, -1.2, 0.18, 2.7, 2); yield;
  S(-w / 2 + 0.15, -1.4, Math.PI / 2, () => { fs.pegs(I, 4.6, rnd, 'gungear', 0.55, 1.65); fs.poster(I, -1.2, 2.75, 0, 'po:deer', 0.85, 0.85); }); S(-w / 2 + 0.15, 0.4, Math.PI / 2, () => fs.deerHead(I, 2.75)); yield;
  S(2.6, -1.7, 0, () => { fs.gondola(I, 2.4, [['ammo', 'ammo'], ['ammo', 'gungear']], rnd, { h: 1.35 }); }); solid(2.6, -1.7, 1.2, 0.4, 1.4); yield;
  for (let i = 0; i < 2; i++) S(5.3 + i * 0.95 - 0.4, -d / 2 + 0.22, 0, () => gunSafe(I)); solid(5.4, -d / 2 + 0.55, 1.0, 0.35, 1.6); yield;
  S(-4.6, -d / 2 + 0.55, 0, () => fs.rail(I, 2.4, 1.6, rnd, { kinds: ['coat', 'coat', 'shirt'] })); solid(-4.6, -d / 2 + 0.55, 1.2, 0.3, 1.6); yield;
  S(cxx + cL / 2 + 0.25, back, Math.PI, () => I.pack(0, 2.0, 0.02, 0.8, 0.4, 0.03, 'gunrules')); yield;
  sign(g, 'ARNETT ARMS', 6, 0.72, cxx, 3.55, d / 2 - 0.17, Math.PI, '#7a1414', '#ffffff'); yield;
}
function gunSafe(I) { I.box(0, 0.78, 0.33, 0.84, 1.52, 0.62, 'powder', 0x20342a, { bevel: 0.02 }).box(0, 0.79, 0.65, 0.74, 1.4, 0.03, 'powder', 0x2a4436, { bevel: 0.012 }).cyl(0.2, 0.86, 0.68, 0.055, 0.03, 'steel', null, { rx: Math.PI / 2, seg: 20 }); for (let i = 0; i < 5; i++) I.rod([-0.05, 0.86, 0.71], [-0.05 + Math.cos(i * 1.257) * 0.1, 0.86 + Math.sin(i * 1.257) * 0.1, 0.71], 0.009, 'steel', 0xd9b45a, 6); I.cyl(-0.05, 0.86, 0.69, 0.025, 0.05, 'steel', 0xd9b45a, { rx: Math.PI / 2, seg: 12 }); return I.block(0, 0.33, 0.42, 0.31, 1.54); }
// the clothes store: rails either side of the aisle, mannequins in the window, pigeonholes, shoes, fitting rooms, mirrors
function* clothesShop(I, store, w, d, rnd, S, solid, cxx, cL, back, sign, g, person) {
  for (const x of [-6.6, -3.6, 3.6, 6.6]) { S(x, -d / 2 + 4.5, Math.PI / 2, () => fs.rail(I, 4, 1.62, rnd, { kinds: x < 0 ? ['shirt', 'coat', 'pants'] : ['dress', 'shirt', 'coat', 'pants'] })); cb0(solid, x, -d / 2 + 4.5); } yield; // racks either side of an aisle from the door to the counter
  const Wd = [[-6.3, 0x24364f, 0xd8c9a8, true], [-3.4, 0xb23a48, 0x1f1f24, false], [3.4, 0xd8a13a, 0x24364f, false], [6.3, 0x3f5d45, 0x6a4a3a, true]]; for (const [x, a, b, c] of Wd) { fs.mannequin(I, x, -d / 2 + 1.0, Math.PI + (x > 0 ? 0.3 : -0.3), a, b, rnd, { coat: c }); solid(x, -d / 2 + 1.0, 0.38, 0.38, 1.8); }
  fs.mirrorPanel(I, w / 2 - 0.15, 1, -Math.PI / 2, 1.3, 2.3, 0xc9a45a); fs.mirrorPanel(I, -w / 2 + 0.15, 1.1, Math.PI / 2, 1.0, 2.2, 0xc9a45a); yield;
  S(-w / 2 + 0.15, -2.3, Math.PI / 2, () => { fs.cubby(I, 5.0, rnd); fs.poster(I, -1.3, 2.9, 0, 'po:fash1', 1.1, 1.1, 0, 0xf4efe6); fs.poster(I, 1.3, 2.9, 0, 'po:fash3', 1.1, 1.1, 0, 0xf4efe6); }); solid(-w / 2 + 0.36, -2.3, 0.2, 2.5, 2.1); yield;
  S(w / 2 - 0.15, -2.6, -Math.PI / 2, () => { fs.cubby(I, 5.0, rnd, { shoes: true }); fs.poster(I, 0, 2.9, 0, 'po:fash2', 1.1, 1.1, 0, 0xf4efe6); }); solid(w / 2 - 0.36, -2.6, 0.2, 2.5, 2.1); yield;
  // three fitting rooms along the back on the left
  const x0 = -w / 2 + 0.7, fw = 1.25; for (let i = 0; i <= 3; i++) I.box(x0 + i * fw, 1.15, back - 0.55, 0.06, 2.3, 1.1, 'wood', 0xf0e8da); I.box(x0 + 1.5 * fw, 2.38, back - 1.08, 3 * fw + 0.16, 0.16, 0.08, 'wood', 0xf0e8da); for (let i = 0; i < 3; i++) { fs.curtain(I, x0 + (i + 0.5) * fw, back - 1.0, fw - 0.12, 2.24, 0x8a2f4a, { ry: Math.PI, open: i === 1 ? 0.45 : 0.04 }); I.box(x0 + (i + 0.5) * fw, 0.44, back - 0.18, fw - 0.1, 0.05, 0.34, 'wood', 0xc9a478); } solid(x0 + 1.5 * fw, back - 0.55, 1.5 * fw + 0.05, 0.56, 2.3); S(x0 + 1.5 * fw, back - 1.13, Math.PI, () => I.pack(0, 2.62, 0.0, 1.0, 0.32, 0.04, 'fitting', 0xffffff, 0x241c28)); I.block(x0 + 1.5 * fw, back - 0.55, 1.5 * fw, 0.55, 2.3);
  S(cxx, back, Math.PI, () => { fs.cubby(I, cL - 1, rnd, { h: 1.7, d: 0.34 }); }); solid(cxx, back - 0.17, cL / 2 - 0.5, 0.18, 1.7); yield;
  for (const z of [-2.4, 0.4]) { S(z < 0 ? -1.95 : 1.95, z, Math.PI / 2, () => fs.displayTable(I, 1.5, 0.72, rnd)); solid(z < 0 ? -1.95 : 1.95, z, 0.36, 0.75, 0.85); } yield;
  sign(g, store.name.toUpperCase(), 7, 0.8, cxx, 3.05, d / 2 - 0.17, Math.PI, '#ad1457', '#ffffff'); yield;
  person(randomLook(), -w / 2 + 4.0, -d / 2 + 5, 1, 'browse'); yield;
}
const cb0 = (solid, x, z) => solid(x, z, 0.3, 2, 1);
// a dartboard in its cabinet on a wall facing the door, the scoreboard, the line on the floor
function cueRack(I, x, z) { I.at(x, z, Math.PI, () => { I.box(0, 1.45, 0.02, 0.8, 0.12, 0.04, 'wood', 0x3a1f12).box(0, 0.7, 0.05, 0.8, 0.08, 0.1, 'wood', 0x3a1f12); for (let i = 0; i < 6; i++) I.geo(new THREE.CylinderGeometry(0.006, 0.014, 1.42, 8), -0.32 + i * 0.128, 1.45, 0.056, 'wood', [0xd8b070, 0x7a3a1a, 0xc89a5a][i % 3]); }); }
function restDoor(I, x, z) { I.at(x, z, Math.PI, () => { I.box(0, 1.05, 0.02, 0.92, 2.1, 0.04, 'wood', 0x4a2a18, { bevel: 0.006 }); for (const [y, h] of [[0.55, 0.7], [1.5, 0.85]]) I.box(0, y, 0.045, 0.66, h, 0.014, 'wood', 0x5a3420, { bevel: 0.006 }); for (const s of [-1, 1]) I.box(s * 0.51, 1.09, 0.03, 0.1, 2.18, 0.06, 'wood', 0x2a170d); I.box(0, 2.18, 0.03, 1.12, 0.1, 0.06, 'wood', 0x2a170d).ball(0.36, 1.02, 0.075, 0.03, 'steel', 0xd9a93f).pack(0, 2.4, 0.02, 0.56, 0.28, 0.03, 'restroom'); }); }

// Build a store's room at (x, y, z) turned by rot (local -z is the door side). under: the casino's hidden room.
// bare: furniture and people only (a landmark hall: the shell is modelled in the landmark's GLB).
function buildRoom(...a) { const it = roomSteps(...a); for (;;) { const r = it.next(); if (r.done) return r.value; } }
// In steps, so the shops you drive past are put together over many frames (updateRoom: `job`) instead of in one long one.
function* roomSteps(store, x, y, z, rot, under, bare) {
  const st = store; if (st.layout && LAYOUTS[st.layout]) { KIT.scene = scene; return yield* LAYOUTS[st.layout](store, x, y, z, rot, under, bare, KIT); }
  const kind = store.kind, [w, d] = store.w ? [store.w, store.d] : store.size || SIZES[kind]; // (size: a business room, biz.js)
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot; g.visible = false; scene.add(g); // (shown once it's finished)
  const cs = Math.cos(rot), sn = Math.sin(rot), wx = (lx, lz) => x + lx * cs + lz * sn, wz = (lx, lz) => z - lx * sn + lz * cs;
  const boxes = [];
  // a collision box given in room coordinates
  const cb = (lx, lz, ux, uz, hu, hv, h) => boxes.push(makeBox(wx(lx, lz), wz(lx, lz), ux * cs + uz * sn, -ux * sn + uz * cs, hu, hv, y - 1, h));
  const wall = (cx, cz, ux, uz, len) => cb(cx, cz, ux, uz, 0.4, len / 2, 6);
  // shell: floor, ceiling, four walls (the door is on the -z wall)
  // inside: a room inside a real building (a 1:1 town's region model, economy.js insideStore): no facade of its own, just the
  // walls' inner faces, a ceiling under the shop front's transom and a glazed doorway in the shop window cut out of the model
  const ins = store.inside, CH = ins ? 3.9 : 4.2;
  const cas = kind === 'casino', biz = kind === 'biz', rnd = seed(Math.round(store.x * 7 + store.z * 13) + 3); // (the same goods on the shelves for everyone)
  // F: the building itself, seen from the street; I: what's inside, only drawn when you're near. They share lamps and shadows
  const F = new Fit(), I = new Fit(), ST = STYLE[store.sub] || STYLE[kind] || STYLE.rob, RH = CH - 0.1; I.share(F);
  const solid = (lx, lz, hx, hz, h) => { cb(lx, lz, 1, 0, hx, hz, h + 1); };
  if (!bare) {
    
    F.shell({ w: w - 0.3, d: d - 0.3, h: RH, y: ins && !cas ? 0.02 : 0, floor: cas || biz ? null : ST.floor, wall: ST.wall, ceil: biz ? null : ST.ceil, dado: ST.dado, base: ST.base, crown: ST.crown, sides: biz ? '' : under ? 'nsew' : 'sew' }); // (a business dresses its own walls, biz.js)
    if (!ins) { wall(0, d / 2 + 0.4, 0, -1, w); wall(w / 2 + 0.4, 0, -1, 0, d); wall(-w / 2 - 0.4, 0, 1, 0, d); }
    else { // thinner, round the corners, 0.2 m past the building's walls (a party wall's neighbour may be a walk-in shop too)
      cb(0, d / 2 + 0.2, 0, 1, 0.2, w / 2 + 0.4, 6); cb(w / 2 + 0.2, -0.225, 1, 0, 0.2, d / 2 + 0.425, 6); cb(-w / 2 - 0.2, -0.225, 1, 0, 0.2, d / 2 + 0.425, 6);
    }
    const W0 = Array.isArray(ST.wall) ? ST.wall : ST.wall.all, zi = -d / 2 + 0.15, front = (u0, u1, y0, y1) => F.sheet([u0, y0, zi], [u1 - u0, 0, 0], [0, y1 - y0, 0], W0[0], W0[1], 0.45, W0[2]);
    if (ins) {
      // the front: wall either side of the old shop window, which becomes a doorway between two glass side lights
      const dx = ins.door, bay = ins.bay, a = dx - bay, b = dx + bay, frame = 0x2b2622, fz = -d / 2 - 0.1;
      for (const [u0, u1] of [[-w / 2, a], [b, w / 2]]) if (u1 - u0 > 0.05) { F.box((u0 + u1) / 2, RH / 2, -d / 2 + 0.14, u1 - u0, RH, 0.27, W0[0], W0[1], { bevel: 0 }); front(u0, u1, 0.02, RH); cb((u0 + u1) / 2, -d / 2 - 0.15, 0, 1, 0.3, (u1 - u0) / 2, 6); }
      F.box(dx, (RH + 2.9) / 2, -d / 2 + 0.14, b - a, RH - 2.9, 0.27, W0[0], W0[1], { bevel: 0 }); front(a, b, 2.9, RH); // over the doorway and lights (the model's transom shows outside)
      for (const side of [-1, 1]) {
        const l0 = dx + side * 0.62, l1 = dx + side * bay, lc = (l0 + l1) / 2, lw = Math.abs(l1 - l0);
        if (lw > 0.1) { F.box(lc, 0.25, fz, lw - 0.06, 0.5, 0.12, 'wood', frame); F.pane(lc, 1.7, fz, lw - 0.06, 2.4); cb(lc, fz, 0, 1, 0.12, lw / 2, 6); }
        F.box(l0, 1.45, fz, 0.1, 2.9, 0.16, 'wood', frame).box(l1 - side * 0.05, 1.45, fz, 0.1, 2.9, 0.16, 'wood', frame); // door posts, end posts
      }
      F.box(dx, 2.36, fz + 0.005, 2 * bay - 0.12, 0.12, 0.13, 'wood', frame).pane(dx, 2.66, fz, 1.14, 0.48); // header, the glass over the door
      const lintel = makeBox(wx(dx, fz), wz(dx, fz), sn, cs, 0.15, 0.7, y + 2.3, 3); lintel.high = true; boxes.push(lintel); // (stops the camera, not your head)
      shopDoor(g, dx, fz, { w: 1.14, dh: 2.19, one: true, col: frame, leaf: { col: frame, metal: 0xc9a45a } }); fs.mat(F, dx, -d / 2 + 0.75, 1.3, 0.9);
    } else if (under) {
      wall(0, -d / 2 - 0.4, 0, 1, w);
      F.at(0, zi, 0, () => { // the door you came in by: a pair of steel and glass doors, the exit sign
        F.box(0, 1.24, 0.03, 2.3, 2.48, 0.06, 'powder', 0x24272b).box(0, 1.16, 0.05, 0.03, 2.3, 0.07, 'powder', 0x101214); for (const s of [-1, 1]) { F.box(s * 0.54, 1.16, 0.065, 0.96, 2.26, 0.04, 'powder', cas ? 0x7a5a1a : 0x4d545b).print(s * 0.54, 1.45, 0.092, 0.6, 1.3, 'white', 0x243038); F.cyl(s * 0.12, 1.1, 0.14, 0.013, 0.7, 'steel', null, { seg: 8 }); for (const yy of [0.8, 1.4]) F.box(s * 0.12, yy, 0.115, 0.02, 0.02, 0.05, 'steel', null, { bevel: 0 }); }
        F.glowBox(0, 2.72, 0.05, 0.62, 0.26, 0.07, 0xffffff, 'exit');
      });
      if (!cas) fs.mat(F, 0, -d / 2 + 0.85, 2, 1.1);
    } else storefront1(F, g, store, kind, w, d, front, cb);
    if (!cas && !biz && kind !== 'bar') { const nx = Math.max(2, Math.round(w / 3.8)), nz = Math.max(2, Math.round(d / 3.6)); for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const lx = -w / 2 + ((i + 0.5) * w) / nx, lz = -d / 2 + ((k + 0.5) * d) / nz; if (kind === 'clothes' || kind === 'cologne') F.spot(lx, RH, lz, 0xfff0dc, 0.9).spot(lx + 0.5, RH, lz, 0xfff0dc, 0.5); else F.troffer(lx, RH, lz, 1.2, 0.6, kind === 'guns' ? 0xffefd4 : 0xfaf8f2, 1); } }
  }
  yield;
  // spots: where E does something (venues.js); seats: where the bar's regulars sit or stand (venues.js spawns them)
  // (lh: which way you face there, in room terms: venues.js turns you to the table or the machine)
  const spots = [], seats = [], RM = { x, y, z, rot }, spot = (lx, lz, r, act, lh) => { const o = { x: wx(lx, lz), z: wz(lx, lz), r, act, h: lh === undefined ? undefined : rot + lh }; spots.push(o); return o; }, seat = (lx, lz, h, pose) => seats.push({ x: wx(lx, lz), z: wz(lx, lz), h: rot + h, pose });
  let spin = null, fx = null; // fx: the casino's moving show (prize car, light beams), animateCasino
  const people = [], person = (look, px, pz, h, pose) => { const ch = makeCharacter(look); g.add(ch.g); placeCharacter(ch, px, 0, pz, h); const p = { ch, x: wx(px, pz), z: wz(px, pz), lx: px, lz: pz, h, pose, y }; people.push(p); return p; };
  let clerk = null, counter = null;
  if (kind === 'rob' || kind === 'guns' || kind === 'clothes' || kind === 'furniture' || kind === 'cologne') {
    // counter across the back with the clerk behind it
    const cxx = w * 0.18, cL = w * 0.45, cz = d / 2 - 2.6, back = d / 2 - 0.15, sub = store.sub, S = (x, z, ry, fn) => I.at(x, z, ry, fn);
    S(cxx, cz, Math.PI, () => {
      if (kind === 'rob' && sub !== 'jewel' && sub !== 'pawn') fs.storeCounter(I, cL, rnd, { liquor: sub === 'liquor' });
      else if (kind === 'guns' || sub === 'pawn') { fs.gunCase(I, cL, { off: 2 }); fs.till(I, cL / 2 - 0.5, 1.055, 0); I.at(-cL / 2 + 0.7, 0.05, 0, () => { fs.row(I, -0.4, 0.4, 1.055, 0.1, 'ammo', rnd, { clear: 0.3 }); I.box(0.85, 1.058, 0.1, 0.6, 0.008, 0.36, 'rubber', 0x1f3a28); }); }
      else { const lux = kind === 'cologne' || sub === 'jewel'; fs.counter(I, cL, lux ? { front: ['marbleDark', null], top: ['steel', 0xd9b45a], panel: ['wood', 0x15100d] } : { front: ['wood', 0xe9e0d2], top: ['marble', null], panel: ['planks', 0xc9a478] }); fs.till(I, cL / 2 - 0.7, 1.055, 0); if (!lux) { fs.pile(I, -cL / 2 + 0.6, 1.055, 0, 4, 0xe3d9c6); I.box(0.2, 1.17, 0.05, 0.26, 0.24, 0.13, 'fabric', 0xd9c9a4, { bevel: 0.01 }); } }
    });
    cb(cxx, cz, 0, 1, 0.45, w * 0.23, 2.1);
    clerk = person([0xe0ac69, kind === 'guns' ? 0x4e342e : kind === 'cologne' ? 0x111111 : kind === 'clothes' ? 0xad1457 : kind === 'furniture' ? 0x2b4a6b : 0xc62828, 0x263238, 0x3b2314, 8 | 64], w * 0.18, d / 2 - 1.7, Math.PI, 'stand');
    counter = { x: wx(w * 0.18, d / 2 - 3.4), z: wz(w * 0.18, d / 2 - 3.4), seg: [w * 0.18 - w * 0.225 + 0.3, w * 0.18 + w * 0.225 - 0.3, d / 2 - 3.45] }; // seg: [x0, x1, z] the line you stand on along its front
    if (kind === 'rob' && !(sub === 'jewel' || sub === 'pawn')) yield* robShop(I, store, w, d, rnd, S, solid, cxx, cL, back, person, sign, g);
    else if (kind === 'rob') yield* pawnShop(I, store, w, d, rnd, S, solid, cxx, cL, back, sub);
    else if (kind === 'guns') yield* gunShop(I, store, w, d, rnd, S, solid, cxx, cL, back, sign, g);
    else if (kind === 'clothes') yield* clothesShop(I, store, w, d, rnd, S, solid, cxx, cL, back, sign, g, person);
  }
  yield;
  if (kind === 'barber' || kind === 'tattoo') { // a small counter at the back right with whoever's cutting or inking behind it
    const ink = kind === 'tattoo', S = (x, z, ry, fn) => I.at(x, z, ry, fn), cx = 1.9, cz = d / 2 - 1.75;
    S(cx, cz, Math.PI, () => { if (ink) { fs.gunCase(I, 2.4, { names: [], wood: 0x1b1b1f }); for (let i = 0; i < 9; i++) for (const q of [0.12, -0.12]) I.geo(new THREE.TorusGeometry(0.012 + (i % 3) * 0.005, 0.003, 5, 14), -0.95 + i * 0.235, 0.62, q, 'steel', i % 2 ? 0xe8c45a : 0xe4e8ec); } else fs.counter(I, 2.4, { d: 0.7, front: ['wood', 0x4a2e1c], top: ['marble', null], panel: ['wood', 0x5e3c26] }); fs.till(I, 0.75, 1.055, 0); });
    solid(cx, cz, 1.2, 0.4, 1.1); clerk = person(ink ? [0xd9a47c, 0x17171a, 0x1b1b1f, 0x1a1210, 8] : [0xc68642, 0xf2f2f2, 0x263238, 0x1a1210, 8], cx, d / 2 - 0.85, Math.PI, 'stand');
    counter = { x: wx(cx, cz - 0.85), z: wz(cx, cz - 0.85), seg: [cx - 1.0, cx + 1.0, cz - 0.9] };
    if (ink) { inkRoom(I, w, d, rnd, S, solid); neon(g, 'TATTOO', '#ff2a4a', 2.0, 1.9, 3.15, d / 2 - 0.17, Math.PI); } else barberRoom(I, w, d, rnd, S, solid);
  } else if (kind === 'rob' || kind === 'guns' || kind === 'clothes') { /* (fitted above) */
  } else if (kind === 'cologne') { // Eau Bro: lit wall shelves of cologne all round, glass display tables down the middle, gold trim
    const gold = 0xd9b45a, W2 = w / 2, D2 = d / 2;
    const unit = (x, z, ry, L) => I.at(x, z, ry, () => { // a lit wall unit: panelled back, drawers, four gold-edged shelves of bottles
      I.box(0, 1.5, 0.025, L, 2.9, 0.05, 'wood', 0x1a1412, { bevel: 0.006 }).box(0, 0.25, 0.22, L, 0.5, 0.42, 'marbleDark', null, { bevel: 0.01 }).box(0, 0.515, 0.23, L + 0.02, 0.03, 0.46, 'steel', gold).box(0, 2.96, 0.2, L + 0.04, 0.12, 0.42, 'wood', 0x1a1412, { bevel: 0.015 }).box(0, 2.885, 0.2, L, 0.025, 0.4, 'steel', gold);
      const n = Math.max(1, Math.round(L / 1.6)); for (let i = 0; i <= n; i++) I.box(-L / 2 + (i * L) / n + (i === 0 ? 0.025 : i === n ? -0.025 : 0), 1.7, 0.18, 0.05, 2.35, 0.32, 'wood', 0x241a16, { bevel: 0.008 });
      for (let k = 0; k < 4; k++) { const y = 0.53 + k * 0.58; if (k) I.box(0, y - 0.012, 0.18, L - 0.06, 0.024, 0.3, 'steel', gold, { bevel: 0.004 }); I.lit(0, y + 0.5, 0.056, L - 0.12, 0.03, 'white', 0xffe2a8); I.nb = false; scent(I, -L / 2 + 0.1, L / 2 - 0.1, y + 0.001, 0.2, rnd); }
      for (let i = 0; i < n; i++) I.lamp(-L / 2 + ((i + 0.5) * L) / n, 1.7, 0.7, 0xffdca0, 0.45, 1.6); I.block(0, 0.22, L / 2, 0.22, 2.9);
    });
    unit(-W2 + 0.15, (-d / 2 + 1.2 + d / 2 - 3.2) / 2, Math.PI / 2, d - 4.4); unit(W2 - 0.15, (-d / 2 + 1.2 + d / 2 - 3.2) / 2, -Math.PI / 2, d - 4.4); unit(-W2 + 1.2 + w * 0.18, D2 - 0.15, Math.PI, w * 0.36);
    cb(-w / 2 + 0.45, 0, 1, 0, 0.35, d / 2, 3); cb(w / 2 - 0.45, 0, 1, 0, 0.35, d / 2, 3);
    for (const [tx, tz] of [[-2.2, -1.8], [2.2, -1.8], [-2.2, 1.0], [2.2, 1.0]]) I.at(tx, tz, 0, () => { // display tables: a black plinth, a glass box, testers on top
      I.box(0, 0.05, 0, 1.4, 0.1, 0.8, 'steel', gold).box(0, 0.47, 0, 1.6, 0.76, 1.0, 'marbleDark', null, { bevel: 0.012 }).box(0, 0.865, 0, 1.62, 0.03, 1.02, 'steel', gold).lit(0, 0.8855, 0, 1.4, 0.8, 'white', 0x8a7a5a, 0, -Math.PI / 2).glassBox(0, 1.07, 0, 1.5, 0.36, 0.9); for (const a of [-1, 1]) for (const b of [-1, 1]) I.box(a * 0.75, 1.07, b * 0.45, 0.022, 0.38, 0.022, 'steel', gold);
      I.box(0, 1.262, 0, 1.54, 0.024, 0.94, 'powder', 0x15131a, { bevel: 0.006 }); scent(I, -0.65, 0.65, 0.89, 0.05, rnd, 1.25); scent(I, -0.65, 0.65, 1.275, 0.18, rnd, 1); I.lathe([[0.001, 0], [0.11, 0], [0.13, 0.02], [0.11, 0.025], [0.001, 0.012]], 0, 1.275, -0.2, 'steel', gold, 24); I.lamp(0, 1.9, 0, 0xffe6b8, 0.4, 1.4); cb(tx, tz, 1, 0, 0.55, 0.85, 1.4); I.block(0, 0, 0.8, 0.5, 0.9);
    });
    I.box(0, 0.008, -0.4, 1.9, 0.014, d - 4.6, 'carpetDeep', 0x16121a, { bevel: 0.004 }).box(-0.93, 0.0095, -0.4, 0.04, 0.0155, d - 4.62, 'steel', gold, { bevel: 0 }).box(0.93, 0.0095, -0.4, 0.04, 0.0155, d - 4.62, 'steel', gold, { bevel: 0 }); // a black runner up the middle
    fs.chandelier(I, 0, 2.95, -0.4, CH - 0.1, 0.5, gold);
    sign(g, 'EAU BRO', 4.2, 0.8, w * 0.18, 2.95, d / 2 - 0.17, Math.PI, '#111015', '#d4af37');
  } else if (kind === 'furniture') { // a showroom of room sets (furnstore.js)
    furnish(g, w, d, store, (lx, lz, hx, hz, h) => cb(lx, lz, 0, 1, hz, hx, h), I);
    person(randomLook(), -w / 2 + 6.5, -d / 2 + 4.2, 2.2, 'browse'); person(randomLook(), w / 2 - 6.2, -d / 2 + 5.0, -0.6, 'browse');
  } else if (kind === 'bar' && ins) {
    const f = fitBar(g, store, w, d, ins, CH, cb, spot, seat, person, I, rnd, RM);
    clerk = f.clerk; counter = { x: wx(f.cx, f.cz), z: wz(f.cx, f.cz) };
  } else if (kind === 'bar') {
    const W2 = w / 2, D2 = d / 2, bx = W2 - 2.6;
    // the bar: a long counter down the right side, the lit back bar, the bartender between them
    I.at(bx, 1, -Math.PI / 2, () => fs.barCounter(I, 8, { tx: 2 })); cb(bx, 1, 1, 0, 0.55, 4.1, 2.1);
    yield; I.at(W2 - 0.15, 1, -Math.PI / 2, () => fs.backBar(I, 8, rnd)); cb(W2 - 0.3, 1, 1, 0, 0.3, 4, 3);
    clerk = person([0xc68642, 0x212121, 0x263238, 0x1b1b1b, 8 | 64], W2 - 1.4, 1, -Math.PI / 2, 'stand');
    counter = { x: wx(bx - 1, 1), z: wz(bx - 1, 1) };
    spot(bx - 1, 1, 1.7, 'drinks');
    for (const z of [-2.4, -1.2, 3.2, 4.4]) { fs.stool(I, bx - 0.92, z); seat(bx - 1.2, z, Math.PI / 2, 'coffee'); } // stools, with regulars standing at them
    for (const z of [-2.0, 0.2, 3.7]) fs.beerGlass(I, bx - 0.2, 1.12, z, 1);
    // two booths along the left wall
    store.juke = [-W2 + 2.6, D2 - 0.6]; // (where its music comes from: main.js, radio.js)
    yield; for (const zc of [-2.2, 2.6]) { I.at(-W2 + 0.16, zc, 0, () => fs.booth(I, 1.8)); cb(-W2 + 1.1, zc, 1, 0, 1.0, 1.45, 1.4); seat(-W2 + 1.2, zc - 1.0, 0, 'sit'); seat(-W2 + 1.2, zc + 1.0, Math.PI, 'sit'); I.pendant(-W2 + 1.2, RH, zc, 1.75, 0x7a1a1a, 0.24, 0xffb870, 1.3); fs.poster(I, -W2 + 0.17, 2.1, zc, zc < 0 ? 'po:beer1' : 'po:beer2', 0.72, 0.72, Math.PI / 2, 0x3a1f12); }
    yield; const px = -1.8, pz = 1.2; const PT = fsp.playTable(Fit, I, g, RM, px, pz); fs.poolLamp(I, px, pz, RH); cb(px, pz, 1, 0, 0.75, 1.3, 1);
    spot(px, pz, 2.2, 'pool').table = PT; seat(px + 1.7, pz + 1.9, -2.4, 'chat'); seat(px - 1.6, pz - 2.1, 0.6, 'chat');
    yield; const DB = fsp.playBoard(I, g, RM, -4.2, D2 - 0.15, Math.PI); spot(-4.2, D2 - 2.6, 1.5, 'darts').board = DB; seat(-2.6, D2 - 1.2, Math.PI + 0.6, 'chat');
    fs.jukebox(I, -W2 + 2.6, D2 - 0.45, Math.PI); cb(-W2 + 2.6, D2 - 0.45, 1, 0, 0.5, 0.35, 1.6);
    yield; cueRack(I, -1.2, D2 - 0.15); fs.tv(I, 2.9, 2.75, D2 - 0.15, Math.PI, 1.5, 'tv:game'); fs.tv(I, -W2 + 0.15, 2.95, 0.2, Math.PI / 2, 1.3, 'tv:news'); restDoor(I, 4.3, D2 - 0.15);
    for (const [cx, cz2, tz] of [[1.6, -3.7, 0]]) { void tz; fs.roundTable(I, cx, cz2, 0.4, 1.05); cb(cx, cz2, 1, 0, 0.4, 0.4, 2.05); fs.beerGlass(I, cx + 0.12, 1.05, cz2 + 0.05, 1); }
    // neon beer signs: back wall, over the back bar, and OPEN in the window
    const pickN = NEONS.slice().sort(() => Math.random() - 0.5);
    sign(g, store.name.toUpperCase(), 4.6, 0.6, W2 - 0.17, 3.45, 1, -Math.PI / 2, '#14110f', '#ffb74d');
    yield; neon(g, pickN[0][0], pickN[0][1], 2.4, 0.6, 2.6, D2 - 0.17, Math.PI); neon(g, pickN[2][0], pickN[2][1], 2.2, W2 - 0.17, 2.75, -4.2, -Math.PI / 2);
    neon(g, 'OPEN', '#ff2a2a', 1.4, -4, 2.1, under ? -D2 + 0.17 : -D2 + 0.12, under ? 0 : Math.PI);
    yield; for (let i = 0; i < 4; i++) I.pendant(bx - 0.35, RH, -1.9 + i * 1.95, 2.15, 0x1f5a34, 0.17, 0xffc478, 1.1); // pendants over the counter
    for (const [lx, lz] of [[-4.6, -4.2], [0.6, -3.6], [-4.4, 4.2], [1, 4.2]]) I.spot(lx, RH, lz, 0xffb870, 0.8);
  } else if (kind === 'casino') { // (what stands on the floor: fitcasino.js)
    const sh = shared(), W2 = w / 2, D2 = d / 2, TOP = bare ? 4.1 : RH, led = (len, x, y, z, ry, m, hh = 0.05) => { const b = box(g, 0, len, hh, 0.05, x, y, z, m); b.rotation.y = ry; return b; };
    if (!sh.led) { sh.led = keep(new THREE.MeshBasicMaterial({ color: 0xffffff })); sh.led2 = keep(new THREE.MeshBasicMaterial({ color: 0xff2bd6 })); }
    if (bare) I.room = { W: W2, D: D2, h: 4.1, y: 0 };
    for (const [cx, cz] of [[-8, -8], [8, -4.4], [-8, 6], [8, 5], [0, 0]]) if (bare) { for (let i = 0; i < 6; i++) I.lamp(cx + Math.sin(i) * 0.8, 3.2, cz + Math.cos(i) * 0.8, 0xffe2b0, 0.4, 2.6); } else fs.chandelier(I, cx, 3.05, cz, TOP, 0.72);
    // slot machines: a row down the left wall and a back-to-back island ([x, z, facing +x or -x])
    const slots = [];
    for (let i = 0; i < 21; i++) slots.push([-W2 + 0.62, -10 + i, 1]);
    for (let i = 0; i < 17; i++) slots.push([-12.36, -8 + i, -1], [-11.64, -8 + i, 1]);
    cb(-W2 + 0.8, 0, 1, 0, 0.5, 11.2, 2); cb(-12, 0, 1, 0, 1.1, 9.2, 2);
    for (const s of [-1, 1]) { I.box(-12, 0.95, s * 8.52, 1.3, 1.9, 0.06, 'wood', 0x3a1a10, { bevel: 0.012 }).box(-12, 2.0, s * 8.52, 1.36, 0.2, 0.1, 'steel', 0xd9b45a, { bevel: 0.015 }); fs.plant(I, -12, s * 8.95, 1.3, { pot: 0x2a2326 }); }
    const VP0 = STORY ? 99 : 15; // (the last six down the left wall are video poker)
    slots.forEach(([x, z, f], i) => {
      const vp = i >= VP0 && i < 21; if (vp) { I.at(x, z, (f * Math.PI) / 2, () => fc2.videoPoker(I, i)); fc.chair(I, x + f * 0.98, z, (-f * Math.PI) / 2, 0x1f2f5c); spot(x + f * 1.15, z, 0.95, 'videopoker', f > 0 ? -Math.PI / 2 : Math.PI / 2); return; }
      I.at(x, z, (f * Math.PI) / 2, () => fc.slot(I, Math.floor(i / (i < 21 ? 3 : 4)) + (i < 21 ? 0 : 2))); fc.chair(I, x + f * 0.98, z, (-f * Math.PI) / 2, i < 21 ? 0x7a1420 : 0x1f2f5c);
      spot(x + f * 1.15, z, 0.95, 'slots', f > 0 ? -Math.PI / 2 : Math.PI / 2);
      if (i % 2 === 0 && people.length < 7 && Math.random() < 0.3) { person(randomLook(), x + f * 1.32, z, f > 0 ? -Math.PI / 2 : Math.PI / 2, 'stand'); spots[spots.length - 1].busy = true; } // (someone's playing that one)
    });
    // blackjack: half-moon tables, a dealer behind each
    const dealer = [0xffdbac, 0xffffff, 0x111111, 0x111111, 8 | 64];
    for (const [tx, tz] of [[1, -7], [8, -7], [1, 1.5]]) {
      I.at(tx, tz, 0, () => { fc.blackjack(I, rnd); fc.tableChairs(I); }); I.lamp(tx, 2.4, tz - 0.8, 0xffe6b8, 0.8, 1.8);
      cb(tx, tz - 0.8, 1, 0, 1.7, 0.85, 1.2);
      person(dealer, tx, tz + 0.6, Math.PI, 'chat');
      for (const a of [-0.9, 0.9]) if (Math.random() < 0.45) person(randomLook(), tx + Math.sin(a) * 2.2, tz - Math.cos(a) * 2.2, -a, 'stand'); // (the middle seat is kept for you)
      spot(tx, tz - 2.2, 1.6, 'blackjack', 0);
    }
    // roulette, its wheel turning
    const rx = 8, rz = 1.5; I.at(rx, rz, 0, () => fc.roulette(I, rnd)); I.lamp(rx, 2.4, rz, 0xffe6b8, 0.9, 1.9);
    spin = new THREE.Mesh(sh.disc, sh.wheel); spin.scale.setScalar(0.61); spin.rotation.x = -Math.PI / 2; spin.position.set(rx + 1.02, 1.052, rz); g.add(spin);
    I.lathe([[0.001, 0], [0.09, 0], [0.05, 0.03], [0.03, 0.1], [0.045, 0.13], [0.001, 0.17]], rx + 1.02, 1.056, rz, 'steel', 0xd9b45a, 20);
    cb(rx, rz, 1, 0, 1.75, 0.85, 1.2);
    person(dealer, rx, rz + 1.3, Math.PI, 'chat');
    for (const k of [0, 2]) if (Math.random() < 0.6) person(randomLook(), rx - 1.3 + k * 1.3, rz - 1.4, 0, 'stand');
    spot(rx, rz - 1.5, 1.6, 'roulette', 0);
    // the Lucky Wheel by the doors: a free spin a day (minigames/wheel.js)
    const lwx = -6, lwz = -D2 + 0.45; I.at(lwx, lwz, 0, () => fc.luckyStand(I, 2.2, 1.3));
    const face = new THREE.Mesh(sh.disc, sh.lucky); face.scale.setScalar(1.3); face.position.set(lwx, 2.2, lwz + 0.05); g.add(face);
    cb(lwx, lwz, 1, 0, 0.9, 0.3, 3.6);
    spot(lwx, lwz + 1.9, 1.3, 'wheel', Math.PI);
    // the bar down the right wall
    const bx = W2 - 2.6;
    I.at(bx, -6, -Math.PI / 2, () => fs.barCounter(I, 10, { wood: 0x3a1a10, top: 0x1c1012, tx: 3 })); I.at(W2 - 0.15, -6, -Math.PI / 2, () => fs.backBar(I, 10, rnd, { wood: 0x3a1a10 }));
    cb(bx, -6, 1, 0, 0.55, 5.1, 2.1); cb(W2 - 0.3, -6, 1, 0, 0.3, 5, 3);
    const stoolZ = [-10, -8, -4, -2]; for (const z of [-10, -9, -8, -7, -5, -4, -3, -2]) fc.chair(I, bx - 0.95, z, Math.PI / 2, 0x7a1420, 0.76);
    if (!bare) for (let i = 0; i < 5; i++) I.pendant(bx - 0.2, TOP, -10 + i * 2, 2.2, 0x7a1420, 0.17, 0xffc478, 0.9);
    person([0xc68642, 0x111111, 0x111111, 0x1b1b1b, 8 | 64], W2 - 1.4, -6, -Math.PI / 2, 'stand');
    for (const z of stoolZ) if (Math.random() < 0.4) person(randomLook(), bx - 1.35, z, Math.PI / 2, 'chat');
    spot(bx - 1, -6, 1.8, 'drinks');
    // poker: two oval tables for player vs player hold'em (src/poker.js), the high-roller one behind a velvet rope
    const pk = (tx, tz, hi) => {
      I.at(tx, tz, 0, () => fc.poker(I, rnd, hi)); I.lamp(tx, 2.5, tz, 0xffe6b8, 0.9, 2);
      const glow = new THREE.Mesh(sh.pkRim, sh.led); glow.scale.set(1.5, 0.92, 0.22); glow.rotation.x = Math.PI / 2; glow.position.set(tx, 0.735, tz); g.add(glow); // (an LED ring under the rail)
      for (const [a, b] of [[-1.55, -0.55], [-0.85, -1.05], [0, -1.18], [0.85, -1.05], [1.55, -0.55]]) fc.chair(I, tx + a * 1.12, tz + b * 1.12, Math.atan2(-a, -b), hi ? 0x5a0f1f : 0x1d4a34, 0.5);
      cb(tx, tz, 1, 0, 1.6, 1.0, 1.1);
      person([0xf1c27d, 0xffffff, 0x111111, 0x111111, 8 | 64], tx, tz + 1.35, Math.PI, 'chat'); // the dealer
      spot(tx, tz - 1.55, 1.8, hi ? 'pokerhi' : 'poker', 0);
      if (hi) for (const s of [-1, 1]) I.at(tx + s * 2.0, tz - 2.15, s * 0.3, () => fb.ropeLine(I, -0.62, 0.62, 0, 0x8e1b2b, 2));
    };
    pk(-4, 6.4, false); pk(9.5, 7.6, true);
    neon(g, 'Poker', '#69f0ae', 3, -4, 3.05, D2 - 0.17, Math.PI); neon(g, 'High Rollers', '#ff5252', 3.6, 9.5, 3.05, D2 - 0.17, Math.PI);
    if (!STORY) { // the newer games (fitcasino2.js): craps, three card poker, baccarat, the keno lounge and the race lounge
      const tbl = (x, z, ry, fn, act, hx, hz, oz, ppl, deal) => {
        const c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c], q = fc2.SPOTS[act];
        I.at(x, z, ry, () => fn(I, rnd)); I.lamp(...[P(0, oz)].flatMap(([a, b]) => [a, 2.4, b]), 0xffe6b8, 0.5, 2); cb(...P(0, oz), c, -s, hx, hz, 1.15);
        for (const [a, b, h, k] of ppl) { const [X, Z] = P(a, b); if (deal && k) person(dealer, X, Z, h + ry, 'chat'); else if (Math.random() < 0.5) person(randomLook(), X, Z, h + ry, 'stand'); } spot(...P(...q), 1.7, act, ry);
      };
      tbl(-10, 12.1, 0, fc2.crapsTable, 'craps', 1.85, 0.85, 0, [[-0.75, 1.3, Math.PI, 1], [0.75, 1.3, Math.PI, 1], [-1.45, -1.3, 0.3], [1.45, -1.3, -0.3], [-2.3, 0, Math.PI / 2], [2.3, 0, -Math.PI / 2]], true);
      const t3 = bare ? -16.2 : 6, tb = bare ? -11.4 : 13.9; // (The Lucky Arnett's front doors are where the Belle has these two)
      tbl(t3, -13.2, Math.PI, fc2.threeCardTable, 'threecard', 1.7, 0.85, -0.8, [[0, 0.6, Math.PI, 1], [-1.72, -1.38, 0.9], [1.72, -1.38, -0.9]], true);
      tbl(tb, -13.2, Math.PI, fc2.baccaratTable, 'baccarat', 1.95, 0.85, -0.8, [[0, 0.6, Math.PI, 1], [-1.9, -1.4, 0.9], [1.9, -1.4, -0.9]], true);
      const lounge = (x, z, ry, fn, which, act, hx, oz, hz, back) => { const c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c]; I.at(x, z, ry, () => fn(I)); fc2.liveScreens(g, which, x, z, ry); cb(...P(0, oz), c, -s, hx, hz, 1.2); cb(...P(0, 0.12), c, -s, back, 0.2, 3.4); spot(...P(...fc2.SPOTS[act]), 1.8, act, ry); if (Math.random() < 0.7) { const a = which === 'race' ? 1.65 : 1.2; person(randomLook(), ...P(a, fc2.SPOTS[act][1] - 0.15), ry, 'stand'); } };
      lounge(W2 - 0.5, 6, Math.PI / 2, fc2.raceLounge, 'race', 'races', 2.05, -1.12, 0.3, 2.1); lounge(16, D2 - 0.5, 0, fc2.kenoLounge, 'keno', 'keno', 1.8, -0.72, 0.32, 1.9);
      for (const [t, c, x, z] of [['Craps', '#ff5252', -10, 12.1], ['Blackjack', '#40c4ff', 4.5, -7]]) { for (const s of [-1, 1]) { neon(g, t, c, 3, x, 3.25, z + s * 0.045, s < 0 ? Math.PI : 0); I.rod([x + s * 1.4, 3.7, z], [x + s * 1.4, TOP, z], 0.012, 'steel', 0xd9b45a); } I.box(x, 3.25, z, 3.1, 0.92, 0.06, 'powder', 0x121014, { bevel: 0.018 }); } // (signs hung over the tables)
      neon(g, 'Baccarat', '#ffd54f', 3, tb, 3.1, -D2 + 0.17, 0); neon(g, 'Three Card', '#40c4ff', 3, bare ? -14.6 : t3, 3.1, -D2 + 0.17, 0);
      neon(g, 'Video Poker', '#7c9cff', 3.2, -W2 + 0.17, 3, 7.5, Math.PI / 2); neon(g, 'Keno', '#c77dff', 2.6, 16, 3.5, D2 - 0.17, Math.PI);
    }
    // a jackpot board over the slots, and LED coves along the top of every wall, slowly cycling colour (animateCasino)
    if (!sh.jpTex) { sh.jpCv = document.createElement('canvas'); sh.jpCv.width = 512; sh.jpCv.height = 128; sh.jpTex = new THREE.CanvasTexture(sh.jpCv); sh.jpTex.colorSpace = THREE.SRGBColorSpace; sh.jpMat = keep(new THREE.MeshBasicMaterial({ map: sh.jpTex })); }
    const jp = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), sh.jpMat); jp.position.set(-W2 + 0.29, 3.05, -4); jp.rotation.y = Math.PI / 2; g.add(jp);
    I.box(-W2 + 0.2, 3.05, -4, 0.16, 1.5, 5.4, 'steel', 0xd9b45a, { bevel: 0.03 }).lamp(-W2 + 1.2, 3, -4, 0xffb0d0, 0.5, 2);
    if (!bare) { const y = TOP - 0.17; for (const [len, x, z, ry, s] of [[w - 1.1, 0, D2 - 0.42, 0, 0], [w - 1.1, 0, -D2 + 0.42, 0, 0], [d - 1.1, -W2 + 0.42, 0, Math.PI / 2, 1], [d - 1.1, W2 - 0.42, 0, Math.PI / 2, 1]]) { led(len, x, y + 0.075, z, ry, sh.led2, 0.03); I.box(x + (s ? Math.sign(x) * 0.12 : 0), y, z + (s ? 0 : Math.sign(z) * 0.12), s ? 0.32 : w - 0.4, 0.1, s ? d - 0.4 : 0.32, 'wood', 0x3a1a10, { bevel: 0.02 }); } }
    // ---- the show ----
    if (!sh.beam) {
      sh.beam = keep(new THREE.ConeGeometry(1.1, 4, 20, 1, true)); sh.beam.translate(0, -2, 0); // (apex at the origin, pointing down)
      const bc = document.createElement('canvas'); bc.width = 4; bc.height = 64; { const x = bc.getContext('2d'), q = x.createLinearGradient(0, 0, 0, 64); q.addColorStop(0, '#fff'); q.addColorStop(0.35, '#777'); q.addColorStop(1, '#000'); x.fillStyle = q; x.fillRect(0, 0, 4, 64); } const bt = keep(new THREE.CanvasTexture(bc)); // (bright at the lamp, gone at the floor)
      sh.beamMats = [0xff2bd6, 0x40c4ff, 0xffd54f, 0x69f0ae].map((c) => keep(new THREE.MeshBasicMaterial({ color: c, map: bt, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
      sh.halo = keep(new THREE.TorusGeometry(1, 0.012, 6, 72)); sh.turnTop = keep(new THREE.CylinderGeometry(2.2, 2.2, 0.02, 56));
      sh.mirror = keep(new THREE.MeshStandardMaterial({ color: 0x111116, roughness: 0.15, metalness: 0.9 }));
    }
    fx = { beams: [], car: null, turn: null };
    // a starry ceiling: hundreds of tiny lights, and two big LED halos round the middle chandelier
    if (!bare) { // (a landmark hall has its own ceiling and walls)
      for (let i = 0; i < 420; i++) I.disc((rnd() - 0.5) * (w - 1.4), TOP - 0.006, (rnd() - 0.5) * (d - 1.4), 0.012 + rnd() * 0.022, [0xffffff, 0xfff1c4, 0xffd54f, 0xffa8e8][i % 4], 6);
      for (const [r, y] of [[6.5, TOP - 0.1], [4.6, TOP - 0.18]]) { const h = new THREE.Mesh(new THREE.TorusGeometry(r, 0.03, 6, 96), r > 5 ? sh.led2 : sh.led); h.rotation.x = Math.PI / 2; h.position.set(0, y, 0); g.add(h); I.geo(new THREE.TorusGeometry(r, 0.06, 6, 96), 0, y + 0.055, 0, 'steel', 0xd9b45a, { rx: Math.PI / 2 }); for (let k = 0; k < 8; k++) I.rod([Math.sin(k * 0.785) * r, y + 0.05, Math.cos(k * 0.785) * r], [Math.sin(k * 0.785) * r, TOP, Math.cos(k * 0.785) * r], 0.006, 'steel', 0xd9b45a, 5); }
      // gold pilasters with wall lights down every wall
      const pil = (x, z, ry) => I.at(x, z, ry, () => { I.box(0, 1.9, 0.05, 0.36, 3.75, 0.1, 'wood', 0x3a1a10, { bevel: 0.015 }).box(0, 1.95, 0.108, 0.2, 3.2, 0.02, 'steel', 0xd9b45a, { bevel: 0.006 }).box(0, 3.74, 0.09, 0.46, 0.12, 0.18, 'steel', 0xd9b45a, { bevel: 0.03 }).box(0, 0.16, 0.08, 0.44, 0.32, 0.16, 'steel', 0xd9b45a, { bevel: 0.02 }); I.at(0, 0.11, 0, () => fc.sconce(I, 2.35)); });
      for (let x = -16; x <= 16; x += 4) for (const s of [-1, 1]) if (!(s > 0 && (Math.abs(x) < 6 || (!STORY && x === 16))) && !(s < 0 && (x === 0 || Math.abs(x - lwx) < 2.2))) pil(x, s * (D2 - 0.15), s > 0 ? Math.PI : 0);
      for (const z of STORY ? [0, 4, 8, 12] : [0, 12]) pil(W2 - 0.15, z, -Math.PI / 2); for (const z of [-13, 12.6]) pil(-W2 + 0.15, z, Math.PI / 2);
      // big pictures between the pilasters on the right wall and at the front
      for (const [x, z, ry, k] of [[W2 - 0.15, 2, -Math.PI / 2, 'cs:slot1'], [W2 - 0.15, 6, -Math.PI / 2, 'cs:slot2'], [W2 - 0.15, 10, -Math.PI / 2, 'cs:slot0'], [6, -D2 + 0.15, 0, 'cs:slot3'], [14, -D2 + 0.15, 0, 'cs:slot5']].slice(0, STORY ? 5 : 3).filter((q) => STORY || q[1] !== 6)) I.at(x, z, ry, () => I.box(0, 2.35, 0.02, 1.5, 1.5, 0.04, 'steel', 0xd9b45a, { bevel: 0.012 }).glowBox(0, 2.35, 0.045, 1.36, 1.36, 0.02, 0xd0d0d0, k).lamp(0, 2.4, 0.8, 0xffd0a0, 0.25, 1.4));
      // sweeping light beams from the ceiling
      for (const [bx, bz, k] of [[-10, -9, 0], [10, -9, 1], [-10, 9, 2], [10, 9, 3], [0, -11, 1], [0, 11, 0]]) {
        I.cyl(bx, TOP - 0.05, bz, 0.12, 0.1, 'powder', 0x111113, { seg: 18 }).ball(bx, TOP - 0.13, bz, 0.09, 'powder', 0x1b1b1e, { seg: 14, seg2: 10 });
        const b = new THREE.Mesh(sh.beam, sh.beamMats[k]); b.position.set(bx, TOP - 0.15, bz); b.renderOrder = 5; b.userData.look = 'ok'; g.add(b);
        fx.beams.push({ m: b, p: Math.random() * 6.28, s: 0.35 + Math.random() * 0.3 });
      }
    }
    // car of the week on a turntable, with glowing aisle lines round it
    const px = -5.5, pz = -3; I.at(px, pz, 0, () => fc.turntable(I, 2.4)); for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) I.lamp(px + a * 0.5, 2.8, pz + b * 0.5, 0xffffff, 0.5, 2);
    const ring = new THREE.Mesh(sh.halo, sh.led2); ring.scale.set(2.62, 2.62, 2); ring.rotation.x = Math.PI / 2; ring.position.set(px, 0.03, pz); g.add(ring);
    fx.turn = new THREE.Group(); fx.turn.position.set(px, 0.335, pz); g.add(fx.turn);
    const top = new THREE.Mesh(sh.turnTop, sh.mirror); fx.turn.add(top);
    try {
      const day = Math.floor(Date.now() / 86400000), COLS = [0xd4af37, 0xc8102e, 0x111111, 0xffffff, 0x1e5bd8, 0xff6d00, 0x7b1fa2];
      const put = () => { const car = buildCarMesh(32, COLS[day % COLS.length]); if (car) { car.position.y = 0.01; car.userData.look = 'ok'; fx.turn.add(car); fx.car = car; } }, turn = fx.turn; // (the supercar, a new colour each day)
      needType(32).then(() => { let o = turn; while (o.parent) o = o.parent; if (o.isScene && !fx.car) put(); });
    } catch (e) { console.warn('casino car', e); }
    cb(px, pz, 1, 0, 2.5, 2.5, 1.6);
    for (const s of [-1, 1]) neon(g, 'Car of the Week', '#ffd54f', 3.6, px, 3.2, pz + s * 0.045, s < 0 ? Math.PI : 0);
    I.box(px, 3.2, pz, 3.7, 1.14, 0.06, 'powder', 0x121014, { bevel: 0.02 }); for (const s of [-1, 1]) I.rod([px + s * 1.6, 3.76, pz], [px + s * 1.6, TOP, pz], 0.012, 'steel', 0xd9b45a);
    for (const [ax, az, len, ry] of [[px, pz - 3.4, 6, 0], [px, pz + 3.4, 6, 0], [px - 3.4, pz, 6, Math.PI / 2], [px + 3.4, pz, 6, Math.PI / 2]]) { const m = box(g, 0, len, 0.012, 0.06, ax, 0.022, az, sh.led); m.rotation.y = ry; }
    // cashier cage (rob it: aim at the cashier, main.js)
    I.at(0, D2 - 3, Math.PI, () => fc.cage(I, 10)); cb(0, D2 - 3, 0, 1, 0.5, 5, 2.2); cb(0, D2 - 3, 0, 1, 0.5, 5, 3); boxes[boxes.length - 1].thru = true; // (the bars over the counter: bullets go through)
    if (!bare) I.at(0, D2 - 0.15, Math.PI, () => fc.cageBack(I));
    clerk = person([0xe0ac69, 0xffffff, 0x111111, 0x3b2314, 8 | 64], 0, D2 - 1.8, Math.PI, 'stand');
    counter = { x: wx(0, D2 - 4), z: wz(0, D2 - 4), seg: [-4.6, 4.6, D2 - 3.9] };
    sign(g, store.name.toUpperCase(), 10, 1.0, 0, 3.4, D2 - 0.2, Math.PI, '#1a0033', '#ffd54f');
    sign(g, 'CASHIER · CHIPS', 3.6, 0.44, 0, 0.62, D2 - 3.49, Math.PI, '#ffd54f', '#1a0033'); // (on the counter front: up on the bars it sat over the casino's name)
    spot(0, D2 - 4.1, 2.4, 'cage', 0); // buy and cash in chips (venues.js)
    neon(g, 'Slots', '#ff4081', 3, -W2 + 0.17, 3, 0, Math.PI / 2); if (STORY) neon(g, 'Blackjack', '#40c4ff', 3.4, -9.9, 3, D2 - 0.17, Math.PI); neon(g, bare ? 'Lone Wolf' : 'Belle Bar', '#ffd54f', 3, W2 - 0.17, 3.42, -6, -Math.PI / 2);
  } else if (store.fit) { // a room furnished by its owner module (biz.js: a business you own)
    let cars = null;
    ({ clerk = null, counter = null, cars = null } = store.fit({ g, box, cb, sign, basic, person, spot, wx, wz, w, d, CH }) || {});
    if (cars?.length) fx = { beams: [], car: null, turn: null, cars }; // (show cars: the crew hangout's garage floor, freed in drop)
  }
  yield;
  const LG = { amb: ST.amb ?? 0.5, gain: ST.gain ?? 1 }; I.room = F.room || I.room; const inn = bare && !I.b.parts.length ? [] : yield* I.doneSteps(g, LG); if (cas) carpetFloor(g, I, w, d, bare ? 0.022 : 0); yield; if (!bare) yield* F.doneSteps(g, LG); yield;
  const owner = `shop_${Math.round(x)}_${Math.round(y)}_${Math.round(z)}`;
  addBoxes(owner, boxes);
  // the shell, shelves, counter and trim: one mesh per material (city/kit.js); what moves or is swapped stays its own
  g.name = 'shop:' + kind;
  for (const m of inn) m.userData.inn = true; g.visible = true; const near = [...inn]; // (updateRoom hides these when you're well away)
  mergeStatic(g, { keep: [spin, store.tag, fx?.turn, fx?.car, ...(fx?.beams || []).map((b) => b.m)] });
  return { kind, store, group: g, near: under || bare ? null : near, owner, x, y, z, w, d, cs, sn, clerk, people, counter, spots, seats, spin, fx, under, exit: under ? { x: wx(0, -d / 2 + 1.4), z: wz(0, -d / 2 + 1.4) } : null, ly: ins ? CH - 0.4 : undefined };
}
// cologne on a shelf: square, round and tall bottles with gold and silver caps, a gift box here and there
function scent(F, x0, x1, y, z, rnd, k = 1) {
  const COL = [0xd9a017, 0x2a6fc0, 0x2e8a5a, 0xb02a3a, 0x7a3aa0, 0x4a5a66, 0xe8e6e0, 0xf0902a, 0x1f8a90, 0x1a1a1c]; let x = x0 + 0.05; F.nb = true;
  while (x < x1 - 0.05) {
    const c = COL[Math.floor(rnd() * 10)], q = Math.floor(rnd() * 4), n = 1 + Math.floor(rnd() * 3), cap = rnd() < 0.6 ? 0xd9b45a : 0xc9cdd1, H = (0.13 + rnd() * 0.07) * k, W = (0.07 + rnd() * 0.035) * k;
    for (let i = 0; i < n && x < x1 - 0.05; i++, x += W + 0.035 * k) {
      if (q === 3) { F.box(x, y + H * 0.6, z, W, H * 1.2, W * 0.7, 'powder', c, { bevel: 0.002 }).box(x, y + H * 0.7, z + W * 0.35, W * 0.7, H * 0.25, 0.003, 'steel', cap, { bevel: 0 }); continue; }
      if (q === 0) F.box(x, y + H * 0.42, z, W, H * 0.84, W * 0.5, 'tile', c, { bevel: 0.006 }); else F.cyl(x, y + H * 0.42, z, W * (q === 1 ? 0.5 : 0.36), H * 0.84, 'tile', c, { seg: 14 });
      F.cyl(x, y + H * 0.88, z, W * 0.13, H * 0.1, 'steel', cap, { seg: 8 }).cyl(x, y + H * 1.05, z, W * 0.2, H * 0.26, 'steel', cap, { seg: 10 }).box(x, y + H * 0.4, z + W * (q === 0 ? 0.252 : q === 1 ? 0.49 : 0.35), W * 0.5, H * 0.26, 0.003, 'powder', 0xf6f2e6, { bevel: 0 });
    }
    x += 0.05 * k;
  }
  F.nb = false;
}
// A bar fitted to a real building's room (from a 6 m wide shotgun bar to a wide corner tavern), the doorway at local x
// ins.door on the -z wall: the counter and back bar down the right (+x) wall from just inside the door, the bartender and
// stools; booths down the left wall where there's an aisle beside them (else a drink rail with standing room); the pool
// table, dartboard, jukebox and restrooms at the back (in a shallow room the pool table stands in the middle and two
// tables fill the front). The same spots and seats as the other bars (venues.js). Returns the bartender and where you
// stand to order (room coordinates).
function fitBar(g, store, w, d, ins, CH, cb, spot, seat, person, I, rnd, RM) {
  const W2 = w / 2, D2 = d / 2, bx = W2 - 2.6, narrow = w < 9, deep = d >= 16, TOP = CH - 0.1, wl = -W2 + 0.15;
  const Lc = Math.max(5, Math.min(8, d * 0.42)), z0 = -D2 + 2.6, zc = z0 + Lc / 2, zEnd = z0 + Lc;
  const lamp = (lx, lz, y = 1.85, c = 0x7a1a1a) => I.pendant(lx, TOP, lz, y, c, 0.22, 0xffb870, 1.2);
  // the counter with its rail and taps; the lit back bar; the bartender
  I.at(bx, zc, -Math.PI / 2, () => fs.barCounter(I, Lc, { tx: Lc / 5 })); cb(bx, zc, 1, 0, 0.55, Lc / 2 + 0.1, 2.1);
  I.at(W2 - 0.15, zc, -Math.PI / 2, () => fs.backBar(I, Lc, rnd)); cb(W2 - 0.3, zc, 1, 0, 0.3, Lc / 2, 3);
  sign(g, store.name.toUpperCase(), Math.min(4.6, Lc - 1), 0.6, W2 - 0.17, CH - 0.5, zc, -Math.PI / 2, '#14110f', '#ffb74d');
  const clerk = person([0xc68642, 0x212121, 0x263238, 0x1b1b1b, 8 | 64], W2 - 1.4, zc, -Math.PI / 2, 'stand');
  spot(bx - 1, zc, 1.7, 'drinks');
  for (const k of [-0.42, -0.27, 0.27, 0.42]) { const z = zc + k * Lc; fs.stool(I, bx - 0.92, z); seat(bx - 1.2, z, Math.PI / 2, 'coffee'); fs.beerGlass(I, bx - 0.2, 1.12, z + 0.2, 1); }
  for (let i = 0; i < Math.round(Lc / 2); i++) I.pendant(bx - 0.35, TOP, zc - Lc / 2 + 1 + i * 2, 2.15, 0x1f5a34, 0.17, 0xffc478, 1.1);
  // a booth against the left wall: a table between two red benches, centred at z
  const booth = (zb) => {
    I.at(wl + 0.01, zb, 0, () => fs.booth(I, 1.8)); cb(-W2 + 1.1, zb, 1, 0, 1.0, 1.45, 1.4);
    seat(-W2 + 1.2, zb - 1.0, 0, 'sit'); seat(-W2 + 1.2, zb + 1.0, Math.PI, 'sit');
    lamp(-W2 + 1.2, zb, 1.75); fs.poster(I, wl + 0.02, 2.1, zb, rnd() < 0.5 ? 'po:beer1' : 'po:beer2', 0.72, 0.72, Math.PI / 2, 0x3a1f12);
  };
  const px = narrow ? 0.6 : deep ? 0 : -1, pz = deep ? D2 - 5.8 : Math.min(D2 - 5.2, 1.5), dartX = narrow ? -W2 + 1.3 : -W2 + 3;
  // the left wall: booths beside the counter when an aisle is left, else a drink rail; in a narrow room booths behind it
  if (!narrow) for (let zb = z0 + 1.45; zb + 1.45 < (deep ? pz - 2.2 : D2 - 3.1); zb += 3) booth(zb);
  else {
    I.box(wl + 0.16, 1.1, zc, 0.32, 0.06, Lc, 'wood', 0x5a3220, { bevel: 0.016 }); for (let q = -Lc / 2 + 0.4; q < Lc / 2; q += 1.2) I.box(wl + 0.1, 0.98, zc + q, 0.2, 0.18, 0.05, 'wood', 0x3a1f12, { bevel: 0.01 }); // a drink rail on brackets
    I.geo(new THREE.CylinderGeometry(0.022, 0.022, Lc, 10), wl + 0.16, 0.22, zc, 'steel', 0xd9a93f, { rx: Math.PI / 2 }); for (let q = -Lc / 2 + 0.3; q < Lc / 2; q += 1.3) I.rod([wl, 0.22, zc + q], [wl + 0.16, 0.22, zc + q], 0.012, 'steel', 0xd9a93f, 6);
    for (const k of [-0.3, 0, 0.3]) { seat(-W2 + 0.7, zc + k * Lc, -Math.PI / 2, 'chat'); fs.beerGlass(I, wl + 0.15, 1.13, zc + k * Lc + 0.25, 1); fs.poster(I, wl + 0.02, 1.95, zc + k * Lc + 0.9, k < 0 ? 'po:beer1' : 'po:beer2', 0.62, 0.62, Math.PI / 2, 0x3a1f12); }
    for (let zb = zEnd + 1.6; zb + 1.45 < D2 - 3.2; zb += 3) booth(zb);
  }
  if (!deep) for (const tx of [-W2 + 5, -W2 + 8.5]) if (tx + 1.6 < bx - 2) { // two tables with chairs in the front of a wide, shallow room
    const tz = z0 + 0.8;
    fs.roundTable(I, tx, tz, 0.46, 0.76); fs.beerGlass(I, tx + 0.15, 0.76, tz, 1); cb(tx, tz, 1, 0, 0.45, 0.45, 0.8);
    for (const sd of [-1, 1]) { fs.chair(I, tx + sd * 0.8, tz, -sd * Math.PI / 2); seat(tx + sd * 0.8, tz, sd < 0 ? Math.PI / 2 : -Math.PI / 2, 'sit'); }
    lamp(tx, tz, 2.0);
  }
  const PT = fsp.playTable(Fit, I, g, RM, px, pz); fs.poolLamp(I, px, pz, TOP); cb(px, pz, 1, 0, 0.75, 1.3, 1);
  spot(px, pz, 2.2, 'pool').table = PT;
  seat(px + (narrow ? -1.5 : 1.7), pz + 1.9, -2.4, 'chat'); if (!narrow) seat(px - 1.6, pz - 2.1, 0.6, 'chat');
  // the dartboard on the back wall and the throw line on the floor
  const DB = fsp.playBoard(I, g, RM, dartX, D2 - 0.15, Math.PI, { side: -1 }); // (whoever isn't throwing waits on the room's side, not in the wall)
  spot(dartX, D2 - 2.6, 1.5, 'darts').board = DB;
  seat(dartX + 1.4, D2 - 1.2, Math.PI + 0.6, 'chat');
  // the jukebox in the back corner on the bar's side, the restrooms' door between it and the darts
  store.juke = [W2 - 0.9, D2 - 0.6]; // (where its music comes from: main.js, radio.js)
  fs.jukebox(I, W2 - 0.9, D2 - 0.46, Math.PI); cb(W2 - 0.9, D2 - 0.45, 1, 0, 0.5, 0.35, 1.6);
  const r0 = dartX + 2.2, r1 = W2 - 1.5; if (r1 - r0 > 1.1) restDoor(I, (r0 + r1) / 2, D2 - 0.15);
  if (!narrow) fs.tv(I, wl, Math.min(2.95, CH - 0.9), 0.4, Math.PI / 2, 1.3, 'tv:news');
  // neon beer signs: back wall, left wall, over the back bar, OPEN in the side light by the door
  const pickN = NEONS.slice().sort(() => Math.random() - 0.5), ny = Math.min(2.75, CH - 1.1);
  neon(g, pickN[0][0], pickN[0][1], Math.min(2.2, w * 0.3), narrow ? 0.9 : 0.6, ny, D2 - 0.17, Math.PI);
  neon(g, pickN[1][0], pickN[1][1], 2.0, -W2 + 0.17, ny, narrow ? D2 - 4.5 : -D2 + 1.6, Math.PI / 2);
  if (ins.bay > 0.9) neon(g, 'OPEN', '#ff2a2a', Math.min(0.9, ins.bay - 0.62), ins.door + (0.62 + ins.bay) / 2, 1.9, -D2 - 0.04, Math.PI);
  for (const [lx, lz] of [[-W2 / 2, -D2 / 2], [-W2 / 2, D2 / 2], [0, 0]]) I.spot(lx, TOP, lz, 0xffb870, 0.8);
  return { clerk, cx: bx - 1, cz: zc };
}
function drop(R) {
  if (R.group.userData.entry) removeEntry(R.group.userData.entry);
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
function storefront(s, make = buildRoom) {
  if (s.inside) { // a room inside a real building: its floor over the ground in there (the map's ground runs on under the model), a step up at most
    const R = s.inside, cs = Math.cos(R.rot), sn = Math.sin(R.rot);
    let top = R.y;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const lx = (i / 4 - 0.5) * (R.w - 0.4), lz = (j / 4 - 0.5) * (R.d - 0.4); top = Math.max(top, W.groundHeight(R.x + lx * cs + lz * sn, R.z - lx * sn + lz * cs) + 0.03); }
    return make(s, s.cx, Math.min(top, W.groundHeight(s.x, s.z) + 0.4), s.cz, s.face, false);
  }
  const fx = Math.sin(s.face), fz = Math.cos(s.face), at = (lx, lz) => W.groundHeight(s.cx + lx * fz + lz * fx, s.cz - lx * fx + lz * fz);
  const g0 = at(0, -s.d / 2), y = Math.min(g0 + 0.45, Math.max(g0, at(0, 0), at(-s.w / 2, s.d / 2), at(s.w / 2, s.d / 2)));
  return make(s, s.cx, y, s.cz, s.face, false);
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
let scanI = 0, job = null; // job: the shop being put together { s, it }, a few ms a frame
const STEP_MS = 2.5;
let audioRoom = null, audioStreet = 0;
// Per frame: build/remove storefronts around you, work out which shop you're standing in, animate the people.
export function updateRoom(dt, me, threat) {
  if (!scene) return;
  const px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z;
  const s = stores.length ? stores[(scanI = (scanI + 1) % stores.length)] : null; // one store a frame
  if (s && s.w) {
    const dd = Math.hypot(s.cx - px, s.cz - pz);
    // wait for the tile's data so the floor matches the detailed ground
    if (!s.room && dd < NEAR && !job && W.tiles.has(`${Math.floor(s.cx / 200)}_${Math.floor(s.cz / 200)}`)) job = { s, it: storefront(s, roomSteps) };
    else if (s.room && dd > FAR && s.room !== room) { drop(s.room); built.delete(s.room); s.room = null; }
  }
  if (job) { // (on foot and nearly at its door: all of it now)
    const now = !me.veh && Math.hypot(job.s.cx - px, job.s.cz - pz) < 22, t0 = performance.now();
    let r; do r = job.it.next(); while (!r.done && (now || performance.now() - t0 < STEP_MS));
    if (r.done) { built.add((job.s.room = r.value)); r.value.group.visible = true; job = null; }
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
  if (lit) { light.position.set(lit.lx ?? lit.x, lit.y + (lit.ly ?? 3.8), lit.lz ?? lit.z); light.color.setHex(lit.light?.[0] ?? (lit.kind === 'casino' ? 0xffc27a : lit.kind === 'bar' ? 0xffc48a : 0xfff4e0)); }
  light.intensity = !lit ? 0 : lit.light ? lit.light[1] : lit.kind === 'casino' ? 30 : lit.kind === 'bar' ? 9 : 12;
  if (fill && !room) { light.position.set(fill.x, fill.y, fill.z); light.color.setHex(fill.c); light.intensity = fill.i; } // (a story scene's own lamp)
  if (room?.spin) room.spin.rotation.z += dt * 1.6;
  // sound.js: the street over a room under it isn't heard down there (and the room isn't heard up on the street)
  if (room !== audioRoom) { audioRoom = room; audioStreet = room ? W.groundHeight(room.x, room.z) : 0; }
  setAudioRoom(room, audioStreet);
  for (const R of built) if (R.near) { const v = R === room || Math.hypot(R.x - px, R.z - pz) < 55; if (R.shown !== v) { R.shown = v; for (const m of R.near) m.visible = v; } }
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
    if (folkAct && p !== R.clerk && !scared && (R.kind === 'casino' || p.play)) st = folkAct(p, R, dtp) || st; // (at the tables and machines: playact.js)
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
let folkAct = null; export function setFolk(f) { folkAct = f; }
export function nearExit(x, z) { return room && room.exit && Math.hypot(room.exit.x - x, room.exit.z - z) < 2.2; }
// at the counter: anywhere along its front (a shop counter is 7 m long), else within reach of its middle
export function nearCounter(x, z) {
  const c = room && room.counter;
  if (!c) return false;
  if (!c.seg) return Math.hypot(c.x - x, c.z - z) < 2.6;
  const dx = x - room.x, dz = z - room.z, lx = dx * room.cs - dz * room.sn, lz = dx * room.sn + dz * room.cs;
  return Math.hypot(lx - Math.max(c.seg[0], Math.min(c.seg[1], lx)), lz - c.seg[2]) < 1.3;
}
