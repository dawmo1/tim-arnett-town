// Interior decor kit (2026-12-09): the painted surfaces, props and fake light that dress your own rooms (property.js:
// apartments, houses, garages) and your businesses (biz.js). Everything here is cheap to draw:
// - surfaces are canvas textures made once and shared by every build (userData.keep, so interiors.js drop() leaves
//   them alone); geometry gets world-scaled UVs (uvBox / uvPlane: `tile` metres per repeat), so one texture fits any room
// - no real lights: lamps, LED strips and screens are MeshBasicMaterial, the soft pools round them additive planes
// - bake(group) merges a finished room's static meshes into one mesh per material (a room is a few dozen draw calls,
//   not a few hundred). Meshes with userData.live (a TV screen that switches) and anything that isn't a plain Mesh
//   (people, instanced meshes, sprites) are left as they are.
// One material per mesh always (drop() reads material.map.userData: a material array breaks it).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Fit, warmFit } from './fit.js';
import { cellOf } from './fitprint.js';
import * as S from './fitshop.js';
import { bevelBox } from './matlib.js';

const cache = new Map();
const once = (k, make) => { let x = cache.get(k); if (x === undefined) { x = make(); cache.set(k, x); } return x; };
const keep = (x) => { x.userData.keep = true; return x; };
// a seeded random (textures look the same on every visit)
export function rng(seed) { let s = typeof seed === 'number' ? seed >>> 0 : 0; if (typeof seed === 'string') for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const shade = (c, k) => { const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255, f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(r)},${f(g)},${f(b)})`; };

// ---------- textures ----------
// tex(key, w, h, draw): a canvas texture, made once (wrapping repeats; sRGB)
export function tex(key, w, h, draw, opt = {}) {
  return once(`t:${key}`, () => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h, rng(key));
    const t = new THREE.CanvasTexture(c); t.colorSpace = opt.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return keep(t);
  });
}
function noise(g, w, h, R, n, a, lo, hi, sz = 2) { for (let i = 0; i < n; i++) { const v = lo + R() * (hi - lo); g.fillStyle = `rgba(${v},${v},${v},${a})`; g.fillRect(R() * w, R() * h, sz, sz); } }
// the floors, walls and ceilings (draw functions: grey-ish ones get tinted by the material colour)
const DRAW = {
  // planks: c0 the base tone; rows across the texture, staggered joints, grain
  planks: (base, jit) => (g, w, h, R) => {
    const rows = 10, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -R() * w * 0.5;
      while (x < w) {
        const len = w * (0.35 + R() * 0.45), k = 1 + (R() - 0.5) * jit;
        g.fillStyle = shade(base, k); g.fillRect(x, r * rh, len, rh);
        for (let i = 0; i < 7; i++) { g.strokeStyle = `rgba(40,25,10,${0.05 + R() * 0.08})`; g.lineWidth = 1; g.beginPath(); const yy = r * rh + R() * rh; g.moveTo(x, yy); g.bezierCurveTo(x + len * 0.3, yy + (R() - 0.5) * 6, x + len * 0.7, yy + (R() - 0.5) * 6, x + len, yy + (R() - 0.5) * 4); g.stroke(); }
        g.fillStyle = 'rgba(20,12,6,0.55)'; g.fillRect(x, r * rh, 1.5, rh);
        x += len;
      }
      g.fillStyle = 'rgba(20,12,6,0.5)'; g.fillRect(0, r * rh, w, 1.5);
      // (wrap the row: the joint that runs off the right edge comes back on the left)
    }
  },
  marble: (g, w, h, R) => {
    g.fillStyle = '#e9e6e0'; g.fillRect(0, 0, w, h);
    for (let t = 0; t < 4; t++) { const ox = (t % 2) * w / 2, oy = Math.floor(t / 2) * h / 2; g.fillStyle = `rgba(${200 + R() * 30},${196 + R() * 30},${190 + R() * 30},0.5)`; g.fillRect(ox, oy, w / 2, h / 2); }
    for (let i = 0; i < 14; i++) { g.strokeStyle = `rgba(120,115,110,${0.08 + R() * 0.18})`; g.lineWidth = 0.6 + R() * 1.6; g.beginPath(); let x = R() * w, y = R() * h; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (R() - 0.3) * 60; y += (R() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
    g.fillStyle = 'rgba(150,145,138,0.9)'; g.fillRect(0, 0, w, 2); g.fillRect(0, h / 2 - 1, w, 2); g.fillRect(0, 0, 2, h); g.fillRect(w / 2 - 1, 0, 2, h);
  },
  carpet: (g, w, h, R) => { g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, h); noise(g, w, h, R, 9000, 0.25, 70, 200, 1.5); },
  concrete: (g, w, h, R) => {
    g.fillStyle = '#a8a7a2'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { const r = 20 + R() * 70, v = 140 + R() * 60; const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, `rgba(${v},${v},${v - 4},0.22)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.translate(R() * w, R() * h); g.fillStyle = gr; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); }
    noise(g, w, h, R, 5000, 0.18, 60, 220, 1.5);
    g.fillStyle = 'rgba(60,60,58,0.45)'; g.fillRect(0, 0, w, 1.5); g.fillRect(0, 0, 1.5, h); // saw cuts
  },
  epoxy: (g, w, h, R) => { g.fillStyle = '#7d8084'; g.fillRect(0, 0, w, h); for (const [c, n] of [['#2b2d30', 2600], ['#d8dadc', 2200], ['#5a6068', 2600], ['#3d5a80', 500]]) { g.fillStyle = c; for (let i = 0; i < n; i++) g.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); } },
  checker: (g, w, h) => { const n = 8, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = (i + j) % 2 ? '#2b2b2e' : '#ece8de'; g.fillRect(i * s, j * s, s, s); } g.fillStyle = 'rgba(0,0,0,0.25)'; for (let i = 0; i <= n; i++) { g.fillRect(i * s, 0, 1, h); g.fillRect(0, i * s, w, 1); } },
  tile: (g, w, h, R) => { const n = 4, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = 205 + R() * 20; g.fillStyle = `rgb(${v},${v},${v - 6})`; g.fillRect(i * s, j * s, s, s); } g.fillStyle = '#8d8a84'; for (let i = 0; i <= n; i++) { g.fillRect(i * s - 1, 0, 2, h); g.fillRect(0, i * s - 1, w, 2); } },
  subway: (g, w, h, R) => { g.fillStyle = '#9b9a96'; g.fillRect(0, 0, w, h); const rows = 8, rh = h / rows, bw = w / 4; for (let r = 0; r < rows; r++) for (let k = -1; k < 5; k++) { const x = k * bw + (r % 2) * bw / 2, v = 236 + R() * 14; const gr = g.createLinearGradient(0, r * rh, 0, r * rh + rh); gr.addColorStop(0, `rgb(${v},${v},${v})`); gr.addColorStop(1, `rgb(${v - 18},${v - 18},${v - 16})`); g.fillStyle = gr; g.fillRect(x + 1.5, r * rh + 1.5, bw - 3, rh - 3); } },
  plaster: (g, w, h, R) => { g.fillStyle = '#ededed'; g.fillRect(0, 0, w, h); noise(g, w, h, R, 4000, 0.06, 150, 255, 3); },
  brick: (g, w, h, R) => {
    g.fillStyle = '#bdb3a6'; g.fillRect(0, 0, w, h); const rows = 16, rh = h / rows, bw = w / 4;
    for (let r = 0; r < rows; r++) for (let k = -1; k < 5; k++) {
      const x = k * bw + (r % 2) * bw / 2, t = R();
      g.fillStyle = t < 0.15 ? '#6e2f22' : t < 0.35 ? '#8a3c2a' : t < 0.7 ? '#9a4a34' : '#a85a40'; g.fillRect(x + 2, r * rh + 2, bw - 4, rh - 4);
      g.fillStyle = `rgba(0,0,0,${R() * 0.18})`; g.fillRect(x + 2, r * rh + rh * 0.55, bw - 4, rh * 0.45 - 2);
    }
    noise(g, w, h, R, 3000, 0.12, 40, 220, 2);
  },
  slat: (g, w, h) => { g.fillStyle = '#d9dadb'; g.fillRect(0, 0, w, h); const n = 8, s = h / n; for (let i = 0; i < n; i++) { g.fillStyle = '#7c8086'; g.fillRect(0, i * s, w, 3); g.fillStyle = '#f2f3f4'; g.fillRect(0, i * s + 3, w, 2); } },
  wainscot: (g, w, h) => { g.fillStyle = '#efece6'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 3; g.strokeRect(14, 14, w - 28, h - 28); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2; g.strokeRect(17, 17, w - 34, h - 34); },
  drop: (g, w, h, R) => { g.fillStyle = '#e4e2dc'; g.fillRect(0, 0, w, h); noise(g, w, h, R, 3000, 0.25, 120, 200, 1.2); g.fillStyle = '#b9b6ae'; g.fillRect(0, 0, w, 3); g.fillRect(0, 0, 3, h); g.fillRect(0, h / 2 - 1, w, 3); g.fillRect(w / 2 - 1, 0, 3, h); },
  ceil: (g, w, h, R) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); noise(g, w, h, R, 2500, 0.05, 160, 255, 3); },
  diamond: (g, w, h) => { g.fillStyle = '#a7abb0'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) { g.save(); g.translate(x + 4, y + 8); g.rotate(0.6); g.fillStyle = '#d7dadd'; g.fillRect(-6, -1.5, 12, 3); g.fillStyle = '#6f7378'; g.fillRect(-6, 1.5, 12, 1); g.restore(); } },
  hazard: (g, w, h) => { g.fillStyle = '#f2c21b'; g.fillRect(0, 0, w, h); g.fillStyle = '#151515'; for (let x = -h; x < w + h; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 16, 0); g.lineTo(x + 16 + h, h); g.lineTo(x + h, h); g.fill(); } },
  mylar: (g, w, h, R) => { g.fillStyle = '#e8ece8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { const x = R() * w; g.fillStyle = `rgba(255,255,255,${R() * 0.6})`; g.fillRect(x, 0, 2 + R() * 6, h); g.fillStyle = `rgba(120,130,120,${R() * 0.2})`; g.fillRect(x + 6, 0, 1 + R() * 3, h); } },
  rubber: (g, w, h, R) => { g.fillStyle = '#2a2a2c'; g.fillRect(0, 0, w, h); noise(g, w, h, R, 4000, 0.3, 20, 90, 2); },
  wood: (g, w, h, R) => { g.fillStyle = '#b08a62'; g.fillRect(0, 0, w, h); for (let i = 0; i < 50; i++) { g.strokeStyle = `rgba(70,40,15,${0.05 + R() * 0.12})`; g.lineWidth = 1 + R() * 2; g.beginPath(); const y = R() * h; g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + (R() - 0.5) * 14, w * 0.6, y + (R() - 0.5) * 14, w, y + (R() - 0.5) * 6); g.stroke(); } },
  fabric: (g, w, h, R) => { g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 2) { g.fillStyle = `rgba(0,0,0,${0.03 + R() * 0.05})`; g.fillRect(0, y, w, 1); } for (let x = 0; x < w; x += 2) { g.fillStyle = `rgba(255,255,255,${0.02 + R() * 0.05})`; g.fillRect(x, 0, 1, h); } },
  curtain: (g, w, h) => { g.fillStyle = '#e0e0e0'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x++) { const v = 0.5 + 0.5 * Math.sin((x / w) * Math.PI * 2 * 4); g.fillStyle = `rgba(0,0,0,${0.05 + 0.22 * v})`; g.fillRect(x, 0, 1, h); } },
  blind: (g, w, h) => { g.fillStyle = '#d8d6d0'; g.fillRect(0, 0, w, h); const n = 16, s = h / n; for (let i = 0; i < n; i++) { const gr = g.createLinearGradient(0, i * s, 0, i * s + s); gr.addColorStop(0, '#f4f3ef'); gr.addColorStop(0.8, '#cfccc4'); gr.addColorStop(1, '#8e8b84'); g.fillStyle = gr; g.fillRect(0, i * s, w, s); } },
  stone: (g, w, h, R) => { g.fillStyle = '#4a463f'; g.fillRect(0, 0, w, h); let y = 0; while (y < h) { const rh = 14 + R() * 18; let x = -R() * 30; while (x < w) { const rw = 26 + R() * 40, v = 120 + R() * 70; g.fillStyle = `rgb(${v},${v - 6},${v - 14})`; g.fillRect(x + 2, y + 2, rw - 3, rh - 3); g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(x + 2, y + rh * 0.6, rw - 3, rh * 0.4 - 1); x += rw; } y += rh; } },
  // corrugated steel cladding (hangar walls and roof): vertical ribs with a light edge and a shadow, faint streaks
  ribs: (g, w, h, R) => { g.fillStyle = '#c9ccce'; g.fillRect(0, 0, w, h); const n = 8, s = w / n; for (let i = 0; i < n; i++) { const x = i * s, gr = g.createLinearGradient(x, 0, x + s, 0); gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(0.25, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(0,0,0,.08)'); gr.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = gr; g.fillRect(x, 0, s, h); } for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(90,80,60,${R() * 0.05})`; g.fillRect(R() * w, 0, 1 + R() * 2, h); } },
  // a tool pegboard: brown board with holes, a few painted tool outlines
  pegboard: (g, w, h) => { g.fillStyle = '#a8865c'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(40,25,10,.55)'; for (let y = 6; y < h; y += 12) for (let x = 6; x < w; x += 12) g.fillRect(x, y, 2, 2); g.strokeStyle = '#1b1b1b'; g.lineWidth = 3; for (let i = 0; i < 7; i++) { const x = 20 + i * 34; g.beginPath(); g.moveTo(x, 20); g.lineTo(x, 70 + (i % 3) * 18); g.stroke(); g.strokeRect(x - 7, 70 + (i % 3) * 18, 14, 10); } g.beginPath(); g.arc(200, 100, 18, 0, 7); g.stroke(); },
  metal: (g, w, h, R) => { g.fillStyle = '#c4c7ca'; g.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { const v = 150 + R() * 90; g.fillStyle = `rgba(${v},${v},${v},0.25)`; g.fillRect(0, R() * h, w, 1); } },
};
const TEX = {
  oak: [512, 512, DRAW.planks(0xb88a5a, 0.22)], walnut: [512, 512, DRAW.planks(0x6e4a30, 0.25)], greywood: [512, 512, DRAW.planks(0x9c9286, 0.16)],
  honey: [512, 512, DRAW.planks(0xc8975e, 0.2)],
  marble: [256, 256, DRAW.marble], carpet: [256, 256, DRAW.carpet], concrete: [512, 512, DRAW.concrete], epoxy: [512, 512, DRAW.epoxy],
  checker: [256, 256, DRAW.checker], tile: [256, 256, DRAW.tile], subway: [256, 256, DRAW.subway], plaster: [256, 256, DRAW.plaster],
  brick: [512, 512, DRAW.brick], slat: [128, 128, DRAW.slat], wainscot: [128, 128, DRAW.wainscot], drop: [128, 128, DRAW.drop], ceil: [128, 128, DRAW.ceil],
  diamond: [128, 128, DRAW.diamond], hazard: [128, 32, DRAW.hazard], mylar: [256, 256, DRAW.mylar], rubber: [128, 128, DRAW.rubber],
  wood: [256, 256, DRAW.wood], curtain: [128, 64, DRAW.curtain], blind: [64, 128, DRAW.blind], stone: [256, 256, DRAW.stone], fabric: [64, 64, DRAW.fabric], metal: [128, 128, DRAW.metal], ribs: [128, 128, DRAW.ribs], pegboard: [256, 128, DRAW.pegboard],
};
export const surfTex = (k) => { const [w, h, d] = TEX[k]; return tex(k, w, h, d); };

// ---------- materials (cached; none of them are freed with a room) ----------
// a lit material; k: one of TEX (tinted by c) or omitted
export const std = (c, r = 0.8, mt = 0, k = '') => once(`s:${c}:${r}:${mt}:${k}`, () => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: mt, map: k ? surfTex(k) : null }); m.userData.sf = [c, r, mt, k]; return m; });
// glowing, unlit (lamps, screens, LED strips); k: a TEX or a texture key
export const basic = (c, k = '') => once(`b:${c}:${k}`, () => { const m = new THREE.MeshBasicMaterial({ color: c, map: k ? surfTex(k) : null }); if (!k) m.userData.lit = c; return m; });
// a painted texture (props, posters, signs): lit or unlit
export const pic = (key, w, h, draw, lit = false, r = 0.8) => once(`p:${key}:${lit}:${r}`, () => { const t = tex(key, w, h, draw); return lit ? new THREE.MeshStandardMaterial({ map: t, roughness: r }) : new THREE.MeshBasicMaterial({ map: t }); });
// the soft round glow (additive): pools of light on ceilings, walls and floors, light cones
const glowTex = () => tex('glow', 128, 128, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
export const glowMat = (c, op = 0.5) => once(`gl:${c}:${op}`, () => { const m = new THREE.MeshBasicMaterial({ map: glowTex(), color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); m.userData.pool = [c, op]; return m; });
const poolMat = () => once('pools', () => new THREE.MeshBasicMaterial({ map: glowTex(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
export const warmDecor = () => [...warmFit(), poolMat()];
// a beam of light (additive, fades along its length): lit from the top of the texture
export const beamMat = (c, op = 0.25) => once(`bm:${c}:${op}`, () => new THREE.MeshBasicMaterial({ map: tex('beam', 32, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }), color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));

// Which photo surface (matlib.js) stands in for a painted one: std()'s texture key and look, to [surface, colour, options]
const NAT = { natural: true }, KEYS = { oak: 'woodFloor', walnut: 'parquet', honey: 'woodFloor', greywood: 'planks', marble: 'marble', carpet: 'carpetDeep', concrete: 'concrete', epoxy: 'concrete', checker: 'checker', tile: 'tile', subway: 'tileSmall', plaster: 'plaster', brick: 'brick', slat: 'siding', wainscot: 'siding', drop: 'ceiling', ceil: 'plaster', diamond: 'plate', mylar: 'steel', rubber: 'rubber', wood: 'wood', curtain: 'fabric', stone: 'tileStone', fabric: 'fabric', metal: 'steel', ribs: 'corrugated' };
export function surfOf(c, r = 0.8, mt = 0, k = '') {
  if (k) { const n = KEYS[k]; if (!n) return null; if (k === 'walnut') return c === 0xffffff ? [n, null] : ['wood', shadeHex(c, 1.15)]; if (k === 'plaster' || k === 'wood' || k === 'fabric' || k === 'curtain' || k === 'carpet' || k === 'metal' || k === 'slat' || k === 'wainscot' || k === 'ribs' || k === 'rubber') return [n, c]; return c === 0xffffff ? [n, null] : [n, c, NAT]; }
  if (mt >= 0.45) return ['steel', shadeHex(c, 1.15)]; if (r <= 0.45 && c === 0x2f2f33) return ['leather', c]; return r >= 0.9 && r < 1 ? ['fabric', c] : ['powder', c];
}

// ---------- geometry with world-scaled UVs ----------
// (per build: bake() merges and later drop() frees them)
export function uvBox(sx, sy, sz, tile = 1) {
  const geo = new THREE.BoxGeometry(sx, sy, sz), uv = geo.attributes.uv;
  const face = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]]; // px nx py ny pz nz
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * face[f][0] / tile, uv.getY(k) * face[f][1] / tile); }
  return geo;
}
export function uvPlane(w, h, tile = 1) { const geo = new THREE.PlaneGeometry(w, h), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tile); return geo; }
// shared shapes (kept; meshes scale them)
export const G = {
  get cyl() { return once('g:cyl', () => keep(new THREE.CylinderGeometry(0.5, 0.5, 1, 14))); },
  get cyl6() { return once('g:cyl6', () => keep(new THREE.CylinderGeometry(0.5, 0.5, 1, 6))); },
  get cone() { return once('g:cone', () => keep(new THREE.CylinderGeometry(0.12, 0.5, 1, 14, 1, true))); },
  get sphere() { return once('g:sph', () => keep(new THREE.SphereGeometry(0.5, 12, 8))); },
  get blob() { return once('g:blob', () => keep(new THREE.IcosahedronGeometry(0.5, 1))); },
  get disc() { return once('g:disc', () => keep(new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2))); },
  get tyre() { return once('g:tyre', () => keep(new THREE.TorusGeometry(0.31, 0.12, 8, 16).rotateX(Math.PI / 2))); },
  get plane() { return once('g:plane', () => keep(new THREE.PlaneGeometry(1, 1))); },
  get box() { return once('g:box', () => keep(new THREE.BoxGeometry(1, 1, 1))); },
};

