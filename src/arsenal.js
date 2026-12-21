// Rock Island Arsenal: a working military base (Dain, 2026-12-17). The whole island is a restricted area: set foot (or
// wheels, or a low-flying aircraft) on it and you get 5 stars that don't run out until you're off it again. Built here,
// procedurally, while you're near:
//   - three gates where the bridges land (Government Bridge from Davenport, the 24th St bridge from Rock Island, the
//     Rodman Ave bridge from Moline): a canopy with the ROCK ISLAND ARSENAL sign, a guard booth, barrier arms that lift
//     for a vehicle, jersey barriers, a sandbag bunker, a guard tower with a searchlight, chain-link wings with razor
//     wire and RESTRICTED AREA signs;
//   - the motor pool south of Rodman Ave (round the museum's tank row): a fenced compound with corner towers, vehicle
//     shelters, an HQ hut, camo nets, crates, fuel drums and a flagpole; humvees and trucks parked in it;
//   - the flight line north of Rodman Ave (where the jets stand): a Quonset hangar, two helipads with helicopters, a
//     control tower, a turning radar dish, a windsock, floodlights and a fence along the golf course.
// Soldiers (scripted walkers, never shared online: ambnet.js skips them) stand their posts and walk patrols with
// carbines; anyone on the island they can see gets shot at (npc.js soldierFight), and they go back to their posts once
// you're gone. Taxis won't drive onto the island (phone.js, main.js taxiMove).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as W from './world.js';
import { addBoxes, removeBoxes, makeBox } from './city/collide.js';
import { addScripted, dropScripted, soldierFight } from './npc.js';
import { STATIC_LAYER, staticChangedIn } from './shadowcache.js';

// ---------- the island: 20 m cells flood-filled from Quarters One (rows [j, i0, i1, i0, i1, ...], cell centre i*20, j*20) ----------
const ZONE = [[0,136,136],[1,129,141,143,144],[2,125,146,178,184],[3,118,147,177,184],[4,115,150,177,185],[5,113,154,177,186],[6,109,172,177,194],[7,105,172,177,194],[8,102,173,176,195],[9,98,200,206,210],[10,95,201,206,210],[11,91,202,205,211],[12,84,86,88,213],[13,83,213],[14,81,211],[15,78,210],[16,78,157,159,210],[17,78,211],[18,77,212],[19,77,213],[20,77,214],[21,75,215,218,219],[22,75,220],[23,74,220],[24,74,221],[25,74,223],[26,74,223],[27,74,224],[28,74,229],[29,74,230],[30,73,230],[31,55,57,62,63,71,235],[32,55,57,61,63,71,236],[33,53,65,70,237],[34,49,241],[35,49,242],[36,48,243],[37,47,244],[38,46,166,170,248],[39,47,166,170,249],[40,50,161,172,250],[41,51,160,179,255],[42,51,159,180,255],[43,51,158,181,256],[44,52,157,183,258],[45,52,156,184,257],[46,53,156,185,256],[47,54,156,186,255],[48,54,156,187,255],[49,54,155,188,255],[50,55,153,189,255],[51,55,153,190,255],[52,55,153,191,199,201,255],[53,55,61,64,153,192,198,202,253],[54,55,61,65,153,192,197,203,252],[55,55,61,73,154,193,198,202,252],[56,54,61,74,154,195,199,201,250],[57,53,63,75,155,196,249],[58,53,63,75,155,197,248],[59,58,63,75,154,199,247],[60,59,64,75,153,199,246],[61,59,63,75,153,200,246],[62,62,62,77,153,201,245],[63,78,153,202,245],[64,78,152,203,245],[65,111,151,204,244],[66,113,150,205,244],[67,113,149,206,243],[68,144,146,210,243],[69,212,244],[70,212,242],[71,220,241],[72,221,236],[73,222,236],[74,223,235]];
const ROWS = new Map(ZONE.map((r) => [r[0], r.slice(1)]));
export function inBase(x, z) {
  if (x < 900 || x > 5200 || z < -20 || z > 1500) return false;
  const r = ROWS.get(Math.round(z / 20)); if (!r) return false;
  const i = Math.round(x / 20);
  for (let k = 0; k < r.length; k += 2) if (i >= r[k] && i <= r[k + 1]) return true;
  return false;
}
// the nearest point off the island (for a taxi whose waypoint is on it): the gate it's nearest to, outside the barrier
export function outsideSpot(x, z) {
  let best = null;
  for (const g of GATES) { const d = Math.hypot(g.x - x, g.z - z); if (!best || d < best.d) best = { d, x: g.out[0], z: g.out[1] }; }
  return best;
}

let ctx = null, scene = null;
export function initArsenal(c) { ctx = c; scene = c.scene; }

