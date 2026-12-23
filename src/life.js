// Small wildlife: pigeons that scatter downtown, gulls over the Mississippi, mallards along the riverfront, and round you
// squirrels, rabbits, cats, the odd stray dog and, out where the town thins, a few white-tailed deer.
// Purely local decoration (not networked). The bodies and how they move are src/animals.js; this is what they decide to do.
import * as W from './world.js';
import { rng } from './util.js';
import { initAnimals, loadAnimals, makeAnimal, dropAnimal, dogKind } from './animals.js';
import { SEASON } from './season.js';

const birds = [], TAU = Math.PI * 2;
const near = (a, b) => { const d = b - a; return d - Math.round(d / TAU) * TAU; }; // the short way round
let lifeScene = null;
export function initLife(scene) {
  lifeScene = scene; initAnimals(scene);
  const r = rng(555);
  // pigeon flocks on downtown and Village sidewalks
  const flocks = [];
  for (let k = 0; k < 9; k++) flocks.push(W.sidewalkSpot({ x: -150 + r() * 400, z: -260 + r() * 200, r: 120 }, r));
  for (let k = 0; k < 3; k++) flocks.push(W.sidewalkSpot({ x: 1900 + r() * 300, z: -450, r: 150 }, r));
  for (const f of flocks) for (let i = 0; i < 6; i++) {
    const hx = f.x + (r() - 0.5) * 3, hz = f.z + (r() - 0.5) * 3;
    birds.push({ kind: 'pigeon', hx, hz, x: hx, y: 0, z: hz, h: r() * 6.28, state: 'ground', t: r() * 5, vx: 0, vy: 0, vz: 0, v: 0, gy: null });
  }
  // gulls over the Mississippi, ducks along the riverfront
  const riverAt = (x) => { for (let z = -100; z < 900; z += 10) if (!W.isLand(x, z)) return z; return 300; };
  for (let i = 0; i < 12; i++) { const x = -1800 + r() * 4000, z = riverAt(x) + 40 + r() * 160; birds.push({ kind: 'gull', cx: x, cz: z, rad: 10 + r() * 25, a: r() * 6.28, sp: 0.3 + r() * 0.3, y: 14 + r() * 10, x, z, h: 0, t: 0 }); }
  for (let k = 0; k < 5; k++) { const x = -600 + r() * 1400, z = riverAt(x) + 8 + r() * 15; for (let i = 0; i < 4; i++) birds.push({ kind: 'duck', i, cx: x + (r() - 0.5) * 6, cz: z + (r() - 0.5) * 6, x, z, a: r() * 6.28, rad: 2 + r() * 3, sp: 0.1 + r() * 0.15, y: W.WATER_Y, h: 0, t: r() * 12, fast: 0 }); }
  for (const b of birds) { b.A = makeAnimal(b.kind, { coat: b.kind === 'duck' ? (b.i % 2 ? 0.9 : 0) : (b.x * 7.31 + b.z * 3.17 + 1e4) % 1 }); b.A.act = b.kind === 'gull' ? 'fly' : b.kind === 'duck' ? 'swim' : 'stand'; b.A.g.visible = false; scene.add(b.A.g); }
}

// Something startling happened at (x, z) (gunfire, explosion, a car).
export function startle(x, z, radius) {
  for (const b of birds) {
    if (Math.hypot(b.x - x, b.z - z) > radius) continue;
    if (b.kind === 'pigeon' && b.state === 'ground') flyOff(b, x, z);
    if (b.kind === 'gull') b.y = Math.min(40, b.y + 8);
    if (b.kind === 'duck') { b.rad = Math.min(14, b.rad + 5); b.fast = 4; }
  }
  for (const a of animals) if (Math.hypot(a.x - x, a.z - z) < radius) bolt(a, x, z);
}
function flyOff(b, x, z) {
  const a = Math.atan2(b.x - x, b.z - z) + (Math.random() - 0.5) * 1.5;
  b.state = 'fly'; b.t = 6 + Math.random() * 4; b.v = 0;
  b.vx = Math.sin(a) * (5 + Math.random() * 3); b.vz = Math.cos(a) * (5 + Math.random() * 3); b.vy = 4 + Math.random() * 3; b.h = a;
  wings(b, true);
}
const wings = (b, on) => { b.A.kind = on ? 'pigeonfly' : 'pigeon'; b.A.act = on ? 'fly' : 'stand'; b.A.row = -1; b.A.climb = 0; }; // (folded and spread wings are two models)

