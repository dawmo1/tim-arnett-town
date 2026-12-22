// Planes: a Cessna-style high-wing prop plane and a crop duster. Forgiving arcade flight:
// W / S throttle up / down (S on the ground with the throttle closed = brakes), A / D bank and turn (steer the
// nosewheel on the ground), Space pull up, Shift nose down. Lift grows with airspeed; under the stall speed the
// nose drops and it sinks. Take off from runways, roads or flat fields. Landing is easy on purpose: near the ground the
// sink is held to what's safe for the height left (it rounds out by itself), the wings stay level, a throttle shut over
// the runway settles it, a hard touchdown bounces and dents. Only a held nose-dive, a building or a wreck goes up.
// Flying is free: no stars just for taking off. The Arsenal's fighter jet (T.jet, military.js) flies on the same code
// with its own numbers: T.ab afterburner thrust (hold W at full throttle), T.pitchR, T.rollMax, retractable gear (v.gear
// 1 down / 0 up: it can't come up on the ground, and touching down with it up is a belly-in crash).
import { STORY } from './story/mode.js';
import * as THREE from 'three';
import * as W from './world.js';
import { gltf } from './assets.js';
import { Liner } from './airport/planes3d.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// The top of a placed landmark's collision box at (x, z) (W.solidTopAt, src/city/collide.js), -Infinity where there's
// none. (Guarded: builds without solidTopAt just don't see landmark roofs.)
export const solidTop = (x, z, y) => { const t = W.solidTopAt?.(x, z, y); return typeof t === 'number' && Number.isFinite(t) ? t : -Infinity; };