// ---------- materials ----------
let M = null;
// (for main.js prewarmShaders: the base's materials, compiled behind the loading pictures, not at the gate)
export const warmMats = () => Object.values(mats()).filter((m) => m?.isMaterial);
function mats() {
  if (M) return M;
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...o });
  M = {
    concrete: std(0xb9b5aa), dark: std(0x3c3f42), olive: std(0x4b5320), tan: std(0xb9a77c), steel: std(0x8d949a, { metalness: 0.6, roughness: 0.45 }),
    roof: std(0x6e7378, { metalness: 0.5, roughness: 0.5 }), sand: std(0x9c8a5f, { roughness: 1 }), red: std(0xc0201c), white: std(0xeeeeea),
    yellow: std(0xe2b318), glass: std(0x2b3d4a, { metalness: 0.3, roughness: 0.15 }), wood: std(0x7a5a36), drum: std(0x35502e, { metalness: 0.3, roughness: 0.6 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff2c8, emissiveIntensity: 1.4 }),
    redLamp: new THREE.MeshStandardMaterial({ color: 0xff3020, emissive: 0xff2010, emissiveIntensity: 2 }),
    beam: new THREE.MeshBasicMaterial({ color: 0xfff4d0, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    fence: new THREE.MeshStandardMaterial({ map: fenceTex(), transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.5 }),
    net: new THREE.MeshStandardMaterial({ map: netTex(), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 1 }),
    pad: new THREE.MeshStandardMaterial({ map: padTex(), roughness: 0.9 }),
    flag: new THREE.MeshStandardMaterial({ map: flagTex(), side: THREE.DoubleSide, roughness: 0.9 }),
  };
  M.signs = {};
  return M;
}
function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function fenceTex() {
  const t = canvas(64, 64, (g) => {
    g.clearRect(0, 0, 64, 64); g.strokeStyle = 'rgba(190,196,200,1)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.moveTo(-32, 0); g.lineTo(32, 64); g.moveTo(32, 0); g.lineTo(96, 64); g.moveTo(96, 0); g.lineTo(32, 64); g.moveTo(32, 0); g.lineTo(-32, 64); g.stroke();
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function netTex() {
  const t = canvas(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    const cols = ['#4a5326', '#5c5a33', '#3a4220', '#6b6440'];
    for (let i = 0; i < 260; i++) { g.fillStyle = cols[i % 4]; g.beginPath(); g.ellipse(Math.random() * 128, Math.random() * 128, 4 + Math.random() * 7, 2 + Math.random() * 4, Math.random() * 3, 0, 7); g.fill(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function padTex() {
  return canvas(256, 256, (g) => {
    g.fillStyle = '#5d5f60'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#e8e3cf'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke();
    g.fillStyle = '#e8e3cf'; g.fillRect(84, 64, 22, 128); g.fillRect(150, 64, 22, 128); g.fillRect(84, 117, 88, 22);
  });
}
function flagTex() {
  return canvas(190, 100, (g) => {
    for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#f4f4f0' : '#b22234'; g.fillRect(0, (i * 100) / 13, 190, 100 / 13 + 0.5); }
    g.fillStyle = '#3c3b6e'; g.fillRect(0, 0, 76, 54);
    g.fillStyle = '#fff'; for (let r = 0; r < 9; r++) for (let c = 0; c < (r % 2 ? 5 : 6); c++) { g.beginPath(); g.arc(6 + c * 12.6 + (r % 2 ? 6.3 : 0), 4 + r * 5.6, 1.5, 0, 7); g.fill(); }
  });
}
// sign faces: text drawn once per kind
function signMat(kind) {
  const m = mats(); if (m.signs[kind]) return m.signs[kind];
  const t = kind === 'arsenal' ? canvas(1024, 192, (g, w, h) => {
    g.fillStyle = '#1d2a17'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9c27a'; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#f1e6c0'; g.textAlign = 'center'; g.font = 'bold 82px Arial, sans-serif'; g.fillText('ROCK ISLAND ARSENAL', w / 2, 102);
    g.font = 'bold 34px Arial, sans-serif'; g.fillStyle = '#d9c27a'; g.fillText('U.S. ARMY  ·  AUTHORIZED PERSONNEL ONLY', w / 2, 158);
  }) : kind === 'stop' ? canvas(512, 256, (g, w, h) => {
    g.fillStyle = '#b3141a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 10; g.strokeRect(12, 12, w - 24, h - 24);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'bold 76px Arial, sans-serif'; g.fillText('STOP', w / 2, 100);
    g.font = 'bold 34px Arial, sans-serif'; g.fillText('ALL VEHICLES', w / 2, 150); g.fillText('SUBJECT TO SEARCH', w / 2, 196);
  }) : kind === 'pool' ? canvas(512, 128, (g, w, h) => {
    g.fillStyle = '#1d2a17'; g.fillRect(0, 0, w, h); g.fillStyle = '#f1e6c0'; g.textAlign = 'center'; g.font = 'bold 54px Arial, sans-serif'; g.fillText('MOTOR POOL', w / 2, 66);
    g.font = 'bold 26px Arial, sans-serif'; g.fillStyle = '#d9c27a'; g.fillText('3RD BATTALION · RIA', w / 2, 106);
  }) : canvas(512, 384, (g, w, h) => {
    g.fillStyle = '#f2f0e8'; g.fillRect(0, 0, w, h); g.fillStyle = '#b3141a'; g.fillRect(0, 0, w, 110);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'bold 66px Arial, sans-serif'; g.fillText('WARNING', w / 2, 80);
    g.fillStyle = '#111'; g.font = 'bold 44px Arial, sans-serif'; g.fillText('RESTRICTED AREA', w / 2, 170);
    g.font = 'bold 30px Arial, sans-serif'; g.fillText('USE OF DEADLY FORCE', w / 2, 236); g.fillText('AUTHORIZED', w / 2, 276);
    g.font = '22px Arial, sans-serif'; g.fillText('NO TRESPASSING · 50 U.S.C. 797', w / 2, 340);
  });
  return (m.signs[kind] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
}

// ---------- a builder: geometry in a local frame (origin, heading) merged per material ----------
class Kit {
  constructor(ox, oz, h, oy) { this.ox = ox; this.oz = oz; this.h = h; this.c = Math.cos(h); this.s = Math.sin(h); this.oy = oy ?? W.groundHeight(ox, oz); this.parts = new Map(); this.boxes = []; this.extra = []; }
  wx(lx, lz) { return this.ox + lx * this.c + lz * this.s; }
  wz(lx, lz) { return this.oz - lx * this.s + lz * this.c; }
  // ground under a local point, relative to the frame's base
  gy(lx, lz) { return W.groundHeight(this.wx(lx, lz), this.wz(lx, lz)) - this.oy; }
  add(mat, geo, lx, ly, lz, rot = 0, rx = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(lx, ly, lz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, rot, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(m);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    let a = this.parts.get(mat); if (!a) this.parts.set(mat, (a = [])); a.push(g);
  }
  box(mat, lx, ly, lz, sx, sy, sz, rot = 0, solid = false) {
    this.add(mat, new THREE.BoxGeometry(sx, sy, sz), lx, ly + sy / 2, lz, rot);
    if (solid) this.solid(lx, lz, sx / 2, sz / 2, ly, sy, rot);
  }
  cyl(mat, lx, ly, lz, r0, r1, h, seg = 8, rx = 0, rot = 0, rz = 0) { this.add(mat, new THREE.CylinderGeometry(r0, r1, h, seg), lx, ly, lz, rot, rx, rz); }
  solid(lx, lz, hx, hz, y0, h, rot = 0) {
    const a = this.h + rot;
    this.boxes.push(makeBox(this.wx(lx, lz), this.wz(lx, lz), Math.cos(a), -Math.sin(a), hx, hz, this.oy + y0 - 1, h + 1));
  }
  // a plane facing local -z (rot turns it)
  quad(mat, lx, ly, lz, w, h, rot = 0, ux = 1, uy = 1) {
    const g = new THREE.PlaneGeometry(w, h); g.rotateY(Math.PI);
    if (ux !== 1 || uy !== 1) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ux, uv.getY(i) * uy); }
    this.add(mat, g, lx, ly, lz, rot);
  }
  build(name) {
    const g = new THREE.Group(); g.name = name;
    g.position.set(this.ox, this.oy, this.oz); g.rotation.y = this.h;
    for (const [mat, arr] of this.parts) {
      const geo = mergeGeometries(arr, false); for (const a of arr) a.dispose();
      const mesh = new THREE.Mesh(geo, mat);
      const see = mat.transparent || mat === M.lamp || mat === M.redLamp;
      mesh.castShadow = !see; mesh.receiveShadow = !mat.transparent;
      if (mesh.castShadow || mesh.receiveShadow) mesh.layers.set(STATIC_LAYER); // (buildings: their shadow is drawn into the cached static map, shadowcache.js; the moving parts in `extra` stay on layer 0)
      g.add(mesh);
    }
    for (const o of this.extra) g.add(o);
    g.updateMatrixWorld(true);
    return g;
  }
}

// ---------- props ----------
function jersey(k, lx, lz, rot = 0, solid = true) {
  const m = mats();
  k.box(m.concrete, lx, k.gy(lx, lz), lz, 0.6, 0.35, 3.6, rot);
  k.box(m.concrete, lx, k.gy(lx, lz) + 0.35, lz, 0.32, 0.5, 3.6, rot);
  if (solid) k.solid(lx, lz, rot ? 1.8 : 0.32, rot ? 0.32 : 1.8, k.gy(lx, lz), 0.85, 0);
}
function sandbags(k, cx, cz, r, from, to) { // a ring (part of one) of sandbags, three courses
  const m = mats(), n = Math.ceil(((to - from) * r) / 0.75);
  for (let c = 0; c < 3; c++) for (let i = 0; i <= n; i++) {
    const a = from + ((to - from) * (i + (c % 2) * 0.5)) / n; if (a > to) continue;
    const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
    k.box(m.sand, x, k.gy(cx, cz) + c * 0.32, z, 0.78, 0.3, 0.42, a + Math.PI / 2);
  }
  for (let i = 0; i < n; i += 2) { const a = from + ((to - from) * i) / n; k.solid(cx + Math.sin(a) * r, cz + Math.cos(a) * r, 0.8, 0.3, k.gy(cx, cz), 1, a + Math.PI / 2); }
}
function tower(k, lx, lz, rot, posts, spots) { // guard tower: legs, platform at 6 m, railing, roof, searchlight
  const m = mats(), y = k.gy(lx, lz), H = 6;
  const p = (ax, az) => [lx + ax * Math.cos(rot) + az * Math.sin(rot), lz - ax * Math.sin(rot) + az * Math.cos(rot)];
  for (const [ax, az] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) { const [x, z] = p(ax, az); k.cyl(m.steel, x, y + H / 2, z, 0.12, 0.14, H, 6); }
  for (const [ax, az, w, d] of [[0, -1.5, 3.1, 0.08], [0, 1.5, 3.1, 0.08], [-1.5, 0, 0.08, 3.1], [1.5, 0, 0.08, 3.1]]) { const [x, z] = p(ax, az); k.box(m.steel, x, y + 2.6, z, w, 0.08, d, rot); }
  k.box(m.wood, lx, y + H, lz, 3.6, 0.25, 3.6, rot);
  for (const [ax, az, w, d] of [[0, -1.75, 3.6, 0.1], [0, 1.75, 3.6, 0.1], [-1.75, 0, 0.1, 3.6], [1.75, 0, 0.1, 3.6]]) { const [x, z] = p(ax, az); k.box(m.olive, x, y + H + 0.25, z, w, 1.05, d, rot); }
  for (const [ax, az] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) { const [x, z] = p(ax, az); k.box(m.steel, x, y + H + 0.25, z, 0.1, 2.2, 0.1, rot); }
  k.box(m.roof, lx, y + H + 2.45, lz, 4.2, 0.18, 4.2, rot);
  for (let i = 0; i < 4; i++) { const [x, z] = p(0, 0); k.cyl(m.steel, x, y + i * 1.5 + 0.75, z, 0.04, 0.04, 1.5, 4, 0.0); }
  k.solid(lx, lz, 1.7, 1.7, 0, 0.3, rot); // (legs: a small block so you can't drive through the middle)
  for (const [ax, az] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) { const [x, z] = p(ax, az); k.solid(x, z, 0.2, 0.2, 0, H, 0); }
  // searchlight on the roof, its beam swept at night
  const [sx, sz] = p(0, -1.4);
  k.cyl(m.dark, sx, y + H + 2.75, sz, 0.28, 0.28, 0.5, 10, Math.PI / 2);
  spots.push({ k, x: sx, y: y + H + 2.75, z: sz, rot, ph: Math.random() * 6 });
  posts.push({ x: k.wx(lx, lz), z: k.wz(lx, lz), h: k.h + rot + Math.PI, floor: k.oy + y + H + 0.13, anchor: true });
}
function floodPole(k, lx, lz, H = 9) {
  const m = mats(), y = k.gy(lx, lz);
  k.cyl(m.steel, lx, y + H / 2, lz, 0.12, 0.18, H, 6);
  k.box(m.dark, lx, y + H, lz, 1.6, 0.5, 0.5);
  k.box(m.lamp, lx, y + H - 0.02, lz - 0.26, 1.4, 0.4, 0.04);
  k.solid(lx, lz, 0.2, 0.2, y, H);
}
function warnSign(k, lx, lz, rot, kind = 'warn') {
  const m = mats(), y = k.gy(lx, lz);
  const W_ = kind === 'stop' ? 1.8 : 1.4, H_ = kind === 'stop' ? 0.9 : 1.05;
  for (const s of [-1, 1]) k.cyl(m.steel, lx + Math.cos(rot) * s * (W_ / 2 - 0.1), y + 1, lz - Math.sin(rot) * s * (W_ / 2 - 0.1), 0.04, 0.04, 2, 5);
  k.box(m.white, lx, y + 1.4, lz, W_ + 0.06, H_ + 0.06, 0.05, rot);
  k.quad(signMat(kind), lx - Math.sin(rot) * 0.03, y + 1.4 + H_ / 2, lz - Math.cos(rot) * 0.03, W_, H_, rot);
}
// a run of chain-link fence from a to b (local), posts every 3 m, a razor-wire coil on top, solid. Stops at water
// and short of any road but the ones in skip.
function fence(k, ax, az, bx, bz, skip = null) {
  const m = mats(), L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 3)), rot = Math.atan2(bx - ax, bz - az) - Math.PI / 2;
  let run = [];
  const flush = () => {
    if (run.length > 1) {
      const [x0, z0] = run[0], [x1, z1] = run[run.length - 1], l = Math.hypot(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y = k.gy(cx, cz);
      k.quad(m.fence, cx, y + 1.25, cz, l, 2.5, rot, l / 1.2, 2.5 / 1.2);
      for (let i = 0; i < Math.ceil(l / 0.55); i++) { const t = (i + 0.5) / Math.ceil(l / 0.55); k.add(m.steel, coil(), x0 + (x1 - x0) * t, y + 2.75, z0 + (z1 - z0) * t, rot + Math.PI / 2); }
      k.solid(cx, cz, l / 2, 0.15, y, 3, rot);
    }
    run = [];
  };
  for (let i = 0; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n, wx = k.wx(x, z), wz = k.wz(x, z);
    const q = W.nearestEdge(wx, wz, 12, (e) => !e.bridge && e.cls !== 'path' && e.cls !== 'footway' && !(skip && skip(e)));
    const blocked = !W.isLand(wx, wz) || (q && q.d < (q.e.width || 8) / 2 + 2);
    if (blocked) { flush(); continue; }
    run.push([x, z]);
    k.cyl(m.steel, x, k.gy(x, z) + 1.4, z, 0.05, 0.05, 2.8, 5);
  }
  flush();
}
let coilG = null;
function coil() { return coilG || (coilG = new THREE.TorusGeometry(0.28, 0.018, 3, 10)); }
function crates(k, lx, lz, rot, n) {
  const m = mats();
  for (let i = 0; i < n; i++) {
    const ox = (i % 3) * 1.25 - 1.25, oz = Math.floor(i / 3) % 2 * 1.25, oy = Math.floor(i / 6) * 1.1;
    const x = lx + ox * Math.cos(rot) + oz * Math.sin(rot), z = lz - ox * Math.sin(rot) + oz * Math.cos(rot);
    k.box(i % 4 === 3 ? m.wood : m.olive, x, k.gy(lx, lz) + oy, z, 1.15, 1.05, 1.15, rot + (Math.random() - 0.5) * 0.1);
  }
  k.solid(lx + 0.6 * Math.sin(rot), lz + 0.6 * Math.cos(rot), 1.9, 1.3, k.gy(lx, lz), 1.1 * Math.ceil(n / 6), rot);
}
function drums(k, lx, lz, n) {
  const m = mats();
  for (let i = 0; i < n; i++) { const a = i * 2.4, r = i ? 0.65 + (i > 6 ? 0.6 : 0) : 0; k.cyl(m.drum, lx + Math.sin(a) * r, k.gy(lx, lz) + 0.45, lz + Math.cos(a) * r, 0.3, 0.3, 0.9, 10); }
  k.solid(lx, lz, 1, 1, k.gy(lx, lz), 0.9);
}
function camoNet(k, lx, lz, w, d, rot) { // a net on poles over a parked vehicle
  const m = mats(), y = k.gy(lx, lz);
  for (const [ax, az] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) k.cyl(m.wood, lx + ax * Math.cos(rot) + az * Math.sin(rot), y + 1.6, lz - ax * Math.sin(rot) + az * Math.cos(rot), 0.06, 0.06, 3.2, 5);
  const g = new THREE.PlaneGeometry(w + 2, d + 2, 6, 6); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, -0.5 * (1 - Math.abs(x) / (w / 2 + 1)) * (1 - Math.abs(z) / (d / 2 + 1)) + (Math.random() - 0.5) * 0.15); }
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 4, uv.getY(i) * d / 4);
  k.add(m.net, g, lx, y + 3.3, lz, rot);
}
function shelter(k, lx, lz, w, d, rot) { // open steel vehicle shelter
  const m = mats(), y = k.gy(lx, lz), H = 4.6;
  for (let i = 0; i <= Math.round(w / 6); i++) for (const s of [-1, 1]) {
    const ax = -w / 2 + (w * i) / Math.round(w / 6), az = (s * d) / 2;
    const x = lx + ax * Math.cos(rot) + az * Math.sin(rot), z = lz - ax * Math.sin(rot) + az * Math.cos(rot);
    k.box(m.steel, x, y, z, 0.25, H, 0.25, rot); k.solid(x, z, 0.15, 0.15, y, H, rot);
  }
  k.box(m.roof, lx, y + H, lz, w + 1, 0.2, d + 1.4, rot);
  k.box(m.olive, lx - Math.sin(rot) * (d / 2 + 0.7), y + H - 0.5, lz - Math.cos(rot) * (d / 2 + 0.7), w + 1, 0.7, 0.06, rot);
}

// ---------- the areas ----------
// Gates: where each bridge lands, its road heading into the island (worked out from the road there when it's built)
const GATES = [
  { id: 'gDav', x: 1000, z: 738, out: [999, 700] },
  { id: 'gRI', x: 1060, z: 1175, out: [1040, 1215] },
  { id: 'gMol', x: 4822, z: 1307, out: [4850, 1345] },
];
const POOL = { x0: 3062, x1: 3215, z0: 638, z1: 722, gate: [3093, 3111] };
const LINE = { x0: 3066, x1: 3270, z0: 540, z1: 606 };
const AREAS = [
  ...GATES.map((g) => ({ id: g.id, x: g.x, z: g.z, build: () => buildGate(g) })),
  { id: 'pool', x: 3138, z: 680, build: buildPool },
  { id: 'line', x: 3168, z: 573, build: buildLine },
];
const BUILD_R = 650, DROP_R = 900, MEN_R = 280, MEN_DROP = 380;

function buildGate(g) {
  const q = W.nearestEdge(g.x, g.z, 40, (e) => !e.bridge);
  if (!q) return null;
  // heading into the island: whichever way along the road points further from the bridge end
  let h = q.h; if (Math.hypot(q.x + Math.sin(h) * 10 - g.out[0], q.z + Math.cos(h) * 10 - g.out[1]) < Math.hypot(q.x - g.out[0], q.z - g.out[1])) h += Math.PI;
  const k = new Kit(q.x, q.z, h), m = mats(), hw = (q.e.width || 9.5) / 2 + 0.6, posts = [], spots = [];
  const roadE = q.e;
  // canopy over the road
  for (const sx of [-1, 1]) for (const sz of [-4, 4]) { k.box(m.concrete, sx * (hw + 0.7), k.gy(sx * (hw + 0.7), sz), sz, 0.7, 5.4, 0.7); k.solid(sx * (hw + 0.7), sz, 0.35, 0.35, k.gy(sx * (hw + 0.7), sz), 5.4); }
  k.box(m.olive, 0, 5.4, 0, hw * 2 + 3, 0.7, 9.6);
  k.box(m.dark, 0, 5.3, 0, hw * 2 + 2.6, 0.1, 9.2);
  k.quad(signMat('arsenal'), 0, 5.75, -4.84, Math.min(hw * 2 + 2.4, 12.5), 1.05 * Math.min(hw * 2 + 2.4, 12.5) / 5.33 / 1.0);
  for (let i = -2; i <= 2; i++) k.box(m.lamp, i * hw * 0.38, 5.24, 0, 1.2, 0.06, 0.5);
  // booth between, on the right shoulder: glass band, roof overhang, a red lamp
  const bx = hw + 2.6, by = k.gy(bx, 0);
  k.box(m.white, bx, by, 0, 2.6, 1.1, 3.2, 0, true);
  k.box(m.glass, bx, by + 1.1, 0, 2.62, 1.2, 3.22);
  k.box(m.white, bx, by + 2.3, 0, 2.6, 0.4, 3.2);
  k.box(m.roof, bx, by + 2.7, 0, 3.4, 0.18, 4);
  k.box(m.redLamp, bx, by + 2.88, -1.2, 0.25, 0.25, 0.25);
  k.solid(bx, 0, 1.3, 1.6, by, 3);
  posts.push({ x: k.wx(bx - 1.9, -1.4), z: k.wz(bx - 1.9, -1.4), h: h + Math.PI });
  // barrier arms, one each way, pivoting on posts at the road edges
  const arms = [];
  for (const s of [-1, 1]) {
    const px = s * (hw - 0.1), pz = s * -2.2, py = k.gy(px, pz);
    k.box(m.yellow, px, py, pz, 0.5, 1.1, 0.5, 0, true);
    const pivot = new THREE.Group(); pivot.position.set(px, py + 1, pz);
    const len = hw * 2 - 1.2, seg = 6;
    for (let i = 0; i < seg; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(len / seg, 0.16, 0.12), i % 2 ? m.white : m.red); b.position.x = -s * (len / seg) * (i + 0.5); pivot.add(b); }
    k.extra.push(pivot); arms.push({ pivot, s, up: 0 });
  }
  // jersey barriers lining both shoulders, a STOP sign and warning signs facing anyone coming in
  for (const s of [-1, 1]) for (const z of [-26, -22, -18, -14, 10, 14, 18]) if (s < 0 || z > 4 || z < -12) jersey(k, s * (hw + 0.5), z);
  warnSign(k, -(hw + 1.6), -10, Math.PI, 'stop');
  warnSign(k, hw + 1.6, -30, Math.PI);
  warnSign(k, -(hw + 1.6), -34, Math.PI);
  // a sandbag bunker on the left, a guard tower on the right, floodlights at the corners
  sandbags(k, -(hw + 4.2), 6, 1.9, -Math.PI * 0.85, Math.PI * 0.85);
  posts.push({ x: k.wx(-(hw + 4.2), 6), z: k.wz(-(hw + 4.2), 6), h: h + Math.PI });
  tower(k, hw + 8, 12, 0, posts, spots);
  floodPole(k, -(hw + 2), -6); floodPole(k, hw + 5.5, -7);
  // fence wings either side
  const isRoad = (e) => e === roadE;
  fence(k, -(hw + 1.5), 2.5, -(hw + 45), 2.5, isRoad);
  fence(k, hw + 4.5, 2.5, hw + 45, 2.5, isRoad);
  // patrol: up and down in front of the gate
  const patrol = [[-(hw + 2.2), -16], [-(hw + 2.2), -3], [hw + 2.2, -3], [hw + 2.2, -16]].map(([x, z]) => [k.wx(x, z), k.wz(x, z)]);
  return { k, posts, spots, arms, patrols: [patrol], hw };
}

function buildPool() {
  const P = POOL, k = new Kit((P.x0 + P.x1) / 2, (P.z0 + P.z1) / 2, 0), m = mats(), posts = [], spots = [];
  const L = (x, z) => [x - k.ox, z - k.oz];
  // fence round it, a gap at the gate on the Rodman side
  const [x0, z0] = L(P.x0, P.z0), [x1, z1] = L(P.x1, P.z1), [g0] = L(P.gate[0], 0), [g1] = L(P.gate[1], 0);
  fence(k, x0, z0, g0, z0); fence(k, g1, z0, x1, z0); fence(k, x1, z0, x1, z1); fence(k, x1, z1, x0, z1); fence(k, x0, z1, x0, z0);
  // the gate: booth, sandbags, a sign over it on two poles
  const gx = (g0 + g1) / 2;
  for (const s of [-1, 1]) { k.box(m.concrete, gx + s * 9.6, k.gy(gx + s * 9.6, z0), z0, 0.5, 5, 0.5, 0, true); }
  k.box(m.olive, gx, 5, z0, 19.6, 0.9, 0.3);
  k.quad(signMat('pool'), gx, 5.45, z0 - 0.17, 6, 1.5);
  k.box(m.white, g1 + 2.5, k.gy(g1 + 2.5, z0 + 3), z0 + 3, 2.2, 2.6, 2.6, 0, true); k.box(m.roof, g1 + 2.5, k.gy(g1 + 2.5, z0 + 3) + 2.6, z0 + 3, 2.8, 0.15, 3.2);
  sandbags(k, g0 - 3, z0 + 3.5, 1.8, Math.PI * 0.2, Math.PI * 1.8);
  posts.push({ x: P.gate[0] - 1.5, z: P.z0 - 1.5, h: Math.PI }, { x: P.gate[1] + 1.5, z: P.z0 - 1.5, h: Math.PI }, { x: P.gate[0] - 3, z: P.z0 + 3.5, h: Math.PI });
  // corner towers, floodlights
  tower(k, x0 + 4, z0 + 4, Math.PI * 0.25, posts, spots); tower(k, x1 - 4, z1 - 4, Math.PI * 1.25, posts, spots); tower(k, x1 - 4, z0 + 4, -Math.PI * 0.25, posts, spots);
  floodPole(k, x0 + 2, z1 - 2); floodPole(k, (x0 + x1) / 2, z1 - 2); floodPole(k, x1 - 2, (z0 + z1) / 2);
  // vehicle shelters along the south side, an HQ hut, the flag
  shelter(k, x0 + 40, z1 - 10, 30, 12, 0); shelter(k, x0 + 76, z1 - 10, 30, 12, 0);
  const hx = x1 - 14, hz = z0 + 26, hy = k.gy(hx, hz);
  k.box(m.tan, hx, hy, hz, 14, 3.4, 9, 0, true); k.box(m.roof, hx, hy + 3.4, hz, 15, 0.3, 10);
  for (let i = -2; i <= 2; i++) k.box(m.glass, hx + i * 2.6, hy + 1.3, hz - 4.52, 1.3, 1, 0.05);
  k.box(m.dark, hx - 5.6, hy, hz - 4.52, 1.1, 2.2, 0.06);
  k.quad(signMat('pool'), hx, hy + 3.1, hz - 4.56, 5, 1.2);
  const fx_ = hx - 10, fz = hz - 8, fy = k.gy(fx_, fz);
  k.cyl(m.white, fx_, fy + 6, fz, 0.06, 0.1, 12, 8); k.solid(fx_, fz, 0.15, 0.15, fy, 12);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.5, 8, 2), m.flag); flag.position.set(fx_ + 1.45, fy + 11.1, fz); flag.castShadow = true; k.extra.push(flag);
  // stores and camo nets
  crates(k, x0 + 10, z0 + 30, 0, 9); crates(k, x0 + 12, z0 + 44, 0.3, 12); drums(k, x1 - 8, z1 - 22, 9); drums(k, x0 + 104, z1 - 6, 7);
  camoNet(k, x0 + 116, z1 - 16, 7, 9, 0); camoNet(k, x0 + 126, z1 - 16, 7, 9, 0);
  for (let i = 0; i < 5; i++) jersey(k, gx - 8 + i * 4, z0 + 9, Math.PI / 2, true);
  const patrols = [
    [[P.x0 + 4, P.z0 + 8], [P.x0 + 4, P.z1 - 4], [P.x1 - 4, P.z1 - 4], [P.x1 - 4, P.z0 + 8]],
    [[P.x0 + 30, P.z0 + 18], [P.x0 + 120, P.z0 + 18], [P.x0 + 120, P.z0 + 50], [P.x0 + 30, P.z0 + 50]],
  ];
  posts.push({ x: P.x0 + 116, z: P.z1 - 22, h: 0 }, { x: k.ox + hx - 3, z: k.oz + hz - 6, h: Math.PI });
  return { k, posts, spots, arms: [], patrols, flag };
}

function buildLine() {
  const A = LINE, k = new Kit((A.x0 + A.x1) / 2, (A.z0 + A.z1) / 2, 0), m = mats(), posts = [], spots = [];
  const L = (x, z) => [x - k.ox, z - k.oz];
  const [x0, z0] = L(A.x0, A.z0), [x1, z1] = L(A.x1, A.z1);
  fence(k, x0, z0, x1, z0); fence(k, x0, z0, x0, z1); fence(k, x1, z0, x1, z1);
  // Quonset hangar, open to the south (towards Rodman Ave)
  const [qx, qz] = L(3096, 561), qy = k.gy(qx, qz), R = 11, D = 26;
  const arch = new THREE.CylinderGeometry(R, R, D, 20, 1, true, -Math.PI / 2, Math.PI);
  k.add(m.roof, arch, qx, qy, qz, 0, Math.PI / 2, 0);
  const back = new THREE.CircleGeometry(R, 20, 0, Math.PI); k.add(m.olive, back, qx, qy, qz - D / 2, Math.PI);
  for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + (Math.PI * (i + 0.5)) / 8, w = R * Math.cos(a); k.solid(qx + Math.sin(a) * R * 0.98, qz, 0.4, D / 2, 0, Math.max(1.5, w), 0); }
  k.solid(qx, qz - D / 2, R, 0.3, 0, R);
  for (let i = -1; i <= 1; i++) k.box(m.lamp, qx + i * 4, qy + R - 1.6, qz, 1.2, 0.08, 0.4);
  k.box(m.concrete, qx, qy, qz, R * 2, 0.06, D);
  crates(k, qx - 7, qz - 9, 0, 6); drums(k, qx + 7, qz - 9, 5);
  posts.push({ x: k.ox + qx - 9, z: k.oz + qz + D / 2 + 1.5, h: 0 }, { x: k.ox + qx + 9, z: k.oz + qz + D / 2 + 1.5, h: 0 });
  // helipads
  for (const [hx, hz] of [[3140, 572], [3250, 575]]) {
    const [lx, lz] = L(hx, hz), g = new THREE.CircleGeometry(8, 28); g.rotateX(-Math.PI / 2);
    k.add(m.pad, g, lx, k.gy(lx, lz) + 0.05, lz);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.box(m.yellow, lx + Math.sin(a) * 8.3, k.gy(lx, lz), lz + Math.cos(a) * 8.3, 0.3, 0.2, 0.3); }
  }
  // control tower with a glass cab, a radar dish, a windsock, floodlights
  const [tx, tz] = L(3256, 552), ty = k.gy(tx, tz);
  k.box(m.tan, tx, ty, tz, 5, 9, 5, 0, true); k.box(m.glass, tx, ty + 9, tz, 6, 2.4, 6); k.box(m.roof, tx, ty + 11.4, tz, 6.8, 0.3, 6.8);
  k.box(m.redLamp, tx, ty + 11.7, tz, 0.3, 0.3, 0.3);
  const [rx, rz] = L(3232, 551), ry = k.gy(rx, rz);
  k.cyl(m.steel, rx, ry + 4, rz, 0.2, 0.35, 8, 8); k.solid(rx, rz, 0.4, 0.4, ry, 8);
  const radar = new THREE.Group(); radar.position.set(rx, ry + 8.2, rz);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(2.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3.2), m.white); dish.rotation.x = -Math.PI / 2 + 0.35; dish.position.z = 0.4; dish.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 1.4), m.steel); radar.add(dish, arm); k.extra.push(radar);
  const [wx, wz] = L(3266, 602), wy = k.gy(wx, wz);
  k.cyl(m.steel, wx, wy + 3.5, wz, 0.06, 0.08, 7, 6);
  const sock = new THREE.Group(); sock.position.set(wx, wy + 6.8, wz);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.4, 2.2, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0xff7a1a, side: THREE.DoubleSide })); cone.rotation.x = Math.PI / 2; cone.position.z = 1.1; sock.add(cone); k.extra.push(sock);
  floodPole(k, x0 + 3, z1 - 4, 11); floodPole(k, (x0 + x1) / 2, z0 + 3, 11); floodPole(k, x1 - 3, z1 - 10, 11);
  tower(k, x0 + 4, z0 + 4, Math.PI * 0.25, posts, spots); tower(k, x1 - 4, z0 + 12, -Math.PI * 0.25, posts, spots);
  const patrols = [[[A.x0 + 40, A.z0 + 8], [A.x1 - 30, A.z0 + 8], [A.x1 - 30, A.z1 - 8], [A.x0 + 40, A.z1 - 8]]];
  posts.push({ x: 3150, z: 582, h: Math.PI }, { x: 3240, z: 585, h: Math.PI }, { x: 3198, z: 600, h: Math.PI });
  return { k, posts, spots, arms: [], patrols, radar, sock };
}