// ---------- the kit: k = kit(parent) gives builders that add meshes under parent (local coordinates) ----------
// kit.F is the room's Fit (fit.js): kit.fit(x, z, ry, (F) => {...}, group) draws fittings straight into it, at a place in
// the room or in one of its groups; bake() finishes it along with the plain meshes.
export function kit(parent) {
  const F = parent.userData.F || (parent.userData.F = new Fit()); let sn = 3;
  // where a group stands in the room: [x, y, z, turn]
  const where = (p) => { let x = 0, y = 0, z = 0, a = 0; for (let q = p; q && q !== parent; q = q.parent) { const r = q.rotation.y, c = Math.cos(r), s = Math.sin(r); [x, z] = [q.position.x + x * c + z * s, q.position.z - x * s + z * c]; y += q.position.y; a += r; } return [x, y, z, a]; };
  const fit = (x, z, ry, fn, p, y = 0) => { const [gx, gy, gz, a] = where(p); F.at(gx, gz, a, () => F.at(x, z, ry, () => fn(F), y), gy); };
  const add = (geo, m, x, y, z, p = parent) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = false; o.receiveShadow = true; p.add(o); return o; };
  const K = {
    add, F, fit, root: parent,
    // light from a lamp worked into the room's colours (k: how strong, r: how far)
    light: (x, y, z, c = 0xfff2dc, k = 0.8, r = 2.4, p) => fit(0, 0, 0, () => F.lamp(x, y, z, c, k, r), p),
    // a plain box (shared unit cube, scaled)
    box: (sx, sy, sz, x, y, z, m, p) => { const o = add(G.box, m, x, y, z, p); o.scale.set(sx, sy, sz); return o; },
    // a textured box with world UVs
    tbox: (sx, sy, sz, x, y, z, m, tile = 1, p) => add(uvBox(sx, sy, sz, tile), m, x, y, z, p),
    cyl: (r, h, x, y, z, m, p, geo = G.cyl) => { const o = add(geo, m, x, y, z, p); o.scale.set(r * 2, h, r * 2); return o; },
    ball: (r, x, y, z, m, p) => { const o = add(G.sphere, m, x, y, z, p); o.scale.setScalar(r * 2); return o; },
    // a picture / sign on a wall: facing ry (0 = +z)
    plane: (w, h, x, y, z, ry, m, p) => { const o = add(G.plane, m, x, y, z, p); o.scale.set(w, h, 1); o.rotation.y = ry; return o; },
    // a flat thing on the floor / ceiling (up: facing up; down: facing down)
    flat: (w, d, x, y, z, m, down = false, p) => { const o = add(G.plane, m, x, y, z, p); o.scale.set(w, d, 1); o.rotation.x = down ? Math.PI / 2 : -Math.PI / 2; return o; },
    // a soft additive glow: a pool on a ceiling (down), floor (up) or wall (ry)
    pool: (r, x, y, z, c, op, face = 'down', p) => { const o = add(G.plane, glowMat(c, op), x, y, z, p); o.scale.set(r * 2, r * 2, 1); if (face === 'down') o.rotation.x = Math.PI / 2; else if (face === 'up') o.rotation.x = -Math.PI / 2; else o.rotation.y = face; o.renderOrder = 2; return o; },
    // a potted plant: pot, soil, a few leafy clusters
    plant: (x, z, s = 1, p) => { sn += 7; fit(x, z, 0, () => S.plant(F, 0, 0, Math.max(0.35, 1.05 * s), { pot: [0x3a3a3a, 0xd9d4c8, 0x8a4a32][sn % 3], potR: Math.max(0.05, 0.17 * s), seedN: sn }), p); },
    // a tall one
    tallPlant: (x, z, p) => { sn += 11; fit(x, z, 0, () => S.plant(F, 0, 0, 1.95, { pot: 0xd9d4c8, potR: 0.21, seedN: sn }), p); },
    // a ceiling light let into the ceiling
    downlight: (x, y, z, c = 0xfff2dc, r = 0.09, p) => fit(x, z, 0, () => F.spot(0, y, 0, c, 0.75), p),
    // a pendant lamp hanging from y (the ceiling) down to y - drop
    pendant: (x, y, z, drop, shade = 0x1b1b1b, p) => fit(x, z, 0, () => F.pendant(0, y, 0, y - drop - 0.22, shade, 0.2, 0xffd9a0, 0.8), p),
    // a linear LED fitting (len along x, or along z with alongZ)
    strip: (len, x, y, z, alongZ = false, c = 0xeef4ff, p) => fit(x, z, alongZ ? Math.PI / 2 : 0, () => { F.box(0, y - 0.03, 0, len + 0.08, 0.06, 0.2, 'powder', 0xd8dade, { bevel: 0.01 }); for (const s of [-1, 1]) F.box(s * (len / 2 + 0.02), y - 0.06, 0, 0.05, 0.05, 0.2, 'powder', 0x3a3d40, { bevel: 0.004 }); F.flat(F.gl, 0, y - 0.072, 0, len - 0.02, 0.15, 'lens', c, -1); const n = Math.max(1, Math.round(len / 1.4)); for (let i = 0; i < n; i++) F.lamp(-len / 2 + ((i + 0.5) * len) / n, y - 0.1, 0, c, 0.85, 3); }, p),
    // a stack of tyres: treaded, with sidewalls and a hole through the middle
    tyres: (x, z, n, p) => { for (let k = 0; k < n; k++) fit(x + ((k * 7) % 3 - 1) * 0.012, z, k * 0.7, () => S.tyre(F, 0, 0.11 + k * 0.205, 0), p); },
    // an oil drum with rolled ribs, a rim and bungs
    drum: (x, z, c, p) => fit(x, z, 0, () => { F.lathe([[0.001, 0.004], [0.285, 0.004], [0.295, 0.02], [0.285, 0.04], [0.285, 0.27], [0.298, 0.29], [0.285, 0.31], [0.285, 0.57], [0.298, 0.59], [0.285, 0.61], [0.285, 0.84], [0.297, 0.86], [0.297, 0.88], [0.28, 0.88], [0.275, 0.86], [0.001, 0.86]], 0, 0, 0, 'powder', c, 24).cyl(0.17, 0.866, 0.04, 0.03, 0.014, 'steel', null, { seg: 12 }).cyl(-0.16, 0.866, -0.1, 0.018, 0.012, 'steel', null, { seg: 10 }).print(0, 0.45, 0.2875, 0.2, 0.14, 'white', 0xf2ead0); }, p),
    // a wooden pallet with a load on it (load: material or null)
    pallet: (x, z, load, h = 0.9, p) => { fit(x, z, 0, () => S.pallet(F), p); if (load) K.box(1.1, h, 0.95, x, 0.15 + h / 2, z, load, p); },
    // a cardboard box: taped, with a label
    carton: (x, y, z, sx, sy, sz, p) => fit(x, z, 0, () => { F.box(0, sy / 2, 0, sx, sy, sz, 'powder', 0xb08a5c, { bevel: 0.006 }).box(0, sy, 0, sx + 0.002, 0.003, 0.055, 'powder', 0xd9c79c, { bevel: 0 }); F.print(sx * 0.2, sy * 0.45, sz / 2 + 0.003, Math.min(0.14, sx * 0.35), Math.min(0.09, sy * 0.35), 'white', 0xf4f1e8); for (const s of [-1, 1]) F.box(s * sx / 2, sy * 0.86, 0, 0.003, sy * 0.24, 0.055, 'powder', 0xd9c79c, { bevel: 0 }); }, p, y),
    // a metal shelving unit (len along local x, facing +z), shelves at the given heights, with goods from fill(y, x0, x1)
    shelving: (len, d, h, x, z, ry, levels, fill, col = 0x5b6066, p) => {
      const o = new THREE.Group(); o.position.set(x, 0, z); o.rotation.y = ry; (p || parent).add(o);
      fit(0, 0, 0, () => { for (const sx of [-1, 1]) { for (const sz of [-1, 1]) F.box(sx * (len / 2 - 0.02), h / 2, sz * (d / 2 - 0.02), 0.04, h, 0.04, 'steel', col, { bevel: 0.004 }); F.rod([sx * (len / 2 - 0.02), 0.2, -d / 2 + 0.04], [sx * (len / 2 - 0.02), h - 0.15, d / 2 - 0.04], 0.007, 'steel', col, 6); }
        for (const y of levels) { F.box(0, y, 0, len - 0.05, 0.022, d - 0.02, 'steel', 0x9aa0a6, { bevel: 0 }); for (const sz of [-1, 1]) F.box(0, y - 0.01, sz * (d / 2 - 0.012), len - 0.05, 0.05, 0.016, 'powder', 0xc8641e, { bevel: 0.003 }); } }, o);
      if (fill) for (const y of levels) fill(o, y + 0.012, len, d);
      return o;
    },
  };
  return K;
}
export const shadeHex = (c, k) => { const f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255); };

