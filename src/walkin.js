// Walk-in shops inside a region model's own building (Geneseo is a 1:1 town, regions/index.js REAL_ONLY: no made-up
// storefront lots there, so its real shops are rooms fitted inside the modelled building at its real spot).
// A region store entry with a `room` ({x, z, rot, w, d, y, h, door}: the room's centre, heading, width along the front
// wall, depth, floor height, ceiling height, and the door's offset along the front wall; local -z is the front wall,
// which lies IN m inside the building's facade) and a `model` (the region model holding the building):
//  - landmarks.js cuts a doorway through the model's facade there when it streams in (cutShopDoors) and adds the room
//    as one of its halls (shopHalls), so the model's own walls make no collision at floor level round the room;
//  - interiors.js builds the room with buildShop when the hall is added: inner walls with the door gap (solid), floor,
//    ceiling, the fittings for the kind of shop, the clerk behind the counter and a shopper or two. The counter, the
//    hold-up (aim at the clerk), the silent alarm, the cops and hiding inside work as in every other walk-in store.
import * as THREE from 'three';
import { makeBox } from './city/collide.js';
import { makeCharacter, randomLook, placeCharacter, mat } from './character.js';
import { textTexture } from './util.js';
import { mergeStatic } from './city/kit.js';

export const IN = 0.3; // the room's walls stand this far inside the facade
const DOOR_W = 1.9, DOOR_H = 2.45;
// where the room's door is: the facade point at its middle (x, z), outward normal (nx, nz), along the wall (tx, tz)
export function doorOf(r) {
  const c = Math.cos(r.rot), s = Math.sin(r.rot), lz = -r.d / 2 - IN;
  return { x: r.x + r.door * c + lz * s, z: r.z - r.door * s + lz * c, nx: -s, nz: -c, tx: c, tz: -s };
}
// The model's halls for its shops (landmarks.js): absolute floor height (abs), lit like a shop
export const shopHalls = (shops) => shops.map((s) => ({ name: s.name, kind: s.kind, shop: s, x: s.room.x, z: s.room.z, w: s.room.w, d: s.room.d, rot: s.room.rot,
  abs: s.room.y, ly: s.room.h - 0.25, light: [0xfff4e0, s.room.w * s.room.d > 220 ? 16 : 12] }));