// threats: [{x, z, r}] things that make pigeons fly when they get close (players, moving cars); cam: where you look from
export function updateLife(dt, threats, time, cam) {
  for (const b of birds) {
    const A = b.A, g = A.g, off = cam ? Math.abs(b.x - cam.x) + Math.abs(b.z - cam.z) > 330 : false;
    if (b.kind === 'pigeon') {
      if (b.state === 'ground') {
        g.visible = !off; if (off) continue;
        for (const t of threats) if (Math.abs(t.x - b.x) < t.r && Math.abs(t.z - b.z) < t.r && Math.hypot(t.x - b.x, t.z - b.z) < t.r) { flyOff(b, t.x, t.z); break; }
        if (b.state !== 'ground') continue;
        if ((b.t -= dt) < 0) { // a few steps to the next crumb, then peck at it
          if (Math.random() < 0.55) { b.tx = b.hx + (Math.random() - 0.5) * 3.2; b.tz = b.hz + (Math.random() - 0.5) * 3.2; b.t = 8; A.act = 'stand'; }
          else { b.tx = null; A.act = Math.random() < 0.7 ? 'peck' : 'stand'; A.look = (Math.random() - 0.5) * 1.6; b.t = 0.7 + Math.random() * 2.2; }
        }
        if (b.tx != null) {
          const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz), turn = near(b.h, Math.atan2(dx, dz)); b.h += turn * Math.min(1, dt * 6); A.look = 0;
          const v = Math.abs(turn) > 1.2 ? 0 : 0.42; b.x += Math.sin(b.h) * v * dt; b.z += Math.cos(b.h) * v * dt; if (d < 0.12) { b.tx = null; b.t = 0; } b.gy = null;
        }
        b.y = b.gy ??= W.groundHeight(b.x, b.z);
      } else if (b.state === 'fly') {
        b.t -= dt; b.vy += (1.1 - b.vy) * dt * 0.5;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; A.climb = -Math.min(0.6, b.vy * 0.13);
        if (b.t <= 0) { b.state = 'away'; b.t = 20 + Math.random() * 15; g.visible = false; }
      } else if (b.state === 'away') {
        if ((b.t -= dt) <= 0) { // back down to the same corner on a long slant
          if (threats.some((t) => Math.hypot(t.x - b.hx, t.z - b.hz) < t.r + 6)) { b.t = 4; continue; }
          b.state = 'land'; b.t = 5; b.gy = W.groundHeight(b.hx, b.hz); b.h = Math.random() * 6.28; g.visible = !off; wings(b, true);
        }
        if (b.state === 'away') continue;
      } else { // coming in
        b.t = Math.max(0, b.t - dt); const k = b.t / 5; b.x = b.hx - Math.sin(b.h) * k * 26; b.z = b.hz - Math.cos(b.h) * k * 26; b.y = b.gy + k * k * 15; g.visible = !off; A.climb = k < 0.25 ? -0.5 * (1 - k * 4) : 0.1;
        if (b.t <= 0) { b.state = 'ground'; b.tx = null; b.t = 0.5; b.gy = null; wings(b, false); b.y = W.groundHeight(b.x, b.z); }
      }
    } else if (b.kind === 'gull') {
      b.a += b.sp * dt; b.x = b.cx + Math.cos(b.a) * b.rad; b.z = b.cz + Math.sin(b.a) * b.rad; b.h = -b.a; b.y += (16 - b.y) * dt * 0.05;
      g.visible = !off; A.bank = 0.22 + b.sp * 0.35; const k = Math.sin(time * 0.45 + b.cx) > 0.25 ? 1 : 0.08; A.flapK += (k - A.flapK) * Math.min(1, dt * 2); // (a few beats, then a glide)
    } else {
      g.visible = !off; if (off) continue;
      if ((b.t -= dt) < 0) { b.dab = !b.dab && Math.random() < 0.6; b.t = b.dab ? 2.5 + Math.random() * 3 : 5 + Math.random() * 14; } if (b.fast > 0) { b.fast -= dt; b.dab = false; }
      A.act = b.dab ? 'dabble' : 'swim'; b.v = (b.v ?? 0.6) + ((b.dab ? 0 : b.fast > 0 ? 3 : 0.6) - (b.v ?? 0.6)) * Math.min(1, dt * 2);
      b.a += b.sp * dt * b.v; b.x = b.cx + Math.cos(b.a) * b.rad; b.z = b.cz + Math.sin(b.a) * b.rad; b.h = -b.a; A.look = Math.sin(time * 0.6 + b.cx) * 0.5;
      b.y = W.WATER_Y + Math.sin(time * 2 + b.cz) * 0.012; b.rad += (3 - b.rad) * dt * 0.05;
    }
    g.position.set(b.x, b.y, b.z); g.rotation.y = b.h;
  }
}