// ---------- bake: merge static meshes by material ----------
// Plain opaque materials that differ only in colour are folded into one: the colour goes into the vertices (a lit one
// per texture / roughness / metalness step, an unlit one per texture), so a room of many-coloured props is a handful
// of draw calls. Transparent and additive ones merge only with their own material.
const _inv = new THREE.Matrix4(), _m = new THREE.Matrix4();
const q10 = (v) => Math.round(v * 10) / 10;
function foldKey(mt) {
  if (mt.transparent || mt.vertexColors) return null;
  if (mt.type === 'MeshStandardMaterial' && !mt.emissive.getHex() && !mt.emissiveMap && !mt.normalMap) return `s:${mt.map ? mt.map.uuid : ''}:${q10(mt.roughness)}:${q10(mt.metalness)}`;
  if (mt.type === 'MeshBasicMaterial' && !mt.alphaMap) return `b:${mt.map ? mt.map.uuid : ''}:${mt.side}`;
  return null;
}
const foldMat = (k, mt) => once(`fold:${k}`, () => (mt.type === 'MeshBasicMaterial'
  ? new THREE.MeshBasicMaterial({ map: mt.map, side: mt.side, vertexColors: true })
  : new THREE.MeshStandardMaterial({ map: mt.map, roughness: q10(mt.roughness), metalness: q10(mt.metalness), vertexColors: true })));
