// Robbery targets out in the world, online (Phase 10, ROB-03). main.js calls update(dt) every frame, use() on E, hint()
// for the top-left "Press E" box, blast() from every explosion and blips() for the map.
//  - ATMs (atm.js): E at one with a gun out drills it (30 s by it, someone nearby hears and calls; the cash spills out), or
//    back a tow truck or rollback slowly into it to rip it out and drag it off. Get out and it drops; crack it (E, 18 s)
//    somewhere quiet: no stars, nobody within 80 ft, 1,000 ft+ from where it stood.
//  - The Blinks armored truck: a parcel van in armored grey that drives between real banks (the OSM bank points) in the
//    traffic, turning towards its next bank (traffic.js ag.goal). Ram it, shoot it up or box it in at gunpoint and it stops:
//    two guards get out shooting and the crew radios it in (3 stars). Guards down, pry the back doors (hold E) or blow them.
//  - Two walk-in shops built under their real fronts (like the casino's room): Okay Jewelers on SouthPark Mall's north side
//    in Moline (the real Kay Jewelers is inside the mall) and Prime Time Pawn & Loan on Brady Street, Davenport (the real
//    Premier Jewelry & Loan's building). robbery.js fits their cases and the pawn shop's safe. Liquor stores are the OSM
//    `alcohol` points among the corner stores (economy.js names them, robbery.js sets their till).
// Every target cools down for everyone online (robbery.js setCd: shared through net.js robcd, plus localStorage).
import { addEntry } from './entrydoors.js';
import * as THREE from 'three';
import * as W from './world.js';
import * as fx from './fx.js';
import { atms } from './atm.js';
import { stores } from './economy.js';
import { addDoor } from './city/doors.js';
import { addScripted, dropScripted, provoke, say, walkers } from './npc.js';
import { roleLook } from './character.js';
import { HATS } from './people/looks.js';
import { V } from './vehicles.js';
import { cdLeft, setCd, placeKey, heatMul } from './robbery.js';
import { fmtDist } from './util.js';

let ctx = null;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const now = () => performance.now() / 1000;

// ---------- the two shops (x, z = the sidewalk outside the door; face = into the shop; front = the shopfront on the wall) ----------
export const SHOPS = [
  // SouthPark Mall's north wall east of the main doors, Moline (wall z 6204.9 from x 6297 to 6315; the real Kay Jewelers is inside)
  { name: 'Okay Jewelers', kind: 'rob', sub: 'jewel', x: 6306, z: 6204.2, face: 0, front: [6306, 6204.7, Math.PI], sign: ['OKAY JEWELERS', '#10131c', '#e8d38a'] },
  // the real Premier Jewelry & Loan on Brady Street, Davenport: its west wall (x 845.1) faces Brady Street across the lot
  { name: 'Prime Time Pawn & Loan', kind: 'rob', sub: 'pawn', x: 844.4, z: -4339.7, face: Math.PI / 2, front: [844.85, -4339.7, -Math.PI / 2], sign: ['PRIME TIME PAWN', '#1d3b1f', '#ffd54f'] },
];
function shopFront(scene, s) {
  const [x, z, h] = s.front, [text, bg, fg] = s.sign;
  const g = new THREE.Group(); g.position.set(x, W.groundHeight(x, z), z); g.rotation.y = h;
  const panel = new THREE.MeshStandardMaterial({ color: new THREE.Color(bg), roughness: 0.5 }), trim = new THREE.MeshStandardMaterial({ color: new THREE.Color(fg), roughness: 0.3, metalness: 0.7 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x8fb8c9, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.5, depthWrite: false }), lit = new THREE.MeshBasicMaterial({ color: 0xfff1d0 });
  const box = (w, hh, d, m, px, py, pz) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m); o.position.set(px, py, pz); o.receiveShadow = true; g.add(o); return o; };
  box(9, 4.2, 0.2, panel, 0, 2.1, 0); box(9.2, 0.12, 0.3, trim, 0, 4.25, 0.1); box(9.2, 0.12, 0.3, trim, 0, 0.06, 0.1);
  for (const sd of [-1, 1]) { box(0.06, 2.6, 0.12, trim, sd * 1.05, 1.3, 0.14); box(2.6, 2.3, 0.04, lit, sd * 2.85, 1.45, 0.11); box(2.8, 2.5, 0.05, glass, sd * 2.85, 1.45, 0.15); }
  const c = document.createElement('canvas'); c.width = 1024; c.height = 196; const x2 = c.getContext('2d');
  x2.fillStyle = bg; x2.fillRect(0, 0, 1024, 196); x2.font = '700 120px Georgia, "Times New Roman", serif'; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.shadowColor = fg; x2.shadowBlur = 10; x2.fillStyle = fg; x2.fillText(text, 512, 102, 1000);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.0), new THREE.MeshBasicMaterial({ map: t })); sign.position.set(0, 3.45, 0.12); g.add(sign);
  scene.add(g);
  return g;
}

