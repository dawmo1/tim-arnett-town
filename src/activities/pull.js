// Tractor pulls at the Mississippi Valley Fairgrounds (2815 W Locust St, Davenport): a dirt track with a grandstand on its
// north side. Stop at the start ring facing down the track and press E: a weight-transfer sled is chained on behind and
// you pull it as far as you can. The sled's weight box rides forward as it goes, so the drag keeps growing until the
// rig bogs down; the distance is in feet, a full pull is 300 ft. A tractor pulls best; pickups, the tow truck and
// off-roaders can have a go too (PULLERS: when the farm helper's tractor types change, only that table changes).
// Local to each player (the sled isn't shared).
import * as THREE from 'three';
import * as W from '../world.js';
import { zone, box, cyl, sign, groundPatch, ring, solid, mat } from './kit.js';
import { pullDone } from './index.js';
import { addDoor } from '../city/doors.js';

export const TRACK = { x0: -3545, x1: -3375, z: -1250, n: 'Mississippi Valley Fairgrounds', h: Math.PI / 2 }; // start west end, pulling east
const FULL = 91.44; // 300 ft
// who can pull, and how hard (1 = a full pull with a perfect run): the existing tractor type (farm) first
export const PULLERS = [
  [(T) => !!T.farm, 1.12],
  [(T) => T.cabbed === 'tow', 1.0],
  [(T) => !!T.pickup, 0.92],
  [(T) => !!T.offroad, 0.86],
];
export const pullPower = (T) => { for (const [f, p] of PULLERS) if (f(T)) return p; return 0; };

let C = null, run = null, sled = null;
export function init(ctx) {
  C = ctx;
  zone({ id: 'pull', x: (TRACK.x0 + TRACK.x1) / 2, z: TRACK.z, build });
  for (let x = TRACK.x0 - 6; x <= TRACK.x1 + 10; x += 8) addDoor(x, TRACK.z, 7); // (the track kept clear of the map's lamps, props and trees, like a doorway)
}
function build(g) {
  const boxes = [], { x0, x1, z } = TRACK;
  groundPatch(g, [[x0 - 8, z - 7], [x1 + 8, z - 7], [x1 + 8, z + 7], [x0 - 8, z + 7]], 0x6b4a2e, 0.06, 3); // the clay track
  // white boards every 50 ft, the 300 ft line in red
  for (let f = 0; f <= 300; f += 50) { const x = x0 + 8 + f * 0.3048; box(g, 0.3, 0.05, 14, x, W.groundHeight(x, z) + 0.06, z, f === 300 ? 0xc62828 : 0xffffff); }
  // the grandstand on the north side, the announcer's stand, light poles
  const gx = (x0 + x1) / 2, gz = z - 20, gy = W.groundHeight(gx, gz);
  for (let r = 0; r < 6; r++) box(g, 90, 0.4, 1.4, gx, gy + r * 0.55, gz - r * 1.2, r % 2 ? 0x9e9e98 : 0x8a8f94);
  box(g, 90, 4, 0.3, gx, gy - 0.5, gz - 7.4, 0x5a5f66); boxes.push(solid(gx, gz - 3.4, 45, 4.2, gy - 1, 4));
  box(g, 6, 3, 4, x0 + 30, gy + 3, gz - 3, 0xf2e6c8); box(g, 6.4, 0.3, 4.4, x0 + 30, gy + 6, gz - 3, 0xc62828);
  for (const lx of [x0 + 10, gx, x1 - 10]) { const ly = W.groundHeight(lx, z + 12); cyl(g, 0.2, 14, lx, ly, z + 12, 0x5a5f66, 8); box(g, 2.4, 0.8, 0.5, lx, ly + 14, z + 12, 0xfff3c4); }
  sign(g, ['TRACTOR PULL', 'MISSISSIPPI VALLEY FAIRGROUNDS'], 8, 2.2, gx, gy + 6.4, gz - 7.6, 0, { bg: '#1b5e20', fg: '#ffd23f', sub: '#ffffff' });
  ring(g, x0, z, 0xffd23f, 2.2);
  return boxes;
}

