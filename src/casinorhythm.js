// The floor of the Rhythm Ditty Casino Resort (Elmore Ave; the building outside: rhythmsite.js), 400 m under its doors
// like the Belle's: a tall modern room round a bar with a piano keyboard for a front, a chandelier of glass drops over
// it, ribbons of light flowing over the ceiling, a stage with a band, a high limit room behind a wooden portal, slot
// machines round columns, the table pit. Room coordinates: x -27..27, z -20 (the doors)..20 (the cage), metres.
// Registered in interiors.js LAYOUTS under the store's `layout`. NEW_GAMES are the places of the newer
// games (fitcasino2.js), put there by newGames().
import * as THREE from 'three';
import { Fit, seed } from './fit.js';
import * as fs from './fitshop.js';
import * as fb from './fitbiz.js';
import * as fc from './fitcasino.js';
import * as fc2 from './fitcasino2.js';
import { STORY } from './story/mode.js';
import { LAYOUTS } from './interiors.js';
import { rhythmLed, RHYTHM_NAME } from './rhythmsite.js';

const PI = Math.PI, W = 54, D = 40, W2 = W / 2, D2 = D / 2, H = 6, IN = 0.15;
const CHROME = 0xc9cdd1, WOOD = 0x8a4a26, DARK = 0x15182a, VIOLET = 0x4a1f8a, ORANGE = 0xd8692a;
// Where new games go (centre; players on the -z side of a table): four table pads 4 x 3 m with walking room all round,
// a run of wall 8 m long for machines (their backs on the wall, fronts facing +z), and a lounge corner 5 x 5 m.
export const NEW_GAMES = {
  tables: [[17, -12], [23, -12], [23, -6.5], [23, -1]],
  machines: { x0: 13, x1: 21, z: -D2 + IN, ry: 0 },
  lounge: { x: -24, z: 4.6, w: 5, d: 5 },
};
const keepM = (m) => { m.userData.keep = true; m.userData.shared = true; return m; };
let A = null;
function assets() { // what every visit shares: the carpet, the jackpot board, the record, the beams, the light materials
  if (A) return A;
  const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); f(x, c); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.keep = true; return [t, x]; };
  const [carpet] = cv(512, 512, (x) => { // 6 m of it: broad waves running along the room, gold lines between them
    const C = ['#141a3c', '#43123a', '#1c2558', '#571a34', '#26144a', '#161d46'];
    const wave = (y, k) => { x.beginPath(); for (let i = 0; i <= 64; i++) { const X = i * 8, Y = y + Math.sin((i / 64) * 2 * PI + k) * 34 + Math.sin((i / 64) * 4 * PI + k * 2) * 10; i ? x.lineTo(X, Y) : x.moveTo(X, Y); } };
    for (let r = -2; r < 8; r++) { const y = r * 85.333; wave(y, 0); x.lineTo(512, y + 240); x.lineTo(0, y + 240); x.closePath(); x.fillStyle = C[(r + 6) % 6]; x.fill(); }
    for (let r = -2; r < 8; r++) { const y = r * 85.333; for (const [o, w, c] of [[0, 3.4, '#a87a38'], [11, 1.8, '#b05a2c'], [19, 1.2, '#6d7bc0']]) { wave(y + o, 0); x.strokeStyle = c; x.lineWidth = w; x.stroke(); } }
    const note = (X, Y, s, c) => { x.fillStyle = x.strokeStyle = c; for (const q of [0, 20 * s]) { x.beginPath(); x.ellipse(X + q, Y, 7 * s, 5 * s, -0.4, 0, 7); x.fill(); x.fillRect(X + q + 4.6 * s, Y - 32 * s, 2.4 * s, 32 * s); } x.fillRect(X + 4.6 * s, Y - 34 * s, 22.4 * s, 6 * s); };
    note(90, 110, 0.9, 'rgba(210,160,90,.55)'); note(330, 282, 0.9, 'rgba(210,160,90,.5)'); note(210, 452, 0.9, 'rgba(210,160,90,.5)');
    for (let i = 0; i < 15000; i++) { x.fillStyle = i % 2 ? 'rgba(230,220,255,.045)' : 'rgba(0,0,0,.1)'; x.fillRect((i * 193) % 512, (i * 71 + (i >> 3)) % 512, 2, 3); }
  });
  carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping;
  const [rec] = cv(512, 512, (x) => { x.fillStyle = '#0b0b0e'; x.fillRect(0, 0, 512, 512); for (let r = 90; r < 250; r += 3.2) { x.strokeStyle = r % 32 < 3.2 ? '#2c2c36' : '#18181e'; x.lineWidth = 1.4; x.beginPath(); x.arc(256, 256, r, 0, 7); x.stroke(); } const g = x.createConicGradient(0.4, 256, 256); for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, i % 4 === 1 ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(256, 256, 252, 0, 7); x.fill();
    x.fillStyle = '#d8692a'; x.beginPath(); x.arc(256, 256, 84, 0, 7); x.fill(); x.strokeStyle = '#ffe2b0'; x.lineWidth = 3; x.beginPath(); x.arc(256, 256, 76, 0, 7); x.stroke(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '900 30px "Barlow Condensed", Arial'; x.fillText('RHYTHM DITTY', 256, 218); x.font = '700 19px "Barlow Condensed", Arial'; x.fillText('SIDE A · 33⅓', 256, 312); x.fillStyle = '#0b0b0e'; x.beginPath(); x.arc(256, 256, 9, 0, 7); x.fill(); });
  const [jpT, jpX] = cv(768, 160, () => {}), [beamT] = cv(4, 64, (x) => { const q = x.createLinearGradient(0, 0, 0, 64); q.addColorStop(0, '#fff'); q.addColorStop(0.4, '#666'); q.addColorStop(1, '#000'); x.fillStyle = q; x.fillRect(0, 0, 4, 64); });
  const beam = new THREE.ConeGeometry(0.85, 5, 18, 1, true); beam.translate(0, -2.5, 0); beam.userData.keep = true;
  const disc = new THREE.CircleGeometry(1, 64); disc.userData.keep = true;
  A = { carpet: keepM(new THREE.MeshStandardMaterial({ map: carpet, roughness: 1, vertexColors: true })), rec: keepM(new THREE.MeshStandardMaterial({ map: rec, roughness: 0.35, metalness: 0.15 })), jpT, jpX, jp: keepM(new THREE.MeshBasicMaterial({ map: jpT })), beam, disc,
    beams: [0x4a7dff, 0xc040ff, 0xff4f9a, 0x40e0c0].map((c) => keepM(new THREE.MeshBasicMaterial({ color: c, map: beamT, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))), led: keepM(rhythmLed(0.12)) };
  return A;
}
// any shape as a light (into the Fit's glowing pile), one colour or col(x, y, z)
function glow(F, g, x, y, z, col, ry = 0) {
  const S = F.gl, k = S.n, P = g.attributes.position, N = g.attributes.normal, [u, v] = F.whiteUV(), I = g.index, one = typeof col === 'function' ? null : F.rgb(col);
  F.at(x, z, ry, () => { for (let i = 0; i < P.count; i++) S.vert(F.pt(P.getX(i), P.getY(i), P.getZ(i)), F.dir(N.getX(i), N.getY(i), N.getZ(i)), u, v, one || F.rgb(col(P.getX(i), P.getY(i), P.getZ(i))), 1); }, y);
  if (I) for (let i = 0; i < I.count; i++) S.I.push(k + I.getX(i)); else for (let i = 0; i < P.count; i++) S.I.push(k + i);
  return F;
}
// a low-backed swivel chair, front +z (lighter than the Belle's: there are a lot of them)
function chair(F, x, z, ry, col = ORANGE, h = 0.58) {
  F.at(x, z, ry, () => { F.cyl(0, 0.012, 0, 0.2, 0.024, 'steel', CHROME, { seg: 12 }).cyl(0, h / 2, 0, 0.026, h - 0.04, 'steel', CHROME, { seg: 5 }).cyl(0, h, 0, 0.225, 0.09, 'leather', col, { seg: 12, r2: 0.205 });
    F.geo(new THREE.CylinderGeometry(0.24, 0.225, 0.3, 6, 1, false, PI * 0.68, PI * 0.64), 0, h + 0.2, 0.02, 'leather', col).geo(new THREE.CylinderGeometry(0.21, 0.195, 0.3, 6, 1, false, PI * 0.68, PI * 0.64).scale(-1, 1, 1), 0, h + 0.2, 0.02, 'leather', col, { rx: 0 }); });
}
// a row of upholstered backs on a plinth, front +z; ropes on posts from -l to l; a slat of wood standing against a wall (only the faces you can see). All kept light: there are a lot of them
function settee(F, w, col) { F.box(0, 0.15, -0.02, w - 0.06, 0.28, 0.56, 'powder', 0x14141a, { bevel: 0 }).box(0, 0.38, 0.03, w, 0.18, 0.66, 'leather', col, { bevel: 0.018 }); const n = Math.max(2, Math.round(w / 0.62)); for (let i = 0; i < n; i++) F.box(-w / 2 + ((i + 0.5) * w) / n, 0.78, -0.24, w / n - 0.006, 0.66, 0.15, 'leather', col, { bevel: 0.018 }); F.box(0, 1.13, -0.25, w + 0.02, 0.04, 0.17, 'steel', 0xc9a45a, { bevel: 0 }); }
function ropes(F, l, z, n, col) { for (let i = 0; i < n; i++) { const x = -l + 2 * l * i / (n - 1); F.cyl(x, 0.014, z, 0.15, 0.028, 'steel', 0xd9b45a, { seg: 14 }).cyl(x, 0.49, z, 0.022, 0.94, 'steel', 0xd9b45a, { seg: 8 }).ball(x, 0.985, z, 0.04, 'steel', 0xd9b45a, { seg: 8, seg2: 6 }); if (i) { const a = x - 2 * l / (n - 1); F.tube([[a, 0.87, z], [a + (x - a) * 0.25, 0.73, z], [(a + x) / 2, 0.67, z], [a + (x - a) * 0.75, 0.73, z], [x, 0.87, z]], 0.02, 'fabric', col, 8, 5); } } }
function slat(F, u, y, z, w, h, d, col) { const a = w / 2, b = h / 2, g = new THREE.BufferGeometry(), P = [], N = [], X = [], q = (p, n) => { const k = P.length / 3; for (const v of p) { P.push(...v); N.push(...n); } X.push(k, k + 1, k + 2, k, k + 2, k + 3); }; q([[-a, -b, d], [a, -b, d], [a, b, d], [-a, b, d]], [0, 0, 1]); q([[-a, -b, 0], [-a, -b, d], [-a, b, d], [-a, b, 0]], [-1, 0, 0]); q([[a, -b, d], [a, -b, 0], [a, b, 0], [a, b, d]], [1, 0, 0]); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(X); return F.geo(g, u, y, z, 'wood', col); }
// a wooden "tree": a round column whose slats lean out into the ceiling
function tree(F, x, z) {
  F.cyl(x, 0.12, z, 0.55, 0.24, 'marbleDark', null, { seg: 28 }).cyl(x, 2.1, z, 0.36, 3.8, 'wood', WOOD, { seg: 22 }); glow(F, new THREE.TorusGeometry(0.4, 0.02, 6, 28).rotateX(PI / 2), x, 0.27, z, 0x7a5cff);
  for (let i = 0; i < 14; i++) { const a = i * PI / 7, s = Math.sin(a), c = Math.cos(a); F.tube([[x + s * 0.37, 0.3, z + c * 0.37], [x + s * 0.38, 3, z + c * 0.38], [x + s * 0.62, 4.6, z + c * 0.62], [x + s * 1.75, H - 0.04, z + c * 1.75]], 0.045, 'wood', i % 2 ? 0x9a5630 : 0x74391c, 7, 5); }
  glow(F, new THREE.TorusGeometry(1.15, 0.03, 6, 36).rotateX(PI / 2), x, H - 0.55, z, 0xffb060); return F.lamp(x, 4.6, z, 0xffb878, 0.7, 2.6);
}
// a grand piano, keys towards +z
function grand(F) {
  const s = new THREE.Shape(); s.moveTo(-0.76, 0); s.lineTo(0.76, 0); s.lineTo(0.76, -0.5); s.bezierCurveTo(0.7, -1.0, 0.2, -0.95, 0.12, -1.45); s.bezierCurveTo(0.05, -1.95, -0.7, -2.0, -0.76, -1.5); s.closePath();
  const ex = (d) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 12 }).rotateX(PI / 2).scale(1, 1, -1).rotateZ(PI);
  void ex; const body = (d) => { const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 12 }); g.rotateX(-PI / 2); const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, -P.getZ(i)); const I = g.index; if (!I) for (let i = 0; i < P.count; i += 3) { for (const at of [g.attributes.position, g.attributes.normal]) { const a = [at.getX(i), at.getY(i), at.getZ(i)]; at.setXYZ(i, at.getX(i + 1), at.getY(i + 1), at.getZ(i + 1)); at.setXYZ(i + 1, ...a); } } g.computeVertexNormals(); return g; };
  F.geo(body(0.3), 0, 0.66, 0, 'powder', 0x0b0b0e).geo(body(0.02), 0, 1.62, 0, 'powder', 0x0b0b0e, { rz: 0.42 }).box(0, 0.73, 0.16, 1.5, 0.12, 0.34, 'powder', 0x0b0b0e, { bevel: 0.01 }).box(0, 0.795, 0.17, 1.24, 0.012, 0.15, 'powder', 0xf6f4ee, { bevel: 0 });
  F.nb = true; for (let i = 0; i < 25; i++) if (i % 7 !== 2 && i % 7 !== 6) F.box(-0.59 + i * 0.049, 0.806, 0.13, 0.02, 0.014, 0.085, 'powder', 0x08080a, { bevel: 0 }); F.nb = false;
  for (const [x, z] of [[-0.62, 0.1], [0.62, 0.1], [-0.35, -1.55]]) F.cyl(x, 0.33, z, 0.05, 0.66, 'powder', 0x0b0b0e, { seg: 10 }); F.rod([0.62, 0.95, -0.4], [0.5, 1.5, -0.4], 0.012, 'steel', 0xd9b45a, 6);
  F.box(0, 0.5, 0.75, 0.75, 0.08, 0.34, 'leather', 0x17171a, { bevel: 0.018 }); for (const a of [-0.3, 0.3]) for (const b of [0.62, 0.88]) F.cyl(a, 0.23, b, 0.02, 0.46, 'powder', 0x0b0b0e, { seg: 6 });
  return F.block(0, -0.7, 0.75, 0.9, 1);
}
function drums(F, col = 0x6a2fd0) {
  const drum = (x, y, z, r, h, o) => { F.cyl(x, y, z, r, h, 'powder', col, { seg: 16, ...o }).cyl(x, y, z, r * 0.985, h + 0.02, 'powder', 0xf2f0ea, { seg: 16, ...o }); for (const s of [-1, 1]) F.geo(new THREE.TorusGeometry(r, 0.012, 4, 16).rotateX(PI / 2).translate(0, s * h / 2, 0), x, y, z, 'steel', CHROME, o); };
  drum(0, 0.3, 0.25, 0.29, 0.4, { rx: PI / 2 }); for (const x of [-0.2, 0.2]) drum(x, 0.74, 0.12, 0.15, 0.2, { rx: 0.3 }); drum(0.5, 0.42, -0.15, 0.21, 0.36); drum(-0.42, 0.58, -0.2, 0.18, 0.14);
  for (const [x, y, z, r] of [[-0.75, 0.95, 0.1, 0.19], [-0.55, 1.25, 0.35, 0.22], [0.6, 1.25, 0.35, 0.25]]) F.cyl(x, y / 2, z, 0.012, y, 'steel', CHROME, { seg: 6 }).geo(new THREE.ConeGeometry(r, 0.03, 20), x, y, z, 'steel', 0xd9b45a, { rx: 0.12 });
  F.cyl(0, 0.24, -0.55, 0.16, 0.08, 'leather', 0x17171a, { seg: 16 }).cyl(0, 0.1, -0.55, 0.02, 0.2, 'steel', CHROME, { seg: 6 }); return F.block(0, 0, 0.7, 0.5, 0.9);
}
const micStand = (F, x, z) => { F.cyl(x, 0.012, z, 0.14, 0.024, 'steel', 0x26282b, { seg: 16 }).cyl(x, 0.74, z, 0.011, 1.45, 'steel', 0x3a3d42, { seg: 6 }).ball(x, 1.5, z + 0.03, 0.035, 'steel', 0x6a6e74, { seg: 10, seg2: 8 }).cyl(x, 1.42, z + 0.02, 0.018, 0.14, 'powder', 0x111113, { seg: 8, rx: 0.3 }); };
// the cage: a white stone counter with lit edges and slatted wood, glass windows over it. 10 long, customers on +z
function cashDesk(F, L) {
  F.box(0, 0.07, 0, L - 0.2, 0.14, 0.8, 'powder', 0x0b0c14, { bevel: 0 }).box(0, 0.6, 0, L, 0.94, 0.86, 'wood', 0x5a2c16, { bevel: 0.01 }).box(0, 1.12, 0.02, L + 0.1, 0.09, 1.06, 'marble', 0xf2f0ee, { bevel: 0.018 }); F.glowBox(0, 1.055, 0.5, L, 0.025, 0.02, 0x8a5cff);
  for (let i = 0; i < 60; i++) slat(F, -L / 2 + (i + 0.5) * L / 60, 0.6, 0.43, 0.09, 0.9, 0.047, [0x9a5630, 0x8a4a26, 0x74391c][i % 3]);
  const w = L / 4; for (let i = 0; i <= 4; i++) { const x = -L / 2 + i * w; F.box(x, 2.1, 0, 0.1, 1.9, 0.14, 'steel', CHROME, { bevel: 0.01 }); } F.box(0, 3.1, 0, L + 0.1, 0.16, 0.26, 'wood', WOOD, { bevel: 0.018 });
  for (let i = 0; i < 4; i++) { const x = -L / 2 + (i + 0.5) * w; F.pane(x, 2.2, 0, w - 0.1, 1.6).box(x, 1.4, 0, w - 0.1, 0.03, 0.04, 'steel', CHROME, { bevel: 0 }).box(x, 1.172, 0.12, 0.5, 0.014, 0.34, 'steel', 0x3a3d42, { bevel: 0.004 }); F.glowBox(x, 2.86, 0.03, 0.5, 0.14, 0.03, i === 3 ? 0xff5a4a : 0x59e08a); F.lamp(x, 2.7, 0.8, 0xfff0dc, 0.4, 1.8); for (let k = 0; k < 6; k++) fc.chips(F, x - 0.75 + (k % 3) * 0.05, 1.166, -0.25 + Math.floor(k / 3) * 0.05, 18, [0xc62828, 0x1f5fc0, 0x2e8a3a, 0x1a1a1c, 0x7a2fa0, 0xf0b428][(k + i) % 6], 0.023); }
  return F.block(0, 0, L / 2, 0.43, 1.15);
}
// ---------- what stands on the new games' places until they do: a rug and planters behind ropes ----------
// the newer games (fitcasino2.js) on those places. q: { g, K, rnd, table (the lamp over one), spot, person, guest, dealer, cb }
function newGames(F, q) {
  const { g, K, rnd, table, spot, person, guest, dealer, cb } = q, T = NEW_GAMES.tables, S = fc2.SPOTS;
  const put = ([x, z], fn, act, hx, oz, name, col, crew, folk) => {
    F.at(x, z, 0, () => fn(F, rnd)); table(x, z + oz); cb(x, z + oz, 1, 0, hx, 0.85, 1.15); spot(x + S[act][0], z + S[act][1], 1.7, act, 0);
    for (const [u, v] of crew) person(dealer(), x + u, z + v, PI, 'chat'); for (const [u, v, h] of folk) guest(0.5, x + u, z + v, h, 'stand');
    K.neon(g, name, col, 2.6, x, 4.25, z + oz, PI);
  };
  put([T[3][0], T[3][1]], fc2.crapsTable, 'craps', 1.85, 0, 'Craps', '#ff5a4a', [[-0.75, 1.3], [0.75, 1.3]], [[-1.45, -1.3, 0.3], [1.45, -1.3, -0.3], [-2.3, 0, PI / 2]]);
  put([T[0][0], T[0][1] + 0.6], fc2.threeCardTable, 'threecard', 1.7, -0.8, 'Three Card', '#59c8ff', [[0, 0.6]], [[-1.72, -1.38, 0.9]]);
  put([T[1][0], T[1][1] + 0.6], fc2.baccaratTable, 'baccarat', 1.95, -0.8, 'Baccarat', '#ffc04a', [[0, 0.6]], [[1.9, -1.4, -0.9]]);
  const m = NEW_GAMES.machines; for (let i = 0; i < 7; i++) { const x = m.x0 + 1 + i, z = m.z + 0.34; F.at(x, z, 0, () => fc2.videoPoker(F, i)); fc.chair(F, x, z + 0.98, PI, i % 2 ? ORANGE : VIOLET); spot(x, z + 1.15, 0.95, 'videopoker', PI); }
  cb((m.x0 + m.x1) / 2, m.z + 0.34, 1, 0, 3.5, 0.36, 1.4); K.neon(g, 'Video Poker', '#a08aff', 3.2, (m.x0 + m.x1) / 2, 2.6, m.z + 0.08, 0); for (const v of [2.42, 2.78]) F.box((m.x0 + m.x1) / 2, v, m.z + 0.03, 3, 0.02, 0.08, 'steel', CHROME, { bevel: 0 });
  // the two lounges, their screens on the wall: x, z, which way the screen's back faces (its +z)
  for (const [x, z, ry, fn, which, act, hx, oz, hz, back] of [[-W2 + IN + 0.32, NEW_GAMES.lounge.z, -PI / 2, fc2.raceLounge, 'race', 'races', 2.05, -1.12, 0.3, 2.1], [W2 - IN - 0.32, T[2][1], PI / 2, fc2.kenoLounge, 'keno', 'keno', 1.8, -0.72, 0.32, 1.9]]) {
    const c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c]; F.at(x, z, ry, () => fn(F)); fc2.liveScreens(g, which, x, z, ry);
    cb(...P(0, oz), c, -s, hx, hz, 1.2); cb(...P(0, 0.12), c, -s, back, 0.2, 3.4); spot(...P(...S[act]), 1.8, act, ry); guest(0.7, ...P(which === 'race' ? 1.65 : 1.2, S[act][1] - 0.15), ry, 'stand');
  }
}