// ---------- flight ----------
// hitWalls(v): vehicles.js's building collision (resolves v.x/z/vx/vz, returns impact speed)
export function stepPlane(v, inp, dt, hitWalls) {
  const T = v.T, alive = v.hp > 0 && !(v.sinkT > 0);
  const land = W.isLand(v.x, v.z), ground = Math.max(land ? W.groundHeight(v.x, v.z) : W.WATER_Y, solidTop(v.x, v.z, v.y + 0.5));
  const onGround = !(v.air > 0);
  v.pitch = v.pitch || 0; v.roll = v.roll || 0; v.vy = v.vy || 0;
  let sp = Math.max(0, v.speed || 0);
  // throttle is a lever: it stays where you leave it (an empty plane's engine winds down)
  const thrIn = (inp.throttle ? 1 : 0) - (inp.brake ? 1 : 0);
  v.thr = clamp((v.thr || 0) + (v.driver ? thrIn * 0.55 * dt : -0.3 * dt), 0, 1);
  // the ground coming up: under us, and where we'll be in a moment
  let up = ground; if (!onGround) { const ax = v.x + (v.vx || 0) * 0.8, az = v.z + (v.vz || 0) * 0.8; if (W.isLand(ax, az)) up = Math.max(up, W.groundHeight(ax, az)); }
  const h = v.y - up;
  // speed: prop thrust against drag (full throttle settles at T.max); climbing costs speed, diving gains it
  const ab = T.ab && alive && v.driver && inp.throttle && v.thr > 0.97 ? T.ab : 1;
  v.ab = ab > 1 ? 1 : 0;
  if (onGround || v.gear === undefined) v.gear = 1;
  const drag = T.jet && v.gear ? 1.2 : 1; // gear down: draggy
  // an engine tune bought in a hangar (garage.js mod menu, v.mods.engine 0-4): more thrust (+8% a level) and a top
  // speed that settles higher (+4% a level)
  const eng = (v.mods && v.mods.engine) | 0, thrust = T.acc * (1 + 0.08 * eng), vmax = T.max * (1 + 0.04 * eng);
  sp += ((alive ? v.thr * thrust * ab : 0) - thrust * drag * (sp / vmax) ** 2 - 9.8 * Math.sin(v.pitch)) * dt;
  if (onGround) {
    const rough = land && [W.C.lawn, W.C.park, W.C.wood, W.C.sand, W.C.cemetery].includes(W.classAt(v.x, v.z));
    // rolling out: the throttle closed drags it down (1.2 m/s²), and S brakes as soon as the lever is nearly shut
    // (it used to wait for exactly 0, up to 2 s of rolling on toward the fence)
    sp -= ((v.thr < 0.05 ? 1.2 : 0.4) + (rough ? 1.2 : 0) + (inp.brake && v.thr < 0.15 ? (T.jet ? 11 : T.liner === 'n' ? 5 : 6) : 0)) * dt;
  }
  sp = clamp(sp, 0, vmax * (T.jet ? 1.6 : 1.3));
  const lift = smooth(T.stall * 0.7, T.stall, sp); // 0 = no lift .. 1 = flying
  // pitch input eases in and out (about 0.2 s) so the nose doesn't jerk
  v.pinS = (v.pinS || 0) + (((inp.up ? 1 : 0) - (inp.down ? 1 : 0)) - (v.pinS || 0)) * Math.min(1, dt * 5);
  const pin = Math.abs(v.pinS) < 0.02 ? 0 : v.pinS, steer = inp.steer || 0;
  // a real nose-dive: Shift held with the nose well down for a couple of seconds. Nothing saves that one until it's pulled out
  if (onGround || pin > -0.2 && v.pitch > -0.35) { v.diveT = 0; v.diving = false; } else if (pin < -0.5 && v.pitch < -0.5 && (v.diveT = (v.diveT || 0) + dt) > 2.2) v.diving = true;
  const help = !onGround && alive && !!v.driver && !v.diving, S = 1.4 + 0.42 * Math.max(0, h); // S: the sink allowed at this height (m/s)

  if (onGround) {
    // rotate for take-off once fast enough, otherwise sit level; steer the nosewheel
    v.pitch += ((pin > 0.3 && lift > 0.8 && v.thr > 0.2 ? 0.16 : 0) - v.pitch) * Math.min(1, dt * 3);
    v.roll *= Math.exp(-6 * dt);
    v.w = steer * T.turn * clamp(sp / 6, 0, 1) * (1 - 0.6 * smooth(0, T.stall, sp));
  } else {
    v.pitch += pin * (T.pitchR || 0.6) * dt * (0.35 + 0.65 * lift);
    const trim = v.thr < 0.1 ? -0.05 : 0.03; // engine idling: a shallow glide
    if (!pin) v.pitch += (trim - v.pitch) * (0.3 + 1.2 * smooth(0.1, 0.4, Math.abs(v.pitch))) * dt; // trimmed: back toward level flight, quicker from a steep nose (a tap of Shift used to leave it diving for seconds)
    if ((v.y - ground > 1.5 || lift > 0.6) && v.pitch > -0.22) v.pitch -= (1 - lift) * 0.9 * dt; // stall: the nose falls through (not on a hop over a bump while taxiing)
    v.pitch = clamp(v.pitch, -0.8, T.jet ? 0.9 : 0.5);
    if (help && h < 120) { // rounding out: never steeper than the height left allows
      const pf = -Math.asin(Math.min(0.9, S / Math.max(8, sp))); if (v.pitch < pf) v.pitch += (pf - v.pitch) * Math.min(1, dt * 6);
      if (h < 5 && !pin && v.pitch < 0.05) v.pitch += (0.05 - v.pitch) * Math.min(1, dt * 2);
    }
    const low = clamp(0.15 + (h - 2) / 28, 0.15, 1); // close to the ground the wings come level, so a steering touch on final can't dip one in
    v.roll += (-steer * (T.rollMax || 0.75) * low - v.roll) * Math.min(1, dt * (T.jet ? 3.2 : low < 0.6 ? 2.6 : T.liner === 'n' ? 1.3 : 2.2));
    v.w = -(9.8 * Math.tan(v.roll) / Math.max(18, sp)) * 2.2 * T.turn; // banked turn (right bank = h decreasing)
  }
  if (!alive) v.w *= 0.3;
  v.h += v.w * dt;
  // where it goes: along the nose with lift, sinking without
  let want = sp * Math.sin(v.pitch) * lift - (1 - lift) * 6.5 - (1 - Math.cos(v.roll)) * 5 * lift;
  if (help) { if (h < 15 && !pin && v.thr < 0.75) want = Math.min(want, (v.thr < 0.15 ? -0.9 : -0.6) - 0.08 * h); want = Math.max(want, -S); } // (low with the throttle back: it settles instead of floating on)
  // the jet lowers its gear by itself when it's sinking near the ground (a forgotten G was a belly landing and a fireball)
  if (T.jet && !onGround && !v.gear && v.y - ground < 30 && v.vy < -0.5 && sp < T.stall * 1.8) v.gear = 1;
  v.vy += (want - v.vy) * Math.min(1, dt * (onGround ? 10 : help && v.vy < -S ? 9 : 3));
  if (onGround && v.vy < 0) v.vy = 0;
  const fx = Math.sin(v.h), fz = Math.cos(v.h), hs = sp * Math.cos(v.pitch);
  v.vx = fx * hs; v.vz = fz * hs;
  v.x += v.vx * dt; v.z += v.vz * dt; v.y += v.vy * dt;
  v.hit = null;
  let impact = hitWalls(v);
  if (impact) sp = Math.max(0, (v.vx * fx + v.vz * fz) / Math.max(0.3, Math.cos(v.pitch)));
  // flying into the side of a landmark (its collision box stands well above us): a head-on crash
  const st = solidTop(v.x, v.z, v.y + 0.5);
  if (st > v.y + 1.5) {
    impact = Math.max(impact, sp); v.hit = { imp: sp, cp: [v.x + fx * T.len * 0.4, v.z + fz * T.len * 0.4], nx: -fx, nz: -fz, wall: true };
    v.x -= v.vx * dt; v.z -= v.vz * dt; sp *= 0.2;
  }
  // clipped a tree, a pole or a fence (vehicles.js hitWalls): it breaks off and costs some speed
  if (v.clipN) { sp *= 0.9; v.clipN = 0; }
  // touching down: gentle is free, hard bounces and dents it (v.dent: the share of its health, main.js takes it off);
  // a nose-dive or a wing tip dug in is a crash
  const g2 = Math.max(W.isLand(v.x, v.z) ? W.groundHeight(v.x, v.z) : W.WATER_Y, st > v.y + 1.5 ? -Infinity : solidTop(v.x, v.z, v.y + 0.5)); // (a landmark roof is ground too)
  v.landed = 0; let hop = 0;
  if (v.y <= g2) {
    if (!onGround) {
      const down = -v.vy; v.landed = down;
      const crash = down > 20 || (v.pitch < -0.35 && down > 9) || (Math.abs(v.roll) > 0.95 && sp > 12) ? 16 + down * 2 : 0;
      if (!crash && down > 5) v.dent = Math.min(0.5, (v.dent || 0) + (down - 5) * 0.05);
      if (!crash && T.jet && !v.gear && sp > T.stall * 1.2) v.dent = Math.min(0.5, (v.dent || 0) + 0.3); // on its belly: it scrapes to a stop
      if (!crash && down > 3 && W.isLand(v.x, v.z)) hop = Math.min(2.4, down * 0.28);
      if (crash) { impact = Math.max(impact, crash); v.hit = { imp: crash, cp: [v.x + fx * T.len * 0.4, v.z + fz * T.len * 0.4], nx: -fx, nz: -fz, wall: true }; sp *= 0.4; }
    }
    if (!W.isLand(v.x, v.z)) { v.sinkT = (v.sinkT || 0) + dt; sp *= Math.exp(-2.5 * dt); v.y = g2 - Math.min(2.2, v.sinkT * 0.7); }
    else { v.sinkT = 0; v.y = g2; }
    v.vy = hop; v.air = hop ? 0.001 : 0; if (hop) v.y += 0.02;
    if (v.pitch < 0) v.pitch = 0;
  } else {
    v.air = (v.air || 0) + dt; v.sinkT = 0;
    v.y = Math.min(v.y, g2 + (T.jet || T.liner ? 1500 : 900));
  }
  v.speed = sp; v.alt = v.y - g2; v.slip = 0; v.tilt = 0; v.steerIn = steer;
  v.appr = approach(v);
  return impact;
}