// The plain meshes go over into the room's Fit: painted surfaces become the photo ones, boxes get bevelled edges, unlit
// colours join one glowing mesh, every soft pool one additive one. What has its own picture stays as it is.
const _v = new THREE.Vector3(), _sc = new THREE.Vector3(), _pp = new THREE.Vector3(), _qq = new THREE.Quaternion(), _cc = new THREE.Color();
function finePlane(g, w, h) { const a = Math.max(1, Math.round(w / 0.5)), b = Math.max(1, Math.round(h / 0.5)); g.dispose?.(); return new THREE.PlaneGeometry(w, h, a, b); }
function toFit(root, F, pools) {
  const drop = [], W = cellOf('white'), wu = (W[0] + W[2]) / 2, wv = (W[1] + W[3]) / 2;
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.live || Array.isArray(o.material) || !o.visible) return;
    for (let q = o.parent; q && q !== root; q = q.parent) if (q.userData.live || q.userData.person) return;
    const u = o.material.userData, G0 = o.geometry; let sf = null; if (u.sf) { sf = surfOf(...u.sf); if (!sf) return; } else if (u.lit === undefined && !u.pool) return;
    _m.multiplyMatrices(_inv, o.matrixWorld); const P0 = G0.attributes.position; drop.push(o);
    if (!sf) {
      const S = u.pool ? pools : F.gl, k = S.n, [c, op] = u.pool || [u.lit, 1]; _cc.set(c); const C = [_cc.r * op, _cc.g * op, _cc.b * op], U = G0.attributes.uv;
      for (let i = 0; i < P0.count; i++) { _v.fromBufferAttribute(P0, i).applyMatrix4(_m); S.vert([_v.x, _v.y, _v.z], [0, 1, 0], u.pool ? U.getX(i) : wu, u.pool ? U.getY(i) : wv, C, 1); }
      if (G0.index) for (const i of G0.index.array) S.I.push(k + i); else for (let i = 0; i < P0.count; i++) S.I.push(k + i); return;
    }
    // (a scaled unit cube or a box: made again at its real size, with soft edges)
    _m.decompose(_pp, _qq, _sc); let g = G0, own = false, sx = 1, sy = 1, sz = 1; const [nm, col, opt] = sf;
    if (G0.type === 'BoxGeometry') { const q = G0.parameters, w = q.width * _sc.x, h = q.height * _sc.y, d = q.depth * _sc.z, t = Math.min(w, h, d); g = bevelBox(w, h, d, nm === 'fabric' || nm === 'leather' ? Math.min(0.05, t * 0.35) : t > 0.05 ? 0.008 : t > 0.02 ? 0.003 : 0); own = true;
      if (Math.max(w, h, d) > 1.8 && t > 0.05) { const n = (v) => Math.max(1, Math.round(v / 0.55)); g.dispose(); g = new THREE.BoxGeometry(w, h, d, n(w), n(h), n(d)); } // (long ones in pieces, so the light falls across them)
      if (u.cab !== undefined && _qq.x * _qq.x + _qq.z * _qq.z < 0.01) { // a cupboard: real doors on the side that faces the room
        const a = 2 * Math.atan2(_qq.y, _qq.w), side = d > w ? Math.PI / 2 : 0; let ry = a + side; const R = F.room, tx = (R?.cx || 0) - _pp.x, tz = (R?.cz || 0) - _pp.z; if (Math.sin(ry) * tx + Math.cos(ry) * tz < 0) ry += Math.PI;
        const W2 = side ? d : w, D2 = side ? w : d; F.at(_pp.x, _pp.z, ry, () => S.doors(F, W2, h, 0, 0, D2 / 2, u.cab, { each: 0.6 }), _pp.y);
      } }
    else if (G0.type === 'PlaneGeometry') { g = finePlane({}, G0.parameters.width * _sc.x, G0.parameters.height * _sc.y); own = true; }
    else { if (G0 === G.blob || G0 === G.sphere) { g = new THREE.SphereGeometry(0.5, 14, 9); own = true; } else if (G0 === G.cyl && _sc.x > 0.1) { g = new THREE.CylinderGeometry(0.5, 0.5, 1, 20); own = true; } sx = _sc.x; sy = _sc.y; sz = _sc.z; }
    const k0 = F.b.parts.length, e = new THREE.Euler().setFromQuaternion(_qq); F.b.add(g, _pp.x, _pp.y, _pp.z, nm, col, { rx: e.x, ry: e.y, rz: e.z, sx, sy, sz, ...opt }); if (own) g.dispose(); if (G0.type === 'PlaneGeometry') F.b.parts[k0].shell = true;
  });
  for (const o of drop) { o.parent.remove(o); if (!o.geometry.userData.keep) o.geometry.dispose(); }
}
// a sign or picture that was put up near a wall hangs on it, on a board of its own
const _n = new THREE.Vector3(), _c0 = new THREE.Vector3();
function hang(root, F) {
  const R = F.room, X0 = R.cx || 0, Z0 = R.cz || 0;
  root.traverse((o) => {
    if (!o.isMesh || o.geometry.type !== 'PlaneGeometry' || o.material.transparent || !o.material.map || o.userData.free) return;
    for (let q = o; q && q !== root; q = q.parent) if (q.userData.person) return;
    _m.multiplyMatrices(_inv, o.matrixWorld); _n.fromBufferAttribute(o.geometry.attributes.normal, 0).transformDirection(_m); if (Math.abs(_n.y) > 0.1) return; o.geometry.computeBoundingBox(); o.geometry.boundingBox.getCenter(_c0).applyMatrix4(_m);
    const ax = Math.abs(_n.x) > 0.95 ? 'x' : Math.abs(_n.z) > 0.95 ? 'z' : null; if (!ax) return; const s = -Math.sign(_n[ax]), wall = (ax === 'x' ? X0 : Z0) + s * (ax === 'x' ? R.W : R.D), gap = (wall - _c0[ax]) * s; if (gap < -0.05 || gap > 0.3) return;
    const to = wall - s * 0.032, d = to - _c0[ax]; _v.set(0, 0, 0)[ax] = d; if (Math.abs(d) > 1e-4) { const p = o.parent; _v.add(_c0); const a = _c0.clone().applyMatrix4(root.matrixWorld), b = _v.applyMatrix4(root.matrixWorld); p.worldToLocal(a); p.worldToLocal(b); o.position.add(b.sub(a)); }
    _m.decompose(_pp, _qq, _sc); const w = o.geometry.parameters.width * _sc.x, h = o.geometry.parameters.height * _sc.y; if (w > 9) return; F.at(ax === 'x' ? wall : _c0.x, ax === 'x' ? _c0.z : wall, Math.atan2(_n.x, _n.z), () => F.box(0, _c0.y, 0.014, w + 0.05, h + 0.05, 0.03, 'powder', 0x24262a, { bevel: 0.006 }));
  });
}
// room: { W, D, h, cx, cz, y } half sizes and height (its light is set by that)
export function bake(root, room = null, light = {}) {
  root.updateMatrixWorld(true); _inv.copy(root.matrixWorld).invert();
  const F = root.userData.F; delete root.userData.F;
  if (F) {
    if (room) F.room = { y: 0, ...room }; const pools = { P: [], U: [], C: [], I: [], get n() { return this.P.length / 3; }, vert(p, n, u, v, c) { this.P.push(...p); this.U.push(u, v); this.C.push(...c); } };
    toFit(root, F, pools); if (F.room) hang(root, F); root.updateMatrixWorld(true); bakeRest(root); F.done(root, light);
    if (pools.n) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pools.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(pools.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(pools.C, 3)); g.setIndex(pools.I); const m = new THREE.Mesh(g, poolMat()); m.renderOrder = 2; m.name = 'pools'; m.userData.look = 'ok'; root.add(m); } // (soft light on the air: it may hang there)
    return root;
  }
  return bakeRest(root);
}
function bakeRest(root) {
  root.updateMatrixWorld(true); _inv.copy(root.matrixWorld).invert();
  const by = new Map(), drop = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.live || Array.isArray(o.material) || !o.visible) return;
    for (let q = o.parent; q && q !== root; q = q.parent) if (q.userData.live || q.userData.person) return;
    const f = foldKey(o.material), k = (f || o.material.uuid) + ':' + o.renderOrder;
    let l = by.get(k); if (!l) by.set(k, (l = { fold: f, list: [] })); l.list.push(o);
  });
  for (const { fold, list } of by.values()) {
    if (list.length < 2) continue;
    const geos = [];
    const indexed = list.every((o) => o.geometry.index);
    for (const o of list) {
      _m.multiplyMatrices(_inv, o.matrixWorld);
      let gg = o.geometry.clone(); gg.applyMatrix4(_m);
      for (const a of Object.keys(gg.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'uv') gg.deleteAttribute(a);
      if (!gg.attributes.uv) gg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(gg.attributes.position.count * 2), 2));
      gg.clearGroups();
      if (!indexed && gg.index) gg = gg.toNonIndexed();
      if (fold) { const n = gg.attributes.position.count, c = o.material.color, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } gg.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
      geos.push(gg);
    }
    const merged = mergeGeometries(geos, false);
    for (const gg of geos) gg.dispose();
    if (!merged) continue;
    drop.push(...list);
    merged.computeBoundingSphere();
    const mm = new THREE.Mesh(merged, fold ? foldMat(fold, list[0].material) : list[0].material); mm.renderOrder = list[0].renderOrder; mm.castShadow = false; mm.receiveShadow = true; root.add(mm);
  }
  for (const o of drop) { o.parent.remove(o); if (!o.geometry.userData.keep) o.geometry.dispose(); }
  // (empty groups left behind go too)
  const empty = []; root.traverse((o) => { if (o !== root && !o.isMesh && o.type === 'Group' && !o.children.length) empty.push(o); });
  for (const o of empty) o.parent?.remove(o);
  return root;
}

