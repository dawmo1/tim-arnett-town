// Uncle Dale's alien easter egg (Dain, 2026-12-19). Online only.
// 1. Dale's site (src/web/sites/dale.js) says he wants 341,298 visitors one day. Click his visitor counter and type that
//    number: a new post goes up (posted(): localStorage 'tat-dale-egg'), the place he thinks the aliens landed, with a
//    Set GPS waypoint button.
// 2. At the spot (a bean field off North 2300th Avenue between Colona and Geneseo, SITE) Dale waits by a crashed craft.
//    Walk up to him: a short cut-scene, then aliens pop out of nowhere, two waves, and Dale fights alongside with his
//    shotgun. Die or run off and they go back into hiding (try again).
// 3. A last cut-scene (he won't post about it, the government would come for him; take whatever you want), and the
//    raygun lies by the wreck: walk over it. The raygun is weapon index 27 in main.js WEAPONS, saved in the profile's
//    'wo' list like any bought gun (the rules already allow indices up to 60), so it's yours for good, on every device.
// The egg is done when you own the raygun (ctx.hasRaygun()). Everything here is local to your own game (other players
// don't see your aliens). main.js hooks: shot() in fire(), melee() in meleeLand(), blast() in explode(), tickDale() in
// update(), blips() in mapBlips(), busy() quiets street events.
import * as THREE from 'three';
import * as W from './world.js';
import * as cut from './story/cutscene.js';
import { STORY } from './story/mode.js';
import { person, pose, mission, clearMission, headArrow, marker, dropMarker, K } from './events/kit.js';
import { dropScripted, say } from './npc.js';
import { setProp, muzzleOf } from './character.js';
import { roleLook, isFemale } from './people/looks.js';
import * as fx from './fx.js';
import { bolt, flash, zap, tickRay, setRayScene } from './raygun.js';
import { angDiff } from './util.js';
import { addBoxes, removeBoxes, makeBox } from './city/collide.js';

export const GOAL = 341298;
export const SITE = { x: 28000, z: 4700 }; // the bean field (no road within 300 m, no building within 400 m)
export const SITE_NAME = 'a bean field off North 2300th Avenue, between Colona and Geneseo';
const KEY = 'tat-dale-egg';
const DALE_AT = { x: SITE.x + 7, z: SITE.z + 4 }; // where he waits, a few steps from the wreck
const LOOT_AT = { x: SITE.x - 5.5, z: SITE.z + 6 }; // (clear of the hull, on Dale's side)

let ctx = null;
export function initDale(c) { ctx = c; setRayScene(c.scene); }

const ls = { get() { try { return localStorage.getItem(KEY); } catch { return null; } }, set(v) { try { localStorage.setItem(KEY, v); } catch { /* private window */ } } };
export const done = () => !!ctx?.hasRaygun?.();
export const posted = () => done() || ls.get() === '1';
export function post() { if (STORY) return false; ls.set('1'); return true; }
export function gps() { ctx?.waypoint?.(SITE.x, SITE.z); }

// ---------- state ----------
// phase: 'idle' (Dale waits) | 'talk' (cut-scene) | 'fight' | 'outro' (cut-scene) | 'loot' (the raygun on the ground) | 'over'
let phase = 'idle', built = null, wave = 0, pending = 0, waveT = 0, daleT = 0, smokeT = 0, nagT = 0, leaveT = 0;
const ev = { people: [], marks: [], props: [], cars: [] };
const aliens = [], orbs = [];

const gy = (x, z) => W.groundHeight(x, z);
const P = () => ctx.player();