// ---------- looks ----------
// body.rotation: nose up = -x, right bank = +z (car-local +x is the left side); the prop spins with the throttle
export function planeVisual(v, body, dt) {
  body.rotation.set(-(v.pitch || 0), 0, v.roll || 0);
  const L = v.mesh.userData.liner; if (L) { linerVisual(v, L, dt); return; }
  const prop = v.mesh.userData.prop;
  if (prop) prop.rotation.z += dt * (v.hp > 0 && (v.driver || v.air > 0) ? 12 + 60 * (v.thr || 0) : 0);
}
// A business jet or an airliner: its wheels come up and go down by themselves, the flaps with the speed, the fans with the
// throttle; all worked out here from how it's flying, so other players' look right with nothing extra sent.
let eye = null; export const setPlaneEye = (cam) => { eye = cam.position; };
function linerVisual(v, L, dt) {
  const T = v.T, sp = Math.hypot(v.vx || 0, v.vz || 0) || Math.abs(v.speed || 0); v.altT = (v.altT || 0) - dt; if (v.altT <= 0) { v.altT = 0.2; v.altS = v.y - (W.isLand(v.x, v.z) ? W.groundHeight(v.x, v.z) : W.WATER_Y); }
  const h = v.altS || 0, up = v.gearUp ? h > 45 || (h > 12 && sp > T.stall * 1.75) : h > 28 && (v.vy === undefined || v.vy > 0.5 || h > 90); v.gearUp = up; const run = v.hp > 0 && (v.driver || h > 1) ? 0.12 + 0.88 * (v.thr ?? (h > 3 ? 0.6 : 0.1)) : 0;
  const S = (v.lin ||= { gear: up ? 0 : 1, flap: 0, eng: run, steer: 0, pitch: 0, roll: 0 }), e = (a, b, r) => a + Math.max(-r * dt, Math.min(r * dt, b - a));
  S.gear = e(S.gear, up ? 0 : 1, 0.4); S.flap = e(S.flap, run && sp < T.stall * 1.8 && (h > 1 || sp > 6) ? (v.vy < -1 ? 1 : 0.55) : 0, 0.35); S.eng = e(S.eng, run, 0.5); S.steer = (v.steerIn || 0) * (h < 1 ? 0.7 : 0);
  L.set(S, eye ? Math.hypot(v.x - eye.x, v.y - eye.y, v.z - eye.z) : 50, dt);
}
// their paint: the colour picked at the dealer's
const PAINT = { b: [[0x24272c, 'W2'], [0xf4f4f4, 'W1'], [0x12325f, 'W3'], [0x7a1f24, 'W4']], n: [[0xf4f4f4, 'W1'], [0x12325f, 'QJ'], [0xe8691e, 'AG'], [0x24272c, 'W2']] };
export const linerColors = (T) => PAINT[T.liner].map(([c]) => c);
function linerMesh(T, color) {
  let al = '', bd = 1e9; const q = (c, i) => (c >> (i * 8)) & 255; for (const [c, a] of PAINT[T.liner]) { const d = [0, 1, 2].reduce((n, i) => n + (q(c, i) - q(color, i)) ** 2, 0); if (d < bd) { bd = d; al = a; } }
  const L = new Liner(T.liner, al), g = new THREE.Group(), body = new THREE.Group(), seat = new THREE.Group(), b = T.liner === 'b'; g.add(body); body.add(seat, L.g); L.set({ gear: 1 }, 20, 0); // (body.children[0]: what seats are measured from)
  const head = new THREE.Object3D(); head.visible = false; body.add(head); const z = b ? 5.6 : 14.4, y = b ? 1.75 : 3.7;
  const at = (x, zz) => new THREE.Vector3(x, y, zz); // (up front, then the cabin; nobody shows through the skin)
  g.userData = { body, liner: L, driverHead: head, prop: null, parts: { wheels: [], glassMat: L.mat, segL: 1, seats: { D: at(b ? 0.3 : 0.5, z), P: at(b ? -0.3 : -0.5, z), RL: at(0.35, z - 3), RR: at(-0.35, z - 3), R2L: at(0.35, z - 4.2), R2R: at(-0.35, z - 4.2) } } };
  return g;
}
const mats = new Map();
const M = (c) => { if (!mats.has(c)) mats.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.2 })); return mats.get(c); };
const BOX = new THREE.BoxGeometry(1, 1, 1);
const WHEEL = new THREE.CylinderGeometry(0.3, 0.3, 0.18, 10).rotateZ(Math.PI / 2);
// Blender planes (assets/models/planes.glb, listed in assets/manifest.json as 'planes'): a root node whose name
// contains 'duster' or 'cessna', nose toward +z, wheels at y = 0, the propeller a child named '*prop*' (assets/src/planes.py).
function fromGlb(T) {
  const g = gltf('planes'); if (!g) return null;
  let src = null;
  g.scene.traverse((o) => { if (!src && o.name && o.name.toLowerCase().includes(T.duster ? 'duster' : 'cessna')) src = o; });
  return src ? src.clone(true) : null;
}
export function planeMesh(T, color) {
  if (T.liner) return linerMesh(T, color);
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x26323f, roughness: 0.08, metalness: 0.4 });
  const parts = { wheels: [], glassMat, segL: 1 };
  let prop = null;
  const model = fromGlb(T);
  if (model) {
    body.add(model);
    model.traverse((o) => { if (o.isMesh) o.castShadow = true; if (!prop && o.name && o.name.toLowerCase().includes('prop')) prop = o; });
    // past 110 m the plain body stands in for the detailed one
    const hi = model.children.find((o) => /_hi$/.test(o.name)), lo = model.children.find((o) => /_lo$/.test(o.name));
    if (hi && lo) { const L = new THREE.LOD(); L.addLevel(hi, 0); L.addLevel(lo, 110); model.add(L); }
  } else {
    const bx = (c, sx, sy, sz, x, y, z, m) => { const k = new THREE.Mesh(BOX, m || M(c)); k.scale.set(sx, sy, sz); k.position.set(x, y, z); k.castShadow = true; body.add(k); return k; };
    const trim = T.duster ? 0x1b1b1b : 0x1f4e9a, L = T.len;
    if (T.duster) { // low wing, single seat, tail-dragger, spray boom
      bx(color, 1.2, 1.3, L * 0.62, 0, 1.25, 0.6);
      bx(0, 0.9, 0.7, 1.3, 0, 2.15, -0.1, glassMat);
      bx(color, T.span, 0.16, 1.9, 0, 0.85, 0.9);
      bx(0x9e9e9e, T.span * 0.8, 0.06, 0.06, 0, 0.65, 0.2);
      bx(color, 0.5, 0.6, L * 0.4, 0, 1.45, -L * 0.33);
      bx(color, 3.6, 0.1, 1.0, 0, 1.6, -L * 0.48);
      bx(trim, 0.1, 1.4, 1.1, 0, 2.3, -L * 0.48);
      for (const s of [1, -1]) { bx(0x333333, 0.08, 0.9, 0.08, s * 1.0, 0.55, 1.4); const w = new THREE.Mesh(WHEEL, M(0x111111)); w.position.set(s * 1.0, 0.3, 1.4); body.add(w); }
      const tw = new THREE.Mesh(WHEEL, M(0x111111)); tw.scale.setScalar(0.5); tw.position.set(0, 0.15, -L * 0.48); body.add(tw);
      body.rotation.x = 0; // body sits level; the tail wheel is just smaller
    } else { // Cessna-style: high wing on struts, four seats, tricycle gear
      bx(color, 1.15, 1.35, L * 0.55, 0, 1.25, 0.7);
      bx(0, 1.18, 0.75, 1.6, 0, 1.75, 0.6, glassMat);
      bx(color, T.span, 0.14, 1.6, 0, 2.15, 0.4);
      bx(trim, T.span * 1.002, 0.05, 1.62, 0, 2.08, 0.4);
      for (const s of [1, -1]) { const st = bx(0x9e9e9e, 0.07, 1.4, 0.07, s * 1.6, 1.45, 0.4); st.rotation.z = s * 0.75; }
      bx(color, 0.55, 0.65, L * 0.45, 0, 1.4, -L * 0.3);
      bx(color, 3.4, 0.1, 1.0, 0, 1.5, -L * 0.48);
      bx(trim, 0.1, 1.5, 1.2, 0, 2.2, -L * 0.47);
      bx(trim, 1.17, 0.12, L * 0.55, 0, 1.0, 0.7);
      for (const [x, z] of [[1.1, 0.2], [-1.1, 0.2], [0, L * 0.38]]) { bx(0x333333, 0.07, 0.7, 0.07, x, 0.55, z); const w = new THREE.Mesh(WHEEL, M(0x111111)); w.position.set(x, 0.3, z); body.add(w); }
    }
    // spinner + two-blade prop on the nose
    const nose = (T.duster ? 0.6 : 0.7) + L * (T.duster ? 0.31 : 0.275);
    bx(0x222222, 0.35, 0.35, 0.3, 0, 1.25, nose + 0.1);
    prop = new THREE.Group(); prop.position.set(0, 1.25, nose + 0.28); body.add(prop);
    const blade = new THREE.Mesh(BOX, M(0x1a1a1a)); blade.scale.set(0.16, 1.9, 0.04); prop.add(blade);
  }
  // hidden driver head (vehicles.js API)
  const head = new THREE.Mesh(BOX, M(0xe0ac69)); head.scale.setScalar(0.3); head.position.set(0, 1.85, 0.6); head.visible = false; body.add(head);
  if (!parts.seats) { const s = (x, y, z) => new THREE.Vector3(x, y, z); parts.seats = T.duster ? { D: s(0, 2.05, 0.15) } : { D: s(0.26, 1.17, 1.02), P: s(-0.26, 1.17, 1.02), RL: s(0.26, 1.19, -0.02), RR: s(-0.26, 1.19, -0.02) }; } // (planes.py's seat cushions)
  g.userData = { body, parts, driverHead: head, prop };
  return g;
}