export function initTargets(c) {
  ctx = c;
  for (const s of SHOPS) {
    const rec = { name: s.name, kind: s.kind, sub: s.sub, x: s.x, z: s.z, face: s.face, under: true, cooldown: 0, progress: 0 };
    rec.ring = shopFront(c.scene, s); // (ring: economy.js markStores leaves it alone; the front is its marker)
    stores.push(rec);
    addDoor(s.x, s.z, 1.6);
    addEntry({ id: 'rob' + s.sub, x: s.front[0], z: s.front[1], h: s.front[2], y: W.groundHeight(s.front[0], s.front[1]) + 0.005, w: 2.06, dh: 2.42, dz: 0.11, kind: 'swing', lobby: 1, tint: s.sub === 'jewel' ? 0xe8d6a8 : 0xc08a4a, col: s.sign[2], mat: 0x2a1c14 });
  }
}

// ---------- ATMs ----------
const ATM_CD = 1800;
let drill = null, drag = null, dropped = null, crack = null;
const atmKey = (a) => placeKey(a.x, a.z, 'a');
const atmOff = (a) => cdLeft(atmKey(a)) > 0;
function nearAtm(x, z, r) { let best = null, bd = r; for (const a of atms) { const d = Math.hypot(a.fx - x, a.fz - z); if (d < bd) { bd = d; best = a; } } return best; }
function tickAtms(dt, me) {
  // ATMs we hit stay out of order until their cool-down's up (a ripped one comes back then too)
  if ((tickAtms.t = (tickAtms.t || 0) - dt) <= 0) {
    tickAtms.t = 2;
    for (const a of atms) { const off = atmOff(a); if (off !== !!a.gone) { a.gone = off; if (!off && a.m) a.m.visible = true; } }
  }
  if (drill && atmOff(drill.a)) { drill.a.gone = true; drill = null; ctx.flash('Somebody else just emptied this ATM'); } // (cool-downs are shared)
  if (drill) {
    const a = drill.a;
    if (me.dead || me.veh || Math.hypot(a.fx - me.x, a.fz - me.z) > 2.4) { drill = null; ctx.flash('You stopped drilling'); }
    else {
      drill.t += dt; me.h = a.h + Math.PI;
      if ((drill.snd -= dt) <= 0) { drill.snd = 0.45; fx.soundCrank?.(); if (Math.random() < 0.5) fx.sparks(a.x + Math.sin(a.h) * 0.3, W.groundHeight(a.x, a.z) + 1.1, a.z + Math.cos(a.h) * 0.3, 4); }
      if (drill.t > 12 && !drill.called) { drill.called = true; ctx.crime('robbery', a.x, W.groundHeight(a.x, a.z), a.z); } // (the bank's own alarm)
      if (drill.t >= 30) {
        const cash = Math.round((rnd(500, 900) * heatMul()) / 5) * 5;
        for (let i = 0; i < 3; i++) ctx.dropCash(a.fx + rnd(-0.6, 0.6), a.fz + rnd(-0.6, 0.6), Math.round(cash / 3));
        setCd(atmKey(a), ATM_CD); a.gone = true; drill = null;
        ctx.announce('ATM DRILLED', `The cash spills out · ${money(cash)}`, '#8fe38a'); fx.soundCash();
      }
    }
  }
  const v = me.veh;
  // ripping one out: a tow truck or rollback reversing slowly into it
  if (v && !me.seat && !drag && !v.load && (v.ti === V.TOW || v.ti === V.ROLLBACK) && v.speed < -0.3 && v.speed > -4.5) {
    const bx = v.x - Math.sin(v.h) * (v.T.len / 2), bz = v.z - Math.cos(v.h) * (v.T.len / 2);
    for (const a of atms) {
      if (a.gone || Math.abs(a.x - bx) > 4 || Math.abs(a.z - bz) > 4 || Math.hypot(a.x - bx, a.z - bz) > 2.1) continue;
      a.gone = true; a.m.visible = false; setCd(atmKey(a), ATM_CD);
      const m = a.m.clone(); m.visible = true; ctx.scene.add(m);
      drag = { a, v, m, sx: a.x, sz: a.z, scrape: 0 };
      v.speed = 0; v.vx = v.vz = 0;
      fx.soundCrunch(0.6, 0, a.x, a.z);
      ctx.crime('atm', a.x, W.groundHeight(a.x, a.z), a.z); ctx.crime('robbery', a.x, W.groundHeight(a.x, a.z), a.z);
      ctx.flash('ATM ripped out');
      break;
    }
  }
  if (drag) {
    const t = drag.v;
    if (me.veh !== t || t.exploded || !ctx.vehicles().includes(t)) { // out of the truck (or lost it): it drops where it is
      dropped = { m: drag.m, x: drag.m.position.x, z: drag.m.position.z, sx: drag.sx, sz: drag.sz, until: now() + 600 };
      drag.m.rotation.set(-Math.PI / 2, drag.m.rotation.y, 0); drag.m.position.y = W.groundHeight(dropped.x, dropped.z) + 0.25;
      drag = null; fx.soundCrunch(0.4, 0, dropped.x, dropped.z);
    } else {
      const back = t.T.len / 2 + 0.9, x = t.x - Math.sin(t.h) * back, z = t.z - Math.cos(t.h) * back;
      drag.m.position.set(x, W.groundHeight(x, z) + 0.2, z); drag.m.rotation.set(-1.2, t.h, 0, 'YXZ');
      if (Math.abs(t.speed || 0) > 3 && (drag.scrape -= dt) <= 0) { drag.scrape = 0.25; fx.sparks(x, drag.m.position.y, z, 3); }
    }
  }
  if (dropped && now() > dropped.until) { ctx.scene.remove(dropped.m); dropped = null; crack = null; }
  if (crack) {
    if (!dropped || me.dead || me.veh || Math.hypot(dropped.x - me.x, dropped.z - me.z) > 2.6) { crack = null; ctx.flash('You stopped cracking it'); }
    else {
      crack.t += dt;
      if ((crack.snd -= dt) <= 0) { crack.snd = 0.5; fx.soundCrank?.(); fx.sparks(dropped.x, W.groundHeight(dropped.x, dropped.z) + 0.5, dropped.z, 3); }
      if (crack.t >= 18) {
        const cash = Math.round((rnd(1400, 2600) * heatMul()) / 5) * 5;
        ctx.addCash(cash, 'cracked an ATM'); ctx.announce('ATM CRACKED', `+${money(cash)}`, '#8fe38a'); fx.soundCash();
        ctx.scene.remove(dropped.m); dropped = null; crack = null;
      }
    }
  }
}
const quietHere = (x, z) => !walkers.some((w) => !w.dead && w.mode !== 'net' && !w.fence && Math.hypot(w.x - x, w.z - z) < 25);

