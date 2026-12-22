// The play camera: the chase cam and its hood view, aiming and seat cameras, the spawn swoop, spectating, and where it
// looks (camView). What it needs of main.js comes in through initCamera: constants and functions by name, main.js
// variables through the ctx's getters and setters (C.camYaw: the mouse and the controller turn it there).
import * as THREE from 'three';
import * as W from '../world.js';
import * as interior from '../interiors.js';
import { camReach, camCap } from '../modelfloors.js';
import * as combat from '../combat.js';
import * as swim from '../swim.js';
import * as police from '../police.js';
import * as fx from '../fx.js';
import * as ui from '../ui.js';
import { net } from '../net.js';
import { clamp, angDiff } from '../util.js';
import { swayCamera } from '../drunk.js';
import * as garage from '../garage.js';
import * as modshop from '../modshop.js';
import * as propcut from '../propcut.js';
import * as snap from '../snap.js';
import { adm } from '../admin.js';
import * as drugs from '../drugs.js';
import * as gunbench from '../gunbench.js';
import * as stage from '../minigames/stage.js';
import * as playact from '../playact.js';
import * as entrance from '../entrance.js';

let C, story, WEAPONS, camera, followSun, vehicles, remotes, me, keys, lockPos, seatPos, vehRay;
export function initCamera(c) {
  C = c;
  ({ story, WEAPONS, camera, followSun, vehicles, remotes, me, keys, lockPos, seatPos, vehRay } = c);
}