// the sled: a steel pan with the weight box (it slides forward as you pull) and the chain
function makeSled() {
  const g = new THREE.Group();
  const pan = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, 5), mat(0xffd23f)); pan.position.y = 0.18; g.add(pan);
  const weight = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 1.6), mat(0xc62828)); weight.position.y = 1.0; g.add(weight);
  const chain = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1), mat(0x2b2b2b)); g.add(chain);
  g.userData = { weight, chain }; C.scene.add(g); return g;
}
function dropSled() { if (sled) { sled.parent?.remove(sled); sled.traverse((o) => o.geometry?.dispose()); sled = null; } }

export function near(me) {
  const v = me.veh;
  if (!v || run || Math.hypot(v.x - TRACK.x0, v.z - TRACK.z) > 7) return null;
  const p = pullPower(v.T);
  if (!p) return null;
  return { kind: 'pull', hint: 'Press <kbd>E</kbd> to hook up the sled', use: () => start(v, p) };
}
function start(v, p) {
  // line it up down the track
  v.x = TRACK.x0; v.z = TRACK.z; v.h = TRACK.h; v.vx = v.vz = v.speed = 0;
  run = { v, p: p * (0.92 + Math.random() * 0.16), d: 0, stuck: 0, t: 0 };
  sled = makeSled();
  C.announce('TRACTOR PULL', 'Floor it: 300 ft is a full pull', '#ffd23f');
}
function finish(full) {
  const feet = Math.round(Math.min(run.d, FULL) / 0.3048);
  run = null; setTimeout(dropSled, 2500);
  pullDone(feet, full);
}
// each frame, after the car's own physics: the sled's drag caps the speed (more the further you go)
export function tick(dt, me) {
  if (!run) return null;
  const v = run.v;
  if (me.veh !== v || me.dead || v.exploded) { run = null; dropSled(); C.flash('Pull called off'); return null; }
  run.t += dt;
  const along = (v.x - TRACK.x0) * Math.sin(TRACK.h) + (v.z - TRACK.z) * Math.cos(TRACK.h), off = Math.abs((v.x - TRACK.x0) * Math.cos(TRACK.h) - (v.z - TRACK.z) * Math.sin(TRACK.h));
  run.d = Math.max(run.d, along);
  if (off > 9) { run = null; dropSled(); C.flash('Off the track: no score'); return null; }
  const reach = FULL * run.p, k = Math.min(1, run.d / reach), cap = Math.max(0, 7.5 * (1 - Math.pow(k, 1.7)));
  const sp = Math.hypot(v.vx || 0, v.vz || 0);
  if (sp > cap) { const s = cap / sp; v.vx *= s; v.vz *= s; v.speed = Math.sign(v.speed || 1) * cap; }
  if (v.speed < 0) v.speed *= 0.3; // (no backing up with a sled on)
  // the sled behind, its weight box sliding forward
  const back = v.T.len / 2 + 4, sx = v.x - Math.sin(v.h) * back, sz = v.z - Math.cos(v.h) * back;
  if (sled) {
    sled.position.set(sx, W.groundHeight(sx, sz), sz); sled.rotation.y = v.h;
    sled.userData.weight.position.z = -1.6 + 3.2 * k;
    const ch = sled.userData.chain; ch.position.set(0, 0.6, 2.5 + (back - 2.5 - v.T.len / 2) / 2 + 0.6); ch.scale.z = back - v.T.len / 2 - 2.5 + 0.4;
  }
  if (run.d >= FULL) { finish(true); return null; }
  run.stuck = sp < 0.35 && run.t > 2 ? run.stuck + dt : 0;
  if (run.stuck > 1.4) finish(false);
  return run;
}
export function blips() { return [{ x: TRACK.x0, z: TRACK.z, type: 'pull', name: `Tractor pull: ${TRACK.n}` }]; }
