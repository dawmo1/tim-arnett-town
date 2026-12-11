// The walk-in furniture stores (interiors.js kind 'furniture'; economy.js places them on the real stores' spots): a
// showroom floor of room sets with price tags (a living room, a bedroom, a dining set and a kitchen run, a garage corner,
// a games corner), paint and flooring swatches behind the counter. The clerk at the counter sells everything in
// furniture.js for the places you own. Parody names on real Quad Cities stores:
//   Smashley HomeStore      Ashley HomeStore, 4800 Elmore Avenue, Davenport, and 4500 16th Street, Moline
//   Slumberbland Furniture  Slumberland Furniture, 616 East Kimberly Road, Davenport
//   HomeBads                HomeGoods, Elmore Avenue at East Kimberly Road, Davenport
// Built with the decor kit (decor.js) and baked into a few draw calls.
import * as THREE from 'three';
import * as D from './decor.js';
import { CATS, catByKey, money } from './furniture.js';

// the storefront: [facade, awning, sign background] per brand (interiors.js LOOK)
export const BRANDS = {
  'Smashley HomeStore': [0xe9e3d8, 0xd9622b, '#d9622b'],
  'Slumberbland Furniture': [0xdfe3ea, 0x1f3a6b, '#1f3a6b'],
  HomeBads: [0xf0ece4, 0x6a2a7a, '#6a2a7a'],
};
const std = D.std;
const tagOf = (k, oi) => { const c = CATS[catByKey.get(k)], o = c.o[oi]; return [o[0].replace(/"/g, ''), money(o[1])]; };

// furnish(g, w, d, store, box): g = the room's group (local -z is the door wall, the door at x = 0), box(lx, lz, hx, hz, h)
// a solid. The counter runs along the back right (interiors.js), its front at z = d / 2 - 3.
export function furnish(g, w, d, store, box) {
  const G = new THREE.Group(); g.add(G);
  const K = D.kit(G), W2 = w / 2, D2 = d / 2, bx = (sx, sy, sz, x, y, z, m, p) => K.box(sx, sy, sz, x, y, z, m, p);
  const rot = (x, z, r) => { const o = new THREE.Group(); o.position.set(x, 0, z); o.rotation.y = (r * Math.PI) / 2; G.add(o); return o; };
  const brand = BRANDS[store.name] ? store.name : 'Smashley HomeStore', accent = BRANDS[brand][2];
  // the floor: oak planks, a polished concrete aisle from the door to the counter
  K.tbox(w - 0.4, 0.02, d - 0.4, 0, 0.012, 0, std(0xffffff, 0.5, 0, 'oak'), 2.4);
  K.tbox(2.6, 0.02, d - 3.2, 0, 0.022, -1.4, std(0xd6d2ca, 0.35, 0, 'concrete'), 4);
  // a price tag on a little stand: lines of text
  const tag = (x, z, ry, lines) => { const o = rot(x, z, 0); o.rotation.y = ry; bx(0.03, 0.8, 0.03, 0, 0.4, 0, std(0x222222, 0.4, 0.6), o); const t = K.plane(0.5, 0.3, 0, 0.92, 0.02, 0, D.signMat(`ftag_${lines.join('_')}`, lines, '#ffffff', '#1b1b1b', 200, 120, false, '900 26px Arial'), o); t.rotation.x = -0.3; bx(0.52, 0.32, 0.02, 0, 0.92, 0.005, std(0x222222, 0.4), o).rotation.x = -0.3; };
  // ---- a living room set, front left ----
  const sofa = (x, z, r, len, col, leather) => {
    const o = rot(x, z, r), fab = leather ? std(col, 0.42, 0.05) : std(col, 0.95, 0, 'fabric'), dk = leather ? std(D.shadeHex(col, 0.8), 0.42, 0.05) : std(D.shadeHex(col, 0.82), 0.95, 0, 'fabric');
    bx(len, 0.3, 0.9, 0, 0.21, 0, dk, o); bx(len - 0.36, 0.5, 0.2, 0, 0.62, -0.35, fab, o);
    for (const s of [-1, 1]) bx(0.2, 0.58, 0.9, s * (len / 2 - 0.1), 0.35, 0, dk, o);
    const n = Math.max(1, Math.round((len - 0.4) / 0.78)), cw = (len - 0.4) / n;
    for (let k = 0; k < n; k++) { const cx = -len / 2 + 0.2 + cw * (k + 0.5); bx(cw - 0.03, 0.14, 0.66, cx, 0.43, 0.08, fab, o); const b = K.add(D.G.blob, fab, cx, 0.72, -0.2, o); b.scale.set(cw - 0.06, 0.42, 0.18); }
    const hx = r % 2 ? 0.45 : len / 2, hz = r % 2 ? len / 2 : 0.45; box(x, z, hx, hz, 0.8);
  };
  { const cx = -W2 + 4.6, cz = -D2 + 3.6;
    const rg = K.flat(3.4, 2.4, cx, 0.03, cz + 0.2, D.rugMat(0, 0x7a2e2e)); void rg;
    sofa(cx, cz + 1.4, 2, 2.6, 0x7a4526, true); sofa(cx - 1.9, cz + 0.1, 1, 1.8, 0x1f5c45);
    K.tbox(1.1, 0.06, 0.6, cx, 0.42, cz - 0.1, std(0x2a2018, 0.4, 0, 'walnut'), 0.8); for (const sx of [-0.5, 0.5]) for (const sz of [-0.25, 0.25]) bx(0.04, 0.4, 0.04, cx + sx, 0.2, cz - 0.1 + sz, std(0x111111, 0.4, 0.6)); box(cx, cz - 0.1, 0.55, 0.3, 0.5);
    K.tbox(1.6, 0.5, 0.42, cx, 0.25, cz - 1.6, D.cabMat(0x2b2b2b), 0.6); bx(1.4, 0.8, 0.05, cx, 0.95, cz - 1.62, std(0x0b0b0c, 0.25, 0.3)); K.plane(1.34, 0.74, cx, 0.95, cz - 1.59, 0, D.screenMat('news')); box(cx, cz - 1.6, 0.8, 0.25, 1.4);
    K.plant(cx + 1.6, cz - 1.5, 1.0); box(cx + 1.6, cz - 1.5, 0.22, 0.22, 1);
    tag(cx + 1.6, cz + 1.3, Math.PI, tagOf('sofa', 1)); tag(cx - 1.9, cz - 1.1, Math.PI, tagOf('sofa', 4));
  }
  // ---- a bedroom set, back left: the headboard to the back wall ----
  { const cx = -W2 + 4.2, cz = D2 - 2.0, o = rot(cx, cz, 2), wb = 1.9, l = 2.1;
    bx(wb + 0.1, 0.3, l, 0, 0.2, 0, std(0x23304a, 0.95, 0, 'fabric'), o); bx(wb, 0.22, l - 0.1, 0, 0.46, 0.02, std(0xf4f1ea, 0.95, 0, 'fabric'), o);
    bx(wb + 0.06, 0.07, l * 0.66, 0, 0.6, 0.32, std(0x1f2a44, 0.95, 0, 'fabric'), o); K.tbox(wb + 0.14, 1.25, 0.1, 0, 0.72, -l / 2, std(0x23304a, 0.95, 0, 'fabric'), 0.8, o);
    for (const sx of [-0.46, 0.46]) { const pw = K.add(D.G.blob, std(0xffffff, 0.95, 0, 'fabric'), sx, 0.68, -l / 2 + 0.3, o); pw.scale.set(0.62, 0.16, 0.34); }
    for (const s of [-1, 1]) { bx(0.48, 0.55, 0.42, s * (wb / 2 + 0.36), 0.275, -l / 2 + 0.28, std(0x4a3020, 0.55, 0, 'wood'), o); K.cyl(0.06, 0.3, s * (wb / 2 + 0.36), 0.7, -l / 2 + 0.28, D.basic(0xffe6bf), o); }
    box(cx, cz, wb / 2 + 0.7, l / 2, 0.8);
    K.tbox(1.6, 2.2, 0.6, -W2 + 0.6, 1.1, 1.0, D.cabMat(0xeae5da), 0.55).rotation.y = Math.PI / 2; box(-W2 + 0.6, 1.0, 0.3, 0.8, 2.2); // a wardrobe on the side wall
    tag(cx + 1.8, cz - 1.4, Math.PI, tagOf('bed', 3));
  }
  // ---- a dining set and a kitchen run, front right ----
  { const cx = W2 - 5.0, cz = -D2 + 3.4;
    K.tbox(1.8, 0.05, 0.9, cx, 0.76, cz, std(0x6b4a2f, 0.55, 0, 'wood'), 0.8); for (const sx of [-0.8, 0.8]) for (const sz of [-0.37, 0.37]) bx(0.06, 0.76, 0.06, cx + sx, 0.38, cz + sz, std(0x3b2418, 0.5));
    for (const s of [-1, 1]) for (const ox of [-0.45, 0.45]) { const o = rot(cx + ox, cz + s * 0.7, s > 0 ? 2 : 0), wm = std(0x1b1b1b, 0.5); bx(0.44, 0.05, 0.44, 0, 0.46, 0, wm, o); bx(0.44, 0.5, 0.05, 0, 0.73, -0.2, wm, o); for (const a of [-0.19, 0.19]) for (const b of [-0.19, 0.19]) bx(0.04, 0.46, 0.04, a, 0.23, b, wm, o); }
    box(cx, cz, 0.95, 0.95, 1);
    K.pendant(cx, 4.2, cz, 2.0, 0x1b1b1b);
    // the kitchen run on the side wall: cabinets, a marble top, wall cupboards, a fridge
    const kx = W2 - 0.55, kz = -D2 + 3.2, len = 3.4, o = rot(kx, kz, 3), cab = D.cabMat(0x2b3a55);
    K.tbox(len, 0.84, 0.6, 0, 0.47, 0, cab, 0.6, o); K.tbox(len + 0.04, 0.05, 0.66, 0, 0.915, 0, std(0xf2f2f2, 0.25, 0.05, 'marble'), 0.6, o);
    K.tbox(len, 0.6, 0.02, 0, 1.24, -0.31, std(0xffffff, 0.3, 0, 'subway'), 0.6, o); K.tbox(len, 0.72, 0.34, 0, 1.92, -0.14, cab, 0.6, o);
    K.tbox(0.8, 1.95, 0.68, len / 2 + 0.42, 0.975, 0, std(0xc9cdd1, 0.3, 0.75, 'metal'), 1, o);
    for (let k = 0; k < 5; k++) bx(0.12, 0.012, 0.012, -len / 2 + 0.3 + k * 0.6, 0.8, 0.32, std(0xc8a24a, 0.3, 0.8), o);
    box(kx, kz + 0.4, 0.35, len / 2 + 0.85, 2);
    tag(cx - 1.3, cz - 1.0, Math.PI, ['Dining set', '$2,400']); tag(kx - 1.0, kz - 2.2, Math.PI, tagOf('kitchen', 3));
  }
  // ---- the garage corner, right middle: an epoxy floor sample, a red tool chest, a tyre rack, a neon sign ----
  { const cx = W2 - 3.4, cz = 0.6;
    K.flat(3.2, 2.2, cx, 0.035, cz, std(0xf08a80, 0.4, 0, 'epoxy')); K.flat(3.3, 2.3, cx, 0.03, cz, std(0x222222, 0.6));
    bx(1.2, 1.0, 0.55, W2 - 0.5, 0.5, cz, std(0xb3261e, 0.35, 0.4)).rotation.y = Math.PI / 2; for (let k = 0; k < 5; k++) bx(0.02, 0.012, 0.9, W2 - 0.79, 0.2 + k * 0.17, cz, std(0xd8dadc, 0.25, 0.9));
    bx(0.62, 0.04, 1.22, W2 - 0.5, 1.02, cz, std(0x1a1a1a, 0.6)); box(W2 - 0.5, cz, 0.3, 0.6, 1.1);
    K.tyres(cx - 0.9, cz + 0.6, 3); K.tyres(cx - 0.9, cz - 0.4, 4); box(cx - 0.9, cz + 0.1, 0.4, 0.9, 1);
    const n = K.plane(2.4, 0.6, W2 - 0.16, 2.7, cz, -Math.PI / 2, D.neonMat('Garage Goals', '#ff3b3b')); n.renderOrder = 3; K.pool(1.4, W2 - 0.18, 2.7, cz, 0xff3b3b, 0.18, -Math.PI / 2);
    tag(cx + 0.2, cz - 1.5, Math.PI, tagOf('gfloor', 1));
  }
  // ---- a games corner between the sets: an arcade cabinet, a jukebox ----
  { const ax = -2.4, az = 1.4;
    for (const [x, c] of [[ax, 0x1b1b3a], [ax - 1.0, 0x5d2f1a]]) { const o = rot(x, az, 1); bx(0.7, 1.8, 0.7, 0, 0.9, 0, std(c, 0.5, 0.2), o); const s2 = K.plane(0.5, 0.5, 0, 1.25, 0.36, 0, c === 0x1b1b3a ? D.screenMat('game') : D.basic(0xff8a2a), o); void s2; }
    box(ax - 0.5, az, 0.9, 0.4, 1.8);
    tag(ax - 0.5, az - 1.0, Math.PI, tagOf('arcade', 1));
  }
  // ---- behind the counter: paint and flooring swatch boards, the brand's name ----
  { const z = D2 - 0.17;
    const sw = D.pic('swatch_paint', 256, 160, (c, W3, H3) => { c.fillStyle = '#f4f1ea'; c.fillRect(0, 0, W3, H3); const cols = ['#f7f5f0', '#d2c6b4', '#a3b394', '#8fa6bb', '#34425e', '#4a4a4e', '#9a4a34', '#9a6a44', '#c99a98', '#1f5c45', '#c4962c', '#b8562c']; cols.forEach((col, i) => { c.fillStyle = col; c.fillRect(14 + (i % 6) * 40, 30 + Math.floor(i / 6) * 62, 34, 52); }); c.fillStyle = '#1b1b1b'; c.font = '900 20px Arial'; c.textAlign = 'center'; c.fillText('PAINT & FINISHES', W3 / 2, 22); });
    K.plane(2.4, 1.5, -2.6, 1.9, z, Math.PI, sw);
    const fl = D.pic('swatch_floor', 256, 160, (c, W3, H3) => { c.fillStyle = '#f4f1ea'; c.fillRect(0, 0, W3, H3); const cols = ['#b88a5a', '#6e4a30', '#9c9286', '#c8975e', '#e9e6e0', '#a8a7a2', '#b8ab98', '#2b2b2e', '#d8d8d4', '#f08a80', '#8aa6f0', '#55576a']; cols.forEach((col, i) => { c.fillStyle = col; c.fillRect(14 + (i % 6) * 40, 30 + Math.floor(i / 6) * 62, 34, 52); }); c.fillStyle = '#1b1b1b'; c.font = '900 20px Arial'; c.textAlign = 'center'; c.fillText('FLOORING', W3 / 2, 22); });
    K.plane(2.4, 1.5, 6.6, 1.9, z, Math.PI, fl);
    K.plane(5, 0.7, 2.0, 3.3, z, Math.PI, D.signMat(`fbrand_${brand}`, [brand.toUpperCase(), 'DELIVERED & FITTED TODAY'], accent, '#ffffff', 512, 96, false, '900 40px Arial'));
  }
  // track lights over the room sets
  for (const [x, z] of [[-W2 + 4.6, -D2 + 3.8], [-W2 + 4.2, D2 - 2.4], [W2 - 5, -D2 + 3.4], [W2 - 3.4, 0.6]]) { K.pool(2.2, x, 0.04, z, 0xfff1d8, 0.1, 'up'); }
  D.bake(G);
  return G;
}