let deathSpin = 0, camLag = null, camDist = null, baseFov = 70;
export const resetCamDist = () => { camDist = null; }; // (you were moved: the camera starts from its full distance again)
export const resetDeathSpin = () => { deathSpin = 0; };
// V cycles the vehicle camera: 0 chase, 1 far chase, 2 hood / first person (remembered in the browser)
export let vcam = 0;
let hoodHid = false;
try { vcam = +localStorage.getItem('tat-vcam') || 0; } catch { /* private window */ }
export function nextVcam() { vcam = (vcam + 1) % 3; try { localStorage.setItem('tat-vcam', vcam); } catch { /* private window */ } }
// GTA-style arrival: a high overhead shot, a few hard cuts down toward you, then a swoop into the chase cam
export let spawnCam = null;
// real frame times (frame()): the game clock caps a frame at 1/20 s, so on frames that crawl while the town is still being
// built a 3 s spawn swoop took half a minute hanging overhead (Dain, 2026-12-13). The swoop runs on real time, and the
// loading pictures wait for a run of quick frames (calmFrames) before they lift.
export let frameRaw = 0;
let calmFrames = 0;
export function frameTimed(rawDt) { frameRaw = rawDt; if (rawDt < 0.12) calmFrames++; else calmFrames = 0; }
export function settled(max = 15000) {
  const t0 = performance.now();
  return new Promise((r) => { const tick = () => (calmFrames >= 10 || performance.now() - t0 > max ? r() : setTimeout(tick, 100)); tick(); });
}
export const SPAWN_STEPS = [420, 170, 60];
const SPAWN_HOLD = 0.7, SPAWN_SWOOP = 1.2;
// GTA-style camera pulses: hold at heights[i] (slowly pushing in) for `hold` s, then a quick eased move to the next
function pulseHeight(t, heights, hold, move) {
  const n = heights.length, step = Math.min(n - 1, Math.floor(t / hold)), k = Math.min(1, (t - step * hold) / hold);
  const at = (s, kk) => heights[s] * (1 - 0.15 * kk);
  if (step === 0 || t - step * hold >= move) return at(step, k);
  const e = 0.5 - Math.cos(Math.PI * Math.min(1, Math.max(0, (t - step * hold) / move))) / 2; // ease in-out (sine)
  return at(step - 1, 1) + (at(step, k) - at(step - 1, 1)) * e;
}
export const startSpawnCam = () => { spawnCam = { t: 0, step: -1 }; };
export const endSpawnCam = () => { spawnCam = null; }; // (tests: tools/soak/hooks.txt)
const _from = new THREE.Vector3(), _to = new THREE.Vector3(), _look = new THREE.Vector3();
function spawnCamera(dt, tx, ty, tz, lx, ly, lz) {
  const S = spawnCam; S.t += Math.min(0.25, Math.max(dt, frameRaw)); // (real time: see frameRaw)
  const step = Math.floor(S.t / SPAWN_HOLD);
  if (step !== S.step && step <= SPAWN_STEPS.length) { S.step = step; fx.soundWhoosh(); }
  if (step < SPAWN_STEPS.length) {
    const h = pulseHeight(S.t, SPAWN_STEPS, SPAWN_HOLD, 0.28); // a slow push in during each shot, a quick eased drop to the next
    camera.position.set(tx, ty + h, tz + h * 0.12); // a hair off vertical so lookAt keeps north up
    camera.lookAt(tx, ty, tz);
    return;
  }
  if (!S.hud) { S.hud = true; ui.el.hud.classList.remove('mmHold'); setTimeout(() => ui.el.hud.classList.remove('mmReveal'), 1200); } // the HUD fades in
  // swoop from just overhead (where the last drop ended) into wherever the chase cam already is this frame
  const k = Math.min(1, (S.t - SPAWN_STEPS.length * SPAWN_HOLD) / SPAWN_SWOOP), e = k * k * (3 - 2 * k), h0 = SPAWN_STEPS[SPAWN_STEPS.length - 1] * 0.85;
  _to.copy(camera.position);
  _from.set(tx, ty + h0, tz + h0 * 0.12);
  camera.position.lerpVectors(_from, _to, e);
  _look.set(tx, ty, tz).lerp(_to.set(lx, ly, lz), e);
  camera.lookAt(_look);
  if (k >= 1) spawnCam = null;
}
export function updateCamera(dt) {
  const spec = adm.spectate && remotes.get(adm.spectate);
  if (spec) { // admin spectate: a chase cam on them, the mouse still turns it
    const cp = Math.cos(C.camPitch), d = spec.vehObj ? 9 : 5, ty = spec.y + (spec.vehObj ? 2 : 1.6);
    camera.position.set(spec.x - Math.sin(C.camYaw) * cp * d, ty + Math.sin(C.camPitch) * d, spec.z - Math.cos(C.camYaw) * cp * d);
    camera.lookAt(spec.x, ty, spec.z); followSun(spec.x, spec.y, spec.z); return;
  } else if (adm.spectate && !net.players[adm.spectate]) { adm.spectate = null; ui.addFeed('Spectate ended: they left'); }
  if (snap.camera(camera, dt, C.camYaw, C.camPitch)) { followSun(me.x, me.y, me.z); return; } // (Instasnap: from the eyes, or a selfie)
  if (stage.cam(camera, dt)) { followSun(me.x, me.y, me.z); return; } // bowling, darts, pool, the batting cage: the game's own camera
  if (entrance.cam(camera)) { followSun(me.x, me.y, me.z); return; } // walking in through a casino's doors
  if (playact.cam(camera, dt)) { followSun(me.x, me.y, me.z); return; } // at a casino game: beside you at the table
  if (gunbench.cam(camera, dt)) { me.ch.g.visible = false; followSun(me.x, me.y, me.z); return; } // the gunsmith bench: the camera on the gun
  if (garage.shopCam(camera, dt) || modshop.cam(camera) || propcut.cam(camera) || story.cam(camera)) { followSun(me.veh ? me.veh.x : me.x, me.y, me.veh ? me.veh.z : me.z); return; } // Arnett Auto orbit
  const spd = me.veh ? Math.abs(me.veh.speed) : 0;
  const aimZoom = C.aiming && !me.dead && WEAPONS[me.weapon].kind === 'gun';
  if (me.veh && !aimZoom && !(me.veh.T.tank && me.seat === 1) && C.camPitch < -0.5) C.camPitch += (-0.5 - C.camPitch) * Math.min(1, dt * 4); // (done aiming up from a seat: back to the driving range)
  // aiming from a vehicle (a drive-by, or a passenger leaning out): the camera comes in over the shooter's shoulder at
  // their seat instead of the chase cam behind the car, and stops swinging back behind the nose (not the jet or tank:
  // their own sights; not planes)
  // the tank's roof gunner always looks over the gun's shoulder, close and steady (Dain 2026-12-19: "aim for passengers
  // in tanks ... its pretty bad": it used to be the driver's springy chase cam 14 m behind the turret)
  const gunner = !!me.veh && me.veh.T.tank && me.seat === 1 && !me.dead;
  const vAim = gunner || (!!me.veh && aimZoom && !me.veh.T.plane && !((me.veh.T.jet || me.veh.T.tank) && !me.seat));
  // aiming eases in and out (combat.js aimBlend): zoom, shoulder offset and field of view all follow one smooth blend
  const ab = me.dead ? 0 : combat.aimBlend();
  baseFov += (70 + clamp(spd - 15, 0, 30) * 0.45 + (me.veh && me.veh.boosting ? 8 : 0) - baseFov) * Math.min(1, dt * 3);
  const aFov = combat.aimFov(WEAPONS[me.weapon]), fov = baseFov + (aFov - baseFov) * ab + combat.fovPunch() * Math.min(1, aFov / 45);
  // soft lock-on: eases onto your target (quickly at first, then sticky) while you hold aim; pulling away breaks it
  if (aimZoom && me.lockOn) {
    const lp = lockPos(me.lockOn);
    me.lockT = (me.lockT || 0) + dt;
    if (!lp) me.lockOn = null;
    else {
      const c = camera.position, dx = lp.x - c.x, dz = lp.z - c.z, k = Math.min(1, dt * combat.lockRate(me.lockT)), hd = Math.hypot(dx, dz);
      const o = me.lockOff || (me.lockOff = { y: 0, p: 0 }), lim = Math.max(0.03, Math.atan2(0.6, hd)); // the nudge stays on their body
      o.y = clamp(o.y, -lim * 0.5, lim * 0.5); o.p = clamp(o.p, -lim, lim * 0.8);
      C.camYaw += angDiff(C.camYaw, Math.atan2(dx, dz) + o.y) * k;
      C.camPitch += (-Math.atan2(lp.y - c.y, hd) + o.p - C.camPitch) * k;
    }
  }
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  if (me.dead) { deathSpin += dt; C.camYaw += dt * 0.35; C.camPitch += (1.0 - C.camPitch) * Math.min(1, dt * 1.2); }
  // the chase cam trails the car a little (springy), so turns and speed read clearly
  let tx = me.veh ? me.veh.x : me.x, tz = me.veh ? me.veh.z : me.z;
  const vab = gunner ? 1 : vAim ? ab : 0, vSeat = vab > 0.01 ? seatPos(me.veh, me.seat || 0) : null; // (eases with the aim blend)
  if (vSeat) { tx += (vSeat.x - tx) * vab; tz += (vSeat.z - tz) * vab; }
  const diving = me.swim && swim.under() && !me.veh;
  const ty = me.veh ? (vSeat ? me.veh.y + 1.7 + ((me.veh.T.bike ? vSeat.y + 1.45 : Math.max(vSeat.y + 1.25, me.veh.y + me.veh.T.hgt + 0.45)) - me.veh.y - 1.7) * vab : me.veh.y + 1.7) : diving ? me.y + swim.BODY + 0.35 : me.swim ? W.WATER_Y + 0.25 : me.y + 1.6 + 0.08 * ab;
  let ty_ = ty;
  if (me.veh && !me.veh.T.heli) {
    if (!camLag || Math.hypot(camLag.x - tx, camLag.z - tz) > 20 || Math.abs(camLag.y - ty) > 12) camLag = { x: tx, z: tz, y: ty };
    const k = 1 - Math.exp(-dt * 9);
    camLag.x += (tx - camLag.x) * k; camLag.z += (tz - camLag.z) * k;
    // up and down it follows softer, so kerbs, bumps and landings don't jolt the view (a big drop it catches up with)
    const ky = 1 - Math.exp(-dt * (Math.abs(ty - camLag.y) > 2.5 ? 9 : 4.5));
    camLag.y += (ty - camLag.y) * ky;
    if (vab < 0.99) { tx = camLag.x + (tx - camLag.x) * vab; tz = camLag.z + (tz - camLag.z) * vab; ty_ = camLag.y + (ty - camLag.y) * vab; } // (aiming: right at the seat, no lag)
  } else camLag = null;
  // hold C to look behind you while driving
  if (me.veh && keys.has('KeyC')) C.camYaw = me.veh.h + Math.PI + (me.lookBack ? 0 : 0) , me.lookBack = true;
  else if (me.lookBack) { me.lookBack = false; if (me.veh) C.camYaw = me.veh.h; }
  const hood = me.veh && vcam === 2 && !me.dead && !spawnCam;
  if (me.veh && !me.veh.T.tank && !me.lookBack && !vAim && performance.now() - C.lastMouse > (hood ? 600 : 1200) && Math.abs(me.veh.speed) > 3) {
    // the chase cam settles in behind the nose (as it always did)
    const v = me.veh, aim = v.speed > 0 ? v.h : v.h + Math.PI;
    C.camYaw += angDiff(C.camYaw, aim) * Math.min(1, dt * (hood ? 6 : 1.6 + Math.min(2.4, Math.abs(v.speed) * 0.08)));
  }
  if (hood) { // hood / first person: at the driver's eyes, the mouse looks around
    const v = me.veh, T = v.T, f = T.bike ? 0.05 : T.heli || T.plane ? T.len * 0.25 : T.len * 0.16, sx = T.bike ? 0 : -T.wid * 0.12;
    const hx = v.x + Math.sin(v.h) * f + Math.cos(v.h) * sx, hz = v.z + Math.cos(v.h) * f - Math.sin(v.h) * sx;
    const hy = v.y + (T.bike ? 1.5 : T.heli ? 1.9 : Math.min(T.hgt * 0.88, 2.8));
    camera.position.set(hx, hy, hz);
    const lp = C.camPitch - 0.18 + (v.pitch || 0), lc = Math.cos(lp);
    camera.lookAt(hx + Math.sin(C.camYaw) * lc * 20, hy - Math.sin(lp) * 20, hz + Math.cos(C.camYaw) * lc * 20);
    if (T.bike || T.heli || T.plane || T.boat) camera.rotateZ(-(v.tilt || 0) * (T.plane ? 0 : 0.8)); // lean with the bike / bank with the heli
    if (!hoodHid) { me.ch.g.visible = false; hoodHid = true; }
    followSun(v.x, v.y, v.z);
    if (C.shake > 0) { combat.traumaAtLeast(Math.sqrt(C.shake * 0.7)); C.shake = 0; }
    const so = combat.shakeOffset(); if (so) { camera.translateX(so.x * 0.5); camera.translateY(so.y * 0.5); camera.rotateZ(so.roll); }
    return;
  }
  if (hoodHid) { hoodHid = false; me.ch.g.visible = true; }
  const dist = me.veh ? (vcam === 1 ? 1.45 : 1) * (me.veh.T.heli ? 16 + Math.max(0, me.veh.T.len - 9) * 0.9 : me.veh.T.plane ? 9 + me.veh.T.len + Math.min(6, spd * 0.06) : 4.6 + me.veh.T.len + (me.veh.trailer ? 10 : 0) + Math.min(4.5, spd * 0.1)) : me.dead ? 5 + deathSpin * 4 : me.sky ? (me.sky.mode === 'chute' ? 9 : 6) : 4.2 - 1.9 * ab;
  const cp = Math.cos(C.camPitch), dx = Math.sin(C.camYaw) * cp, dy = -Math.sin(C.camPitch), dz = Math.cos(C.camYaw) * cp;
  let sh = me.veh ? 0.75 * vab : 0.55 + 0.3 * ab;
  if (sh) sh = Math.max(0, Math.min(sh, W.rayBuildings(tx, ty_, tz, -Math.cos(C.camYaw), 0, Math.sin(C.camYaw), sh + 0.35) - 0.35)); // (the shoulder never past a wall at your side)
  const ax = tx - Math.cos(C.camYaw) * sh, az = tz + Math.sin(C.camYaw) * sh;
  let back = W.rayBuildings(ax, ty_, az, -dx, -dy, -dz, dist);
  if (!me.veh) back = Math.min(back, camReach(ax, ty_, az, -dx, -dy, -dz, Math.min(dist, back - 0.3)) + 0.3); // a model's floors, ceilings and roofs (modelfloors.js): indoors it stays in the room
  // a story room (the safehouse, GBC's taproom): never behind its outer walls (standing at the back door, the camera
  // sat outside the room looking at the back of the wall and the sky)
  const sr = interior.room;
  if (sr && sr.story && sr.half) {
    const hx = sr.half[0] - 0.35, hz = sr.half[1] - 0.35, ox = ax - sr.x, oz = az - sr.z;
    if (dx > 1e-4) back = Math.min(back, Math.max(0, (ox + hx) / dx)); else if (dx < -1e-4) back = Math.min(back, Math.max(0, (ox - hx) / dx));
    if (dz > 1e-4) back = Math.min(back, Math.max(0, (oz + hz) / dz)); else if (dz < -1e-4) back = Math.min(back, Math.max(0, (oz - hz) / dz));
    back += 0.4; // (taken off again below)
  }
  // other cars between you and the camera push it in too (looking out from inside a car is a black box)
  if (me.veh) for (const v of [...vehicles, ...[...police.cops.values()].map((u) => u.v)]) if (v && v !== me.veh && !v.exploded && Math.abs(v.x - ax) < dist + 6 && Math.abs(v.z - az) < dist + 6) back = Math.min(back, vehRay({ x: ax, y: ty_, z: az }, { x: -dx, y: -dy, z: -dz }, v));
  // in a car never pull in past your own bumper; snap in fast, ease back out so walls don't make it flicker
  // (on foot it may come right in to your shoulder: in a hallway or a small room, rather than behind the wall)
  const minD = (me.veh && !me.veh.T.heli ? me.veh.T.len * 0.5 + 1.2 : me.veh ? 0.8 : 0.35) * (1 - vab) + 0.8 * vab;
  const vDist = vab ? dist + ((me.veh.T.bike ? 2.2 : 2.4 + me.veh.T.wid * 0.35) - dist) * vab : dist; // (aiming: close over the shoulder)
  const want = Math.max(minD, Math.min(vDist, back - (me.veh ? 0.3 : 0.4)));
  camDist = camDist === null || want < camDist ? want : camDist + (want - camDist) * Math.min(1, dt * 4);
  const d = camDist;
  const camX = ax - dx * d, camZ = az - dz * d;
  const floorY = interior.room ? interior.room.y + 0.35 : W.isLand(camX, camZ, ty_) ? W.groundHeight(camX, camZ, ty_) + 0.35 : diving ? W.terrainHeight(camX, camZ) + 0.3 : W.WATER_Y + (me.swim ? 1.2 : 0.2); // (swimming: well over the surface, or the water plane at a grazing angle washes the screen out)
  const capY = !me.veh ? Math.min(camCap(ax, ty_, az, camX, camZ), interior.room?.ceil ? interior.room.y + interior.room.ceil : Infinity) : Infinity; // indoors: under the ceiling (modelfloors.js; your own place's rooms: room.ceil)
  camera.position.set(camX, Math.max(floorY, Math.min(capY, diving ? Math.min(W.WATER_Y - 0.12, ty_ - dy * d) : ty_ - dy * d)), camZ); // diving: the camera stays under with you
  if (!me.veh && !interior.room) camOutOfCars(camera.position); // (on foot by a car: never inside it, where its roof and doors vanish)
  // recoil kicks the view (not the camera's orbit) up and a little sideways, then springs back
  const lp_ = C.camPitch - combat.recoilPitch(), ly_ = C.camYaw + combat.recoilYaw(), lc = Math.cos(lp_);
  camera.lookAt(ax + Math.sin(ly_) * lc * 20, ty_ - Math.sin(lp_) * 20, az + Math.cos(ly_) * lc * 20);
  swayCamera(camera); drugs.swayCamera(camera);
  if (spawnCam) spawnCamera(dt, tx, ty_, tz, ax + dx * 20, ty_ + dy * 20, az + dz * 20);
  followSun(tx, ty_, tz);
  // shake: older code sets `shake`, it becomes combat.js trauma, which shakes smoothly (no per-frame random jumps)
  if (C.shake > 0) { combat.traumaAtLeast(Math.sqrt(C.shake * 0.7)); C.shake = 0; }
  const so = combat.shakeOffset();
  if (so) { camera.translateX(so.x); camera.translateY(so.y); camera.rotateZ(so.roll); }
}
// where the camera is and which way it looks (so people and cars appear out of sight)
const camDir = new THREE.Vector3();
// the camera inside a car's body sees through it (its faces point outward): lift it over the roof instead
function camOutOfCars(p) {
  for (const v of vehicles) {
    const dx = p.x - v.x, dz = p.z - v.z;
    if (Math.abs(dx) > 7 || Math.abs(dz) > 7) continue;
    const s = Math.sin(v.h), c = Math.cos(v.h), top = (v.y || 0) + v.T.hgt + 0.3;
    if (Math.abs(dx * s + dz * c) < v.T.len / 2 + 0.3 && Math.abs(dx * c - dz * s) < v.T.wid / 2 + 0.3 && p.y < top && p.y > (v.y || 0) - 0.5) p.y = top;
  }
}
export function camView() { camera.getWorldDirection(camDir); const l = Math.hypot(camDir.x, camDir.z) || 1; return { x: camera.position.x, z: camera.position.z, fx: camDir.x / l, fz: camDir.z / l }; }