// ---------- the armored truck ----------
let truck = null, nextTruck = 60, truckT = 0;
const TRUCK_CD = 1500, BANK_MIN = 900, BANK_MAX = 4000;
const banks = () => (banks.l || (banks.l = (W.D?.index?.poi || []).filter((p) => p.kind === 'bank' && !(W.noGo?.(p.x, p.z)))));
function guardLook() { const L = roleLook('police'); L[13] = Math.max(0, HATS.indexOf('cap')); return L; }
function spawnTruck(me) {
  const B = banks(), px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z;
  const from = B.filter((b) => { const d = Math.hypot(b.x - px, b.z - pz); return d > 220 && d < 1000; });
  if (!from.length) return false;
  const b0 = pick(from), q = W.nearestEdge(b0.x, b0.z, 70, (e) => e.cls !== 'service' && e.cls !== 'motor' && !e.bridge && e.len > 30);
  if (!q || Math.hypot(q.x - px, q.z - pz) < 160) return false;
  const to = B.filter((b) => { const d = Math.hypot(b.x - b0.x, b.z - b0.z); return d > BANK_MIN && d < BANK_MAX; });
  if (!to.length) return false;
  const v = ctx.makeCar(V.PARCEL, 0x5d6660, { x: q.x, z: q.z, h: q.h });
  if (!v) return false;
  v.armored = true; v.keep = true; v.robKeep = true; v.hp = 700;
  if (!ctx.joinTraffic(v)) { ctx.removeVeh(v); return false; }
  const goal = pick(to); v.ag.goal = { x: goal.x, z: goal.z };
  truck = { v, st: 'drive', goal, born: now(), blockT: 0, guards: [], pryT: 0, hp0: v.hp };
  return true;
}
function stopTruck() {
  const v = truck.v;
  ctx.freeTraffic(v); v.speed = 0; v.vx = v.vz = 0; v.alarmUntil = now() + 120;
  truck.st = 'stopped';
  ctx.crime('armored', v.x, v.y || W.groundHeight(v.x, v.z), v.z);
  ctx.help(`The armored truck's crew radioed it in. Take out the guards, then the back doors.`, 4);
  for (const side of [1, -1]) {
    const x = v.x + Math.cos(v.h) * (v.T.wid / 2 + 0.9) * side, z = v.z - Math.sin(v.h) * (v.T.wid / 2 + 0.9) * side;
    const w = addScripted('crook', x, z, v.h, guardLook());
    w.temper = 'gunman'; w.hp = 190; w.guard = true;
    say(w, pick(['Hold it right there!', 'Armed security! Back off!', "Don't even think about it!", 'Shots fired! Shots fired!']), 2.2);
    setTimeout(() => { if (walkers.includes(w) && !w.dead) provoke(w); }, 700);
    truck.guards.push(w);
  }
}
const rearOf = (v) => ({ x: v.x - Math.sin(v.h) * (v.T.len / 2 + 0.7), z: v.z - Math.cos(v.h) * (v.T.len / 2 + 0.7) });
const guardsDown = () => truck.guards.every((w) => !walkers.includes(w) || w.dead || w.hp < 25 || w.ch?.rag);
function openTruck(how) {
  const v = truck.v, r = rearOf(v), total = Math.round((rnd(3000, 5500) * heatMul()) / 5) * 5;
  for (let i = 0; i < 4; i++) ctx.dropCash(r.x + rnd(-1, 1), r.z + rnd(-1, 1), Math.round(total / 4));
  truck.st = 'open'; truck.openT = now();
  setCd('truck', TRUCK_CD);
  fx.soundLatch?.();
  ctx.announce('ARMORED TRUCK', `${how === 'blast' ? 'Blown open' : 'Doors open'} · ${money(total)} in cash bags`, '#8fe38a');
}
function dropTruck(remove) {
  if (!truck) return;
  for (const w of truck.guards) if (walkers.includes(w) && !w.dead && w.mode === 'script') dropScripted(w);
  if (remove && ctx.vehicles().includes(truck.v) && ctx.me().veh !== truck.v) ctx.removeVeh(truck.v);
  else if (truck.v.ag) truck.v.ag.goal = null;
  truck = null;
}
function tickTruck(dt, me) {
  const px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z;
  if (!truck) {
    if ((truckT -= dt) > 0) return;
    truckT = 20;
    if (now() < nextTruck || cdLeft('truck') > 0 || ctx.stars() > 0 || ctx.inRoom()) return;
    if (!spawnTruck(me)) truckT = 30;
    return;
  }
  const v = truck.v;
  if (!ctx.vehicles().includes(v)) { dropTruck(false); nextTruck = now() + 180; return; }
  const d = Math.hypot(v.x - px, v.z - pz);
  if (d > 1400 && truck.st !== 'open') { dropTruck(true); nextTruck = now() + 240; return; } // (left behind: another one later)
  if (truck.st === 'drive' && cdLeft('truck') > 0) { dropTruck(false); return; } // (another player just hit it: everyone's waits)
  if (truck.st === 'drive') {
    if (v.ag && truck.goal && Math.hypot(v.x - truck.goal.x, v.z - truck.goal.z) < 70) { // at the bank: on to the next
      const to = banks().filter((b) => b !== truck.goal && Math.hypot(b.x - v.x, b.z - v.z) > BANK_MIN && Math.hypot(b.x - v.x, b.z - v.z) < BANK_MAX);
      if (to.length) { truck.goal = pick(to); v.ag.goal = { x: truck.goal.x, z: truck.goal.z }; }
    }
    // stopped: rammed or shot up (out of the traffic, or hurt), or boxed in with a gun on it
    const th = ctx.threat();
    truck.blockT = Math.abs(v.speed || 0) < 1.2 && d < 25 && th?.armed && !me.veh ? truck.blockT + dt : 0;
    if (v.mode !== 'traffic' || v.hp < truck.hp0 * 0.75 || truck.blockT > 2.5 || v.exploded) stopTruck();
  } else if (truck.st === 'stopped') {
    if (v.exploded) { openTruck('blast'); return; }
    if (truck.pryT > 0) {
      const r = rearOf(v);
      if (!ctx.held('KeyE') || me.dead || me.veh || Math.hypot(r.x - me.x, r.z - me.z) > 2.6) truck.pryT = 0;
      else { truck.pryT += dt; if ((truck.snd = (truck.snd || 0) - dt) <= 0) { truck.snd = 0.5; fx.soundCrank?.(); } if (truck.pryT >= 7) { truck.pryT = 0; openTruck('pry'); } }
    }
  } else if (truck.st === 'open' && now() - truck.openT > 90 && d > 200) { dropTruck(false); nextTruck = now() + TRUCK_CD; }
}