// ---------- soldiers ----------
const LOOK = () => [2, 0, Math.floor(Math.random() * 12), Math.floor(Math.random() * 6), 3, Math.floor(Math.random() * 4), 27, 10, 11, 3, 10, 2, 13, 6, 10, Math.random() < 0.3 ? 1 : 0, 0, 0, 0, 0];
const CARRY = { weapon: 'gun', wmodel: 'carbine', rifle: true, carry: true };
function addSoldier(a, x, z, h, o = {}) {
  const w = addScripted('soldier', x, z, h, LOOK());
  w.soldier = true; w.rifle = true; w.gang = 'army'; w.temper = 'gunman'; w.hp = 90; w.arsenal = true;
  w.post = { x, z, h }; w.anchor = !!o.anchor; if (o.floor !== undefined) w.floorY = o.floor;
  w.route = o.route || null; w.ri = 0; w.script.pose = CARRY; w.script.speed = 0;
  a.men.push(w);
  return w;
}
function spawnMen(a) {
  const B = a.b; a.men = [];
  for (const p of B.posts) addSoldier(a, p.x, p.z, p.h, { anchor: p.anchor, floor: p.floor });
  for (const r of B.patrols) addSoldier(a, r[0][0], r[0][1], 0, { route: r });
}
function dropMen(a) { for (const w of a.men || []) dropScripted(w); a.men = null; }