// ---------- the crash site ----------
function buildSite() {
  const g = new THREE.Group();
  const y0 = gy(SITE.x, SITE.z);
  g.position.set(SITE.x, y0, SITE.z);
  // a scorched circle in the beans
  const burn = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({ color: 0x14110d, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  burn.rotation.x = -Math.PI / 2; burn.position.y = 0.06; g.add(burn);
  // the craft: a six-sided lens hull, tipped up and half buried, a cracked violet core and three bent legs
  const hull = new THREE.MeshStandardMaterial({ color: 0x8fa3a8, metalness: 0.85, roughness: 0.35 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x3a3f4a, metalness: 0.7, roughness: 0.5 });
  const core = new THREE.MeshStandardMaterial({ color: 0xc58bff, emissive: 0x9b3cff, emissiveIntensity: 1.8, roughness: 0.2 });
  const craft = new THREE.Group(); craft.position.set(0, 0.2, 0); craft.rotation.set(0.42, 0.6, 0.18); g.add(craft);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 1.1, 6), hull); craft.add(lens);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 4.2, 0.9, 6), hull); top.position.y = 1; craft.add(top);
  const bot = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 2.6, 0.7, 6), trim); bot.position.y = -0.9; craft.add(bot);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x223040, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.6 })); dome.position.y = 1.45; craft.add(dome);
  const coreM = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 1), core); coreM.position.y = 1.7; craft.add(coreM);
  for (let i = 0; i < 6; i++) { // running lights round the rim (blink in tick) and fin plates
    const a = (i / 6) * Math.PI * 2;
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0x9dff6a })); l.position.set(Math.cos(a) * 4.35, 0, Math.sin(a) * 4.35); l.userData.blink = i; craft.add(l);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 1.4), trim); fin.position.set(Math.cos(a + 0.52) * 3.4, 1.2, Math.sin(a + 0.52) * 3.4); fin.rotation.y = -a - 0.52; craft.add(fin);
  }
  for (let i = 0; i < 3; i++) { // landing legs, one snapped
    const a = (i / 3) * Math.PI * 2 + 0.3, leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, i === 1 ? 1.2 : 2.4, 6), trim);
    leg.position.set(Math.cos(a) * 3, -1.6, Math.sin(a) * 3); leg.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); craft.add(leg);
  }
  // torn hull plates strewn about
  for (let i = 0; i < 7; i++) { const a = i * 2.1, d = 5 + (i % 3) * 2.2, p = new THREE.Mesh(new THREE.BoxGeometry(0.9 + (i % 2) * 0.6, 0.06, 0.7), hull); p.position.set(Math.cos(a) * d, 0.08, Math.sin(a) * d); p.rotation.set(0.2 * (i % 3), a, 0.15); g.add(p); }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = o.material !== burn.material; o.receiveShadow = true; } });
  ctx.scene.add(g);
  // you can't walk through it: three crossed boxes round the hull (a hexagon, near enough)
  addBoxes('dale-wreck', [0, 1, 2].map((i) => { const a = 0.6 + (i * Math.PI) / 3; return makeBox(SITE.x, SITE.z, Math.cos(a), Math.sin(a), 3.9, 2.2, y0 - 1, 4); }));
  return { g, coreM, craft };
}
function daleLook() {
  let s = 7; const r = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  let L = roleLook('farmer', r);
  for (let i = 0; i < 40 && isFemale(L); i++) L = roleLook('farmer', r); // (Dale's a he)
  L = L.slice(); L[13] = 0; L[18] = 0; // no hat (the foil goes on), no mask
  return L;
}
function spawnDale(x, z, h) {
  const w = person(ev, 'farmer', x, z, h, daleLook());
  w.y = gy(x, z); w.dale = true; w.hp = 1e6; w.name = 'Uncle Dale';
  setProp(w.ch, 'foil', true);
  headArrow(ev, w, 0x7cff4f, 0.9);
  return w;
}
const dale = () => ev.people.find((w) => w.dale);
function build() {
  if (built) return;
  built = buildSite();
  if (phase !== 'over') spawnDale(DALE_AT.x, DALE_AT.z, Math.atan2(SITE.x - DALE_AT.x, SITE.z - DALE_AT.z));
  if (phase === 'loot') addLoot();
}
function teardown() {
  clearFight();
  for (const w of ev.people) dropScripted(w);
  for (const m of ev.props) m.parent?.remove(m);
  for (const m of [...ev.marks]) dropMarker(ev, m);
  ev.people.length = 0; ev.props.length = 0;
  if (built) { removeBoxes('dale-wreck'); built.g.parent?.remove(built.g); built.g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose?.(); } }); built = null; }
  if (loot) { loot.parent?.remove(loot); loot = null; }
}