LAYOUTS.rhythm = function* rhythm(store, x, y, z, rot, under, bare, K) {
  const a = assets(), sh = K.shared(), g = new THREE.Group(); g.position.set(x, y, z); g.visible = false; K.scene.add(g); g.name = 'shop:casino';
  const F = new Fit(), I = new Fit(), rnd = seed(77), boxes = [], people = [], spots = [], seats = []; I.share(F);
  const cb = (lx, lz, ux, uz, hu, hv, h) => boxes.push(K.makeBox(x + lx, z + lz, ux, uz, hu, hv, y - 1, h + 1)), solid = (lx, lz, hx, hz, h) => cb(lx, lz, 1, 0, hx, hz, h);
  const spot = (lx, lz, r, act, h) => spots.push({ x: x + lx, z: z + lz, r, act, h }), seat = (lx, lz, h, pose) => seats.push({ x: x + lx, z: z + lz, h, pose });
  const person = (look, px, pz, h, pose, up = 0) => { const ch = K.makeCharacter(look); g.add(ch.g); K.placeCharacter(ch, px, up, pz, h); const p = { ch, x: x + px, z: z + pz, lx: px, lz: pz, h, pose, y: y + up }; people.push(p); return p; };
  const guest = (p, ...q) => { if (Math.random() < p && people.length < 21) return person(K.randomLook(), ...q); return null; };
  const staff = (skin, hair, top = 0xffffff) => [skin, top, 0x111111, hair, 8 | 64];
  const add = (geo, m, px, py, pz, ry = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.rotation.y = ry; g.add(o); return o; };
  // ---- the room
  F.shell({ w: W - 0.3, d: D - 0.3, h: H, floor: null, wall: ['plaster', 0x43508e], ceil: ['plaster', 0x323c70], dado: [1.1, 'wood', 0x6a3418, undefined, ['steel', CHROME]], base: ['steel', 0x8d9399], crown: ['steel', 0x8d9399], sides: 'nsew', step: 1.4 });
  for (const [cx, cz, hx, hz] of [[0, D2 + 0.4, W2, 0.4], [0, -D2 - 0.4, W2, 0.4], [W2 + 0.4, 0, 0.4, D2], [-W2 - 0.4, 0, 0.4, D2]]) solid(cx, cz, hx, hz, 7);
  // pale stone from the doors to the bar and all round it
  const stone = (geo) => I.geo(geo.rotateX(-PI / 2), 0, 0.012, 0, 'terrazzo', 0x837d90), ring = new THREE.RingGeometry(3.4, 7, 60, 3); stone(ring);
  I.geo(new THREE.PlaneGeometry(6, 12.6, 5, 10).rotateX(-PI / 2), 0, 0.009, -D2 + 6.45, 'terrazzo', 0x837d90); for (const s of [-1, 1]) I.box(s * 3.02, 0.008, -D2 + 6.9, 0.05, 0.02, 11.6, 'steel', 0xd9b45a, { bevel: 0 }); I.geo(new THREE.RingGeometry(7, 7.06, 72).rotateX(-PI / 2), 0, 0.016, 0, 'steel', 0xd9b45a);
  yield;
  // the doors: glass in a wooden portal
  F.at(0, -D2 + IN, 0, () => { F.box(0, 3.35, 0.1, 7.2, 0.7, 0.2, 'wood', WOOD, { bevel: 0.018 }); for (const s of [-1, 1]) F.box(s * 3.35, 1.5, 0.1, 0.5, 3, 0.2, 'wood', WOOD, { bevel: 0.018 }); for (const u of [-2.3, -0.78, 0.78, 2.3]) { F.box(u, 1.35, 0.05, 1.42, 2.66, 0.04, 'powder', 0x10182c, { bevel: 0 }).pane(u, 1.35, 0.09, 1.4, 2.6); for (const q of [-1, 1]) F.box(u + q * 0.72, 1.4, 0.08, 0.07, 2.8, 0.1, 'steel', CHROME, { bevel: 0.006 }); } for (const s of [-1, 1]) for (const q of [0.2, 1.36]) F.rod([s * q, 0.8, 0.1], [s * q, 1.7, 0.1], 0.018, 'steel', CHROME); F.glowBox(0, 2.95, 0.22, 6.2, 0.05, 0.03, 0xffc890).lamp(0, 2.7, 1.6, 0xffe2c0, 0.9, 3); });
  yield;
  // slatted wood and lit niches along the walls, between what stands there
  const fin = (px, pz, ry, len) => F.at(px, pz, ry, () => { F.box(0, 2.75, 0.03, len, 3.1, 0.06, 'wood', 0x4a2412, { bevel: 0 }); const n = Math.round(len / 0.24); for (let i = 0; i < n; i++) { const u = -len / 2 + (i + 0.5) * len / n, d = 0.09 + 0.06 * Math.sin(i * 0.55); slat(F, u, 2.75, 0.06, 0.07, 3.1, d, [0x9a5630, 0x8a4a26, 0x74391c][i % 3]); } F.glowBox(0, 4.312, 0.09, len - 0.04, 0.04, 0.05, 0xc070ff).glowBox(0, 1.17, 0.12, len, 0.03, 0.04, 0x5a7dff); F.lamp(0, 4.2, 0.9, 0xb080ff, 0.35, 2.2).lamp(0, 1.6, 0.9, 0x6a80ff, 0.2, 1.8); });
  fin(-13, -D2 + IN, 0, 6); fin(-22, -D2 + IN, 0, 6); fin(7, -D2 + IN, 0, 4.6); fin(24.4, -D2 + IN, 0, 3.6); for (const q of [-13, 3]) fin(W2 - IN, q, -PI / 2, 5); yield; fin(-7.4, D2 - IN, PI, 3.2); fin(7.4, D2 - IN, PI, 3.2); yield;
  for (const [cx, cz] of [[-8.2, -8.4], [8, -9.2], [-8.2, 8], [8.2, 8]]) { tree(I, cx, cz); solid(cx, cz, 0.4, 0.4, 5); yield; }
  // ---- the bar: a ring with a keyboard for a front, a round tower of bottles in the middle
  const R0 = 3.9, seg = 72; I.geo(new THREE.CylinderGeometry(R0, R0 - 0.12, 1.02, seg, 1, true), 0, 0.51, 0, 'powder', 0x0e0f1a).geo(new THREE.CylinderGeometry(R0 - 0.7, R0 - 0.7, 1.06, 48, 1, true).scale(-1, 1, 1), 0, 0.53, 0, 'wood', 0x4a2412);
  I.geo(new THREE.LatheGeometry([[R0 - 0.78, 1.06], [R0 + 0.22, 1.06], [R0 + 0.26, 1.09], [R0 + 0.22, 1.13], [R0 - 0.78, 1.13], [R0 - 0.8, 1.09], [R0 - 0.78, 1.06]].map((p) => new THREE.Vector2(...p)), seg), 0, 0, 0, 'marbleDark', null);
  glow(I, new THREE.CylinderGeometry(R0 + 0.035, R0 + 0.02, 0.56, seg, 1, true), 0, 0.62, 0, 0xf4efe2); // (lit white keys)
  I.nb = true; { const n = 168; for (let i = 0; i < n; i++) { const t = (i / n) * 2 * PI, s = Math.sin(t), c = Math.cos(t); I.box(s * (R0 + 0.035), 0.62, c * (R0 + 0.035), 0.008, 0.56, 0.008, 'powder', 0x55515e, { ry: t, bevel: 0 }); if (i % 7 !== 2 && i % 7 !== 6) { const q = t + PI / n; I.box(Math.sin(q) * (R0 + 0.06), 0.73, Math.cos(q) * (R0 + 0.06), 0.075, 0.34, 0.05, 'powder', 0x0a0a0d, { ry: q, bevel: 0 }); } } } I.nb = false;
  I.geo(new THREE.TorusGeometry(R0 + 0.16, 0.03, 6, seg).rotateX(PI / 2), 0, 0.2, 0, 'steel', CHROME); for (let i = 0; i < 16; i++) { const t = i * PI / 8; I.rod([Math.sin(t) * (R0 - 0.1), 0.2, Math.cos(t) * (R0 - 0.1)], [Math.sin(t) * (R0 + 0.16), 0.2, Math.cos(t) * (R0 + 0.16)], 0.012, 'steel', CHROME, 5); } glow(I, new THREE.TorusGeometry(R0 + 0.1, 0.012, 4, seg).rotateX(PI / 2), 0, 1.04, 0, 0xff9a40);
  yield;
  I.cyl(0, 0.5, 0, 1.15, 1, 'wood', 0x4a2412, { seg: 32 }).cyl(0, 1.03, 0, 1.3, 0.06, 'marbleDark', null, { seg: 40 }); glow(I, new THREE.CylinderGeometry(0.55, 0.55, 1.9, 24, 1, true), 0, 2.0, 0, 0xffa860);
  for (let j = 0; j < 4; j++) { const yy = 1.08 + j * 0.48, r = 1.12 - j * 0.1; if (j) I.cyl(0, yy - 0.02, 0, r + 0.07, 0.03, 'steel', CHROME, { seg: 32 }); const n = 20 - j * 2; for (let i = 0; i < n; i++) { const t = (i / n) * 2 * PI + j * 0.2, c = [0x8a4a12, 0xd8d8e0, 0x2f6a3a, 0x7a1f1f, 0x2a4a9a, 0xc8a040][(i * 5 + j * 2) % 6]; I.can(Math.sin(t) * r * 0.93, yy, Math.cos(t) * r * 0.93, 0.045, 0.32, 'white', c, { neck: true, glass: c, cap: 0xd9b45a, seg: 6 }); } } I.cyl(0, 3.0, 0, 0.75, 0.08, 'wood', WOOD, { seg: 32 }).cyl(0, 4.5, 0, 0.12, 3, 'steel', CHROME, { seg: 14 });
  for (let i = 0; i < 12; i++) { const t = (i / 12) * 2 * PI; cb(Math.sin(t) * (R0 - 0.3), Math.cos(t) * (R0 - 0.3), Math.cos(t), -Math.sin(t), 1.08, 0.45, 1.15); } solid(0, 0, 1.0, 1.0, 3); // (the tower)
  for (const t of [0.4, 1.0, 1.6, 2.2, 4.0, 4.6, 5.2, 5.8]) { const s = Math.sin(t), c = Math.cos(t); chair(I, s * (R0 + 0.78), c * (R0 + 0.78), t + PI, 0x7a2438, 0.74); seat(s * (R0 + 0.86), c * (R0 + 0.86), t + PI, 'coffee'); fs.beerGlass(I, s * (R0 - 0.1), 1.13, c * (R0 - 0.1), 1); }
  person(staff(0xc68642, 0x1b1b1b), 0, -2.1, PI, 'stand'); spot(0, -R0 - 0.75, 1.9, 'drinks', 0); spot(R0 + 0.75, 0, 1.4, 'drinks', -PI / 2); spot(-R0 - 0.75, 0, 1.4, 'drinks', PI / 2); spot(0, R0 + 0.75, 1.4, 'drinks', PI);
  guest(0.8, Math.sin(1.0) * 4.75, Math.cos(1.0) * 4.75, 1.0 + PI, 'chat'); guest(0.6, Math.sin(5.2) * 4.75, Math.cos(5.2) * 4.75, 5.2 + PI, 'chat');
  yield;
  // the chandelier: two spirals of glass drops, blue to magenta to amber
  { const drop = new THREE.LatheGeometry([[0.001, -0.2], [0.09, -0.12], [0.1, -0.03], [0.05, 0.12], [0.001, 0.25]].map((p) => new THREE.Vector2(...p)), 6), C = new THREE.Color(); I.cyl(0, H - 0.06, 0, 3.4, 0.12, 'wood', WOOD, { seg: 56 }); glow(I, new THREE.TorusGeometry(3.45, 0.035, 4, 56).rotateX(PI / 2), 0, H - 0.1, 0, 0xff60c0);
    for (let i = 0; i < 96; i++) { const t = i * 0.41, r = 0.5 + 2.7 * Math.sqrt(i / 96), yy = 4.15 + 0.85 * (i / 96) + 0.35 * Math.sin(t * 2), s = 1 + 0.4 * Math.sin(i * 2.1); C.setHSL((0.6 + 0.48 * (i / 96)) % 1, 0.75, 0.62 + 0.12 * Math.sin(i * 1.7)); glow(I, drop.clone().scale(s, s, s), Math.sin(t) * r, yy, Math.cos(t) * r, C.getHex()); I.rod([Math.sin(t) * r, yy + 0.22 * s, Math.cos(t) * r], [Math.sin(t) * r, H - 0.1, Math.cos(t) * r], 0.005, 'steel', CHROME, 3); }
    for (let i = 0; i < 6; i++) I.lamp(Math.sin(i) * 3, 3.6, Math.cos(i) * 3, [0xff90d0, 0xa0a0ff, 0xffc080][i % 3], 0.75, 3); }
  yield;
  // ---- slot machines: five round each of three columns, a row down the left wall
  let n = 0; const slot = (px, pz, t, k) => { const s = Math.sin(t), c = Math.cos(t); I.at(px, pz, t, () => fc.slot(I, k)); chair(I, px + s * 0.98, pz + c * 0.98, t + PI, k % 2 ? ORANGE : VIOLET); spot(px + s * 1.15, pz + c * 1.15, 0.95, 'slots', t + PI); if (n++ % 4 === 1 && people.length < 5 && guest(0.6, px + s * 1.32, pz + c * 1.32, t + PI, 'stand')) spots[spots.length - 1].busy = true; };
  for (const [i, [px, pz]] of [[-19.5, -14], [-19.5, -5.6], [-13.6, -9.8]].entries()) { for (let k = 0; k < 5; k++) { const t = k * 1.2566 + 0.6 * i; slot(px + Math.sin(t) * 0.95, pz + Math.cos(t) * 0.95, t, i * 2 + (k % 2)); } yield;
    I.cyl(px, 1.6, pz, 0.62, 3.2, 'powder', DARK, { seg: 20 }).cyl(px, 3.5, pz, 1.35, 0.5, 'powder', DARK, { seg: 40 }); for (const [r, yy, c] of [[1.37, 3.28, 0xff4f9a], [1.37, 3.72, 0x59a0ff]]) glow(I, new THREE.TorusGeometry(r, 0.03, 4, 36).rotateX(PI / 2), px, yy, pz, c); for (let k = 0; k < 4; k++) I.at(px, pz, k * PI / 2 + 0.3 * i, () => I.lit(0, 3.5, 1.365, 1.5, 0.36, 'cs:top' + ((i * 2 + k) % 6))); I.rod([px, 3.7, pz], [px, H, pz], 0.05, 'steel', CHROME, 8); solid(px, pz, 1.15, 1.15, 2); yield; }
  for (let i = 0; i < 11; i++) { slot(-W2 + 0.55, -15.4 + i * 1.3, PI / 2, Math.floor(i / 3) + 1); if (i % 5 === 4) yield; } solid(-W2 + 0.6, -8.9, 0.42, 7.2, 2);
  I.box(-W2 + 0.24, 3.55, -8.9, 0.18, 1.5, 6.6, 'powder', 0x0c0d18, { bevel: 0.018 }); glow(I, new THREE.BoxGeometry(0.04, 0.05, 6.7), -W2 + 0.32, 4.34, -8.9, 0xff9a40); glow(I, new THREE.BoxGeometry(0.04, 0.05, 6.7), -W2 + 0.32, 2.76, -8.9, 0xff9a40); add(new THREE.PlaneGeometry(6.4, 1.33), a.jp, -W2 + 0.345, 3.55, -8.9, PI / 2); I.lamp(-W2 + 1.4, 3, -8.9, 0xffb080, 0.5, 2.4);
  yield;
  // ---- the pit
  const table = (px, pz) => { I.lamp(px, 2.7, pz, 0xffe6c0, 1, 2.2); I.box(px, 3.55, pz, 2.6, 0.1, 1.1, 'wood', WOOD, { bevel: 0.018 }).glowBox(px, 3.492, pz, 2.3, 0.014, 0.8, 0xffe9cc); for (const s of [-1, 1]) I.rod([px + s * 1.1, 3.6, pz], [px + s * 1.1, H, pz], 0.01, 'steel', CHROME, 5); };
  const bj = (px, pz, skin, hair, hi) => { I.at(px, pz, 0, () => fc.blackjack(I, rnd)); if (!hi) table(px, pz - 0.7); cb(px, pz - 0.8, 1, 0, 1.7, 0.85, 1); person(staff(skin, hair), px, pz + 0.6, PI, 'chat'); for (const t of [-1.15, -0.58, 0, 0.58, 1.15]) chair(I, px + Math.sin(t) * 2.05, pz - Math.cos(t) * 2.05, -t, hi ? 0x5a0f2f : ORANGE, 0.6); guest(0.4, px + 1.55, pz - 1.75, -0.8, 'stand'); spot(px, pz - 2.2, 1.6, 'blackjack', 0); };
  bj(11, -11.2, 0xffdbac, 0x3b2314); bj(11, -5.2, 0x8d5524, 0x111111); yield;
  { const px = 17, pz = -6.3; I.at(px, pz, 0, () => fc.roulette(I, rnd)); table(px, pz); cb(px, pz, 1, 0, 1.75, 0.85, 1); person(staff(0xf1c27d, 0x5a2d0c), px, pz + 1.3, PI, 'chat'); guest(0.6, px - 1.3, pz - 1.4, 0, 'stand'); spot(px, pz - 1.5, 1.6, 'roulette', 0);
    I.lathe([[0.001, 0], [0.09, 0], [0.05, 0.03], [0.03, 0.1], [0.045, 0.13], [0.001, 0.17]], px + 1.02, 1.056, pz, 'steel', 0xd9b45a, 20); }
  const spin = add(sh.disc, sh.wheel, 18.02, 1.052, -6.3); spin.scale.setScalar(0.61); spin.rotation.x = -PI / 2; yield;
  const poker = (px, pz, hi) => { I.at(px, pz, 0, () => fc.poker(I, seed(hi ? 11 : 5), hi)); if (!hi) table(px, pz); I.at(px, pz, 0, () => glow(I, new THREE.TorusGeometry(1, 0.02, 4, 40).rotateX(PI / 2).scale(1.5, 1, 0.92), 0, 0.73, 0, hi ? 0xff40a0 : 0x59c8ff)); for (const [u, v] of [[-1.55, -0.55], [-0.85, -1.05], [0, -1.18], [0.85, -1.05], [1.55, -0.55]]) chair(I, px + u * 1.12, pz + v * 1.12, Math.atan2(-u, -v), hi ? 0x5a0f2f : 0x1f3a7a, 0.5); cb(px, pz, 1, 0, 1.6, 1, 1); person(staff(hi ? 0xc68642 : 0xffdbac, 0x111111, 0xffffff), px, pz + 1.35, PI, 'chat'); spot(px, pz - 1.55, 1.8, hi ? 'pokerhi' : 'poker', 0); };
  poker(16.6, -0.6, false); yield;
  // ---- the high limit room: panelled walls, a big rounded wooden portal, rings of light
  { const z0 = 8.6, x1 = -10, P = 2.3, cx = -18, hh = 4.1, wallAt = (u0, u1) => { const c = (u0 + u1) / 2, L = u1 - u0; I.box(c, hh / 2, z0, L, hh, 0.3, 'wood', 0x3a1a10, { bevel: 0.01 }).block(c, z0, L / 2, 0.15, hh); solid(c, z0, L / 2, 0.18, hh); for (let q = u0 + 0.35; q < u1 - 0.2; q += 0.7) for (const s of [-1, 1]) I.box(q, 2.1, z0 + s * 0.17, 0.5, 3.3, 0.04, 'leather', 0x4a1530, { bevel: 0.018 }); };
    wallAt(-W2, cx - P - 0.5); wallAt(cx + P + 0.5, x1); I.box(x1, hh / 2, (z0 + D2) / 2, 0.3, hh, D2 - z0, 'wood', 0x3a1a10, { bevel: 0.01 }).block(x1, (z0 + D2) / 2, 0.15, (D2 - z0) / 2, hh); solid(x1, (z0 + D2) / 2, 0.18, (D2 - z0) / 2, hh); for (let q = z0 + 0.6; q < D2 - 0.4; q += 0.75) for (const s of [-1, 1]) I.box(x1 + s * 0.17, 2.1, q, 0.04, 3.3, 0.55, 'leather', s > 0 ? 0x232a52 : 0x4a1530, { bevel: 0.018 });
    I.box((x1 - W2) / 2, hh + 0.06, z0, x1 + W2 + 0.4, 0.12, 0.44, 'steel', 0xd9b45a, { bevel: 0.018 }).box(x1, hh + 0.05, (z0 + D2) / 2, 0.44, 0.12, D2 - z0, 'steel', 0xd9b45a, { bevel: 0.018 });
    const rr = (w, h, r, y0) => { const s = new THREE.Shape(); s.moveTo(-w, y0); s.lineTo(-w, h - r); s.quadraticCurveTo(-w, h, -w + r, h); s.lineTo(w - r, h); s.quadraticCurveTo(w, h, w, h - r); s.lineTo(w, y0); s.closePath(); return s; }, sp = rr(P + 0.75, 4.6, 1.5, 0), pts = rr(P, 3.75, 1.15, 0).getPoints(12).map((p) => new THREE.Vector2(p.x, p.y)); { const s = new THREE.Shape(); s.moveTo(-P - 0.75, 0); s.lineTo(-P - 0.75, 3.1); s.quadraticCurveTo(-P - 0.75, 4.6, -P + 0.75, 4.6); s.lineTo(P - 0.75, 4.6); s.quadraticCurveTo(P + 0.75, 4.6, P + 0.75, 3.1); s.lineTo(P + 0.75, 0); s.lineTo(P, 0); s.lineTo(P, 2.6); s.quadraticCurveTo(P, 3.75, P - 1.15, 3.75); s.lineTo(-P + 1.15, 3.75); s.quadraticCurveTo(-P, 3.75, -P, 2.6); s.lineTo(-P, 0); s.closePath(); I.geo(new THREE.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 10 }), cx, 0, z0 - 0.4, 'wood', WOOD); } void sp;
    const line = pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > 0.01).slice(0, -1).map((p) => new THREE.Vector3(p.x * 1.035, p.y + 0.08, 0)); for (const dz of [-0.46, 0.46]) { const cp = new THREE.CurvePath(); for (let i = 0; i + 1 < line.length; i++) cp.add(new THREE.LineCurve3(line[i], line[i + 1])); glow(I, new THREE.TubeGeometry(cp, 60, 0.028, 5), cx, 0, z0 + dz, 0xff30a0); }
    for (const s of [-1, 1]) solid(cx + s * (P + 0.38), z0, 0.36, 0.42, 4.6); I.lamp(cx, 3, z0 - 1.2, 0xff70c0, 0.5, 2.4);
    I.geo(new THREE.PlaneGeometry(16.2, 10.9, 14, 10).rotateX(-PI / 2), (x1 - W2) / 2 - 0.05, 0.012, (z0 + D2) / 2, 'carpetDeep', 0x4a1024);
    yield; poker(-22, 14.6, true); bj(-14.2, 15.2, 0xe0ac69, 0x8a5a20, true); yield;
    for (const [px, pz] of [[-22, 14.6], [-14.2, 14.4]]) { for (const [r, yy, c, tilt] of [[1.5, 3.5, 0xff4060, 0.14], [1.05, 3.75, 0xfff0e0, -0.12], [0.62, 3.95, 0xff4060, 0.1]]) { I.geo(new THREE.TorusGeometry(r, 0.05, 5, 32), px, yy + 0.05, pz, 'steel', CHROME, { rx: PI / 2 + tilt }); glow(I, new THREE.TorusGeometry(r, 0.032, 4, 32).rotateX(PI / 2 + tilt), px, yy - 0.015, pz, c); } for (let k = 0; k < 3; k++) { const t = k * 2.094; I.rod([px + Math.sin(t) * 1.05, 3.8, pz + Math.cos(t) * 1.05], [px, H, pz], 0.006, 'steel', CHROME, 4); } I.lamp(px, 3.2, pz, 0xffd0b0, 0.9, 2.6); }
    fin(-22, D2 - IN, PI, 4.4); fin(-14, D2 - IN, PI, 4.4); F.at(-W2 + IN, 14.4, PI / 2, () => settee(F, 2.6, 0x5a0f2f)); solid(-W2 + 0.6, 14.4, 0.45, 1.3, 0.9); for (const [u, v] of [[-26.2, 9.6], [-10.8, 9.6]]) { fs.plant(I, u, v, 1.7, { kind: 'spike', pot: 0x1b1b1f, potR: 0.22 }); solid(u, v, 0.25, 0.25, 0.6); }
    K.neon(g, 'High Limit', '#ff5ab0', 3.4, cx, 5.05, z0 - 0.3, PI); yield; }
  // ---- the lounge and its stage
  { const X0 = 11.2, X1 = W2 - IN, Z0 = 15.2, cx = (X0 + X1) / 2, L = X1 - X0; I.box(cx, 0.3, (Z0 + D2) / 2, L, 0.6, D2 - Z0, 'planks', 0x3a2418, { bevel: 0.01 }).block(cx, (Z0 + D2) / 2, L / 2, (D2 - Z0) / 2, 0.6); solid(cx, (Z0 + D2) / 2, L / 2, (D2 - Z0) / 2, 0.6);
    I.box(cx, 0.3, Z0 - 0.02, L, 0.5, 0.05, 'powder', 0x0c0d18, { bevel: 0 }); // the front of the stage: an equaliser
    I.sheet([X1, 0.6, D2 - 0.5], [-L, 0, 0], [0, 4.6, 0], 'plaster', 0x0a0c1a, 0.8); for (const [u, w] of [[X0 + 1.3, 2.4], [X1 - 1.3, 2.4]]) fs.curtain(I, u, D2 - 0.72, w, 5.1, 0x23309a, { ry: PI, bot: 0.62 }); I.box(cx, 5.35, D2 - 0.9, L, 0.6, 0.5, 'fabric', 0x23309a, { bevel: 0.018 });
    I.at(0, 0, 0, () => { I.at(cx + 3.6, 17.2, PI - 0.5, () => grand(I)); I.at(cx + 0.2, 18.1, PI, () => drums(I)); micStand(I, cx - 0.6, 15.75); micStand(I, cx - 3.4, 16.2); for (const s of [-1, 1]) I.at(cx + s * (L / 2 - 0.7), 15.9, PI, () => { I.box(0, 0.87, 0, 0.7, 1.7, 0.6, 'carpetDeep', 0x1a1a1c, { bevel: 0.018 }); for (const yy of [0.4, 0.98, 1.5]) { const r = yy > 1.4 ? 0.13 : 0.26; I.geo(new THREE.TorusGeometry(r, 0.02, 5, 20), 0, yy, 0.306, 'steel', 0x4a4e53).lathe([[r - 0.01, 0], [r * 0.45, 0.05], [r * 0.3, 0.02], [0.001, 0.015]], 0, yy, 0.262, 'rubber', 0x26262a, 18, { rx: PI / 2 }); } }); for (const s of [-1.4, 1.1]) I.box(cx + s, 0.12, 15.6, 0.55, 0.26, 0.4, 'carpetDeep', 0x1a1a1c, { rx: 0.5, bevel: 0.018 }); }, 0.6);
    I.at(cx, 0, 0, () => fb.truss(I, L - 1, 4.9, 15.4, H)); for (let i = 0; i < 4; i++) fb.movingHead(I, cx - 4.8 + i * 3.2, 4.775, 15.28, [0x4a7dff, 0xc040ff, 0xff4f9a, 0x40e0c0][i], 0.3); I.lamp(cx, 3.6, 15.6, 0xc0a0ff, 1, 3).lamp(cx - 4, 3.6, 16.4, 0x80a0ff, 0.8, 2.6).lamp(cx + 4, 3.6, 16.4, 0xff90c0, 0.8, 2.6);
    person([0xc68642, 0xb0163a, 0x111111, 0x111111, 8 | 64], cx - 0.6, 16.1, PI, 'chat', 0.6); person([0xffdbac, 0x23309a, 0x1b1b1b, 0x8a5a20, 8 | 64], cx - 3.4, 16.6, PI, 'chat', 0.6); person([0x8d5524, 0x26262c, 0x111111, 0x111111, 8 | 64], cx + 0.2, 18.55, PI, 'chat', 0.6);
    yield; for (const [u, v] of [[14, 11.6], [18.8, 12.2], [23.4, 11.6], [16.4, 8.2], [21.4, 8.2]]) { fs.roundTable(I, u, v, 0.46, 0.74, ['marbleDark', null]); glow(I, new THREE.SphereGeometry(0.05, 8, 6), u, 0.83, v, 0xffa050); I.cyl(u, 0.79, v, 0.06, 0.1, 'powder', 0x3a1a4a, { seg: 12, r2: 0.045 }).lamp(u, 1.2, v, 0xffa860, 0.35, 1.3); solid(u, v, 0.42, 0.42, 0.8); for (const t of [0.7, PI, -0.7]) { chair(I, u + Math.sin(t) * 0.85, v - Math.cos(t) * 0.85 * (t === PI ? 0 : 1) - (t === PI ? 0 : 0), t === PI ? 0 : -t, 0x23309a, 0.46); if (t !== PI) seat(u + Math.sin(t) * 0.85, v - Math.cos(t) * 0.85, 0, 'sit'); } }
    guest(0.7, 12.6, 13.4, 0, 'stand'); guest(0.6, 20.6, 13.7, 0, 'stand'); yield; }
  // ---- between: round seats about a palm, and guitars in glass cases
  for (const [u, v] of [[-4.6, 10.6], [4.6, 10.6], [-9.5, 2.2]]) { I.cyl(u, 0.2, v, 0.98, 0.36, 'leather', VIOLET, { seg: 32 }).cyl(u, 0.42, v, 1.02, 0.12, 'leather', 0x5a2a9a, { seg: 32 }).cyl(u, 0.72, v, 0.46, 0.56, 'leather', VIOLET, { seg: 28, r2: 0.4 }).cyl(u, 0.03, v, 0.9, 0.06, 'steel', CHROME, { seg: 32 }); glow(I, new THREE.TorusGeometry(0.99, 0.012, 4, 32).rotateX(PI / 2), u, 0.09, v, 0xff9a40); fs.plant(I, u, v, 2.3, { kind: 'broad', pot: 0x1b1b2a, potR: 0.32 }); solid(u, v, 0.9, 0.9, 1.4); I.lamp(u, 3.2, v, 0xffd8b0, 0.6, 2.4); for (const t of [0, PI]) seat(u, v + Math.cos(t) * 0.86, t, 'sit'); yield; }
  for (const [i, [u, v, t]] of [[9.8, 5.4, 0], [-9.2, 5.6, 0], [W2 - 0.75, 8.2, -PI / 2], [W2 - 0.75, 12.6, -PI / 2]].entries()) { I.at(u, v, t, () => { I.box(0, 0.35, 0, 1.0, 0.7, 0.7, 'wood', 0x5a2c16, { bevel: 0.018 }).box(0, 0.72, 0, 1.06, 0.05, 0.76, 'steel', CHROME, { bevel: 0.01 }).glassBox(0, 1.6, 0, 0.96, 1.7, 0.66).box(0, 2.48, 0, 1.06, 0.07, 0.76, 'steel', CHROME, { bevel: 0.01 }).glowBox(0, 2.43, 0, 0.7, 0.02, 0.3, 0xfff0d8).lamp(0, 2.3, 0.3, 0xfff0d8, 0.4, 1.4); I.at(0, 0, 0, () => fb.guitar(I, 1.55, [0xb0163a, 0x1f5fc0, 0xd8892a, 0x17171a][i], true)); }); solid(u, v, t ? 0.4 : 0.52, t ? 0.52 : 0.4, 2.5); yield; }
  // ---- the cage at the back
  I.at(0, D2 - 3, PI, () => cashDesk(I, 10)); cb(0, D2 - 3, 0, 1, 0.5, 5, 1.2); cb(0, D2 - 3, 0, 1, 0.5, 5, 3.2); boxes[boxes.length - 1].thru = true; for (const s of [-1, 1]) { F.box(s * 5.2, 1.7, D2 - 1.6, 0.3, 3.4, 2.9, 'wood', 0x5a2c16, { bevel: 0.018 }); solid(s * 5.2, D2 - 1.6, 0.2, 1.5, 3.4); }
  F.at(0, D2 - IN, PI, () => { for (const s of [-1, 1]) { F.box(s * 2.9, 1.3, 0.2, 2.8, 2.5, 0.36, 'powder', 0x1b2036, { bevel: 0.015 }); for (let j = 0; j < 4; j++) for (let i = 0; i < 9; i++) { F.box(s * 2.9 - 1.16 + i * 0.29, 0.5 + j * 0.56, 0.4, 0.25, 0.46, 0.06, 'steel', 0xaab0b8, { bevel: 0.006 }); } } F.print(0, 1.75, 0.012, 1.2, 0.6, 'cs:rates'); }); F.lamp(0, 3.2, D2 - 1.4, 0xfff0dc, 0.7, 2.6);
  const clerk = person(staff(0xe0ac69, 0x3b2314, 0xffffff), 0, D2 - 1.9, PI, 'stand'), counter = { x: x, z: z + D2 - 4, seg: [-4.6, 4.6, D2 - 3.9] }; spot(0, D2 - 4.1, 2.4, 'cage', 0); spot(-3.2, D2 - 4.1, 1.4, 'cage', 0); spot(3.2, D2 - 4.1, 1.4, 'cage', 0);
  K.sign(g, RHYTHM_NAME.replace(/ Casino.*/, '').toUpperCase(), 7.4, 0.95, 0, 4.95, D2 - IN - 0.012, PI, '#1a0f3a', '#ffb070'); K.sign(g, 'CASHIER · CHIPS', 4.4, 0.42, 0, 3.42, D2 - 3.02, PI, '#10183a', '#8fd0ff'); yield;
  // ---- the free wheel by the doors, and the prize car going round on a giant record
  { const px = -8.6, pz = -D2 + 0.5; I.at(px, pz, 0, () => fc.luckyStand(I, 2.2, 1.3)); const f = add(sh.disc, sh.lucky, px, 2.2, pz + 0.05); f.scale.setScalar(1.3); solid(px, pz, 0.9, 0.3, 3.4); spot(px, pz + 1.9, 1.3, 'wheel', PI); }
  const RZ = -11.3, turn = new THREE.Group(), fx = { beams: [], car: null, turn }; turn.position.set(0, 0.42, RZ); turn.scale.setScalar(1);
  { I.box(0, 0.16, RZ, 5.6, 0.32, 5.2, 'wood', 0x5a2c16, { bevel: 0.018 }).cyl(0, 0.36, RZ, 2.5, 0.07, 'steel', 0x2a2c34, { seg: 56 }); glow(I, new THREE.BoxGeometry(5.64, 0.03, 5.24), 0, 0.06, RZ, 0xff9a40); solid(0, RZ, 2.85, 2.65, 1.7); // the deck, its tone arm, the knobs
    I.cyl(2.45, 0.42, RZ - 2.2, 0.2, 0.2, 'steel', CHROME, { seg: 20 }).cyl(2.45, 0.62, RZ - 2.2, 0.09, 0.24, 'steel', CHROME, { seg: 14 }).tube([[2.45, 0.7, RZ - 2.5], [2.45, 0.7, RZ - 1.4], [2.42, 0.68, RZ + 0.4], [2.2, 0.56, RZ + 0.95]], 0.035, 'steel', CHROME, 16, 7).box(2.16, 0.53, RZ + 1.03, 0.14, 0.1, 0.28, 'powder', 0x15151a, { ry: -0.35, bevel: 0.01 }).box(2.45, 0.7, RZ - 2.5, 0.16, 0.16, 0.18, 'steel', 0x3a3d42, { bevel: 0.018 }); for (const s of [-2.45, -2.1]) I.cyl(s, 0.35, RZ - 2.3, 0.1, 0.09, 'steel', CHROME, { seg: 16 });
    const rec = new THREE.Mesh(a.disc, a.rec); rec.rotation.x = -PI / 2; rec.scale.setScalar(2.45); turn.add(rec); g.add(turn); for (const s of [-1, 1]) K.neon(g, 'Spin to Win', '#ffb070', 3.4, 0, 3.9, RZ + s * 0.05, s < 0 ? PI : 0); I.box(0, 3.9, RZ, 3.6, 1.05, 0.06, 'powder', 0x10101c, { bevel: 0.018 }); for (const s of [-1, 1]) I.rod([s * 1.5, 4.4, RZ], [s * 1.5, H, RZ], 0.012, 'steel', CHROME, 5); for (const s of [-1, 1]) I.lamp(s * 2, 3.4, RZ, 0xfff0e0, 0.8, 2.6);
    try { const day = Math.floor(Date.now() / 86400000), C = [0x3b1a8a, 0xb0163a, 0x1f5fc0, 0xe0e0e6, 0xd8692a, 0x111114], T = K.prize; K.needType(T).then(() => { let o = turn; while (o.parent) o = o.parent; if (!o.isScene || fx.car) return; const car = K.buildCarMesh(T, C[day % C.length]); if (!car) return; car.position.y = 0.01; car.userData.look = 'ok'; turn.add(car); fx.car = car; }); } catch (e) { console.warn('casino car', e); } }
  yield;
  if (!STORY) newGames(I, { g, K, rnd, table, spot, person, guest, cb, dealer: () => staff([0xffdbac, 0xc68642, 0x8d5524, 0xf1c27d][people.length % 4], [0x3b2314, 0x111111, 0x8a5a20][people.length % 3]) }); yield;
  // ---- the ribbons of light over the ceiling, and the equaliser on and behind the stage (one mesh: rhythmsite.js's LED shader)
  { const P = [], C = [], X = [], q = (p, c) => { const k = P.length / 3; for (let i = 0; i < 4; i++) { P.push(...p[i]); C.push(...c[i]); } X.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 2, k + 1, k, k + 3, k + 2); };
    for (let r = 0; r < 9; r++) { const n2 = 54, at = (i) => { const u = i / n2, X0 = -W2 + 0.6 + u * (W - 1.2), zz = -17 + r * 4.2 + Math.sin(u * 7.5 + r * 0.9) * 1.7 + Math.sin(u * 3 + r) * 0.8, yy = H - 0.5 - 0.3 * Math.sin(u * 9 + r * 1.7); return [X0, yy, zz]; }; for (let i = 0; i < n2; i++) { const p = at(i), e = at(i + 1); if (Math.hypot(p[0], p[2]) < 3.9 || Math.hypot(e[0], e[2]) < 3.9) continue; const w = 0.13 + 0.2 * (r % 2) + 0.1 * Math.sin(i * 0.12 + r); q([[p[0], p[1], p[2] - w], [e[0], e[1], e[2] - w], [e[0], e[1] + 0.05, e[2] + w], [p[0], p[1] + 0.05, p[2] + w]], [i, i + 1, i + 1, i].map((k) => [k / n2 * 0.5 + r * 0.07, 0, 0])); } }
    const X0 = 14.2, n3 = 44; for (let i = 0; i < n3; i++) { const u = X0 + (i + 0.2) * 9.8 / n3, w = 0.12; q([[u, 1.7, D2 - 0.56], [u + w, 1.7, D2 - 0.56], [u + w, 4.7, D2 - 0.56], [u, 4.7, D2 - 0.56]], [[0], [0], [1], [1]].map(([t]) => [i * 2 / 255, t, 0.5])); }
    for (let i = 0; i < 90; i++) { const u = 11.4 + i * 15.3 / 90; q([[u, 0.1, 15.13], [u + 0.1, 0.1, 15.13], [u + 0.1, 0.52, 15.13], [u, 0.52, 15.13]], [0, 0, 1, 1].map((t) => [i / 255, t, 0.5])); }
    const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); m.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); m.setIndex(X); const o = new THREE.Mesh(m, a.led); o.name = 'casino ribbons'; o.userData.look = 'ok'; o.frustumCulled = false; g.add(o); }
  for (const [px, pz] of [[-20, -10], [-13, -3], [-8, -15], [12, -15], [20, -9], [23, -3], [14, -3], [20, 4], [-20, 3], [9, 3], [-9, 3], [0, 10], [5, 11], [-5, 11], [0, -17], [18, 9]]) I.lamp(px, 4.6, pz, [0xc0a8ff, 0xffc8a0, 0xa8b8ff][(px + 40) % 3], 0.75, 3.6);
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(a.beam, a.beams[i]); b.position.set(14.2 + i * 3.2, 4.55, 15.35); b.renderOrder = 5; b.userData.look = 'ok'; g.add(b); fx.beams.push({ m: b, p: i * 1.6, s: 0.5 + i * 0.07 }); }
  K.neon(g, 'Slots', '#ff9a50', 2.8, -14.5, 4.9, -D2 + IN + 0.015, 0); for (const q of [-1, 1]) K.neon(g, 'The Coda Bar', '#8fd0ff', 3, 0, 3.42, q * 1.0, q < 0 ? PI : 0);
  yield;
  // ---- light, floor, collision
  const LG = { amb: 0.66, gain: 1.35 }; I.room = F.room; yield* I.doneSteps(g, LG);
  { const q = new THREE.PlaneGeometry(W - 0.3, D - 0.3, 44, 33).rotateX(-PI / 2), P = q.attributes.position.array, N = q.attributes.normal.array, C = new Float32Array(P.length).fill(1.05), U = q.attributes.uv.array; for (let i = 0; i < P.length; i += 3) { I.run(P, N, C, i, i, true); U[(i / 3) * 2] = P[i] / 5; U[(i / 3) * 2 + 1] = -P[i + 2] / 5; if (i % 600 === 0) yield; } q.setAttribute('color', new THREE.BufferAttribute(C, 3)); const m = new THREE.Mesh(q, a.carpet); m.receiveShadow = true; m.name = 'casino carpet'; g.add(m); }
  yield; yield* F.doneSteps(g, LG); yield;
  const owner = `shop_${Math.round(x)}_${Math.round(y)}_${Math.round(z)}`; K.addBoxes(owner, boxes); g.visible = true;
  K.mergeStatic(g, { keep: [spin, turn, ...fx.beams.map((b) => b.m)] });
  let jt = 0; const tick = (dt) => { // the jackpot climbs by the clock: the same number for everyone
    if ((jt -= dt) > 0) return; jt = 0.3; const c = a.jpX, n4 = 310000 + Math.floor((Date.now() / 1000) % 86400 * 9.3), t = Math.floor(performance.now() / 300);
    c.fillStyle = '#0c0820'; c.fillRect(0, 0, 768, 160); for (let i = 0; i < 40; i++) { const h2 = 10 + 26 * Math.abs(Math.sin(i * 0.9 + t * 0.7) * Math.cos(i * 0.31 + t)); c.fillStyle = `hsl(${250 + i * 3.4}, 85%, 58%)`; c.fillRect(6 + i * 19, 156 - h2, 14, h2); }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ff9ad0'; c.font = '800 34px "Barlow Condensed", Arial, sans-serif'; c.fillText('THE BIG NOTE · PROGRESSIVE JACKPOT', 384, 28); c.fillStyle = '#ffd98a'; c.font = '900 78px "Barlow Condensed", Arial, sans-serif'; c.fillText('$' + n4.toLocaleString('en-US'), 384, 86); a.jpT.needsUpdate = true;
  };
  return { kind: 'casino', store, group: g, near: null, owner, x, y, z, w: W, d: D, cs: 1, sn: 0, clerk, people, counter, spots, seats, spin, fx, tick, under, exit: { x, z: z - D2 + 1.4 }, light: [0xe0ccff, 52], ly: 3.3 };
};
