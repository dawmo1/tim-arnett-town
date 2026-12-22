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
import { addEntry } from './entrydoors.js';
import * as THREE from 'three';
import { makeBox } from './city/collide.js';
import { makeCharacter, randomLook, placeCharacter } from './character.js';
import { textTexture } from './util.js';
import { Fit, warmFit, seed } from './fit.js';
import * as fs from './fitshop.js';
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
export const warmMats = () => warmFit(); // (main.js prewarmShaders)
export const warmInst = () => [];
const LOOK = {
  rob: { floor: ['tile', 0xc9c3b6], wall: { all: ['plaster', 0xf0ebe0], s: ['plaster', 0xd8433c] }, base: ['rubber', 0x2a2c30], sign: '#c62828', clerk: 0xc62828 },
  guns: { floor: ['woodFloor', 0x8a6a4c], wall: ['plaster', 0x77806a], dado: [1.05, 'planks', 0x6e4a2e, undefined, ['wood', 0x3c2414]], base: ['wood', 0x3c2414], sign: '#7f1d1d', clerk: 0x4e342e },
  clothes: { floor: ['woodFloor', 0xd2b48c], wall: { all: ['plaster', 0xf4efe6], s: ['plaster', 0xb8566f] }, ceil: ['plaster', 0xfbf9f4], base: ['wood', 0xf6f2ea], crown: ['wood', 0xf6f2ea], sign: '#ad1457', clerk: 0xad1457 },
};