// ---------- per frame ----------
let held = false, warnedAt = -1e9, flashT = 0;
const built = new Map();
const tmpV = new THREE.Vector3();
export function updateArsenal(dt, nowMs) {
  if (!ctx || !W.D?.index) return;
  const me = ctx.me(), P = me.veh || me, mx = P.x, mz = P.z;
  // build / drop the areas
  for (const A of AREAS) {
    const d = Math.hypot(A.x - mx, A.z - mz);
    let a = built.get(A.id);
    if (!a && d < BUILD_R && W.tiles.has(`${Math.floor(A.x / 200)}_${Math.floor(A.z / 200)}`) && W.roadsReady(A.x, A.z, 60)) {
      const b = A.build(); if (!b) continue;
      const g = b.k.build('arsenal-' + A.id); scene.add(g);
      g.userData.box = new THREE.Box3().setFromObject(g); staticChangedIn(g.userData.box);
      addBoxes('ars-' + A.id, b.k.boxes);
      a = { A, b, g, men: null, beams: [] };
      for (const s of b.spots) { // searchlight beams: a long faint cone, swept slowly at night
        const pv = new THREE.Group(); pv.position.set(s.x, s.y, s.z);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(4.5, 38, 16, 1, true), mats().beam); cone.rotation.x = -Math.PI / 2 - 0.45; cone.position.set(0, -8, -17); cone.renderOrder = 5;
        pv.add(cone); g.add(pv); a.beams.push({ pv, s });
      }
      built.set(A.id, a);
    } else if (a && d > DROP_R) {
      dropMen(a); scene.remove(a.g); removeBoxes('ars-' + A.id); staticChangedIn(a.g.userData.box);
      a.g.traverse((o) => { if (o.geometry && o.geometry !== coilG) o.geometry.dispose(); });
      built.delete(A.id); continue;
    }
    if (!a) continue;
    if (!a.men && d < MEN_R) spawnMen(a); else if (a.men && d > MEN_DROP) dropMen(a);
  }
  // the restricted area: 5 stars while you're on the island (not in a story mission or cut-scene, not dead)
  const air = me.veh && (me.veh.T.plane || me.veh.T.heli) ? (me.veh.y || 0) - W.groundHeight(mx, mz) : 0;
  const inside = !me.dead && inBase(mx, mz) && air < 120 && !ctx.storyBusy() && !ctx.inRoom();
  if (inside && !held) {
    held = true; ctx.holdStars(5);
    if (nowMs - warnedAt > 60000) { warnedAt = nowMs; ctx.announce('RESTRICTED AREA', 'Rock Island Arsenal · Use of deadly force authorized'); ctx.alarm?.(); }
  } else if (!inside && held) { held = false; if (ctx.holdLevel() === 5) ctx.holdStars(0); }
  else if (inside && ctx.holdLevel() < 5) ctx.holdStars(5); // (after a death, a bust: back on)
  // soldiers, gates, moving bits
  const night = ctx.night(), t = nowMs / 1000;
  for (const a of built.values()) {
    for (const s of a.beams) { s.pv.visible = night > 0.3; if (s.pv.visible) s.pv.rotation.y = s.s.rot + Math.sin(t * 0.35 + s.s.ph) * 1.1; }
    if (a.b.radar) a.b.radar.rotation.y += dt * 1.2;
    if (a.b.sock) a.b.sock.rotation.y = 0.8 + Math.sin(t * 0.3) * 0.4;
    if (a.b.flag) { const p = a.b.flag.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 1.4; p.setZ(i, Math.sin(x * 2.2 - t * 5) * 0.12 * x); } p.needsUpdate = true; }
    // barrier arms: up while a vehicle is close
    for (const arm of a.b.arms) {
      arm.pivot.getWorldPosition(tmpV);
      let near = false; for (const v of ctx.vehicles()) if (!v.exploded && Math.abs(v.x - tmpV.x) < 14 && Math.abs(v.z - tmpV.z) < 14 && Math.hypot(v.x - tmpV.x, v.z - tmpV.z) < 13) { near = true; break; }
      arm.up += ((near ? 1 : 0) - arm.up) * Math.min(1, dt * 2.5);
      arm.pivot.rotation.z = arm.s * arm.up * 1.35;
    }
    if (a.men) for (const w of a.men) soldier(w, dt, me, P, inside);
  }
  flashT -= dt;
}
function soldier(w, dt, me, P, inside) {
  if (w.dead) return;
  const dx = P.x - w.x, dz = P.z - w.z, d = Math.hypot(dx, dz);
  if (w.mode === 'hostile') return; // (npc.js: back to 'script' when you're gone or the fight times out)
  if (w.mode !== 'script') { w.mode = 'script'; w.script = { speed: 0, pose: CARRY }; } // (shot and got up: stand the post again)
  // anyone on the island they can see (or who shot at them) gets fired on
  const hit = w.hp < 90;
  if ((inside || hit) && !me.dead && d < (hit ? 120 : 95) && (hit || W.lineOfSight(w.x, (w.y || 0) + 1.6, w.z, P.x, (P.y || 0) + 1.2, P.z))) {
    soldierFight(w, null); w.alerted = true; return;
  }
  // back to the post / along the patrol
  const tgt = w.route ? w.route[w.ri] : [w.post.x, w.post.z];
  const tx = tgt[0] - w.x, tz = tgt[1] - w.z, td = Math.hypot(tx, tz);
  if (td > 0.6 && !w.anchor) {
    const sp = w.alerted ? 3.2 : 1.5, st = Math.min(td, sp * dt);
    const p = W.pushOutCircle(w.x + (tx / td) * st, w.z + (tz / td) * st, 0.35); w.x = p.x; w.z = p.z;
    w.h += angle(w.h, Math.atan2(tx, tz)) * Math.min(1, dt * 6);
    w.script.speed = sp + 0.5;
  } else {
    w.script.speed = 0;
    if (w.route) { w.ri = (w.ri + 1) % w.route.length; return; }
    w.alerted = false;
    w.h += angle(w.h, w.post.h) * Math.min(1, dt * 3);
  }
}
const angle = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const arsenalHeld = () => held;
