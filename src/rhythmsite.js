// The Rhythm Ditty Casino Resort (the real Rhythm City, 7077 Elmore Ave) from outside: the landmark model
// (assets/src/rhythm.py -> landmarks/rhythm.glb), the roadside sign (rhythmsign.glb) with its video board, the LED
// lines (one shader over the node rhythm_led: the river of colour along the roofs, the canopy's ceiling, and the wall of
// tubes that plays like an equaliser), the light under the canopy at night, and the valet's things by the doors.
// The lawns, trees, lots and lamps are data: src/regions/rhythm-ditty.js. The floor inside: src/casinorhythm.js.
import * as THREE from 'three';
import { terrainHeight } from './city/data.js';
import { addBoxes, removeBoxes, makeBox } from './city/collide.js';
import { addDoor } from './city/doors.js';
import { RHYTHM_SITE as Q, at } from './regions/rhythm-ditty.js';
import { STORY } from './story/mode.js';
import { displayName } from './city/names.js';

export const RHYTHM_NAME = displayName('Rhythm City Casino'); // (its name in the game is set in one place, the table in city/names.js; the signs are in the model)
const H = -Q.a;
// where you walk up to the doors, and the way in (main.js puts the casino there)
export const RHYTHM_DOOR = (() => { const [x, z] = at(1, 7.4); return { x, z, face: Math.PI - Q.a }; })();
const floor = () => import('./casinorhythm.js'); // (the floor's code comes with the building)
export const rhythmStore = () => ({ name: RHYTHM_NAME, kind: 'casino', pid: 'rhythmditty', layout: 'rhythm', bar: 'The Coda Bar', x: RHYTHM_DOOR.x, z: RHYTHM_DOOR.z, face: RHYTHM_DOOR.face, cooldown: 0, progress: 0, load: floor });
addDoor(RHYTHM_DOOR.x, RHYTHM_DOOR.z, 3); { const [x, z] = at(1, 11); addDoor(x, z, 3.2, true); }