// ---------- where planes are parked ----------
// Quad City International (Moline) and any runways/airstrips the map data lists. index.runways, if the map build
// provides it: [{x1, z1, x2, z2, width, name, kind: 'runway' | 'airstrip'}] in game metres.
const M_LAT = 110574, M_LON = 111320 * Math.cos((41.5236 * Math.PI) / 180);
const ll = (lat, lon) => ({ x: (lon + 90.5776) * M_LON, z: -(lat - 41.5236) * M_LAT });
// shortcut: MLI's main runway 9/27 as a 3 km east-west strip on the airport reference point, apron on its north side;
// replace with the real OSM runway ends once index.runways lands
const MLI = (() => { const c = ll(41.4485, -90.5075); return { x1: c.x - 1500, z1: c.z, x2: c.x + 1500, z2: c.z, width: 45, name: 'Quad City International', kind: 'runway' }; })();
const COLORS = [0xf4f4f4, 0xf4f4f4, 0xe8e2d0, 0xb71c1c, 0x1f4e9a];
// the map lists a runway in pieces where another crosses it: joined up, end to end
let joined = null;
function runwayList() {
  if (joined) return joined; const out = [];
  for (const r of (W.D.index && W.D.index.runways) || []) {
    const o = out.find((q) => q.name === r.name && q.surface === r.surface && [[q.x1, q.z1], [q.x2, q.z2]].some(([x, z]) => Math.min(Math.hypot(x - r.x1, z - r.z1), Math.hypot(x - r.x2, z - r.z2)) < 30) && Math.abs((q.x2 - q.x1) * (r.z2 - r.z1) - (q.z2 - q.z1) * (r.x2 - r.x1)) < 0.05 * Math.hypot(q.x2 - q.x1, q.z2 - q.z1) * Math.hypot(r.x2 - r.x1, r.z2 - r.z1));
    if (!o) { out.push({ ...r }); continue; }
    const P = [[o.x1, o.z1], [o.x2, o.z2], [r.x1, r.z1], [r.x2, r.z2]]; let bd = -1; for (const a of P) for (const b of P) { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > bd) { bd = d; o.x1 = a[0]; o.z1 = a[1]; o.x2 = b[0]; o.z2 = b[1]; } }
    o.kind = Math.hypot(o.x2 - o.x1, o.z2 - o.z1) > 1200 ? 'runway' : o.kind;
  }
  return (joined = out);
}
const atMLI = (r) => Math.hypot((r.x1 + r.x2) / 2 - (MLI.x1 + MLI.x2) / 2, (r.z1 + r.z2) / 2 - MLI.z1) < 2500;
// Quad City International's own: the light aircraft ramp on the south side, the big ones' east of the terminal. (Not every
// one is there every day: `day` 0-1, the share of days, by the game's calendar, the same on every computer.)
const RAMP = [['plane', 0xf4f4f4, 5660, 8890, Math.PI, 1], ['plane', 0xe8e2d0, 5742, 8890, Math.PI, 1], ['duster', 0xf2c230, 5760, 8890, Math.PI, 1], ['bizjet', 0xf4f4f4, 5788, 8886, Math.PI, 0.7], ['bizjet', 0x24272c, 5812, 8886, Math.PI, 0.5], ['airliner', 0xf4f4f4, 6262, 7905, -0.863, 0.45], ['taxi', 0xf2c21a, 6004, 7671.5, 0, 0.9], ['taxi', 0xf2c21a, 6011, 7671.5, 0, 0.8], ['taxi', 0xf2c21a, 6018, 7671.5, 0, 0.7], ['taxi', 0xf2c21a, 5883.1, 7638.5, 0.9197, 0.9], ['taxi', 0xf2c21a, 5895.5, 7647.9, 0.9197, 0.8], ['sedan', 0x7c1f24, 5901.8, 7652.8, 0.9197, 0.8], ['suv', 0x23303f, 5908.6, 7657.9, 0.9197, 0.75], ['shuttle', 0xf4f4f4, 5922.5, 7668.5, 0.9197, 0.9], ['sedan', 0xb9bec4, 5930.9, 7674.9, 0.9197, 0.7], ['suv', 0xe9e7e0, 5937.2, 7679.7, 0.9197, 0.7], ['taxi', 0xf2c21a, 5951.9, 7690.9, 0.9197, 0.85]]; // (and the taxi rank out front, and who's stopped at the doors)
const inToday = (i, k) => { const s = Math.sin(Math.floor(Date.now() / 2280e3) * 12.9898 + i * 78.233) * 43758.5453; return s - Math.floor(s) < k; };
let spots = null;
// Davenport's stand on their tie-downs: the freight ramp's south edge, and the flight center's apron
const atDVN = (r) => r.kind !== 'airstrip' && Math.abs(r.x1 + 900) < 700 && Math.abs(r.z1 + 9500) < 1000;
export const DVN_TIES = [[-566, -553, -540, -527, -514].map((x) => [x, -9846, Math.PI]), [[-722, -9650, 0.51], [-710.5, -9656.5, 0.51], [-699, -9663, 0.51], [-701, -9613, -1.06], [-694, -9601.5, -1.06]]];
function makeSpots() {
  const rw = runwayList(), mli = !STORY && rw.some(atMLI), list = mli ? rw : [MLI, ...rw];
  const out = mli ? RAMP.map(([kind, color, x, z, h, k], i) => ({ id: `plane_q_${i}`, kind, color, x, z, h, i, k })) : [];
  let dvn = 0;
  list.forEach((r, ri) => {
    if (mli && atMLI(r)) return;
    if (atDVN(r)) { const T = DVN_TIES[dvn++ % 2]; T.forEach(([x, z, h], i) => { const duster = i === T.length - 1; out.push({ id: `plane_${ri}_${i}`, kind: duster ? 'duster' : 'plane', color: duster ? 0xf2c230 : COLORS[(i + dvn) % COLORS.length], x, z, h }); }); return; }
    const L = Math.hypot(r.x2 - r.x1, r.z2 - r.z1) || 1, ux = (r.x2 - r.x1) / L, uz = (r.z2 - r.z1) / L;
    const big = r.kind !== 'airstrip' && L > 1200, side = (r.width || 30) / 2 + (big ? 140 : 22);
    // parked in a row beside the runway, a third of the way along, noses toward it
    const bx = r.x1 + ux * L * 0.3 - uz * side, bz = r.z1 + uz * L * 0.3 + ux * side, h = Math.atan2(uz, -ux);
    const n = big ? 5 : 1;
    for (let i = 0; i < n; i++) {
      const duster = !big || i === n - 1;
      out.push({ id: `plane_${ri}_${i}`, kind: duster ? 'duster' : 'plane', color: duster ? 0xf2c230 : COLORS[i % COLORS.length], x: bx + ux * i * 16, z: bz + uz * i * 16, h });
    }
  });
  return out;
}
// ---------- landing aid (DRV-IDEA-3) ----------
// Low and slow in the air: the sink rate against what the gear takes (stepPlane: harder than that dents it), and near a runway
// lined up within ~35°, where it is, which way to steer and whether you're above or below a 3° glide path to its
// threshold. ui.js setSpeedo shows it under the dial; null when it doesn't apply.
let rwList = null;
function runways() {
  if (rwList || !W.D.index) return rwList || [MLI];
  const rw = runwayList();
  return (rwList = rw.some(atMLI) ? rw : [MLI, ...rw]);
}
const GLIDE = Math.tan((3 * Math.PI) / 180);
export function approach(v) {
  const T = v.T, sp = v.speed || 0, alt = v.alt ?? 0;
  if (!(v.air > 0) || alt > 180 || sp > T.stall * 2.4) return null;
  const lim = 5, sink = -(v.vy || 0), out = { sink, lim, rw: null };
  let best = 1e9;
  for (const r of runways()) {
    const L = Math.hypot(r.x2 - r.x1, r.z2 - r.z1) || 1;
    for (const dir of [1, -1]) { // landing toward x2 (from the x1 end) or toward x1
      const ax = dir > 0 ? r.x1 : r.x2, az = dir > 0 ? r.z1 : r.z2, ux = ((r.x2 - r.x1) / L) * dir, uz = ((r.z2 - r.z1) / L) * dir;
      const s = (v.x - ax) * ux + (v.z - az) * uz, off = (v.x - ax) * uz - (v.z - az) * ux;
      if (s < -4500 || s > L * 0.5 || Math.abs(off) > 700) continue;
      let herr = Math.atan2(ux, uz) - v.h; herr = Math.atan2(Math.sin(herr), Math.cos(herr));
      if (Math.abs(herr) > 0.6 || Math.abs(off) >= best) continue;
      best = Math.abs(off);
      // steer at a point on the centreline 500 m ahead of us (the threshold once we're past it)
      const ah = Math.max(s + 500, 0), tx = ax + ux * ah, tz = az + uz * ah;
      let steer = Math.atan2(tx - v.x, tz - v.z) - v.h; steer = Math.atan2(Math.sin(steer), Math.cos(steer));
      const dist = Math.max(0, -s), ideal = (dist + 250) * GLIDE; // aim 250 m past the threshold
      out.rw = { dist, steer, glide: alt - ideal > Math.max(8, ideal * 0.25) ? 1 : ideal - alt > Math.max(6, ideal * 0.2) ? -1 : 0, name: r.name || '' };
    }
  }
  return out;
}
// The parked planes within reach of (px, pz) whose ground is loaded (main.js spawns the ones it doesn't have yet).
export function planeSpots(px, pz) {
  if (!W.D.index) return [];
  spots = spots || makeSpots();
  return spots.filter((s) => Math.hypot(s.x - px, s.z - pz) < 700 && W.tiles.has(`${Math.floor(s.x / 200)}_${Math.floor(s.z / 200)}`) && !W.offMap(s.x, s.z) && W.isLand(s.x, s.z) && (s.k === undefined || inToday(s.i, s.k)));
}
// Where a bought plane or helicopter waits (garage.js): on the big airport's apron, west along the row of parked planes, k = 0, 1, ...
export function hangarSpot(k = 0, T = null) {
  if (!W.D.index) return null;
  if (runwayList().some(atMLI)) return T?.liner === 'n' ? { x: 6192, z: 7965, h: -0.863 } : { x: 5876 + 24 * k, z: 8887, h: Math.PI };
  spots = spots || makeSpots();
  // the row of the runway nearest Quad City International (the first spot of that row)
  const mx = (MLI.x1 + MLI.x2) / 2, mz = MLI.z1, ri = (s) => s.id.split('_')[1];
  const near = spots.filter((s) => s.id.endsWith('_0')).sort((p, q) => Math.hypot(p.x - mx, p.z - mz) - Math.hypot(q.x - mx, q.z - mz))[0];
  if (!near) return null;
  const a = near, b = spots.find((s) => s !== a && ri(s) === ri(a));
  const ux = b ? (b.x - a.x) / 16 : 1, uz = b ? (b.z - a.z) / 16 : 0, d = 24 + 20 * k;
  return { x: a.x - ux * d, z: a.z - uz * d, h: a.h };
}