// ---------- the doorway through the model's facade ----------
// Every triangle of the near level lying in the facade's slab is clipped around the door opening (the parts outside it
// are kept, with their colours and texture coordinates), so the building shows an open doorway into the room. The
// geometry is shared by every copy of the model, so it's cut once (userData.cut).
function clipPoly(P, f, lim, dir) { // keep the part of polygon P (vertices {a: [...values], k: [u, v]}) where (k[f] - lim) * dir >= 0
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const A = P[i], B = P[(i + 1) % P.length], da = (A.k[f] - lim) * dir, db = (B.k[f] - lim) * dir;
    if (da >= 0) out.push(A);
    if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push({ a: A.a.map((v, j) => v + (B.a[j] - v) * t), k: A.k.map((v, j) => v + (B.k[j] - v) * t) }); }
  }
  return out;
}
export function cutShopDoors(shops, root) {
  if (!shops?.length) return;
  root.updateMatrixWorld(true);
  const ds = shops.map((s) => ({ ...doorOf(s.room), y0: s.room.y - 0.02, y1: s.room.y + DOOR_H, hw: DOOR_W / 2 }));
  const key = ds.map((d) => `${d.x.toFixed(2)},${d.z.toFixed(2)}`).join(';');
  const v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes.position) return;
    for (let p = o; p && p !== root; p = p.parent) if (/_lod1$/.test(p.name)) return; // (the far level: no door to see from there)
    const g = o.geometry;
    if (g.userData.cut === key || g.groups.length > 1) return;
    for (const n of Object.keys(g.attributes)) if (g.attributes[n].isInterleavedBufferAttribute) g.setAttribute(n, g.attributes[n].clone()); // (de-interleaved)
    const names = Object.keys(g.attributes), at = names.map((n) => g.attributes[n]), pos = g.attributes.position, idx = g.index;
    const n = idx ? idx.count : pos.count, keep = [], add = [];
    const read = (i) => { const a = []; for (const A of at) for (let c = 0; c < A.itemSize; c++) a.push(A.getComponent(i, c)); return a; };
    let hit = false;
    for (let t = 0; t < n; t += 3) {
      const ii = [0, 1, 2].map((k) => (idx ? idx.getX(t + k) : t + k));
      let P = null;
      for (const d of ds) {
        const k = ii.map((i) => { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); const dx = v.x - d.x, dz = v.z - d.z; return [dx * d.tx + dz * d.tz, v.y, dx * d.nx + dz * d.nz]; });
        if (k.some((q) => q[2] > 0.5 || q[2] < -IN - 0.35)) continue; // (not in the facade's slab)
        if (k.every((q) => q[0] <= -d.hw) || k.every((q) => q[0] >= d.hw) || k.every((q) => q[1] <= d.y0) || k.every((q) => q[1] >= d.y1)) continue;
        P = { d, k };
        break;
      }
      if (!P) { keep.push(...ii); continue; }
      hit = true;
      const { d } = P, poly = ii.map((i, j) => ({ a: read(i), k: [P.k[j][0], P.k[j][1]] }));
      const mid = clipPoly(clipPoly(poly, 0, -d.hw, 1), 0, d.hw, -1);
      for (const piece of [clipPoly(poly, 0, -d.hw, -1), clipPoly(poly, 0, d.hw, 1), clipPoly(mid, 1, d.y0, -1), clipPoly(mid, 1, d.y1, 1)]) {
        for (let q = 1; q + 1 < piece.length; q++) add.push(piece[0].a, piece[q].a, piece[q + 1].a);
      }
    }
    g.userData.cut = key;
    if (!hit) return;
    const base = pos.count, total = base + add.length;
    at.forEach((A, j) => {
      const B = new THREE.BufferAttribute(new A.array.constructor(total * A.itemSize), A.itemSize, A.normalized);
      B.array.set(A.array.subarray(0, base * A.itemSize));
      let off = 0; for (let q = 0; q < j; q++) off += at[q].itemSize;
      add.forEach((vals, i) => { for (let c = 0; c < A.itemSize; c++) B.setComponent(base + i, c, vals[off + c]); });
      g.setAttribute(names[j], B);
    });
    const ix = new Uint32Array(keep.length + add.length);
    ix.set(keep); for (let i = 0; i < add.length; i++) ix[keep.length + i] = base + i;
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
  });
}

// ---------- the room ----------
const basics = new Map(), basic = (c) => basics.get(c) || basics.set(c, new THREE.MeshBasicMaterial({ color: c })).get(c);
const keep = (x) => { x.userData.keep = true; return x; };
let SH = null; // shared shapes and materials (never disposed: userData.keep)
export const warmMats = () => Object.values(shared()).filter((m) => m?.isMaterial); // (main.js prewarmShaders)
export const warmInst = () => [shared().goods, shared().glow]; // (drawn instanced, with a colour each)
function shared() {
  if (SH) return SH;
  const std = (o) => keep(new THREE.MeshStandardMaterial(o));
  SH = {
    unit: keep(new THREE.BoxGeometry(1, 1, 1)), bottle: keep(new THREE.CylinderGeometry(0.045, 0.05, 0.28, 6)),
    goods: std({ color: 0xffffff, roughness: 0.7 }), glow: keep(new THREE.MeshBasicMaterial({ color: 0xffffff })),
    cooler: std({ color: 0x9fd8f0, transparent: true, opacity: 0.35, emissive: 0x4fc3f7, emissiveIntensity: 0.5, depthWrite: false }),
    glass: std({ color: 0xbfe3ef, transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.5, depthWrite: false }),
    window: keep(new THREE.MeshBasicMaterial({ color: 0xcfe2ea })), mirror: std({ color: 0xcfe8ff, roughness: 0.02, metalness: 0.9 }),
  };
  return SH;
}
const GOODS = [0xe53935, 0xffb300, 0x43a047, 0x1e88e5, 0x8e24aa, 0xff7043, 0xfdd835, 0x00897b, 0xf06292, 0x6d4c41];
const LIQUOR = [0x2e7d32, 0x8d5524, 0xd7ccc8, 0x1565c0, 0xb71c1c, 0xffb300, 0x4e342e, 0xeeeeee];
const CLOTHES = [0xe53935, 0x1e88e5, 0xfdd835, 0x43a047, 0x212121, 0xffffff, 0x8e24aa, 0xf8bbd0, 0x795548, 0x90caf9];
const LOOK = { rob: { floor: 0xd9d5cc, wall: 0xe8e4da, sign: '#c62828', clerk: 0xc62828 }, guns: { floor: 0x6b6156, wall: 0x8a7d6c, sign: '#7f1d1d', clerk: 0x4e342e },
  clothes: { floor: 0xc8b9a6, wall: 0xf1e9ec, sign: '#ad1457', clerk: 0xad1457 } };