const uT = { value: 0 }, uN = { value: 0 };
let led = null, screenM = null, poolM = null, S = null; // S: what stands while the model is in
const cv = { c: null, g: null, tex: null, k: -1 };
export const rhythmLed = (k) => makeLed({ value: k }); // (the casino floor's ribbons: src/casinorhythm.js)
const ledMat = () => (led ??= makeLed(uN));
function makeLed(uN) { // the colours of the mesh are data: r = place along the run, g = height up a tube, b = 0 lines, 0.5 tubes, 1 the ceiling
  const led = new THREE.MeshBasicMaterial({ vertexColors: true });
  led.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT; sh.uniforms.uN = uN;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uT, uN;
      vec3 hue(float h) { return clamp(abs(fract(h + vec3(0.0, 0.6667, 0.3333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }`)
      .replace('#include <color_fragment>', `{ float r = vColor.r, g = vColor.g, m = vColor.b, k; vec3 c;
        if (m < 0.25) { c = mix(hue(0.58 + 0.42 * sin(r * 9.0 - uT * 0.35)), vec3(1.0), 0.12); k = 1.0; }
        else if (m > 0.75) { float p = fract(r * 5.0 - uT * 0.22); c = mix(vec3(0.75, 1.0, 0.8), hue(0.38 + 0.1 * sin(uT * 0.2 + r * 6.0)), 0.75); k = 0.45 + 0.75 * smoothstep(0.55, 0.0, abs(p - 0.5)); }
        else { float i = floor(r * 255.0 + 0.5), x = i / 90.0;
          float lo = 0.16 + 0.1 * sin(x * 5.2 + 0.6) + 0.03 * sin(uT * 0.4 + x * 9.0), beat = pow(max(0.0, sin(uT * 3.3)), 3.0) * 0.05;
          float hi = lo + 0.42 + 0.13 * sin(x * 8.0 + uT * 0.6) + 0.1 * sin(i * 0.93 + uT * 2.7) * sin(i * 0.31 - uT * 1.3) + beat;
          float on = smoothstep(lo - 0.015, lo, g) * (1.0 - smoothstep(hi, hi + 0.015, g));
          c = hue(0.6 + 0.76 * x + 0.05 * sin(uT * 0.15)); c = mix(vec3(0.055, 0.07, 0.11), c, on); k = mix(0.8, 1.15, on); }
        diffuseColor.rgb = c * k * mix(0.75, 2.1, uN); }`);
  };
  led.customProgramCacheKey = () => 'rhythmLed';
  return led;
}
// ---------- the video board: a few slides, each with the equaliser under it ----------
const SLIDES = [['LIVE TONIGHT', 'THE MUDCAT TRIO', '#ff4fa3'], ['PRIME RIB FRIDAY', '$19.99 · 4 PM', '#ffc43d'], ['WIN BIG', 'OR AT LEAST LOUDLY', '#59c8ff'], ['106 ROOMS', '0 CLOCKS', '#8be36b'], ['THE CODA BAR', 'LAST CALL IS A MYTH', '#c58bff'], ['HIGH LIMIT ROOM', 'BRING A FRIEND TO DRIVE', '#ff7a45']];
function drawBoard(k) {
  if (!cv.c) { cv.c = document.createElement('canvas'); cv.c.width = 448; cv.c.height = 304; cv.g = cv.c.getContext('2d'); cv.tex = new THREE.CanvasTexture(cv.c); cv.tex.colorSpace = THREE.SRGBColorSpace; cv.tex.anisotropy = 4; }
  const g = cv.g, [a, b, col] = SLIDES[k % SLIDES.length], gr = g.createLinearGradient(0, 0, 448, 304);
  gr.addColorStop(0, '#0a1024'); gr.addColorStop(1, '#1c1038'); g.fillStyle = gr; g.fillRect(0, 0, 448, 304);
  for (let i = 0; i < 28; i++) { const h = 18 + 74 * Math.abs(Math.sin(i * 0.7 + k * 1.9) * Math.cos(i * 0.23 + k)); g.fillStyle = `hsl(${210 + i * 7}, 85%, 58%)`; for (let y = 0; y < h; y += 9) g.fillRect(8 + i * 15.6, 296 - y - 7, 12, 6); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const fit = (t, px, y, c) => { g.font = `800 ${px}px "Barlow Condensed", Figtree, Arial, sans-serif`; const w = g.measureText(t).width; if (w > 416) g.font = `800 ${Math.floor(px * 416 / w)}px "Barlow Condensed", Figtree, Arial, sans-serif`; g.fillStyle = c; g.fillText(t, 224, y); };
  fit(a, 82, 72, col); fit(b, 50, 146, '#ffffff'); cv.tex.needsUpdate = true;
}
function boardMat() {
  if (screenM) return screenM;
  drawBoard(0); cv.k = 0;
  screenM = new THREE.MeshBasicMaterial({ vertexColors: true, map: cv.tex }); // (the mesh has no uv: its colours are the place on the board)
  screenM.onBeforeCompile = (sh) => {
    sh.uniforms.uN = uN;
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '').replace('#include <common>', '#include <common>\nvarying vec2 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = color.rg;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vB; uniform float uN;').replace('#include <map_fragment>', 'diffuseColor.rgb = texture2D(map, vB).rgb * mix(1.15, 1.7, uN);').replace('#include <color_fragment>', '');
  };
  screenM.customProgramCacheKey = () => 'rhythmBoard';
  return screenM;
}
const swap = (root, name, m) => root.getObjectByName(name)?.traverse((o) => { if (o.isMesh) { o.material = m; o.castShadow = o.receiveShadow = false; } });

// ---------- by the doors ----------
const std = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
function sheet(pts, lift) { // a grid of [u, v] rows laid on the ground: [[u, v, alpha], ...] rows
  const pos = [], col = [], idx = [], n = pts[0].length;
  for (const r of pts) for (const [u, v, a = 1] of r) { const [x, z] = at(u, v); pos.push(x, terrainHeight(x, z) + lift, z); col.push(a, a * 0.86, a * 0.62); }
  for (let j = 0; j + 1 < pts.length; j++) for (let i = 0; i + 1 < n; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const rows = (u0, u1, nu, v0, v1, nv, f = () => 1) => Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => { const u = u0 + (u1 - u0) * i / nu, v = v0 + (v1 - v0) * j / nv; return [u, v, f(u, v)]; }));
function dress(root) {
  const g = new THREE.Group(), boxes = [], parts = new Map(); root.parent.add(g);
  const M = { gold: std(0xc9a14a, { metalness: 0.75, roughness: 0.3 }), dark: std(0x1d2230), rope: std(0x5a1fa8, { roughness: 0.9 }), white: std(0xe9ecee), wood: std(0x5d3b22), rug: std(0x3b1a6e, { roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }) };
  const add = (m, geo, u, y, v, ry = 0) => { const [x, z] = at(u, v), o = new THREE.Object3D(); o.position.set(x, terrainHeight(x, z) + y, z); o.rotation.y = H + ry; o.updateMatrix(); geo.applyMatrix4(o.matrix); (parts.get(m) || parts.set(m, []).get(m)).push(geo.index ? geo.toNonIndexed() : geo); };
  const bx = (m, w, h, d, u, y, v, ry) => add(m, new THREE.BoxGeometry(w, h, d), u, y + h / 2, v, ry);
  const cy = (m, r0, r1, h, u, y, v, n = 12) => add(m, new THREE.CylinderGeometry(r1, r0, h, n), u, y + h / 2, v);
  const block = (u, v, hu, hv, h) => { const [x, z] = at(u, v); boxes.push(makeBox(x, z, Math.cos(H), -Math.sin(H), hu, hv, terrainHeight(x, z) - 0.2, h + 0.2)); };
  // the carpet from the kerb to the doors, brass posts and ropes either side
  const rug = new THREE.Mesh(sheet(rows(-0.9, 2.9, 4, 6.15, 11.6, 6), 0.115), M.rug); rug.receiveShadow = true; g.add(rug);
  for (const u of [-1.5, 3.5]) {
    for (const v of [7, 9, 11]) { cy(M.gold, 0.17, 0.17, 0.04, u, 0.08, v); cy(M.gold, 0.028, 0.028, 0.92, u, 0.1, v, 8); add(M.gold, new THREE.SphereGeometry(0.055, 8, 6), u, 1.05, v); }
    for (const v of [7, 9]) { const [x0, z0] = at(u, v), [x1, z1] = at(u, v + 2), y0 = terrainHeight(x0, z0) + 0.94, y1 = terrainHeight(x1, z1) + 0.94; const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2 - 0.42, (z0 + z1) / 2), new THREE.Vector3(x1, y1, z1)); (parts.get(M.rope) || parts.set(M.rope, []).get(M.rope)).push(new THREE.TubeGeometry(c, 8, 0.03, 6).toNonIndexed()); }
    block(u, 9, 0.12, 2.1, 1);
  }
  // the valet's stand: a desk with a key board under a parasol
  bx(M.wood, 1.1, 1.05, 0.55, 7.2, 0.08, 10.4); bx(M.dark, 1.2, 0.06, 0.65, 7.2, 1.13, 10.4); bx(M.gold, 1.12, 0.05, 0.03, 7.2, 0.95, 10.69);
  bx(M.dark, 0.9, 0.75, 0.05, 7.2, 1.22, 10.18); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) bx(M.gold, 0.035, 0.1, 0.02, 6.88 + i * 0.16, 1.34 + j * 0.2, 10.215);
  cy(M.white, 0.03, 0.03, 2.5, 8.15, 0.08, 10.4, 8); cy(M.dark, 0.3, 0.26, 0.09, 8.15, 0.08, 10.4); add(M.rope, new THREE.ConeGeometry(1.35, 0.5, 12), 8.15, 2.72, 10.4); add(M.white, new THREE.CylinderGeometry(1.36, 1.36, 0.05, 12, 1, true), 8.15, 2.46, 10.4);
  block(7.4, 10.4, 1, 0.4, 1.2);
  // two brass luggage carts by the hotel side
  for (const [u, v] of [[-6.2, 9.6], [-7.6, 9.2]]) {
    bx(M.rug, 0.6, 0.08, 1.05, u, 0.3, v); for (const a of [-0.27, 0.27]) { for (const b of [-0.48, 0.48]) cy(M.dark, 0.08, 0.08, 0.05, u + a, 0.12, v + b, 8); }
    for (const b of [-0.48, 0.48]) { for (const a of [-0.27, 0.27]) cy(M.gold, 0.018, 0.018, 1.25, u + a, 0.36, v + b, 6); add(M.gold, new THREE.TorusGeometry(0.27, 0.018, 5, 12, Math.PI), u, 1.61, v + b); }
    const [x, z] = at(u, v); void x; void z; bx(M.gold, 0.035, 0.035, 0.96, u, 1.87, v); block(u, v, 0.35, 0.55, 1.6);
  }
  for (const [m, L] of parts) {
    let n = 0; for (const q of L) n += q.attributes.position.count; const p = new Float32Array(n * 3), k = new Float32Array(n * 3); let o = 0;
    for (const q of L) { p.set(q.attributes.position.array, o); k.set(q.attributes.normal.array, o); o += q.attributes.position.array.length; q.dispose(); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(k, 3));
    const mesh = new THREE.Mesh(geo, m); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
  }
  // the light the canopy, the pillars and the LED wall throw on the ground (painted light, only at night)
  poolM ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const soft = (d, w) => Math.max(0, Math.min(1, d / w)), pool = new THREE.Mesh(sheet(rows(-34, 36, 24, 0.5, 34, 14, (u, v) => { const e = Math.min(soft(u + 34, 12), soft(36 - u, 12), soft(34 - v, 10)); return e * e * (3 - 2 * e) * (0.85 + 0.15 * Math.sin(u * 1.1)); }), 0.14), poolM);
  pool.renderOrder = 3; g.add(pool);
  addBoxes('rhythm-site', boxes);
  return { g, M, pool };
}
const SOLID = [[-74, -33.8, 37, 11.5, 24], [15.6, -65, 58, 37, 11.4], [45, -12.5, 28.5, 15, 11.4], [0, -15, 16.3, 15, 13.8], [1, 3, 6, 3, 4.5], [74.5, -30, 24.2, 24.3, 15.2], [81, 0, 11, 5.6, 10], [-24, -36, 8.2, 8.4, 9]].map(([u, v, hu, hv, h]) => [...at(u, v), hu, hv, h]);
const sign = at(3.1, 128);
export const RHYTHM_MODELS = [
  { file: 'rhythm', x: Q.x, z: Q.z, ground: true, dy: 0.12, h: H, load: 1500, lod: 380, clear: [[...at(15, -60), 25, 25]], solid: SOLID,
    onLoad: (root) => { swap(root, 'rhythm_led', ledMat()); S = dress(root); if (!STORY) floor().catch(() => {}); },
    onUnload: () => { if (!S) return; S.g.parent?.remove(S.g); S.g.traverse((o) => o.geometry?.dispose()); for (const k in S.M) S.M[k].dispose(); removeBoxes('rhythm-site'); S = null; } },
  { file: 'rhythmsign', x: sign[0], z: sign[1], ground: true, h: H + Math.PI / 2 - 0.12, load: 900, lod: 9999, clear: [], solid: [[...sign, 3.7, 1.2, 14]], onLoad: (root) => swap(root, 'rhythmsign_screen', boardMat()) },
];
export function updateRhythm(tSec, focus, n) {
  if (!focus) return;
  const d = Math.hypot(focus.x - Q.x, focus.z - Q.z); if (d > 1800) return;
  uT.value = tSec % 3600; uN.value = n;
  if (S) { S.g.visible = d < 320; poolM.opacity = n * 0.3; S.pool.visible = n > 0.03; }
  if (screenM && d < 500) { const k = Math.floor(tSec / 7) % SLIDES.length; if (k !== cv.k) { cv.k = k; drawBoard(k); } }
}
export const rhythmMats = () => [ledMat(), boardMat()]; // (for the shader warm-up)