// ---------- aliens: an original design (a tall pale head with one glowing visor band, a plum spindle body, four thin
// arms and a hover ring instead of legs), floating, firing slow violet plasma orbs ----------
let AM = null;
function alienParts() {
  if (AM) return AM;
  AM = {
    skin: new THREE.MeshStandardMaterial({ color: 0xbfe3c8, roughness: 0.55, metalness: 0.05 }),
    body: new THREE.MeshStandardMaterial({ color: 0x4a2850, roughness: 0.3, metalness: 0.6 }),
    visor: new THREE.MeshBasicMaterial({ color: 0xff4fd8 }), pupil: new THREE.MeshBasicMaterial({ color: 0xfff6ff }),
    ring: new THREE.MeshBasicMaterial({ color: 0xb46bff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
    orb: new THREE.MeshBasicMaterial({ color: 0xd28bff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
    head: new THREE.SphereGeometry(1, 14, 10), spindle: new THREE.ConeGeometry(0.2, 0.75, 8), torus: new THREE.TorusGeometry(0.32, 0.05, 6, 20),
    arm: new THREE.CylinderGeometry(0.035, 0.025, 0.55, 6), band: new THREE.TorusGeometry(0.29, 0.035, 5, 18, Math.PI * 0.8).rotateZ(Math.PI * 0.1), ball: new THREE.SphereGeometry(1, 10, 8),
  };
  return AM;
}
function alienMesh(big) {
  const A = alienParts(), g = new THREE.Group();
  const add = (geo, m, x, y, z, sx = 1, sy = sx, sz = sx) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o; };
  const ring = add(A.torus, A.ring, 0, 0.32, 0); ring.rotation.x = Math.PI / 2;
  const sp = add(A.spindle, A.body, 0, 0.72, 0); sp.rotation.x = Math.PI;
  add(A.ball, A.body, 0, 1.2, 0, 0.3, 0.36, 0.22);
  add(A.ball, A.skin, 0, 1.47, 0, 0.09, 0.12, 0.09); // neck
  add(A.head, A.skin, 0, 1.86, 0.02, 0.27, 0.4, 0.29);
  const v = add(A.band, A.visor, 0, 1.9, 0.02); v.rotation.x = Math.PI / 2; v.scale.set(1, 1, 1.7); // one glowing visor band round the front of the skull
  for (const ex of [-0.1, 0, 0.1]) add(A.ball, A.pupil, ex, 1.9, 0.335 - Math.abs(ex) * 0.3, 0.035); // three bright pupils in it
  for (const s of [-1, 1]) { // ridged fins on the skull
    const f = add(A.ball, A.skin, s * 0.2, 2.05, -0.06, 0.04, 0.18, 0.1); f.rotation.z = -s * 0.5;
  }
  const arms = [];
  for (const [s, y, rz] of [[-1, 1.33, -0.9], [1, 1.33, 0.9], [-1, 1.12, -0.45], [1, 1.12, 0.45]]) {
    const piv = new THREE.Group(); piv.position.set(s * 0.25, y, 0); g.add(piv);
    const a = new THREE.Mesh(A.arm, A.skin); a.position.y = -0.27; piv.add(a);
    const hand = new THREE.Mesh(A.ball, A.visor); hand.scale.setScalar(0.04); hand.position.y = -0.55; piv.add(hand);
    piv.rotation.z = rz; piv.rotation.x = -0.4; piv.userData.rz = rz; arms.push(piv);
  }
  g.userData.ring = ring; g.userData.arms = arms;
  if (big) g.scale.setScalar(1.4);
  g.traverse((o) => { if (o.isMesh && o.material !== A.ring) o.castShadow = true; });
  return g;
}
function spawnAlien(x, z, big = false) {
  const m = alienMesh(big); m.position.set(x, gy(x, z) + 0.2, z); m.scale.multiplyScalar(0.01);
  ctx.scene.add(m);
  const a = { m, x, z, y: gy(x, z), s: big ? 1.4 : 1, hp: big ? 260 : 90, big, t: 0, fireT: 1.2 + Math.random() * 1.8, tgtT: 0, tgt: null, orbit: Math.random() < 0.5 ? 1 : -1, ph: Math.random() * 6, dead: 0 };
  aliens.push(a);
  flash({ x, y: a.y + 1.2, z }, 0xb46bff, 2.2, 0.5); flash({ x, y: a.y + 0.5, z }, 0xffffff, 1, 0.2);
  fx.smokePuff(x, a.y + 0.3, z, true, 1.2);
  zap(x, z, true);
  return a;
}
function killAlien(a) {
  if (a.dead) return;
  a.dead = 0.001; a.hp = 0;
  flash({ x: a.x, y: a.y + 1.4 * a.s, z: a.z }, 0xff4fd8, 1.6 * a.s, 0.45); fx.sparks(a.x, a.y + 1.4, a.z, 14);
  zap(a.x, a.z, true);
}
function hurtAlien(a, dmg) {
  if (a.dead) return false;
  a.hp -= dmg; a.hitT = 0.15;
  if (a.hp <= 0) { killAlien(a); return true; }
  return false;
}
const alive = () => aliens.filter((a) => !a.dead);
function clearFight() {
  for (const a of aliens) a.m.parent?.remove(a.m);
  for (const o of orbs) o.m.parent?.remove(o.m);
  aliens.length = 0; orbs.length = 0;
}

function stepAlien(a, dt, d) {
  a.t += dt;
  if (a.dead) { // shrink, spin and sink, then go
    a.dead += dt; const k = Math.min(1, a.dead / 0.7);
    a.m.scale.setScalar(a.s * Math.max(0.01, 1 - k)); a.m.rotation.y += dt * 14; a.m.position.y -= dt * 0.8;
    if (k >= 1) { a.m.parent?.remove(a.m); aliens.splice(aliens.indexOf(a), 1); }
    return;
  }
  const grow = Math.min(1, a.t / 0.45);
  if ((a.tgtT -= dt) <= 0) { a.tgtT = 3 + Math.random() * 3; a.tgt = d && Math.random() < 0.3 ? 'dale' : 'me'; }
  const me = P(), T = a.tgt === 'dale' && d ? { x: d.x, y: d.y ?? gy(d.x, d.z), z: d.z } : { x: me.x, y: me.y, z: me.z };
  const dx = T.x - a.x, dz = T.z - a.z, dist = Math.hypot(dx, dz) || 1;
  // keep 9-15 m off, circling; stay round the field
  const want = a.big ? 13 : 11, rad = (dist - want) / dist;
  let vx = dx * rad * 0.9 + (-dz / dist) * a.orbit * 3.2, vz = dz * rad * 0.9 + (dx / dist) * a.orbit * 3.2;
  for (const b of aliens) if (b !== a && !b.dead) { const ex = a.x - b.x, ez = a.z - b.z, e = Math.hypot(ex, ez); if (e < 3.5 && e > 0.01) { vx += (ex / e) * 3; vz += (ez / e) * 3; } }
  const sp = Math.hypot(vx, vz), max = a.big ? 3 : 4.2; if (sp > max) { vx *= max / sp; vz *= max / sp; }
  a.x += vx * dt; a.z += vz * dt;
  const fs = Math.hypot(a.x - SITE.x, a.z - SITE.z) || 0.01;
  if (fs < 6.5) { a.x = SITE.x + (a.x - SITE.x) * 6.5 / fs; a.z = SITE.z + (a.z - SITE.z) * 6.5 / fs; } // (out of the wreck)
  if (fs > 45) { a.x = SITE.x + (a.x - SITE.x) * 45 / fs; a.z = SITE.z + (a.z - SITE.z) * 45 / fs; a.orbit = -a.orbit; }
  if (Math.random() < dt * 0.15) a.orbit = -a.orbit;
  a.y = gy(a.x, a.z) + 0.15 + Math.sin(a.t * 2.2 + a.ph) * 0.12;
  a.m.position.set(a.x, a.y, a.z);
  a.m.rotation.y += angDiff(a.m.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 6);
  a.m.scale.setScalar(a.s * grow * (a.hitT > 0 ? 1.06 : 1)); a.hitT = Math.max(0, (a.hitT || 0) - dt);
  const ud = a.m.userData; ud.ring.rotation.z += dt * 5; ud.ring.material.opacity = 0.6 + Math.sin(a.t * 9) * 0.25;
  for (let i = 0; i < ud.arms.length; i++) ud.arms[i].rotation.z = ud.arms[i].userData.rz + Math.sin(a.t * 3 + i) * 0.18;
  // fire: a slow plasma orb at the target's chest, give or take
  if (grow >= 1 && phase === 'fight' && (a.fireT -= dt) <= 0 && dist < 40) {
    a.fireT = (a.big ? 1.6 : 2.6) + Math.random() * 1.6;
    const from = { x: a.x + Math.sin(a.m.rotation.y) * 0.45 * a.s, y: a.y + 1.25 * a.s, z: a.z + Math.cos(a.m.rotation.y) * 0.45 * a.s };
    const sp2 = a.big ? 1.1 : 1.6, to = { x: T.x + (Math.random() - 0.5) * sp2 * 2, y: T.y + 1.1 + (Math.random() - 0.5) * sp2, z: T.z + (Math.random() - 0.5) * sp2 * 2 };
    const ox = to.x - from.x, oy = to.y - from.y, oz = to.z - from.z, ol = Math.hypot(ox, oy, oz) || 1, v = 19;
    const m = new THREE.Mesh(alienParts().ball, alienParts().orb); m.scale.setScalar(a.big ? 0.24 : 0.17); m.position.set(from.x, from.y, from.z); ctx.scene.add(m);
    orbs.push({ m, x: from.x, y: from.y, z: from.z, vx: ox / ol * v, vy: oy / ol * v, vz: oz / ol * v, t: 0, dmg: a.big ? 30 : 22 });
    flash(from, 0xd28bff, 0.5, 0.15); zap(a.x, a.z, true);
  }
}
function stepOrbs(dt, d) {
  const me = P();
  for (let i = orbs.length - 1; i >= 0; i--) {
    const o = orbs[i]; o.t += dt;
    o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.m.position.set(o.x, o.y, o.z);
    let end = o.t > 3 || o.y < gy(o.x, o.z);
    if (!end && !me.dead && Math.hypot(o.x - me.x, o.z - me.z) < 0.75 && o.y > me.y + 0.2 && o.y < me.y + 2) { ctx.hurt(o.dmg, { x: o.x - o.vx, z: o.z - o.vz }); end = true; }
    if (!end && d && Math.hypot(o.x - d.x, o.z - d.z) < 0.7 && o.y < (d.y ?? 0) + 2) { end = true; if (Math.random() < 0.4) say(d, pickLine(DALE_HIT), 1.8); }
    if (end) { flash(o, 0xd28bff, 0.5, 0.25); o.m.parent?.remove(o.m); orbs.splice(i, 1); }
  }
}

// ---------- Dale ----------
const DALE_FIGHT = ['Not in my county!', 'Eat buckshot, space man!', 'THE CORN WAS RIGHT!', 'I KNEW IT! I KNEW IT!', 'Get off my beans!', 'Who\'s crazy NOW, Barb?!', 'Reloading! Cover me!', 'That one\'s got a face like a lightbulb!'];
const DALE_HIT = ['Ow! That tingles!', 'My fillings are humming!', 'Missed me, lightbulb!', 'Ha! Tinfoil works!'];
let lastLine = '';
function pickLine(L) { let s; do s = L[(Math.random() * L.length) | 0]; while (s === lastLine && L.length > 1); lastLine = s; return s; }
function daleFights(d, dt) {
  if (!d) return;
  const list = alive();
  let best = null, bd = 42;
  for (const a of list) { const e = Math.hypot(a.x - d.x, a.z - d.z); if (e < bd && a.t > 0.45) { bd = e; best = a; } }
  if (!best) { pose(d, {}, 0); return; }
  d.h += angDiff(d.h, Math.atan2(best.x - d.x, best.z - d.z)) * Math.min(1, dt * 7);
  pose(d, { aim: true, weapon: 'gun', wmodel: 'shotgun' }, 0);
  if ((daleT -= dt) > 0) return;
  daleT = 1.3 + Math.random() * 0.7;
  const mz = muzzleOf(d.ch), p = mz ? { x: mz.x, y: mz.y, z: mz.z } : { x: d.x + Math.sin(d.h) * 0.7, y: (d.y ?? gy(d.x, d.z)) + 1.4, z: d.z + Math.cos(d.h) * 0.7 };
  const hit = Math.random() < 0.75, t = { x: best.x + (hit ? 0 : (Math.random() - 0.5) * 3), y: best.y + 1.3 * best.s, z: best.z + (hit ? 0 : (Math.random() - 0.5) * 3) };
  const l = Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z) || 1;
  fx.muzzleFlash(p, { x: (t.x - p.x) / l, y: (t.y - p.y) / l, z: (t.z - p.z) / l }, 1.5);
  for (let k = 0; k < 3; k++) fx.tracer(p, { x: t.x + (Math.random() - 0.5) * 0.6, y: t.y + (Math.random() - 0.5) * 0.5, z: t.z + (Math.random() - 0.5) * 0.6 });
  fx.soundShot('shotgun', 0, d.x, d.z);
  if (hit) hurtAlien(best, 32);
  if (Math.random() < 0.3) say(d, pickLine(DALE_FIGHT), 2.2);
}

// ---------- the cut-scenes ----------
// put the player 2.3 m from Dale, facing each other; returns both spots and the line between them
function stage(d) {
  const me = P(), a = Math.atan2(me.x - d.x, me.z - d.z), px = d.x + Math.sin(a) * 2.3, pz = d.z + Math.cos(a) * 2.3;
  ctx.place(px, gy(px, pz), pz, a + Math.PI);
  d.h = a; pose(d, {}, 0);
  return { px, pz, a };
}
// over the shoulder of (from) at (to): eye height, a little to one side
function ots(from, to, side = 1, back = 1.5) {
  const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
  const cx = from.x - ux * back + uz * 0.55 * side, cz = from.z - uz * back - ux * 0.55 * side;
  return { cam: [cx, gy(cx, cz) + 1.75, cz], look: [to.x, gy(to.x, to.z) + 1.6, to.z] };
}
function talk() {
  const d = dale(); if (!d) return;
  ctx.lock(); phase = 'talk'; clearMission(ev);
  for (const m of ev.props) m.parent?.remove(m); ev.props.length = 0; // (the arrow over his head: you found him)
  const s = stage(d), me = { x: s.px, z: s.pz }, wy = gy(SITE.x, SITE.z);
  const wide = (k) => { const a = s.a + 1.9 + k * 0.4; return { cam: [d.x + Math.sin(a) * 9, gy(d.x, d.z) + 3.2, d.z + Math.cos(a) * 9], look: [(d.x + SITE.x) / 2, wy + 1.4, (d.z + SITE.z) / 2] }; };
  cut.play([
    { dur: 4.2, ...wide(0), to: { cam: wide(1).cam }, fade: 'in', line: ['Uncle Dale', 'Psst. Over here. Keep your voice down. The corn has ears, and the beans are snitches.'] },
    { dur: 4.6, ...ots(me, d, 1), line: ['Uncle Dale', 'You read the post! Three hundred forty-one thousand two hundred ninety-eight. I KNEW one of my visitors was real.'] },
    { dur: 3.2, ...ots(d, me, -1), line: ['You', 'Dale. It\'s a crumpled grain bin.'] },
    { dur: 4.4, ...ots(me, d, 1), line: ['Uncle Dale', 'Grain bins don\'t hum, kid. And they don\'t leave a scorch mark shaped like my Social Security number.'] },
    { dur: 4.4, cam: [SITE.x + Math.sin(s.a) * 12, wy + 2.4, SITE.z + Math.cos(s.a) * 12], look: [SITE.x, wy + 1.2, SITE.z], to: { cam: [SITE.x + Math.sin(s.a) * 8, wy + 1.8, SITE.z + Math.cos(s.a) * 8] }, line: ['Uncle Dale', 'Came down Tuesday night. I\'ve been out here with a thermos and my good shotgun ever since. Nobody believes me. Not even the sheriff.'] },
    { dur: 3.6, ...ots(me, d, -1), line: ['Uncle Dale', 'Thing is, I got a real strong feeling they\'re still—'], at: () => { pose(d, { aim: true, weapon: 'gun', wmodel: 'shotgun' }, 0); } },
    { dur: 3.4, ...wide(2), shake: 0.05, line: ['Uncle Dale', '—HERE! TOLD YOU! I TOLD EVERYBODY!'], at: () => startWave(1) },
  ], () => { phase = 'fight'; if (!wave) startWave(1); mission(ev, 'Fight off the #aliens# with @Uncle Dale@.', 8); ctx.announce?.('THEY\'RE REAL', 'Fight them off with Uncle Dale', '#b46bff'); });
}
function outro() {
  const d = dale(); if (!d) { phase = 'loot'; addLoot(); return; }
  ctx.lock(); phase = 'outro'; clearMission(ev); clearFight();
  const s = stage(d), me = { x: s.px, z: s.pz }, ly = gy(LOOT_AT.x, LOOT_AT.z);
  cut.play([
    { dur: 4, ...ots(me, d, 1), fade: 'in', line: ['Uncle Dale', 'Whoo! And STAY off my county! ...You okay, kid? You did good. Real good.'] },
    { dur: 3, ...ots(d, me, -1), line: ['You', 'So. You gonna post about this?'] },
    { dur: 5, ...ots(me, d, 1), line: ['Uncle Dale', 'Post it? You nuts? The second this hits the Truth Zone there\'s a black SUV in my driveway and I\'m a "weather balloon guy" in a basement in Nevada.'] },
    { dur: 4, ...ots(me, d, -1), line: ['Uncle Dale', 'Nope. Nothing happened here. I was fishing. You were also fishing. We didn\'t catch anything.'] },
    { dur: 4.6, ...ots(d, me, 1), line: ['Uncle Dale', 'Tell you what. Take whatever you want off that thing. Finders keepers. That\'s the law. I looked it up. Sort of.'] },
    { dur: 3.8, cam: [LOOT_AT.x + 2.6, ly + 1.3, LOOT_AT.z + 2.2], look: [LOOT_AT.x, ly + 0.2, LOOT_AT.z], to: { cam: [LOOT_AT.x + 1.6, ly + 0.9, LOOT_AT.z + 1.4] }, line: ['Uncle Dale', 'That glowy one looks fun. Point it at the sky, not at me. Or the corn.'], at: () => addLoot() },
  ], () => { phase = 'loot'; addLoot(); mission(ev, 'Take the *raygun* from the wreck.', 0); });
}

// ---------- the waves ----------
function startWave(n) {
  wave = n; waveT = 0;
  const count = n === 1 ? 4 : 5, a0 = Math.random() * 6.28;
  for (let i = 0; i < count; i++) {
    const a = a0 + (i / count) * Math.PI * 2, r = 12 + Math.random() * 7;
    pending++;
    setTimeout(() => { pending = Math.max(0, pending - 1); if (phase === 'fight' || phase === 'talk') spawnAlien(SITE.x + Math.sin(a) * r, SITE.z + Math.cos(a) * r, n === 2 && i === 0); }, i * (n === 1 ? 120 : 380));
  }
}
function resetFight(text) {
  clearFight(); phase = 'idle'; wave = 0; pending = 0;
  const d = dale(); if (d) pose(d, {}, 0);
  mission(ev, text, 6, true);
}

// ---------- the raygun on the ground ----------
let loot = null;
function addLoot() {
  if (loot || !built) return;
  const m = ctx.raygunMesh?.(); if (!m) return;
  const g = new THREE.Group(); m.scale.setScalar(2.2); m.rotation.set(0, 0.6, Math.PI / 2); g.add(m);
  g.position.set(LOOT_AT.x, gy(LOOT_AT.x, LOOT_AT.z) + 0.25, LOOT_AT.z);
  ctx.scene.add(g); loot = g;
  marker(ev, LOOT_AT.x, LOOT_AT.z, 0x7cff4f, 1.1, 1.6);
}
function takeLoot() {
  ctx.giveRaygun();
  flash({ x: LOOT_AT.x, y: gy(LOOT_AT.x, LOOT_AT.z) + 0.6, z: LOOT_AT.z }, 0x7cff4f, 2, 0.5);
  if (loot) { loot.parent?.remove(loot); loot = null; }
  for (const m of [...ev.marks]) dropMarker(ev, m);
  clearMission(ev);
  ctx.announce?.('RAYGUN', 'Unlimited charge. It\'s in your weapon wheel for good.', '#7cff4f');
  const d = dale(); if (d) { say(d, 'Nothing happened here! Bye now!', 3); d.leave = true; }
  for (const m of ev.props) m.parent?.remove(m); ev.props.length = 0; // (the arrow over his head)
  phase = 'over'; leaveT = 0;
}

// ---------- every frame (main.js update) ----------
export function tickDale(dt) {
  tickRay(dt);
  if (!ctx || STORY) return;
  if (!STORY) cut.update(dt);
  const me = P();
  const show = ctx.online() && posted() && (!done() || phase === 'over' && built);
  const dist = Math.hypot(me.x - SITE.x, me.z - SITE.z);
  if (!show || dist > 650) { if (built && !cut.active()) { if (phase !== 'over' && phase !== 'loot') phase = 'idle'; teardown(); if (phase === 'over') phase = 'gone'; } return; }
  if (phase === 'gone') return;
  if (dist < 450) build();
  if (!built) return;
  const t = performance.now() / 1000, d = dale();
  // the craft hums: its core pulses, its lights blink, it smokes
  built.coreM.material.emissiveIntensity = 1.4 + Math.sin(t * 4) * 0.6;
  built.craft.traverse((o) => { if (o.userData.blink !== undefined) o.visible = Math.sin(t * 5 + o.userData.blink) > -0.2; });
  if ((smokeT -= dt) <= 0) { smokeT = 0.9; fx.smokePuff(SITE.x + (Math.random() - 0.5) * 3, gy(SITE.x, SITE.z) + 2.4, SITE.z + (Math.random() - 0.5) * 3, true, 0.45); }
  if (loot) { loot.rotation.y += dt * 1.4; loot.position.y = gy(LOOT_AT.x, LOOT_AT.z) + 0.35 + Math.sin(t * 2.5) * 0.08; }
  if (d) { d.hp = 1e6; if (d.mode !== 'script' && !d.ch.rag && !d.dead) { d.mode = 'script'; d.script = { speed: 0, pose: {} }; } }
  if (d && d.dead) { dropScripted(d); ev.people.splice(ev.people.indexOf(d), 1); if (phase !== 'over') spawnDale(DALE_AT.x, DALE_AT.z, 0); }
  for (const a of [...aliens]) stepAlien(a, dt, d);
  stepOrbs(dt, d);
  if (phase === 'idle') {
    if (d) { pose(d, {}, 0); if (Math.random() < dt * 0.08 && dist < 40) say(d, pickLine(['Over here!', 'Psst! Kid!', 'You seeing this?!', 'Don\'t touch anything. It hums.']), 2.4); }
    if (d && !me.dead && dist < 60) {
      const dd = Math.hypot(me.x - d.x, me.z - d.z);
      if (me.veh) { if (dd < 22 && (nagT -= dt) <= 0) { nagT = 12; mission(ev, 'Get out and talk to @Uncle Dale@.', 6); } }
      else if (dd < 4.5 && !ctx.busyUi()) talk();
    }
  } else if (phase === 'fight') {
    daleFights(d, dt);
    // ramming them with a car works too
    if (me.veh && Math.abs(me.vehSpeed) > 7) for (const a of alive()) if (Math.hypot(a.x - me.x, a.z - me.z) < 2.4) killAlien(a);
    if (me.dead) resetFight('The aliens got you. Uncle Dale is still out there. Come back and try again.');
    else if (dist > 220) resetFight('You left Uncle Dale on his own. The aliens went back into hiding.');
    else if (!alive().length && !aliens.length && !pending) {
      waveT += dt;
      if (wave === 1 && waveT > 0.6 && waveT - dt <= 0.6) cut.sub('Uncle Dale', 'That ain\'t all of \'em! The ship\'s spitting out more!', 3.5);
      if (wave === 1 && waveT > 3.5) { mission(ev, 'More #aliens#! Keep @Uncle Dale@ covered.', 6); startWave(2); }
      else if (wave === 2 && waveT > 1.5) outro();
    }
  } else if (phase === 'loot') {
    if (d) pose(d, {}, 0);
    if (!me.dead && !me.veh && Math.hypot(me.x - LOOT_AT.x, me.z - LOOT_AT.z) < 1.6) takeLoot();
  } else if (phase === 'over' && d) {
    leaveT += dt;
    const ax = d.x - SITE.x, az = d.z - SITE.z, al = Math.hypot(ax, az) || 1;
    d.h += angDiff(d.h, Math.atan2(ax, az)) * Math.min(1, dt * 4);
    d.x += (ax / al) * 1.6 * dt; d.z += (az / al) * 1.6 * dt; d.y = gy(d.x, d.z); pose(d, {}, 1.6 * 1.45);
    if (leaveT > 18) { dropScripted(d); ev.people.splice(ev.people.indexOf(d), 1); for (const m of ev.props) m.parent?.remove(m); ev.props.length = 0; }
  }
}

// ---------- main.js hooks ----------
// a bullet / bolt from o along d (unit), stopping at tMax: an alien in the way takes it ({ t, p, kill }); Dale in the way
// stops it with no harm (he isn't someone you can hurt here)
function raySphere(o, d, cx, cy, cz, r) {
  const ox = o.x - cx, oy = o.y - cy, oz = o.z - cz, b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - r * r, h = b * b - c;
  if (h < 0) return Infinity; const t = -b - Math.sqrt(h); return t > 0 ? t : Infinity;
}
export function shot(o, d, tMax, w) {
  if (!built) return null;
  let best = null, bt = tMax;
  for (const a of aliens) {
    if (a.dead || a.t < 0.3) continue;
    const tb = raySphere(o, d, a.x, a.y + 1.2 * a.s, a.z, 0.42 * a.s), th = raySphere(o, d, a.x, a.y + 1.86 * a.s, a.z, 0.34 * a.s), t = Math.min(tb, th);
    if (t < bt) { bt = t; best = { a, head: th < tb }; }
  }
  const dl = dale();
  if (dl) { const t = raySphere(o, d, dl.x, (dl.y ?? gy(dl.x, dl.z)) + 1.1, dl.z, 0.55); if (t < bt + 0.6) { if (Math.random() < 0.5) say(dl, pickLine(['Hey! Wrong guy!', 'WATCH IT!', 'I\'m on YOUR side!']), 2); return { t, p: { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t }, kill: false, dale: true }; } }
  if (!best) return null;
  const kill = hurtAlien(best.a, (w?.dmg || 20) * (best.head ? 1.6 : 1));
  const p = { x: o.x + d.x * bt, y: o.y + d.y * bt, z: o.z + d.z * bt };
  flash(p, 0xff4fd8, 0.35, 0.15);
  return { t: bt, p, kill };
}
export function melee(x, z, fx_, fz_, range, dmg) {
  if (!built) return false;
  const inFront = (px, pz) => { const dx = px - x, dz = pz - z, d = Math.hypot(dx, dz); return d < range + 0.4 && (dx * fx_ + dz * fz_) / (d || 1) > 0.3; };
  for (const a of aliens) if (!a.dead && inFront(a.x, a.z)) { hurtAlien(a, dmg * 1.5); return true; }
  const dl = dale(); if (dl && inFront(dl.x, dl.z)) { say(dl, 'Hey! Hands off, I\'m the good guy!', 2); return true; }
  return false;
}
export function blast(x, y, z, r) {
  for (const a of aliens) if (!a.dead && Math.hypot(a.x - x, a.z - z) < r) hurtAlien(a, 200 * (1 - Math.hypot(a.x - x, a.z - z) / r) + 40);
}
export function blips() {
  if (STORY || !posted() || done() || !ctx?.online()) return [];
  const b = [{ x: SITE.x, z: SITE.z, type: 'event', name: 'Uncle Dale\'s landing site' }];
  for (const a of aliens) if (!a.dead) b.push({ x: a.x, z: a.z, color: '#b46bff', name: 'Alien' });
  return b;
}
export const busy = () => phase === 'talk' || phase === 'fight' || phase === 'outro';
// (checks)
export const debug = () => ({ phase, wave, aliens: aliens.length, alive: alive().length, orbs: orbs.length, built: !!built, posted: posted(), done: done() });
export const debugAliens = () => aliens;
export function debugTalk() { if (built && phase === 'idle') talk(); }