// ---------- squirrels, rabbits, cats, the odd stray dog and deer (around you, out of the way) ----------
// n: how many near you; run: how fast they bolt (m/s); scare: how close is too close; keep: how far off they're forgotten
const KINDS = {
  squirrel: { n: 12, run: 4.5, scare: 6, keep: 140 },
  rabbit: { n: 6, run: 6, scare: 7, keep: 140 },
  cat: { n: 5, run: 5.5, scare: 3, keep: 140 },
  stray: { n: 2, run: 6, scare: 2.5, keep: 140 },
  deer: { n: 5, run: 10.5, scare: 15, keep: 190 },
};
const animals = [];
let WILD = null;
function animalSpot(kind, fx, fz) {
  const herd = kind === 'deer' && animals.find((a) => a.kind === 'deer' && a.run <= 0);
  WILD ||= new Set([W.C.farm, W.C.meadow, W.C.wood, W.C.scrub, W.C.wetland]);
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * 6.28, r = kind === 'deer' ? (herd ? 4 + Math.random() * 7 : 65 + Math.random() * 80) : 25 + Math.random() * 70, x = (herd ? herd.x : fx) + Math.cos(a) * r, z = (herd ? herd.z : fz) + Math.sin(a) * r;
    if (!W.isLand(x, z) || W.pushOutCircle(x, z, kind === 'deer' ? 1 : 0.3).hit) continue;
    const c = W.classAt(x, z);
    if (kind === 'squirrel' && c !== W.C.park && c !== W.C.lawn && c !== W.C.wood && c !== W.C.cemetery) continue;
    if (kind === 'rabbit' && c !== W.C.lawn && c !== W.C.park) continue;
    if (kind === 'cat' && c !== W.C.lawn && c !== W.C.walk && c !== W.C.paved) continue;
    if (kind === 'stray' && c === W.C.road) continue;
    if (kind === 'deer' && (!WILD.has(c) || Math.hypot(x - fx, z - fz) < 45 || [[18, 0], [-18, 0], [0, 18], [0, -18]].some(([ox, oz]) => W.classAt(x + ox, z + oz) === W.C.building))) continue;
    return { x, z };
  }
  return null;
}
function bolt(a, x, z) {
  const d = KINDS[a.kind]; if (a.run > 0.5) return;
  a.run = a.kind === 'deer' ? 4 + Math.random() * 2 : 1.6 + Math.random() * 0.6; a.go = 0; a.h2 = Math.atan2(a.x - x, a.z - z) + (Math.random() - 0.5) * 0.6; a.sp2 = d.run;
  if (a.kind === 'deer') for (const o of animals) if (o.kind === 'deer' && o.run <= 0 && Math.hypot(o.x - a.x, o.z - a.z) < 30) { o.run = a.run + Math.random(); o.h2 = a.h2 + (Math.random() - 0.5) * 0.3; o.go = 0; o.sp2 = d.run * (0.92 + Math.random() * 0.12); } // (one goes, they all go)
}
// what it does next, once the last thing is done
function decide(a) {
  const A = a.A, r = Math.random(); A.look = 0; a.go = 0; a.t = 1.5 + Math.random() * 3; A.act = 'stand';
  const walk = (v, t) => { a.go = t; a.sp2 = v; a.h2 = a.h + (Math.random() - 0.5) * 2.4; a.t = t; };
  if (a.kind === 'squirrel') { if (r < 0.4) walk(1.6 + Math.random() * 1.4, 0.4 + Math.random() * 0.8); else if (r < 0.7) { A.act = 'up'; a.t = 2 + Math.random() * 4; } else A.act = 'sniff'; }
  else if (a.kind === 'rabbit') { if (r < 0.3) walk(1.3, 0.6 + Math.random()); else if (r < 0.75) { A.act = 'sniff'; a.t = 3 + Math.random() * 4; } else if (r < 0.85) { A.act = 'up'; } }
  else if (a.kind === 'cat') { if (r < 0.4) { walk(0.75, 2.5 + Math.random() * 4); } else if (r < 0.7) { A.act = 'sit'; a.t = 5 + Math.random() * 8; A.look = (Math.random() - 0.5) * 1.6; } else if (r < 0.88) { A.act = 'groom'; a.t = 4 + Math.random() * 4; } else { A.act = 'lie'; a.t = 8 + Math.random() * 8; } }
  else if (a.kind === 'stray') { if (r < 0.5) walk(r < 0.32 ? 1.2 : 2.5, 2.5 + Math.random() * 4); else if (r < 0.8) { A.act = 'sniff'; } else { A.act = 'sit'; a.t = 4 + Math.random() * 5; A.pant = 0.8; } }
  else if (r < 0.62) { A.act = 'graze'; a.t = 4 + Math.random() * 7; } else if (r < 0.85) walk(0.85, 3 + Math.random() * 4); else { A.alert = 0.6; A.look = (Math.random() - 0.5) * 2; }
}
// focus: where the player is; threats: [{x, z, r}]
export function updateAnimals(dt, focus, threats, time) {
  if (!focus) return;
  loadAnimals(); // (fetched once play starts)
  // keep each kind topped up near you; forget the far ones
  for (const k in KINDS) {
    const def = KINDS[k]; let n = 0;
    for (let i = animals.length - 1; i >= 0; i--) { const a = animals[i]; if (a.kind !== k) continue; if (Math.hypot(a.x - focus.x, a.z - focus.z) > def.keep) { dropAnimal(a.A); animals.splice(i, 1); } else n++; }
    if (n < def.n && Math.random() < dt * 2) {
      const p = animalSpot(k, focus.x, focus.z);
      if (p) {
        const A = makeAnimal(k === 'stray' ? dogKind(Math.random()) : k, { coat: k === 'deer' ? (SEASON.name === 'winter' || SEASON.name === 'autumn' ? 0.9 : 0) : Math.random(), size: k === 'deer' ? 0.82 + Math.random() * 0.2 : 0.93 + Math.random() * 0.14 });
        A.g.position.set(p.x, W.groundHeight(p.x, p.z), p.z); lifeScene.add(A.g); const h = Math.random() * 6.28;
        animals.push({ kind: k, A, x: p.x, z: p.z, h, h2: h, t: Math.random() * 3, run: 0, go: 0, v: 0, sp2: 0 });
      }
    }
  }
  for (const a of animals) {
    const def = KINDS[a.kind], A = a.A; let seen = null, sd = 1e9;
    for (const t of threats) {
      const dx = t.x - a.x, dz = t.z - a.z, lim = Math.max(def.scare * 2.2, 7) + t.r; if (dx > lim || dx < -lim || dz > lim || dz < -lim) continue;
      const d = Math.hypot(dx, dz) - t.r; if (d < sd) { sd = d; seen = t; }
      if (d < def.scare) { bolt(a, t.x, t.z); if (a.run < 0.5) a.run = 0.5; }
    }
    if (a.run > 0) { if ((a.run -= dt) <= 0) { a.t = 1 + Math.random() * 2; A.act = a.kind === 'squirrel' ? 'up' : 'stand'; a.go = 0; } else A.act = 'stand'; }
    else { if (a.go > 0) a.go -= dt; if ((a.t -= dt) <= 0) decide(a); }
    // someone's about: a look at them (a deer stops eating and stares, a friendly stray wags)
    const calm = a.run <= 0; if (seen && calm && sd < def.scare * 2.2 + 2) { A.look = near(a.h, Math.atan2(seen.x - a.x, seen.z - a.z)); if (a.kind === 'deer') { A.act = 'stand'; a.go = 0; A.alert = 1; a.t = Math.max(a.t, 1); } else if (a.kind === 'stray') A.wag = 1; }
    else { A.wag = 0; if (a.kind === 'deer' && a.t < 0.3) A.alert = 0; if (a.kind === 'deer' && !calm) { A.alert = 1; A.look = 0; } }
    const want = a.run > 0 || a.go > 0 ? a.sp2 : 0; a.v += (want - a.v) * Math.min(1, dt * (want > 3 ? 5 : 4)); if (want === 0 && a.v < 0.03) a.v = 0;
    a.h += near(a.h, a.h2) * Math.min(1, dt * (a.run > 0 ? 7 : 3)) * (a.v > 0.05 ? 1 : 0);
    if (a.go > 0 && a.run <= 0 && a.kind !== 'stray' && a.kind !== 'cat' && W.classAt(a.x + Math.sin(a.h2) * 1.2, a.z + Math.cos(a.h2) * 1.2) === W.C.road) a.h2 += 0.6; // (they don't stroll into the street; running, they'll cross it)
    if (a.v > 0) {
      const rr = a.kind === 'deer' ? 0.6 : 0.25, p = W.pushOutCircle(a.x + Math.sin(a.h) * a.v * dt, a.z + Math.cos(a.h) * a.v * dt, rr);
      if (p.hit) a.h2 = a.h + (a.side ||= Math.random() < 0.5 ? 1.5 : -1.5); else a.side = 0;
      if (W.isLand(p.x, p.z)) { a.x = p.x; a.z = p.z; } else { a.h2 = a.h += Math.PI; }
    }
    A.g.position.set(a.x, W.groundHeight(a.x, a.z), a.z); A.g.rotation.y = a.h;
  }
}
export const wildlife = animals, flock = () => birds;
