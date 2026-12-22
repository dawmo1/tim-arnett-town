// The walk-in furniture stores (interiors.js kind 'furniture'; economy.js places them on the real stores' spots): a
// showroom floor of room sets with price tags (a living room, a bedroom, a dining set and a kitchen run, a garage corner,
// a games corner), paint and flooring swatches behind the counter. The clerk at the counter sells everything in
// furniture.js for the places you own. Parody names on real Quad Cities stores:
//   Smashley HomeStore      Ashley HomeStore, 4800 Elmore Avenue, Davenport, and 4500 16th Street, Moline
//   Slumberbland Furniture  Slumberland Furniture, 616 East Kimberly Road, Davenport
//   HomeBads                HomeGoods, Elmore Avenue at East Kimberly Road, Davenport
// Built with the shared fittings (fit.js, fitshop.js), like every other shop.
import * as THREE from 'three';
import * as D from './decor.js';
import * as fs from './fitshop.js';
import * as fb from './fitbiz.js';
import { CATS, catByKey, money } from './furniture.js';

// the storefront: [facade, awning, sign background] per brand (interiors.js LOOK)
export const BRANDS = {
  'Smashley HomeStore': [0xe9e3d8, 0xd9622b, '#d9622b'],
  'Slumberbland Furniture': [0xdfe3ea, 0x1f3a6b, '#1f3a6b'],
  HomeBads: [0xf0ece4, 0x6a2a7a, '#6a2a7a'],
};
const tagOf = (k, oi) => { const c = CATS[catByKey.get(k)], o = c.o[oi]; return [o[0].replace(/"/g, ''), money(o[1])]; };

// furnish(g, w, d, store, box, F): g = the room's group (local -z is the door wall, the door at x = 0), box(lx, lz, hx, hz,
// h) a solid, F = the room's fittings (fit.js). The counter runs along the back right (interiors.js), front at d / 2 - 3.
export function furnish(g, w, d, store, box, F) {
  const W2 = w / 2, D2 = d / 2, PI = Math.PI, brand = BRANDS[store.name] ? store.name : 'Smashley HomeStore', accent = BRANDS[brand][2], ac = BRANDS[brand][1], K = D.kit(g);
  // the aisle from the door to the counter: carpet with a steel edge, the sets on oak and carpet islands either side
  F.box(0, 0.006, -1.4, 2.4, 0.012, d - 3.4, 'carpetDeep', 0x4a4e55, { bevel: 0.003 }); for (const s of [-1, 1]) F.box(s * 1.21, 0.007, -1.4, 0.03, 0.014, d - 3.4, 'steel', null, { bevel: 0 });
  // an island: its floor, a back panel standing behind it (at local z = -hz) painted, with a skirting and a picture on it
  const island = (x, z, ry, hx, hz, floor, wall, H = 2.35) => F.at(x, z, ry, () => {
    F.box(0, 0.018, 0, hx * 2, 0.036, hz * 2, floor[0], floor[1], { bevel: 0.006 });
    if (wall) { F.box(0, H / 2, -hz, hx * 2, H, 0.1, wall[0], wall[1], { bevel: 0.004 }).box(0, 0.1, -hz + 0.055, hx * 2, 0.13, 0.024, 'wood', 0xf0ece2, { bevel: 0.004 }).box(0, H + 0.02, -hz, hx * 2 + 0.05, 0.05, 0.15, 'wood', 0xf0ece2, { bevel: 0.006 }); F.block(0, -hz, hx, 0.05, H); }
  });
  // a price tag on a little stand: lines of text
  const tag = (x, z, ry, lines) => {
    F.at(x, z, ry, () => F.cyl(0, 0.045, 0, 0.13, 0.02, 'steel', 0x3a3d42, { seg: 22 }).cyl(0, 0.48, 0, 0.012, 0.86, 'steel', 0x3a3d42, { seg: 8 }).box(0, 0.98, 0, 0.5, 0.31, 0.02, 'powder', 0x2a2c31, { rx: -0.3, bevel: 0.006 }));
    const o = new THREE.Group(); o.position.set(x, 0, z); o.rotation.y = ry; g.add(o); const t = K.plane(0.46, 0.276, 0, 0.984, 0.0145, 0, D.signMat(`ftag_${lines.join('_')}`, lines, '#ffffff', '#1b1b1b', 200, 120, false, '900 26px Arial'), o); t.rotation.x = -0.3;
  };
  const pic = (x, y, z, ry, wd, h, k) => { const o = new THREE.Group(); o.position.set(x, 0, z); o.rotation.y = ry; g.add(o); D.framed(D.kit(o), wd, h, 0, y, 0, 0, k, 0x1b1b1b); };
  const spots = (x, z, n, dx) => { for (let i = 0; i < n; i++) F.spot(x + (i - (n - 1) / 2) * dx, 4.1, z, 0xffe9c8, 0.9); };
  // ---- a living room set, front left ----
  { const cx = -W2 + 4.6, cz = -D2 + 3.6;
    island(cx - 0.2, cz, 0, 3.1, 2.25, ['woodFloor', 0x8a6844], ['plaster', 0x4f6a5c]);
    F.box(cx, 0.045, cz + 0.2, 3.4, 0.016, 2.4, 'carpetDeep', 0xb8a894, { bevel: 0.004 }).box(cx, 0.047, cz + 0.2, 2.9, 0.018, 1.9, 'carpetDeep', 0x8a3a30, { bevel: 0.003 });
    F.at(cx, cz + 1.4, PI, () => fs.sofa(F, 2.6, 0x7a4526, true, 0xd9b48a), 0.036); box(cx, cz + 1.4, 1.3, 0.45, 0.8); F.at(cx - 1.9, cz + 0.1, PI / 2, () => fs.sofa(F, 1.8, 0x1f5c45, false, 0xe0c890), 0.036); box(cx - 1.9, cz + 0.1, 0.45, 0.9, 0.8);
    F.at(cx, cz - 0.1, 0, () => { fs.lowTable(F, 1.1, 0.6, 0.42, 'wood', 0x5a3824); fs.vase(F, 0.2, 0.42, 0, 0xe8e2d6); F.box(-0.25, 0.435, 0.05, 0.28, 0.03, 0.2, 'fabric', 0xb84a3a, { ry: 0.2, bevel: 0.004 }).box(-0.24, 0.46, 0.05, 0.24, 0.02, 0.17, 'fabric', 0xe8e2d4, { ry: 0.05, bevel: 0.004 }); }, 0.054); box(cx, cz - 0.1, 0.55, 0.3, 0.5);
    F.at(cx, cz - 1.75, 0, () => { fs.mediaUnit(F, 1.7, 0x6b4a30); fs.tvSet(F, 1.02, 1.4); }, 0.036); K.plane(1.34, 0.75, cx, 1.056, cz - 1.774, 0, D.screenMat('news')); box(cx, cz - 1.7, 0.85, 0.3, 1.4);
    fs.plant(F, cx + 1.7, cz - 1.7, 1.3); fs.floorLamp(F, cx - 2.2, cz + 1.45); box(cx + 1.7, cz - 1.7, 0.22, 0.22, 1); pic(cx - 1.9, 1.6, cz - 2.19, 0, 0.8, 1.0, 3); pic(cx + 2.3, 1.6, cz - 2.19, 0, 0.6, 0.8, 7);
    tag(cx + 1.6, cz + 1.75, 0, tagOf('sofa', 1)); tag(cx - 1.9, cz + 1.95, 0, tagOf('sofa', 4)); spots(cx, cz - 0.6, 3, 1.7); spots(cx, cz + 1.5, 2, 2);
  }
  // ---- a bedroom set, back left: the headboard to the back wall ----
  { const cx = -W2 + 4.2, cz = D2 - 2.0, wb = 1.9, l = 2.1;
    F.box(cx, 0.018, cz - 0.25, 6.0, 0.036, 3.5, 'carpetDeep', 0xc9bda8, { bevel: 0.005 }).box(cx, 1.3, D2 - 0.17, 6.0, 2.6, 0.05, 'plaster', 0x5a6a80, { bevel: 0 }); for (let i = 0; i < 7; i++) F.box(cx - 2.7 + i * 0.9, 1.3, D2 - 0.21, 0.05, 2.5, 0.03, 'wood', 0x66788e, { bevel: 0.006 }); F.box(cx, 2.62, D2 - 0.2, 6.05, 0.06, 0.1, 'wood', 0xf0ece2);
    F.at(cx, cz, PI, () => fs.bed(F, wb, 0x23405c, 0x2a3c58, 0xf4f1ea), 0.036); for (const s of [-1, 1]) F.at(cx + s * (wb / 2 + 0.36), cz + l / 2 - 0.3, PI, () => { fs.nightstand(F, 0, 0, 0x5a3a26); fs.tableLamp(F, 0, 0.56, 0); }, 0.036);
    box(cx, cz, wb / 2 + 0.7, l / 2, 0.8); F.at(-W2 + 0.55, 1.0, PI / 2, () => fs.wardrobe(F, 1.6, 2.2, 0.6, 0xeae5da)); box(-W2 + 0.6, 1.0, 0.3, 0.8, 2.2); // a wardrobe on the side wall
    F.at(cx + 2.5, cz + 0.7, PI, () => fs.floorMirror(F, 0x5a3a26), 0.036); F.at(cx - 2.3, cz - 0.9, PI * 0.75, () => fs.armchair(F, 0xb9826a), 0.036); box(cx - 2.3, cz - 0.9, 0.36, 0.36, 0.8);
    tag(cx + 1.8, cz - 1.6, PI, tagOf('bed', 3)); spots(cx, cz - 0.3, 3, 1.8);
  }
  // ---- a dining set and a kitchen run, front right ----
  { const cx = W2 - 5.0, cz = -D2 + 3.4, kx = W2 - 0.5, kz = -D2 + 3.2, len = 3.4;
    F.box(W2 - 3.3, 0.018, cz - 0.1, 6.2, 0.036, 4.6, 'tileStone', 0xc8c0b0, { bevel: 0.005 }).box(W2 - 0.18, 1.4, cz - 0.1, 0.05, 2.8, 4.6, 'plaster', 0xe6e0d2, { bevel: 0 });
    F.at(cx, cz, 0, () => fs.tableTop(F, 1.8, 0.9, 0.76, 'wood', 0x7a5232), 0.036); for (const s of [-1, 1]) for (const ox of [-0.45, 0.45]) F.at(cx + ox, cz + s * 0.72, s > 0 ? PI : 0, () => fs.dining(F, 0x2a2320, 0xb8862e), 0.036); fs.vase(F, cx, 0.82, cz, 0x3a6a7a);
    for (const [x, q] of [[-0.45, 1], [0.45, 1], [-0.45, -1], [0.45, -1]]) F.cyl(cx + x, 0.825, cz + q * 0.27, 0.13, 0.012, 'tile', 0xf4f1ea, { seg: 26 }).cyl(cx + x, 0.833, cz + q * 0.27, 0.09, 0.01, 'tile', 0x3a6a7a, { seg: 24 });
    box(cx, cz, 0.95, 0.95, 1); fs.linearPendant(F, cx, 1.95, cz, 4.1, 1.3);
    F.at(kx, kz, -PI / 2, () => fs.kitchen(F, len, 0x2b3a55, 0x2b3a55, true, true), 0.036); box(kx, kz + 0.4, 0.35, len / 2 + 0.85, 2);
    tag(cx - 1.5, cz - 1.0, PI * 0.9, ['Dining set', '$2,400']); tag(kx - 1.0, kz - 2.2, PI, tagOf('kitchen', 3)); spots(cx + 0.6, cz - 1, 3, 1.6); spots(cx + 2.4, cz + 1.2, 2, 1.4);
  }
  // ---- the garage corner, right middle: an epoxy floor sample, a red tool chest, a tyre rack, a neon sign ----
  { const cx = W2 - 3.4, cz = 0.6;
    F.box(cx + 0.9, 0.012, cz, 5.0, 0.024, 2.7, 'concrete', 0x8c2a26, { bevel: 0.004 }); for (const s of [-1, 1]) F.box(cx + 0.9, 0.013, cz + s * 1.36, 5.06, 0.026, 0.05, 'powder', 0xf2c21b, { bevel: 0 });
    F.box(W2 - 0.18, 1.45, cz, 0.05, 2.9, 2.75, 'corrugated', 0x9aa0a6, { bevel: 0 }); F.at(W2 - 0.5, cz, -PI / 2, () => fs.toolChest(F, 1.3, 0xb3261e), 0.024); box(W2 - 0.5, cz, 0.3, 0.65, 1.1);
    for (const [q, n] of [[0.62, 3], [-0.42, 4]]) for (let i = 0; i < n; i++) fs.tyre(F, cx - 0.9, 0.024 + i * 0.205, cz + q); box(cx - 0.9, cz + 0.1, 0.4, 0.9, 1); fs.floorJack(F, cx + 0.5, cz - 0.6, 0.5); fs.compressor(F, cx + 1.7, cz + 0.95, PI);
    const n = K.plane(2.4, 0.6, W2 - 0.2, 2.45, cz, -PI / 2, D.neonMat('Garage Goals', '#ff3b3b')); n.renderOrder = 3; K.pool(1.4, W2 - 0.198, 2.45, cz, 0xff3b3b, 0.18, -PI / 2);
    tag(cx + 0.2, cz - 1.7, PI, tagOf('gfloor', 1)); spots(cx + 0.6, cz, 3, 1.6);
  }
  // ---- a games corner between the sets: an arcade cabinet, a jukebox ----
  { const ax = -2.4, az = 1.4;
    F.box(ax - 0.5, 0.012, az, 2.5, 0.024, 1.9, 'carpet', 0x2a2440, { bevel: 0.004 }); F.at(ax, az, PI, () => fb.arcade(F), 0.024); fs.jukebox(F, ax - 1.0, az, PI);
    box(ax - 0.5, az, 0.9, 0.4, 1.8); tag(ax - 0.5, az - 1.15, PI, tagOf('arcade', 1)); spots(ax - 0.5, az - 0.7, 2, 1);
  }
  // ---- behind the counter: paint and flooring swatch boards, the brand's name ----
  { const z = D2 - 0.15, chip = (x, y, c, nm) => F.box(x, y, z - 0.045, 0.3, 0.3, 0.02, nm || 'plaster', c, { bevel: 0.004 });
    for (const x of [-2.4, 6.6]) F.box(x, 1.75, z - 0.018, 2.4, 1.6, 0.035, 'wood', 0xe9e4d8, { bevel: 0.006 });
    [0xf7f5f0, 0xd2c6b4, 0xa3b394, 0x8fa6bb, 0x34425e, 0x4a4a4e, 0x9a4a34, 0x9a6a44, 0xc99a98, 0x1f5c45, 0xc4962c, 0xb8562c, 0xe6d8b8, 0x6a8a9a, 0x7a3a4a].forEach((c, i) => chip(-3.24 + (i % 5) * 0.42, 2.25 - Math.floor(i / 5) * 0.42, c));
    [['woodFloor'], ['parquet'], ['planks'], ['wood', 0x6e4a30], ['marble'], ['marbleDark'], ['tile'], ['tileStone'], ['checker'], ['terrazzo'], ['concrete'], ['carpet', 0x55576a], ['tileSmall'], ['carpetDeep', 0x8a6a4a], ['brick']].forEach(([n, c], i) => chip(5.76 + (i % 5) * 0.42, 2.25 - Math.floor(i / 5) * 0.42, c ?? null, n));
    F.box(2.0, 3.25, z - 0.02, 5.1, 0.8, 0.036, 'powder', ac, { bevel: 0.01 }); K.plane(5, 0.7, 2.0, 3.25, z - 0.042, PI, D.signMat(`fbrand_${brand}`, [brand.toUpperCase(), 'DELIVERED & FITTED TODAY'], accent, '#ffffff', 512, 72, false, '900 40px Arial'));
  }
}
