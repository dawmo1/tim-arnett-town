// Dogs on a walk (npc.js: the 'dog' role): a real breed on a leash from its walker's left hand to its collar. It keeps by
// their side, drops back to sniff something and trots to catch up, sits when they stop, and runs when they run.
import * as W from './world.js';
import { makeAnimal, dogKind, tie } from './animals.js';

const COLLARS = [0xa32a24, 0x24508f, 0x2f6b3a, 0x1d1b1a, 0xc77a1f, 0x6a3a86], LEASH = 1.75;
const TAU = Math.PI * 2, near = (a, b) => { const d = b - a; return d - Math.round(d / TAU) * TAU; };
// u: one random number (0-1). It picks breed, coat and collar, so everyone who builds this walker from its seed gets the same dog
export function makeDog(u) {
  const a = (u * 97.13) % 1, b = (u * 1291.7) % 1, A = makeAnimal(dogKind(u), { coat: a, collar: COLLARS[Math.floor(b * COLLARS.length)], size: 0.94 + a * 0.12 });
  return { A, g: A.g, x: 0, z: 0, h: 0, v: 0, mode: 'heel', t: 4 + a * 14, still: 0, u };
}
// w: the walker (w.dogLoose: it slipped its leash and is chasing them); speed: how fast they go; dcam: how far from you
export function stepDog(w, dt, speed, dcam) {
  const d = w.dog, A = d.A, g = d.g; if (dcam > 160) { g.visible = false; d.on = false; return; }
  const loose = !!w.dogLoose, sn = Math.sin(w.h), cs = Math.cos(w.h), side = loose ? 0 : 0.62, back = loose ? -1.1 : 0.25; // (its own left, a little ahead; loose: right behind them)
  const tx = w.x + sn * back + cs * side, tz = w.z + cs * back - sn * side;
  if (!d.on || Math.hypot(tx - d.x, tz - d.z) > 8) { d.on = true; d.x = tx; d.z = tz; d.h = w.h; d.v = speed; }
  g.visible = true;
  const dx = tx - d.x, dz = tz - d.z, dd = Math.hypot(dx, dz), out = Math.hypot(w.x - d.x, w.z - d.z), going = speed > 0.3;
  if ((d.t -= dt) < 0) { d.mode = d.mode === 'heel' && going && speed < 2 && !loose ? 'sniff' : 'heel'; d.t = d.mode === 'sniff' ? 1.6 + Math.random() * 1.6 : 7 + Math.random() * 16; }
  if (d.mode === 'sniff' && (out > LEASH * 0.92 || !going || speed > 2)) { d.mode = 'heel'; d.t = 7 + Math.random() * 14; }
  let want = 0, h = d.h; A.look = 0; A.wag = loose ? 1 : going ? 0.35 : 0.6;
  if (d.mode === 'sniff') { d.still = 0; A.act = 'sniff'; }
  else if (going || dd > 0.8) { d.still = 0; A.act = 'stand'; want = Math.min(8, (going ? speed * Math.max(0, Math.cos(near(d.h, w.h))) : 0) + (dd - (going ? 0.08 : 0.5)) * 1.9); if (dd > 0.25) h = Math.atan2(dx + sn * speed * 0.5, dz + cs * speed * 0.5); else h = w.h; }
  else { d.still += dt; A.act = d.still > 1.4 ? (d.u * 10 % 1 < 0.75 || d.still > 9 ? 'sit' : 'sniff') : 'stand'; A.look = near(d.h, Math.atan2(w.x - d.x, w.z - d.z)) * (Math.sin(d.still * 0.7 + d.u * 9) > -0.2 ? 0.8 : -0.3); }
  d.v += (Math.max(0, want) - d.v) * Math.min(1, dt * 6); if (d.v > 0.04) d.h += near(d.h, h) * Math.min(1, dt * 6);
  d.x += Math.sin(d.h) * d.v * dt; d.z += Math.cos(d.h) * d.v * dt;
  if (!loose && out > LEASH) { const k = LEASH / out; d.x = w.x + (d.x - w.x) * k; d.z = w.z + (d.z - w.z) * k; } // (the leash is only so long)
  if (d.v > 0.1 && dcam < 60) { const p = W.pushOutCircle(d.x, d.z, 0.2); if (Math.hypot(p.x - w.x, p.z - w.z) < LEASH + 0.3) { d.x = p.x; d.z = p.z; } }
  A.pant = d.v > 2 || (A.act === 'sit' && d.u > 0.4) ? 0.8 : d.v > 1 ? 0.25 : 0; if (loose && Math.random() < dt * 0.9) A.bark = 0.5;
  const fl = dcam < 90 ? W.groundHeight(d.x, d.z) : w.y ?? W.groundHeight(d.x, d.z);
  g.position.set(d.x, fl, d.z); g.rotation.y = d.h;
}
// after the walker's own pose: the leash, from the hand that has it
export function holdLeash(w, V) {
  const d = w.dog; if (!d?.g.visible || w.dogLoose) return; const hand = w.ch.bones?.handL; if (!hand) return;
  hand.getWorldPosition(V); tie(d.A, V.x, V.y - 0.05, V.z, LEASH + 0.15);
}
// its walker's down: it stays by them and looks at them
export function dogWaits(w, dt) {
  const d = w.dog, A = d?.A; if (!A || !d.on) return; d.v = 0; d.still += dt; A.act = d.still > 2 ? 'sit' : 'stand'; A.look = near(d.h, Math.atan2(w.x - d.x, w.z - d.z)); A.wag = 0; A.pant = 0; d.g.visible = true;
}