// ---------- every frame ----------
export function update(dt) {
  if (!ctx) return;
  const me = ctx.me();
  tickAtms(dt, me);
  tickTruck(dt, me);
}
export function use() {
  if (!ctx) return false;
  const me = ctx.me();
  if (me.dead || me.veh || ctx.inRoom()) return false;
  if (dropped && Math.hypot(dropped.x - me.x, dropped.z - me.z) < 1.8) {
    if (crack) return true;
    if (ctx.stars() > 0) { ctx.flash('Lose the cops first'); return true; }
    if (Math.hypot(dropped.x - dropped.sx, dropped.z - dropped.sz) < 305) { ctx.flash(`Too close to the bank: take it at least ${fmtDist(305)} away`); return true; }
    if (!quietHere(dropped.x, dropped.z)) { ctx.flash('Too many eyes around here'); return true; }
    crack = { t: 0, snd: 0 }; return true;
  }
  if (truck?.st === 'stopped') {
    const r = rearOf(truck.v);
    if (Math.hypot(r.x - me.x, r.z - me.z) < 2.2) { if (!guardsDown()) { ctx.flash('Deal with the guards first'); return true; } truck.pryT = 0.001; return true; }
  }
  const a = nearAtm(me.x, me.z, 1.3);
  if (a && ctx.gunOut()) {
    if (a.gone) { ctx.flash('This ATM is out of order'); return true; }
    if (!drill) { drill = { a, t: 0, snd: 0, called: false }; ctx.crime('atm', a.x, W.groundHeight(a.x, a.z), a.z); }
    return true;
  }
  return false;
}
export function hint() {
  if (!ctx) return '';
  const me = ctx.me();
  if (me.dead || ctx.inRoom()) return '';
  if (me.veh) return '';
  if (dropped && !crack && Math.hypot(dropped.x - me.x, dropped.z - me.z) < 1.8) return 'Press <kbd>E</kbd> to crack the ATM';
  if (truck?.st === 'stopped' && !truck.pryT) { const r = rearOf(truck.v); if (Math.hypot(r.x - me.x, r.z - me.z) < 2.2 && guardsDown()) return 'Press <kbd>E</kbd> to pry the doors open'; }
  const a = !drill && nearAtm(me.x, me.z, 1.3);
  if (a && ctx.gunOut() && !a.gone) return 'Press <kbd>E</kbd> to drill the ATM';
  return '';
}
// the prompt bar for a timer that's running (main.js shows it like the hold-up's)
export function prompt() {
  if (drill) return { prompt: 'Drilling the ATM', bar: Math.min(1, drill.t / 30) };
  if (crack) return { prompt: 'Cracking the ATM', bar: Math.min(1, crack.t / 18) };
  if (truck?.pryT > 0) return { prompt: 'Prying the doors', bar: Math.min(1, truck.pryT / 7) };
  if (drag && ctx.me().veh === drag.v) return { prompt: 'Dragging an ATM: get out somewhere quiet to drop it', bar: null };
  return null;
}
export function blast(x, y, z, rad) {
  if (truck?.st === 'stopped') { const r = rearOf(truck.v); if (Math.hypot(r.x - x, r.z - z) < Math.min(rad, 4.5)) openTruck('blast'); }
  if (dropped && Math.hypot(dropped.x - x, dropped.z - z) < 3 && ctx.stars() === 0) { // (a sticky on a dragged-off ATM: open, loud)
    const cash = Math.round((rnd(1000, 1900) * heatMul()) / 5) * 5;
    for (let i = 0; i < 3; i++) ctx.dropCash(dropped.x + rnd(-1, 1), dropped.z + rnd(-1, 1), Math.round(cash / 3));
    ctx.scene.remove(dropped.m); dropped = null; crack = null;
  }
}
export function blips() {
  const b = [];
  if (truck && truck.st !== 'open') b.push({ x: truck.v.x, z: truck.v.z, type: 'mveh', tint: '#c9a227', name: 'Blinks armored truck' });
  if (dropped) b.push({ x: dropped.x, z: dropped.z, type: 'mdrop', name: 'The ATM you dragged off' });
  return b;
}
export const doing = () => (drill || crack ? 'drill' : truck?.pryT > 0 ? 'pry' : ''); // what your hands are at (main.js handJob)
export const busy = () => !!(drill || crack || drag || truck?.pryT > 0);
// (checks: the headless tests read this)
export const debug = () => ({ drill: drill && { t: drill.t }, drag: !!drag, dropped: dropped && { x: dropped.x, z: dropped.z }, crack: crack && { t: crack.t }, truck: truck && { st: truck.st, x: truck.v.x, z: truck.v.z, mode: truck.v.mode, hp: truck.v.hp, goal: truck.goal, guards: truck.guards.map((w) => ({ hp: w.hp, dead: !!w.dead, mode: w.mode })) } });
export const _force = { truck: (me) => { nextTruck = 0; truckT = 0; return spawnTruck(me); }, truckRef: () => truck, stop: () => truck && stopTruck() };