// ---------- painted things ----------
// a framed abstract canvas / print (k picks one of a few)
const ARTS = [
  (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f6b26b'); gr.addColorStop(0.55, '#e06666'); gr.addColorStop(1, '#3d2a4d'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(w * 0.62, h * 0.5, h * 0.16, 0, 7); g.fill(); g.fillStyle = '#1d2b3a'; g.beginPath(); g.moveTo(0, h * 0.72); for (let x = 0; x <= w; x += 16) g.lineTo(x, h * (0.66 + 0.06 * Math.sin(x / 23))); g.lineTo(w, h); g.lineTo(0, h); g.fill(); g.strokeStyle = '#c9b38a'; g.lineWidth = 3; g.beginPath(); g.moveTo(w * 0.1, h * 0.62); g.quadraticCurveTo(w * 0.5, h * 0.45, w * 0.9, h * 0.62); g.stroke(); },
  (g, w, h) => { g.fillStyle = '#f1ece2'; g.fillRect(0, 0, w, h); const c = ['#1f3a5f', '#d1495b', '#edae49', '#00798c', '#30638e']; for (let i = 0; i < 9; i++) { g.fillStyle = c[i % 5]; g.globalAlpha = 0.85; const x = (i * 37) % w, y = (i * 53) % h; if (i % 3) g.fillRect(x, y, 40 + (i * 7) % 50, 30 + (i * 11) % 40); else { g.beginPath(); g.arc(x, y, 18 + i * 2, 0, 7); g.fill(); } } g.globalAlpha = 1; },
  (g, w, h) => { g.fillStyle = '#0f1620'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { const x = (i * 29) % w, bw = 8 + (i * 13) % 20, bh = 20 + (i * 37) % (h * 0.6); g.fillStyle = '#1c2836'; g.fillRect(x, h - bh, bw, bh); g.fillStyle = 'rgba(255,214,140,.8)'; for (let y = h - bh + 4; y < h - 3; y += 6) if ((y + i) % 3) g.fillRect(x + 2, y, 2, 2); } g.fillStyle = '#e8d9b0'; g.beginPath(); g.arc(w * 0.8, h * 0.2, 8, 0, 7); g.fill(); },
  (g, w, h) => { g.fillStyle = '#e8e2d6'; g.fillRect(0, 0, w, h); g.strokeStyle = '#222'; g.lineWidth = 2.5; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(w / 2, h / 2, 6 + i * 9, i * 0.7, i * 0.7 + 4); g.stroke(); } g.fillStyle = '#c0392b'; g.fillRect(w * 0.15, h * 0.7, w * 0.2, h * 0.08); },
  (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2c5364'); gr.addColorStop(1, '#0f2027'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '900 34px Arial'; g.textAlign = 'center'; g.fillText('QC', w / 2, h / 2 + 4); g.font = '700 11px Arial'; g.fillText('QUAD CITIES', w / 2, h / 2 + 22); },
  (g, w, h) => { g.fillStyle = '#d9cbb0'; g.fillRect(0, 0, w, h); g.fillStyle = '#6b8e4e'; g.beginPath(); g.moveTo(0, h * 0.7); g.bezierCurveTo(w * 0.3, h * 0.5, w * 0.6, h * 0.8, w, h * 0.6); g.lineTo(w, h); g.lineTo(0, h); g.fill(); g.fillStyle = '#3e5f8a'; g.fillRect(0, h * 0.82, w, h * 0.18); g.fillStyle = '#f4f1e8'; g.fillRect(w * 0.4, h * 0.45, 10, 30); g.beginPath(); g.moveTo(w * 0.4 - 4, h * 0.45); g.lineTo(w * 0.4 + 5, h * 0.36); g.lineTo(w * 0.4 + 14, h * 0.45); g.fill(); },
  // (furniture.js) the Centennial Bridge's arches lit up at night over the river; a golden cornfield at sunset
  (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b1230'); gr.addColorStop(0.6, '#2a2f5a'); gr.addColorStop(1, '#0d1a2e'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#132640'; g.fillRect(0, h * 0.7, w, h * 0.3); g.strokeStyle = '#f2d27a'; g.lineWidth = 2.5; for (let i = 0; i < 4; i++) { const x0 = i * w / 4; g.beginPath(); g.moveTo(x0, h * 0.62); g.quadraticCurveTo(x0 + w / 8, h * 0.32, x0 + w / 4, h * 0.62); g.stroke(); } g.fillStyle = '#f2d27a'; g.fillRect(0, h * 0.62, w, 2); g.fillStyle = 'rgba(242,210,122,.35)'; for (let i = 0; i < 30; i++) g.fillRect((i * 37) % w, h * (0.72 + ((i * 13) % 20) / 100), 6 + (i % 4) * 3, 1.5); g.fillStyle = '#fff'; for (let i = 0; i < 25; i++) g.fillRect((i * 53) % w, (i * 29) % (h * 0.5), 1, 1); },
  (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h * 0.6); gr.addColorStop(0, '#f6b26b'); gr.addColorStop(1, '#ffe8a8'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#fff1c4'; g.beginPath(); g.arc(w * 0.3, h * 0.5, 14, 0, 7); g.fill(); g.fillStyle = '#c9952e'; g.fillRect(0, h * 0.55, w, h * 0.45); g.strokeStyle = '#8a6420'; g.lineWidth = 1.5; for (let x = -40; x < w + 40; x += 9) { g.beginPath(); g.moveTo(w / 2, h * 0.55); g.lineTo(x * 1.8 - w * 0.4, h); g.stroke(); } g.fillStyle = '#7a2a1e'; g.fillRect(w * 0.7, h * 0.4, 18, 16); g.beginPath(); g.moveTo(w * 0.7 - 3, h * 0.4); g.lineTo(w * 0.7 + 9, h * 0.32); g.lineTo(w * 0.7 + 21, h * 0.4); g.fill(); g.fillStyle = '#d8d0c0'; g.fillRect(w * 0.78, h * 0.3, 6, 22); },
];
export function artMat(k) { k = ((k % ARTS.length) + ARTS.length) % ARTS.length; return pic(`art${k}`, 160, 120, (g, w, h) => { ARTS[k](g, w, h); }, true, 0.6); }
// a framed picture on a wall, facing ry
export function framed(K, w, h, x, y, z, ry, k, frame = 0x1b1b1b) {
  const o = new THREE.Group(); o.position.set(x, y, z); o.rotation.y = ry; K.root.add(o);
  K.fit(0, 0, 0, (F) => { for (const s of [-1, 1]) F.box(s * (w / 2 + 0.018), 0, 0.012, 0.036, h + 0.072, 0.035, 'wood', frame, { bevel: 0.008 }).box(0, s * (h / 2 + 0.018), 0.012, w, 0.036, 0.035, 'wood', frame, { bevel: 0.008 }); F.box(0, 0, -0.002, w, h, 0.008, 'powder', 0xf2efe6, { bevel: 0 }); }, o);
  const mt = Math.min(w, h) * 0.09; K.add(G.plane, artMat(k), 0, 0, 0.0065, o).scale.set(w - mt, h - mt, 1);
  return o;
}
// a rug: k picks the pattern, c the main colour (the whole rug is one texture)
export function rugMat(k, c) {
  k %= 4;
  return pic(`rug${k}_${c}`, 256, 192, (g, w, h, R) => {
    const A = hex(c), B = hex(shadeHex(c, 0.55)), Lt = hex(shadeHex(c, 1.5)), cream = '#e9e0cc';
    if (k === 0) { // medallion rug
      g.fillStyle = B; g.fillRect(0, 0, w, h); g.fillStyle = cream; g.fillRect(8, 8, w - 16, h - 16); g.fillStyle = A; g.fillRect(16, 16, w - 32, h - 32);
      g.strokeStyle = cream; g.lineWidth = 2; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(w / 2, 30 + i * 12); g.lineTo(w - 50 - i * 12, h / 2); g.lineTo(w / 2, h - 30 - i * 12); g.lineTo(50 + i * 12, h / 2); g.closePath(); g.stroke(); }
      g.fillStyle = Lt; g.beginPath(); g.arc(w / 2, h / 2, 16, 0, 7); g.fill(); for (const [a, b] of [[30, 30], [w - 30, 30], [30, h - 30], [w - 30, h - 30]]) { g.fillStyle = B; g.beginPath(); g.arc(a, b, 9, 0, 7); g.fill(); }
    } else if (k === 1) { // stripes
      g.fillStyle = cream; g.fillRect(0, 0, w, h); const cols = [A, B, Lt, '#2b2b2b']; let x = 0; let i = 0; while (x < w) { const sw = 6 + R() * 22; g.fillStyle = cols[i++ % 4]; g.fillRect(x, 0, sw, h); x += sw + 4 + R() * 10; }
    } else if (k === 2) { // plain with a border, a soft pile
      g.fillStyle = A; g.fillRect(0, 0, w, h); for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(255,255,255,${R() * 0.07})`; g.fillRect(R() * w, R() * h, 2, 2); } g.strokeStyle = Lt; g.lineWidth = 5; g.strokeRect(10, 10, w - 20, h - 20);
    } else { // diamonds
      g.fillStyle = A; g.fillRect(0, 0, w, h); g.fillStyle = Lt; for (let yy = 0; yy < h + 32; yy += 32) for (let xx = (yy / 32) % 2 ? 16 : 0; xx < w + 32; xx += 32) { g.beginPath(); g.moveTo(xx, yy - 12); g.lineTo(xx + 10, yy); g.lineTo(xx, yy + 12); g.lineTo(xx - 10, yy); g.fill(); }
      g.strokeStyle = B; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    }
  }, true, 1);
}
// book spines (a shelf's worth, tiling along x)
export const booksMat = () => pic('books', 256, 64, (g, w, h, R) => { g.fillStyle = '#2a211b'; g.fillRect(0, 0, w, h); let x = 0; const cols = ['#7a1f1f', '#1f3a5f', '#2e5e3a', '#c9a227', '#5a3a6e', '#d8d0c0', '#8a4b2a', '#203040', '#b0472e']; while (x < w) { const bw = 5 + R() * 9, bh = h * (0.7 + R() * 0.28); g.fillStyle = cols[Math.floor(R() * cols.length)]; g.fillRect(x, h - bh, bw - 1, bh); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x + 1, h - bh + 6, bw - 3, 2); x += bw; } }, true, 0.8);
// cabinet doors (shaker fronts), tinted by the material colour: tile 0.6 m a door
export const cabMat = (c) => once(`cab:${c}`, () => Object.assign(new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, map: tex('cabdoor', 128, 128, (g, w, h) => { g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, 3, h); g.fillRect(0, 0, w, 3); g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 3; g.strokeRect(16, 16, w - 32, h - 32); g.fillStyle = '#9aa0a6'; g.fillRect(w - 30, h / 2 - 14, 5, 28); }) }), { userData: { sf: [c, 0.55, 0, 'wood'], cab: c } }));
// a glowing screen (unlit picture): kinds 'news', 'game', 'code', 'cctv', 'chart', 'eq', 'bars'
const SCREENS = {
  news: (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#163a6b'); gr.addColorStop(1, '#0b1a33'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#c62828'; g.fillRect(0, h * 0.74, w, h * 0.12); g.fillStyle = '#fff'; g.font = '900 11px Arial'; g.fillText('QC NEWS 8  ·  LIVE', 6, h * 0.83); g.fillStyle = '#d9c3a0'; g.fillRect(w * 0.55, h * 0.18, w * 0.3, h * 0.5); },
  game: (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f59e42'); gr.addColorStop(1, '#5b2a6e'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1a2a'; for (let i = 0; i < 12; i++) g.fillRect(i * 11, h * 0.5 - (i % 4) * 8, 9, h); g.fillStyle = '#fff'; g.font = '900 12px Impact, Arial'; g.fillText('PAUSED', w * 0.38, h * 0.3); },
  code: (g, w, h, R) => { g.fillStyle = '#0d1117'; g.fillRect(0, 0, w, h); for (let y = 6; y < h; y += 6) { g.fillStyle = ['#7ee787', '#79c0ff', '#ff7b72', '#d2a8ff', '#8b949e'][Math.floor(R() * 5)]; g.fillRect(4 + Math.floor(R() * 3) * 6, y, 10 + R() * (w * 0.6), 2); } },
  cctv: (g, w, h, R) => { g.fillStyle = '#0a0f0a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { const x = (i % 2) * w / 2, y = Math.floor(i / 2) * h / 2; g.fillStyle = `rgb(${40 + R() * 30},${55 + R() * 30},${45 + R() * 20})`; g.fillRect(x + 1, y + 1, w / 2 - 2, h / 2 - 2); g.fillStyle = '#7f8f7f'; g.fillRect(x + 6, y + h / 4, w / 6, h / 6); g.fillStyle = '#ff5252'; g.fillRect(x + 3, y + 3, 3, 3); } },
  chart: (g, w, h) => { g.fillStyle = '#10161f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2a3442'; for (let x = 0; x < w; x += 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.strokeStyle = '#3fd07a'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, h * 0.8); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * (0.75 - 0.5 * x / w + 0.08 * Math.sin(x / 7))); g.stroke(); },
  eq: (g, w, h) => { g.fillStyle = '#05010d'; g.fillRect(0, 0, w, h); const c = ['#ff2bd6', '#7c4dff', '#18ffff', '#b2ff59', '#ffd740']; for (let i = 0; i < 24; i++) { const bh = h * (0.2 + 0.7 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6))); g.fillStyle = c[i % 5]; g.fillRect(i * (w / 24) + 1, h - bh, w / 24 - 2, bh); } g.fillStyle = 'rgba(255,255,255,.9)'; g.font = '900 16px Impact, Arial'; g.textAlign = 'center'; g.fillText('CLUB LEVEE', w / 2, 20); },
  bars: (g, w, h) => { g.fillStyle = '#05010d'; g.fillRect(0, 0, w, h); const c = ['#ff2bd6', '#7c4dff', '#18ffff', '#b2ff59', '#ffd740']; for (let i = 0; i < 24; i++) { const bh = h * (0.2 + 0.7 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6))); g.fillStyle = c[i % 5]; g.fillRect(i * (w / 24) + 1, h - bh, w / 24 - 2, bh); } }, // (eq without the club's name: the crew hangout's DJ wall)
};
export const screenMat = (k) => pic(`scr_${k}`, 128, 72, SCREENS[k] || SCREENS.news);
// a sign / poster: lines of text on a colour (unlit when glow)
export function signMat(key, lines, bg, fg, w = 256, h = 96, glow = true, font = '900 30px Arial') {
  return pic(`sign_${key}`, w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const L = Array.isArray(lines) ? lines : [lines];
    L.forEach((t, i) => { g.font = i ? font.replace(/\d+px/, (m) => `${Math.round(parseInt(m) * 0.55)}px`) : font; g.fillText(t, w / 2, h * ((i + 1) / (L.length + 1)) + (i ? 0 : 2), w - 12); });
  }, !glow);
}
// a neon word on a transparent plane (additive)
export function neonMat(text, col, font = 'italic 700 64px "Brush Script MT", "Segoe Script", cursive') {
  return once(`neon:${text}:${col}`, () => new THREE.MeshBasicMaterial({ map: tex(`neon_${text}_${col}`, 512, 128, (g, w, h) => { g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = col; g.shadowBlur = 18; g.fillStyle = col; g.fillText(text, w / 2, h / 2, w - 20); g.shadowBlur = 4; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText(text, w / 2, h / 2, w - 20); }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
}
export { hex };