// Build shop s (region store entry with s.room) for store record st: returns the interiors.js room parts.
export function buildShop(scene, st, s) {
  const r = s.room, kind = s.kind, { w, d, h } = r, y = r.y, look = LOOK[kind] || LOOK.rob, sh = shared();
  const g = new THREE.Group(); g.position.set(r.x, y, r.z); g.rotation.y = r.rot; scene.add(g);
  const cs = Math.cos(r.rot), sn = Math.sin(r.rot), wx = (lx, lz) => r.x + lx * cs + lz * sn, wz = (lx, lz) => r.z - lx * sn + lz * cs;
  const W2 = w / 2, D2 = d / 2, dx = r.door, front = -D2;
  const box = (c, sx, sy, sz, x, yy, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m || mat(c)); b.position.set(x, yy, z); b.receiveShadow = true; g.add(b); return b; };
  const sign = (text, sw, sh2, x, yy, z, ry, bg, fg = '#ffffff') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh2), new THREE.MeshBasicMaterial({ map: textTexture(text, { w: 512, h: Math.round((512 * sh2) / sw), bg, fg, size: 56 }) })); m.position.set(x, yy, z); m.rotation.y = ry; g.add(m); return m; };
  const boxes = [], cb = (lx, lz, hu, hv, hh = 2.2) => boxes.push(makeBox(wx(lx, lz), wz(lx, lz), cs, -sn, hu, hv, y - 1, hh + 1)); // (axis-aligned in the room)
  const items = []; // instanced goods: [x, y, z, sx, sy, sz, colour]
  const many = (list, geo, m) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, m, list.length), o = new THREE.Object3D(), c = new THREE.Color();
    list.forEach(([x, yy, z, sx, sy, sz, col], i) => { o.position.set(x, yy, z); o.scale.set(sx, sy, sz); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.setHex(col)); });
    im.receiveShadow = true; g.add(im);
  };
  // shell: floor, ceiling, walls (the front one with the doorway and windows either side), the doorway's reveal out to the facade
  box(look.floor, w, 0.12, d, 0, -0.06, 0); box(0xe6e4de, w, 0.12, d, 0, h + 0.06, 0);
  box(look.wall, w, h, 0.1, 0, h / 2, D2 + 0.05); box(look.wall, 0.1, h, d, W2 + 0.05, h / 2, 0); box(look.wall, 0.1, h, d, -W2 - 0.05, h / 2, 0);
  const da = dx - DOOR_W / 2, db = dx + DOOR_W / 2;
  for (const [a, b] of [[-W2, da], [db, W2]]) {
    if (b - a < 0.05) continue;
    const m = (a + b) / 2, L = b - a;
    box(look.wall, L, h, 0.12, m, h / 2, front + 0.06); // (behind the model's shop glass, set 0.25 m into its facade)
    if (L > 1.6) box(0, L - 0.9, 1.7, 0.02, m, 1.75, front + 0.13, sh.window); // the shop window from inside
    cb(m, front - IN / 2, L / 2, IN / 2, 4);
  }
  box(look.wall, DOOR_W, h - DOOR_H, 0.12, dx, (h + DOOR_H) / 2, front + 0.06);
  for (const sd of [-1, 1]) box(0x37474f, 0.1, DOOR_H, IN + 0.24, dx + sd * (DOOR_W / 2 + 0.05), DOOR_H / 2, front - IN / 2 + 0.02); // door frame
  box(0x37474f, DOOR_W + 0.2, 0.12, IN + 0.24, dx, DOOR_H + 0.06, front - IN / 2 + 0.02); box(0x8d8a84, DOOR_W, 0.06, IN + 0.1, dx, -0.03, front - IN / 2 - 0.05);
  cb(0, D2 + 0.3, W2 + 0.4, 0.3, 4); cb(W2 + 0.3, 0, 0.3, D2 + 0.4, 4); cb(-W2 - 0.3, 0, 0.3, D2 + 0.4, 4);
  // ceiling lights
  for (let i = -W2 + 2; i <= W2 - 1.9; i += 3.2) for (let k = -D2 + 2; k <= D2 - 1.9; k += 3.6) box(0, 1.2, 0.05, 0.5, i, h - 0.03, k, basic(0xfffbe8));
  // the counter across the back, the clerk behind it, facing the door (cx: in line with the door, kept off the walls)
  const Lc = Math.min(kind === 'clothes' ? 3.2 : 6.5, Math.max(3, w * 0.38)), cx = Math.max(-W2 + Lc / 2 + 0.6, Math.min(W2 - Lc / 2 - 0.6, dx)), cz = D2 - 1.75;
  box(kind === 'guns' ? 0x3e2723 : kind === 'clothes' ? 0xf5f0e8 : 0x8d6e63, Lc, 1.0, 0.75, cx, 0.5, cz);
  box(0x263238, Lc + 0.06, 0.05, 0.8, cx, 1.02, cz);
  box(0x212121, 0.45, 0.32, 0.38, cx + Lc * 0.25, 1.2, cz); // register
  cb(cx, cz, Lc / 2, 0.4, 1.1);
  for (const sd of [-1, 1]) cb(cx + sd * (Lc / 2 + 0.25), D2 - 0.75, 0.25, 0.75, 1.1); // (flaps at the ends: nobody walks round behind)
  const people = [], person = (lk, px, pz, hd, pose) => { const ch = makeCharacter(lk); g.add(ch.g); placeCharacter(ch, px, 0, pz, hd); const p = { ch, x: wx(px, pz), z: wz(px, pz), lx: px, lz: pz, h: hd, pose, y }; people.push(p); return p; };
  const clerk = person([0xe0ac69, look.clerk, 0x263238, 0x3b2314, 8 | 64], cx, D2 - 0.85, Math.PI, 'stand');
  const counter = { x: wx(cx, cz - 0.85), z: wz(cx, cz - 0.85), seg: [cx - Lc / 2 + 0.3, cx + Lc / 2 - 0.3, cz - 0.8] };
  sign(st.name.toUpperCase(), Math.min(Lc + 1, 6), 0.75, cx, h - 0.55, D2 - 0.02, Math.PI, look.sign);
  // free floor: the strip in from the door to the counter stays clear; fittings go either side of it
  const lane = (x0, x1) => x1 < da - 1.0 || x0 > db + 1.0; // clear of the walk from the door (1 m either side)
  const clearOfCounter = (x0, x1, z1) => z1 < cz - 1.6 || x1 < cx - Lc / 2 - 1.0 || x0 > cx + Lc / 2 + 1.0;
  if (kind === 'rob') {
    const liquor = /liquor/i.test(st.name), wallSide = cx + Lc / 2 > W2 - 2.2 ? -1 : 1; // coolers on the wall away from the counter
    // coolers down that side wall: lit glass doors over rows of drinks
    const c0 = front + 1.2, c1 = D2 - (wallSide * cx + Lc / 2 > W2 - 2.2 ? 3 : 0.6), cxw = wallSide * (W2 - 0.45);
    if (c1 - c0 > 1.5) {
      box(0xb0bec5, 0.8, 2.3, c1 - c0, cxw, 1.15, (c0 + c1) / 2); box(0, 0.03, 2.0, c1 - c0 - 0.2, cxw - wallSide * 0.42, 1.2, (c0 + c1) / 2, sh.cooler);
      for (let k = 0; k < 4; k++) for (let z = c0 + 0.25; z < c1 - 0.2; z += 0.32) items.push([cxw, 0.45 + k * 0.5, z, 0.5, 0.3, 0.22, (liquor ? LIQUOR : GOODS)[(k * 3 + Math.round(z * 7)) % 10 % (liquor ? 8 : 10)]]);
      cb(cxw, (c0 + c1) / 2, 0.45, (c1 - c0) / 2, 2.4);
    }
    // the cigarettes / spirits wall behind the clerk
    box(0x5d4037, Lc, 1.4, 0.35, cx, 1.9, D2 - 0.2);
    for (let k = 0; k < 3; k++) for (let x = cx - Lc / 2 + 0.15; x < cx + Lc / 2 - 0.1; x += 0.2) items.push([x, 1.45 + k * 0.42, D2 - 0.3, 0.14, 0.2, 0.12, (liquor ? LIQUOR : GOODS)[(k * 5 + Math.round(x * 5)) % 8]]);
    // shelving runs along the floor (aisles 1.6 m), wall shelves along the other side wall
    const z0 = front + 2.2, xs = [];
    for (let x = -W2 + 2.4; x <= W2 - 2.1; x += 2.5) if (lane(x - 0.45, x + 0.45) && Math.abs(x - cxw) > 1.9) xs.push(x);
    for (const x of xs) {
      const z1 = clearOfCounter(x - 0.45, x + 0.45, D2) ? D2 - 1.6 : cz - 2.0;
      if (z1 - z0 < 1.4) continue;
      const L = z1 - z0, zm = (z0 + z1) / 2;
      box(0xcfd8dc, 0.9, 1.6, L, x, 0.8, zm); box(0x90a4ae, 0.95, 0.06, L, x, 1.62, zm);
      for (let k = 0; k < 3; k++) for (let z = z0 + 0.2; z < z1 - 0.15; z += 0.3) for (const sd of [-1, 1]) items.push([x + sd * 0.43, 0.35 + k * 0.5, z, 0.12, 0.26, 0.24, (liquor ? LIQUOR : GOODS)[(k * 7 + Math.round(z * 3) + (sd > 0 ? 3 : 0)) % (liquor ? 8 : 10)]]);
      cb(x, zm, 0.5, L / 2, 1.7);
    }
    const ws = -wallSide * (W2 - 0.3), w0 = front + 1.2, w1 = clearOfCounter(ws - 0.3, ws + 0.3, D2) ? D2 - 0.6 : cz - 1.4;
    if (w1 - w0 > 1.2) {
      box(0xb0bec5, 0.5, 2.0, w1 - w0, ws, 1.0, (w0 + w1) / 2);
      for (let k = 0; k < 4; k++) for (let z = w0 + 0.2; z < w1 - 0.15; z += 0.3) items.push([ws + wallSide * 0.22, 0.3 + k * 0.45, z, 0.1, 0.26, 0.24, GOODS[(k * 3 + Math.round(z * 4)) % 10]]);
      cb(ws, (w0 + w1) / 2, 0.3, (w1 - w0) / 2, 2.1);
    }
    if (!liquor) { // coffee and the hot case by the counter
      const hx = cx - Lc / 2 - 0.9;
      if (hx > -W2 + 0.8 && lane(hx - 0.5, hx + 0.5)) { box(0x6d4c41, 1.0, 0.95, 0.7, hx, 0.47, D2 - 0.5); box(0, 0.9, 0.5, 0.6, hx, 1.2, D2 - 0.5, sh.glass); box(0xffb74d, 0.8, 0.1, 0.5, hx, 1.0, D2 - 0.5); cb(hx, D2 - 0.5, 0.5, 0.4, 1.4); }
    }
    for (let i = 0; i < 1 + Math.floor(Math.random() * 2) && xs.length; i++) { const x = xs[Math.floor(Math.random() * xs.length)] + (Math.random() < 0.5 ? -1.25 : 1.25); person(randomLook(), x, z0 + 0.8 + Math.random() * 1.5, Math.random() * 6, 'browse'); }
  } else if (kind === 'guns') {
    // long guns racked on the back wall behind the counter and down one side, pistols in glass cases down the other side,
    // ammo on a floor shelf, the range door at the back
    const rx = cx + Lc / 2 + 1.4 < W2 - 0.8 ? cx + Lc / 2 + 1.4 : cx - Lc / 2 - 1.4;
    for (let x = -W2 + 0.6; x < W2 - 0.5; x += 0.55) { if (Math.abs(x - rx) < 0.8) continue; const k = Math.round((x + W2) / 0.55); items.push([x, 1.9 + (k % 2) * 0.35, D2 - 0.12, 0.08, 1.05, 0.07, 0x1b1b1b], [x + 0.02, 1.55 + (k % 2) * 0.35, D2 - 0.14, 0.12, 0.3, 0.09, 0x5d4037]); }
    box(0x4e342e, w - 0.4, 0.08, 0.2, 0, 1.3, D2 - 0.1); box(0x4e342e, w - 0.4, 0.08, 0.2, 0, 2.6, D2 - 0.1);
    for (let z = front + 1.2; z < D2 - 2.4; z += 0.55) { const k = Math.round(z / 0.55); items.push([-W2 + 0.12, 1.9 + (k % 2) * 0.3, z, 0.07, 1.05, 0.08, 0x1b1b1b], [-W2 + 0.14, 1.55 + (k % 2) * 0.3, z + 0.02, 0.09, 0.3, 0.12, 0x6d4c41]); }
    const gz0 = front + 1.5, gz1 = cz - 1.8, gx = W2 - 0.5;
    if (gz1 - gz0 > 1) {
      box(0x3e2723, 0.8, 0.9, gz1 - gz0, gx, 0.45, (gz0 + gz1) / 2); box(0, 0.8, 0.3, gz1 - gz0, gx, 1.05, (gz0 + gz1) / 2, sh.glass);
      for (let z = gz0 + 0.3; z < gz1 - 0.2; z += 0.45) items.push([gx, 0.93, z, 0.22, 0.04, 0.14, 0x263238]);
      cb(gx, (gz0 + gz1) / 2, 0.45, (gz1 - gz0) / 2, 1.2);
    }
    const ax = dx < 0 ? dx + 3 : dx - 3, az0 = front + 2.4, az1 = Math.min(cz - 2.2, az0 + 4);
    if (Math.abs(ax) < W2 - 1.8 && az1 - az0 > 1.2) {
      box(0x8d8a84, 0.9, 1.3, az1 - az0, ax, 0.65, (az0 + az1) / 2);
      for (let k = 0; k < 3; k++) for (let z = az0 + 0.2; z < az1 - 0.15; z += 0.32) for (const sd of [-1, 1]) items.push([ax + sd * 0.43, 0.3 + k * 0.42, z, 0.12, 0.2, 0.26, [0x8bc34a, 0xffa000, 0x546e7a, 0xc62828][(k + Math.round(z * 3)) % 4]]);
      cb(ax, (az0 + az1) / 2, 0.5, (az1 - az0) / 2, 1.4);
    }
    box(0x4e342e, 1.0, 2.2, 0.06, rx, 1.1, D2 - 0.02); sign('RANGE', 1.1, 0.3, rx, 2.45, D2 - 0.04, Math.PI, '#b71c1c');
    for (let i = 0; i < Math.floor(Math.random() * 2); i++) person(randomLook(), ax + 1.2, az0 + 1, -Math.PI / 2, 'browse');
  } else if (kind === 'clothes') {
    // racks down both sides with an aisle from the door to the counter, a mirror and a fitting curtain at the back
    for (const sd of [-1, 1]) {
      const x = sd * (W2 - 0.55), z0 = front + 1.1, z1 = D2 - (Math.abs(x - cx) < Lc / 2 + 1.2 ? 3 : 1);
      if (z1 - z0 < 1) continue;
      box(0x9e9e9e, 0.04, 0.04, z1 - z0, x, 1.6, (z0 + z1) / 2);
      for (let z = z0 + 0.2; z < z1 - 0.1; z += 0.2) items.push([x, 1.08, z, 0.42, 0.95, 0.06, CLOTHES[Math.round(z * 5 + sd * 3 + 20) % 10]]);
      cb(x, (z0 + z1) / 2, 0.35, (z1 - z0) / 2, 1.8);
    }
    for (const [ox, oz] of [[-1, front + 3.5], [1, front + 6.5]]) { // round racks in the middle
      const x = ox * Math.min(1.6, W2 - 2.2), z = oz;
      if (z > cz - 2 || Math.abs(x - dx) < 1.7) continue;
      box(0x9e9e9e, 0.05, 1.2, 0.05, x, 0.6, z);
      for (let a = 0; a < 12; a++) items.push([x + Math.cos(a * 0.524) * 0.5, 1.0, z + Math.sin(a * 0.524) * 0.5, 0.06, 0.8, 0.38, CLOTHES[(a + oz) % 10]]);
      cb(x, z, 0.6, 0.6, 1.4);
    }
    box(0, 0.9, 2.0, 0.04, -W2 + 0.9, 1.15, D2 - 0.04, sh.mirror);
    box(0x7b1f3a, 1.2, 2.2, 0.06, W2 - 1, 1.1, D2 - 0.05);
    person(randomLook(), (W2 - 1.4) * (Math.random() < 0.5 ? -1 : 1), front + 2.5, Math.random() * 6, 'browse');
  }
  many(items, sh.unit, sh.goods);
  g.name = 'shop:' + kind; mergeStatic(g); // (one mesh per material: city/kit.js; the people stay as they are)
  return { group: g, boxes, people, clerk, counter, spots: [], seats: [], tagAt: [dx, h + 1.7, front - IN - 0.8] }; // tagAt: the '$' over the door, outside
}