// Build shop s (region store entry with s.room) for store record st: returns the interiors.js room parts.
export function buildShop(scene, st, s) {
  const r = s.room, kind = s.kind, { w, d, h } = r, y = r.y, look = LOOK[kind] || LOOK.rob, F = new Fit(), rnd = seed(Math.round(r.x * 7 + r.z * 13) + 3);
  const g = new THREE.Group(); g.position.set(r.x, y, r.z); g.rotation.y = r.rot; scene.add(g);
  const cs = Math.cos(r.rot), sn = Math.sin(r.rot), wx = (lx, lz) => r.x + lx * cs + lz * sn, wz = (lx, lz) => r.z - lx * sn + lz * cs;
  const W2 = w / 2, D2 = d / 2, dx = r.door, front = -D2, S = (x, z, ry, fn) => F.at(x, z, ry, fn);
  const sign = (text, sw, sh2, x, yy, z, ry, bg, fg = '#ffffff') => { F.at(x, z, ry, () => F.box(0, yy, -0.012, sw + 0.1, sh2 + 0.1, 0.02, 'powder', 0x17181b, { bevel: 0.006 })); const m = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh2), new THREE.MeshBasicMaterial({ map: textTexture(text, { w: 768, h: Math.round((768 * sh2) / sw), bg, fg, size: 84 }) })); m.position.set(x, yy, z); m.rotation.y = ry; g.add(m); return m; };
  const boxes = [], cb = (lx, lz, hu, hv, hh = 2.2) => boxes.push(makeBox(wx(lx, lz), wz(lx, lz), cs, -sn, hu, hv, y - 1, hh + 1)); // (axis-aligned in the room)
  // shell: floor, ceiling, walls (the front one with the doorway and windows either side), the doorway's reveal out to the facade
  F.shell({ w, d, h, floor: look.floor, wall: look.wall, ceil: look.ceil, dado: look.dado, base: look.base, crown: look.crown, sides: 'sew' });
  const da = dx - DOOR_W / 2, db = dx + DOOR_W / 2, W0 = Array.isArray(look.wall) ? look.wall : look.wall.all, face = (u0, u1, y0, y1) => F.sheet([u0, y0, front + 0.12], [u1 - u0, 0, 0], [0, y1 - y0, 0], W0[0], W0[1]);
  for (const [a, b] of [[-W2, da], [db, W2]]) {
    if (b - a < 0.05) continue;
    const m = (a + b) / 2, L = b - a;
    F.box(m, h / 2, front + 0.06, L, h, 0.115, W0[0], W0[1], { bevel: 0 }); face(a, b, 0, h); // (behind the model's shop glass, set 0.25 m into its facade)
    F.box(m, 0.06, front + 0.134, L, 0.12, 0.028, look.base[0], look.base[1], { bevel: 0.004 });
    if (L > 1.6) S(m, front + 0.12, 0, () => { F.box(0, 1.75, 0.02, L - 0.78, 1.82, 0.04, 'powder', 0x2b2e33, { bevel: 0.008 }).lit(0, 1.75, 0.045, L - 0.9, 1.7, 'white', 0xc4d4da); const n = Math.max(1, Math.round((L - 0.9) / 1.3)); for (let i = 1; i < n; i++) F.box(-(L - 0.9) / 2 + (i * (L - 0.9)) / n, 1.75, 0.055, 0.045, 1.7, 0.03, 'powder', 0x2b2e33); F.box(0, 0.84, 0.07, L - 0.7, 0.05, 0.16, 'wood', 0xd8d0c0); }); // the shop window from inside
    cb(m, front - IN / 2, L / 2, IN / 2, 4);
  }
  F.box(dx, (h + DOOR_H) / 2, front + 0.06, DOOR_W, h - DOOR_H, 0.115, W0[0], W0[1], { bevel: 0 }); face(da, db, DOOR_H, h);
  for (const sd of [-1, 1]) F.box(dx + sd * (DOOR_W / 2 + 0.05), DOOR_H / 2, front - IN / 2 + 0.04, 0.1, DOOR_H, IN + 0.28, 'powder', 0x2b2e33); // door frame
  F.box(dx, DOOR_H + 0.06, front - IN / 2 + 0.04, DOOR_W + 0.2, 0.12, IN + 0.28, 'powder', 0x2b2e33).box(dx, -0.03, front - IN / 2 - 0.05, DOOR_W, 0.055, IN + 0.1, 'concrete', 0xb0aca2, { bevel: 0 }); fs.mat(F, dx, front + 0.8, 1.5, 0.95);
  { const D = doorOf(r); g.userData.entry = addEntry({ id: `ws${Math.round(D.x * 10)}_${Math.round(D.z * 10)}`, x: D.x - D.nx * 0.16, z: D.z - D.nz * 0.16, h: Math.atan2(D.nx, D.nz), y: y + 0.005, w: DOOR_W - 0.02, dh: DOOR_H - 0.12, kind: 'swing', deep: 0.12, dz: -0.06, mat: false, col: 0x2b2e33, leaf: kind === 'guns' || kind === 'bar' ? { col: 0x3a2416, wood: true, metal: 0xc9a45a } : { col: 0x2b2e33 } }); }
  cb(0, D2 + 0.3, W2 + 0.4, 0.3, 4); cb(W2 + 0.3, 0, 0.3, D2 + 0.4, 4); cb(-W2 - 0.3, 0, 0.3, D2 + 0.4, 4);
  // ceiling lights
  { const nx = Math.max(1, Math.round(w / 3.4)), nz = Math.max(1, Math.round(d / 3.6)); for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const lx = -W2 + ((i + 0.5) * w) / nx, lz = -D2 + ((k + 0.5) * d) / nz; if (kind === 'clothes') F.spot(lx - 0.3, h, lz, 0xfff0dc, 0.6).spot(lx + 0.3, h, lz, 0xfff0dc, 0.6); else F.troffer(lx, h, lz, 1.2, 0.6, kind === 'guns' ? 0xffefd4 : 0xfaf8f2, 1); } }
  // the counter across the back, the clerk behind it, facing the door (cx: in line with the door, kept off the walls)
  const Lc = Math.min(kind === 'clothes' ? 3.2 : 6.5, Math.max(3, w * 0.38)), cx = Math.max(-W2 + Lc / 2 + 0.6, Math.min(W2 - Lc / 2 - 0.6, dx)), cz = D2 - 1.75, liq = kind === 'rob' && /liquor/i.test(st.name);
  if (w * d > 170) F.sparse = liq ? 0.75 : 0.2; // (a big shop: the packets a little further apart)
  S(cx, cz, Math.PI, () => {
    if (kind === 'rob') fs.storeCounter(F, Lc, rnd, { liquor: liq });
    else if (kind === 'guns') { fs.gunCase(F, Lc, { off: 2 }); fs.till(F, Lc / 2 - 0.5, 1.055, 0); }
    else { fs.counter(F, Lc, { front: ['wood', 0xe9e0d2], top: ['marble', null], panel: ['planks', 0xc9a478] }); fs.till(F, Lc / 2 - 0.7, 1.055, 0); fs.pile(F, -Lc / 2 + 0.6, 1.055, 0, 4, 0xe3d9c6); }
  });
  cb(cx, cz, Lc / 2, 0.4, 1.1);
  for (const sd of [-1, 1]) cb(cx + sd * (Lc / 2 + 0.25), D2 - 0.75, 0.25, 0.75, 1.1); // (flaps at the ends: nobody walks round behind)
  for (const sd of [-1, 1]) F.box(cx + sd * (Lc / 2 + 0.25), 0.98, cz + 0.1, 0.5, 0.05, 0.55, 'wood', kind === 'clothes' ? 0xe9e0d2 : 0x5a3820).box(cx + sd * (Lc / 2 + 0.25), 0.5, cz + 0.1, 0.46, 0.9, 0.04, 'wood', kind === 'clothes' ? 0xe9e0d2 : 0x6e4728);
  const people = [], person = (lk, px, pz, hd, pose) => { const ch = makeCharacter(lk); g.add(ch.g); placeCharacter(ch, px, 0, pz, hd); const p = { ch, x: wx(px, pz), z: wz(px, pz), lx: px, lz: pz, h: hd, pose, y }; people.push(p); return p; };
  const clerk = person([0xe0ac69, look.clerk, 0x263238, 0x3b2314, 8 | 64], cx, D2 - 0.85, Math.PI, 'stand');
  const counter = { x: wx(cx, cz - 0.85), z: wz(cx, cz - 0.85), seg: [cx - Lc / 2 + 0.3, cx + Lc / 2 - 0.3, cz - 0.8] };
  sign(st.name.toUpperCase(), Math.min(Lc + 1, 6), Math.min(0.7, h - 2.75), cx, h - 0.1 - Math.min(0.7, h - 2.75) / 2, D2 - 0.025, Math.PI, look.sign);
  // free floor: the strip in from the door to the counter stays clear; fittings go either side of it
  const lane = (x0, x1) => x1 < da - 1.0 || x0 > db + 1.0; // clear of the walk from the door (1 m either side)
  const clearOfCounter = (x0, x1, z1) => z1 < cz - 1.6 || x1 < cx - Lc / 2 - 1.0 || x0 > cx + Lc / 2 + 1.0;
  if (kind === 'rob') {
    const liquor = liq, wallSide = cx + Lc / 2 > W2 - 2.2 ? -1 : 1; // coolers on the wall away from the counter
    // coolers down that side wall: lit glass doors over rows of drinks
    const c0 = front + 1.2, c1 = D2 - (wallSide * cx + Lc / 2 > W2 - 2.2 ? 3 : 0.6), cxw = wallSide * (W2 - 0.45);
    if (c1 - c0 > 1.5) {
      S(wallSide * W2, (c0 + c1) / 2, -wallSide * Math.PI / 2, () => fs.cooler(F, c1 - c0, rnd, { h: Math.min(2.15, h - 0.4), sign: liquor ? 'beercave' : 'cold', sets: liquor ? ['beer', 'beer', 'liquor'] : ['soda', 'soda', 'water', 'milk', 'beer', 'beer'] }));
      cb(cxw, (c0 + c1) / 2, 0.45, (c1 - c0) / 2, 2.4);
    }
    // the cigarettes / spirits wall behind the clerk
    S(cx, D2, Math.PI, () => fs.backWall(F, Lc, rnd, { set: liquor ? 'liquor' : 'cigs', rows: h < 3 ? 5 : 6 }));
    // shelving runs along the floor (aisles 1.6 m), wall shelves along the other side wall
    const z0 = front + 2.2, xs = [], sets = liquor ? [['liquor', 'beer'], ['liquor', 'chips']] : [['chips', 'grocery', 'tins', 'candy'], ['grocery', 'house', 'chips', 'auto']];
    for (let x = -W2 + 2.4; x <= W2 - 2.1; x += 2.5) if (lane(x - 0.45, x + 0.45) && Math.abs(x - cxw) > 1.9) xs.push(x);
    for (const x of xs) {
      const z1 = clearOfCounter(x - 0.45, x + 0.45, D2) ? D2 - 1.6 : cz - 2.0;
      if (z1 - z0 < 1.4) continue;
      const L = z1 - z0, zm = (z0 + z1) / 2;
      S(x, zm, Math.PI / 2, () => fs.gondola(F, L, sets, rnd, { h: 1.6, w: 0.86 })); S(x, z0 - 0.02, Math.PI, () => fs.endcap(F, liquor ? 'chips' : 'candy', rnd));
      cb(x, zm, 0.5, L / 2, 1.7);
    }
    const ws = -wallSide * (W2 - 0.3), w0 = front + 1.2, w1 = clearOfCounter(ws - 0.3, ws + 0.3, D2) ? D2 - 0.6 : cz - 1.4;
    if (w1 - w0 > 1.2) {
      S(-wallSide * W2, (w0 + w1) / 2, wallSide * Math.PI / 2, () => fs.wallShelf(F, w1 - w0, rnd, liquor ? [[0.12, ['liquor', 'liquor']], [0.55, ['liquor', 'beer']], [0.98, ['liquor', 'liquor']], [1.41, ['liquor', 'liquor']]] : [[0.12, ['house', 'auto']], [0.55, ['grocery', 'house']], [0.98, ['auto', 'grocery']], [1.41, ['mags', 'chips']]], { d: 0.46, name: 'powder', col: 0x3a3d42, back: 0xe7e3d8 }));
      if (h > 2.9) for (let i = 0; i < Math.floor((w1 - w0) / 1.6); i++) fs.poster(F, -wallSide * W2, 2.5, w0 + 0.8 + i * 1.6, ['po:fizz', 'po:beer1', 'po:chipsad', 'po:beer2'][i % 4], 0.8, 0.7, wallSide * Math.PI / 2);
      cb(ws, (w0 + w1) / 2, 0.3, (w1 - w0) / 2, 2.1);
    }
    if (!liquor) { // coffee and the hot case by the counter
      const hx = cx - Lc / 2 - 0.9;
      if (hx > -W2 + 0.8 && lane(hx - 0.5, hx + 0.5)) { S(hx, D2, Math.PI, () => { fs.counter(F, 1.0, { d: 0.7, h: 0.95 }); }); S(hx, D2 - 0.36, Math.PI, () => { F.glassBox(0, 1.17, 0, 0.86, 0.4, 0.5); for (let i = 0; i < 8; i++) F.geo(new THREE.CapsuleGeometry(0.016, 0.13, 3, 8), -0.3 + (i % 4) * 0.2, 1.0, -0.1 + Math.floor(i / 4) * 0.2, 'leather', 0x9a4a2a, { rz: Math.PI / 2 }); F.lamp(0, 1.4, 0.2, 0xffb060, 0.25, 0.9); }); cb(hx, D2 - 0.5, 0.5, 0.4, 1.4); }
    }
    for (let i = 0; i < 1 + Math.floor(Math.random() * 2) && xs.length; i++) { const x = xs[Math.floor(Math.random() * xs.length)] + (Math.random() < 0.5 ? -1.25 : 1.25); person(randomLook(), x, z0 + 0.8 + Math.random() * 1.5, Math.random() * 6, 'browse'); }
  } else if (kind === 'guns') {
    // long guns racked on the back wall behind the counter and down one side, pistols in glass cases down the other side,
    // ammo on a floor shelf, the range door at the back
    const rx = cx + Lc / 2 + 1.4 < W2 - 0.8 ? cx + Lc / 2 + 1.4 : cx - Lc / 2 - 1.4, H = Math.min(1.7, h - 2.1), rows = H > 1.5 ? 3 : 2; let q = 0;
    for (const [a, b] of [[-W2 + 0.25, rx - 0.8], [rx + 0.8, W2 - 0.25]]) if (b - a > 1.1) S((a + b) / 2, D2, Math.PI, () => fs.gunWall(F, b - a, { y0: 1.2, H, rows, off: 5 * q++ }));
    { const a = front + 1.2, b = D2 - 2.4; if (b - a > 1.1) S(-W2, (a + b) / 2, Math.PI / 2, () => fs.gunWall(F, b - a, { y0: 1.2, H, rows, off: 7 })); }
    const gz0 = front + 1.5, gz1 = cz - 1.8, gx = W2 - 0.5;
    if (gz1 - gz0 > 1) {
      S(gx, (gz0 + gz1) / 2, -Math.PI / 2, () => fs.gunCase(F, gz1 - gz0, { off: 4 })); S(W2, (gz0 + gz1) / 2, -Math.PI / 2, () => { fs.pegs(F, gz1 - gz0, rnd, 'gungear', 1.25, 1.1); });
      cb(gx, (gz0 + gz1) / 2, 0.45, (gz1 - gz0) / 2, 1.2);
    }
    const ax = dx < 0 ? dx + 3 : dx - 3, az0 = front + 2.4, az1 = Math.min(cz - 2.2, az0 + 4);
    if (Math.abs(ax) < W2 - 1.8 && az1 - az0 > 1.2) {
      S(ax, (az0 + az1) / 2, Math.PI / 2, () => fs.gondola(F, az1 - az0, [['ammo', 'ammo'], ['ammo', 'gungear']], rnd, { h: 1.35, w: 0.84 }));
      cb(ax, (az0 + az1) / 2, 0.5, (az1 - az0) / 2, 1.4);
    }
    S(rx, D2, Math.PI, () => { F.box(0, 1.08, 0.025, 1.0, 2.16, 0.05, 'steel', 0x59616a, { bevel: 0.008 }).lit(0.2, 1.6, 0.052, 0.22, 0.5, 'white', 0xc8d8c0).box(-0.36, 1.05, 0.08, 0.05, 0.14, 0.05, 'steel'); for (const t of [-1, 1]) F.box(t * 0.55, 1.12, 0.035, 0.1, 2.24, 0.07, 'wood', 0x3c2414); F.box(0, 2.22, 0.035, 1.2, 0.1, 0.07, 'wood', 0x3c2414); }); sign('RANGE', 1.1, 0.3, rx, 2.48, D2 - 0.03, Math.PI, '#b71c1c'); if (h > 2.9) S(-W2, front + 0.75, Math.PI / 2, () => fs.poster(F, 0, 1.7, 0, 'po:target', 0.6, 0.9));
    for (let i = 0; i < Math.floor(Math.random() * 2); i++) person(randomLook(), ax + 1.2, az0 + 1, -Math.PI / 2, 'browse');
  } else if (kind === 'clothes') {
    // racks down both sides with an aisle from the door to the counter, a mirror and a fitting curtain at the back
    for (const sd of [-1, 1]) {
      const x = sd * (W2 - 0.55), z0 = front + 1.1, z1 = D2 - (Math.abs(x - cx) < Lc / 2 + 1.2 ? 3 : 1);
      if (z1 - z0 < 1) continue;
      const n = Math.max(1, Math.round((z1 - z0) / 2.6)), L = (z1 - z0) / n; for (let i = 0; i < n; i++) { S(x, z0 + (i + 0.5) * L, Math.PI / 2, () => fs.rail(F, L - 0.12, 1.6, rnd)); if (h > 2.7) fs.poster(F, sd * W2, h > 3.2 ? 2.45 : 2.2, z0 + (i + 0.5) * L, 'po:fash' + (1 + ((i + (sd > 0 ? 1 : 0)) % 3)), 0.9, 0.9, -sd * Math.PI / 2, 0xf4efe6); }
      cb(x, (z0 + z1) / 2, 0.35, (z1 - z0) / 2, 1.8);
    }
    for (const [ox, oz] of [[-1, front + 3.5], [1, front + 6.5]]) { // tables and a mannequin in the middle
      const x = ox * Math.min(1.6, W2 - 2.2), z = oz;
      if (z > cz - 2 || Math.abs(x - dx) < 1.7) continue;
      S(x, z, Math.PI / 2, () => fs.displayTable(F, 1.15, 0.72, rnd));
      cb(x, z, 0.6, 0.6, 1.4);
    }
    fs.mirrorPanel(F, -W2 + 0.9, D2, Math.PI, 0.9, Math.min(2.0, h - 0.5), 0xc9a45a); S(W2 - 1, D2, Math.PI, () => { F.box(0, 1.1, 0.012, 1.2, 2.2, 0.02, 'powder', 0x2a2024, { bevel: 0 }); fs.curtain(F, 0, 0.07, 1.2, 2.25, 0x8a2f4a); if (h > 2.75) F.pack(0, 2.45, 0.02, 0.9, 0.24, 0.03, 'fitting', 0xffffff, 0x241c28); });
    person(randomLook(), (W2 - 1.4) * (Math.random() < 0.5 ? -1 : 1), front + 2.5, Math.random() * 6, 'browse');
  }
  F.done(g, { amb: kind === 'guns' ? 0.52 : 0.6 });
  g.name = 'shop:' + kind; mergeStatic(g); // (one mesh per material: city/kit.js; the people stay as they are)
  return { group: g, boxes, people, clerk, counter, spots: [], seats: [], tagAt: [dx, h + 1.7, front - IN - 0.8] }; // tagAt: the '$' over the door, outside
}
