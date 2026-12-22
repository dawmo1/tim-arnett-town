// Materials for the city. Walls, roofs and ground share the surfaces and the facade shader of surfaces.js, so a whole
// tile's buildings draw in one call.
import * as THREE from 'three';
import { rng } from '../util.js';
import { nameTexture } from './names.js';
import { facadeMaterial, loadCitySurfaces, CY } from './surfaces.js';

export const STYLE_CELL = ['brick', 'stone', 'siding', 'glass', 'stucco', 'metal']; // (a tile's building style numbers)

function heightToNormal(cv, strength = 2.2) {
  const w = cv.width, h = cv.height, src = cv.getContext('2d').getImageData(0, 0, w, h).data;
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const ctx = out.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
  const H = (x, y) => src[((Math.min(h - 1, Math.max(0, y)) * w) + Math.min(w - 1, Math.max(0, x))) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    let nx = -dx, ny = dy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * w + x) * 4; d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function noiseTex(size, base, amt, seed, lines = null) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); const r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (let k = 0; k < size * size * 0.06; k++) { const v = Math.floor(r() * 255); g.fillStyle = `rgba(${v},${v},${v},${amt})`; g.fillRect(r() * size, r() * size, 1 + r() * 3, 1 + r() * 3); }
  if (lines) lines(g, size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Made-up business names for lit shop signs (8 x 16 grid of 256 x 64 cells).
export const SIGN_NAMES = ["Tim's Diner", 'Arnett Hardware', 'River City Pawn', 'Quad Coffee', 'Big Muddy BBQ', 'Bix Records', 'Lock & Dam Liquor', 'Bluff Barbers', 'Mississippi Mattress', 'Hilltop Tavern', 'Arnett Pharmacy', 'Paddlewheel Pizza', 'Barge Burgers', 'Brady St. Tattoo', 'Quad Nails', 'Iowa Cell Repair', 'Tim Taco', 'Village Bakery', 'River Rat Bait', 'Corn Belt Cafe', 'Dam Good Donuts', 'Arnett Insurance', 'Hawkeye Hobbies', 'Gold Coast Gifts', 'Eagle Point Optical', 'Riverbend Books', 'Bluff City Bikes', 'Pinewood Pub', 'Quad Vapes', 'Mayor Tim HQ', 'Prairie Florist', 'Second Hand Rose', 'Sweet Corn Sweets', 'Bridge View Bar', 'Davenport Dry Clean', 'Lucky Penny Laundry', 'Steamboat Subs', 'Old Town Antiques', 'Muddy Waters Coffee', 'Kimberly Kicks', 'Heartland Hair', 'Arsenal Army Surplus', 'Cornfield Comics', 'Rust Belt Records', 'Quad City Cleaners', 'Pork Tenderloin Palace', 'Tim Mart Express', 'Bettendorf Bagels', 'Rock Island Rugs', 'Moline Mobile', 'Lindsay Park Pets', 'River Drive Rentals', 'Bandshell Brews', 'Ferris Wheel Fun', 'Skybridge Sushi', 'Westside Wings', 'Northside Nutrition', 'Bucktown Bistro', 'Freight House Fitness', 'Locust St. Loans', 'Harrison Hot Dogs', 'Union Station Sandwiches', 'Mayor\'s Meat Market', 'Davenport Donuts'];
function signAtlas(lit) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024;
  const g = c.getContext('2d');
  const COLS = [['#b71c1c', '#fff'], ['#0d47a1', '#fff'], ['#1b5e20', '#fff'], ['#212121', '#ffd54f'], ['#4a148c', '#fff'], ['#f9a825', '#212121'], ['#004d40', '#ffeb3b'], ['#e65100', '#fff'], ['#fafafa', '#c62828'], ['#263238', '#80deea']];
  for (let i = 0; i < 128; i++) {
    const x = (i % 8) * 256, y = Math.floor(i / 8) * 64, name = SIGN_NAMES[i % SIGN_NAMES.length], [bg, fg] = COLS[(i * 7) % COLS.length];
    g.fillStyle = lit ? '#0a0a0a' : bg; g.fillRect(x + 2, y + 2, 252, 60);
    if (!lit) { g.strokeStyle = fg; g.lineWidth = 3; g.strokeRect(x + 6, y + 6, 244, 52); }
    g.fillStyle = lit ? fg : fg; g.font = `bold ${name.length > 16 ? 24 : 30}px Arial Black, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name.toUpperCase(), x + 128, y + 33, 236);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// spray-paint tags for older walls (4 x 2 grid)
function graffitiAtlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d'); const r = rng(77);
  const TAGS = ['TIM!', 'QC', 'BIX', 'RIVR', 'IOWA', 'SK8', 'DVN', 'ARNT'];
  for (let i = 0; i < 8; i++) {
    const x = (i % 4) * 256, y = Math.floor(i / 4) * 256, col = ['#ff1744', '#00e5ff', '#76ff03', '#ffea00', '#d500f9', '#ff9100'][Math.floor(r() * 6)];
    g.save(); g.translate(x + 128, y + 128); g.rotate((r() - 0.5) * 0.4);
    g.font = `900 ${70 + r() * 30}px Impact, Arial Black`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 14; g.strokeStyle = '#111'; g.strokeText(TAGS[i], 0, 0); g.fillStyle = col; g.fillText(TAGS[i], 0, 0);
    for (let k = 0; k < 6; k++) { g.fillStyle = col; g.fillRect(-90 + r() * 180, 30 + r() * 20, 3, 20 + r() * 40); } // drips
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Weather on the city's surfaces: wet roads go dark and glossy with puddles that mirror the sky and
// headlights; snow settles on anything facing up (roofs, lawns, and a thinner, slushy layer on roads).
export const WX = { wet: { value: 0 }, snow: { value: 0 }, puddles: { value: null }, macro: { value: null }, time: { value: 0 }, late: { value: 0 } };
// (WX.macro: a soft tileable noise for large-scale variation on the ground, roads and water; WX.time: seconds, for the
// water's ripples; WX.late: 0 in the evening -> 1 in the small hours, as windows go dark. daynight.js moves them.)
// Tileable value-noise fbm (R: broad 4-octave, G: finer 3-octave), grey levels round 0.5. 256 px, made once.
function macroTex() {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), img = g.createImageData(n, n), d = img.data, r = rng(123);
  const grid = (cells) => { const a = new Float32Array(cells * cells); for (let i = 0; i < a.length; i++) a[i] = r(); return a; };
  const val = (a, cells, x, y) => {
    const fx = x * cells / n, fy = y * cells / n, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), I = (i, j) => a[((j % cells + cells) % cells) * cells + ((i % cells + cells) % cells)];
    return (I(ix, iy) * (1 - sx) + I(ix + 1, iy) * sx) * (1 - sy) + (I(ix, iy + 1) * (1 - sx) + I(ix + 1, iy + 1) * sx) * sy;
  };
  const O1 = [4, 8, 16, 32].map((k) => [k, grid(k)]), O2 = [16, 32, 64].map((k) => [k, grid(k)]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let a = 0, w = 0.5, t = 0; for (const [k, gr] of O1) { a += val(gr, k, x, y) * w; t += w; w *= 0.5; }
    let b = 0; w = 0.5; let tb = 0; for (const [k, gr] of O2) { b += val(gr, k, x, y) * w; tb += w; w *= 0.5; }
    const i = (y * n + x) * 4; d[i] = Math.round(Math.min(1, Math.max(0, (a / t - 0.5) * 1.8 + 0.5)) * 255); d[i + 1] = Math.round(Math.min(1, Math.max(0, (b / tb - 0.5) * 1.8 + 0.5)) * 255); d[i + 2] = 128; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; return t;
}
function puddleTex() {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), r = rng(91);
  g.fillStyle = '#000'; g.fillRect(0, 0, n, n);
  g.filter = 'blur(6px)';
  for (let k = 0; k < 70; k++) {
    const x = r() * n, y = r() * n, rad = 6 + r() * 22;
    for (const [ox, oy] of [[0, 0], [n, 0], [-n, 0], [0, n], [0, -n]]) { g.fillStyle = `rgba(255,255,255,${0.5 + r() * 0.5})`; g.beginPath(); g.ellipse(x + ox, y + oy, rad * (1 + r()), rad, r() * 3, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; return t;
}
// Large-scale variation (graphics pass, 2026-12-19): lawns and fields get drier / lusher patches and a finer mottle,
// asphalt gets darker repaired strips and lighter worn stretches, sidewalks and lots a few stains, so a tiled texture
// doesn't read as one flat colour for a whole block. Two samples of the small macro noise in world space.
const MACRO = {
  ground: `{ vec2 mc = vec2(texture2D(wxMac, vWxP * 0.0021).r, texture2D(wxMac, vWxP * 0.019).g);
    float m1 = mc.x - 0.5, m2 = mc.y - 0.5, green = up * smoothstep(0.0, 0.06, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
    diffuseColor.rgb *= 1.0 + m1 * 0.3 + m2 * 0.16;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.16, 1.04, 0.72), smoothstep(0.05, 0.4, m1) * 0.55 * green); // (grass only: drier,
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.86, 1.02, 0.9), smoothstep(-0.05, -0.35, m1) * 0.6 * green); } // lusher)`,
  road: `{ vec2 mc = vec2(texture2D(wxMac, vWxP * 0.006).r, texture2D(wxMac, vWxP * 0.045).g);
    diffuseColor.rgb *= 1.0 + (mc.x - 0.5) * 0.26 + (mc.y - 0.5) * 0.12;
    roughnessFactor *= 1.0 - (mc.y - 0.5) * 0.18; }`,
  // buildings: each facade and roof a slightly different shade (weathering, repairs), roofs patchier from above
  roof: `{ float mc = texture2D(wxMac, vWxP * 0.017).g - 0.5;
    diffuseColor.rgb *= 1.0 + mc * mix(0.16, 0.34, up); }`,
  walk: `{ vec2 mc = vec2(texture2D(wxMac, vWxP * 0.011).r, texture2D(wxMac, vWxP * 0.07).g);
    diffuseColor.rgb *= 1.0 + (mc.x - 0.5) * 0.16 + (mc.y - 0.5) * 0.1; }`,
};
function weatherPatch(m, kind) {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r);
    sh.uniforms.wxWet = WX.wet; sh.uniforms.wxSnow = WX.snow; sh.uniforms.wxPud = WX.puddles; sh.uniforms.wxMac = WX.macro;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWxN; varying vec2 vWxP;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvWxN = normalize(mat3(modelMatrix) * objectNormal);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWxP = (modelMatrix * vec4(position, 1.0)).xz;');
    const road = kind === 'road', walk = kind === 'walk';
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float wxWet; uniform float wxSnow; uniform sampler2D wxPud; uniform sampler2D wxMac; varying vec3 vWxN; varying vec2 vWxP;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        {
          float up = smoothstep(0.55, 0.9, normalize(vWxN).y);
          ${MACRO[kind] || ''}
          ${road || walk ? `
          float pud = texture2D(wxPud, vWxP * 0.045).r;
          float wk = wxWet * (1.0 - wxSnow) * (${road ? '0.6 + 0.4 * pud' : '0.45 + 0.3 * pud'});
          roughnessFactor = mix(roughnessFactor, ${road ? '0.06' : '0.22'}, wk);
          diffuseColor.rgb *= 1.0 - ${road ? '0.5' : '0.3'} * wk;` : kind === 'ground' ? `
          diffuseColor.rgb *= 1.0 - 0.22 * wxWet * (1.0 - wxSnow);` : ''}
          float sn = wxSnow * up * ${road ? '(0.55 + 0.25 * texture2D(wxPud, vWxP * 0.11).r)' : kind === 'roof' ? '1.0' : '0.95'};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.98), sn);
          roughnessFactor = mix(roughnessFactor, 0.75, sn);
        }`);
  };
  m.customProgramCacheKey = () => prevKey + 'wx-' + kind;
  return m;
}
// Crop rows (30-inch corn/soy rows, tinted per field by vertex colour); u runs across the rows, 1 unit = 1 row.
function cropTex() {
  const c = document.createElement('canvas'); c.width = 32; c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#6e5a46'; g.fillRect(0, 0, 32, 64);
  g.fillStyle = '#ffffff'; g.fillRect(6, 0, 20, 64);
  g.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < 64; y += 4) g.fillRect(8 + ((y * 7) % 5), y, 16, 2);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// House night life in one material: porch lamps, TV / lamp glow in windows, Christmas lights when it snows,
// neon. Vertex 'atlas' = (kind, phase): 0 porch, 1 window glow, 2 Christmas bulbs (uv.x counts bulbs), 3 neon.
export const GLOW = { night: { value: 0 }, time: { value: 0 } };
function glowMaterial() {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.gNight = GLOW.night; sh.uniforms.gTime = GLOW.time; sh.uniforms.gSnow = WX.snow;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 atlas; varying vec2 vK; varying vec2 vGUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvK = atlas; vGUv = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float gNight; uniform float gTime; uniform float gSnow; varying vec2 vK; varying vec2 vGUv;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float k = vK.x, ph = vK.y; vec3 c = diffuseColor.rgb;
        if (k < 0.5) { c = mix(c, vec3(1.0, 0.8, 0.5) * 2.2, gNight * step(ph, 0.85)); }
        else if (k < 1.5) {
          float on = gNight * step(ph, 0.55); if (on < 0.02) discard;
          float fl = 0.65 + 0.35 * sin(gTime * 9.0 + ph * 40.0) * sin(gTime * 2.7 + ph * 17.0);
          c = ph < 0.3 ? vec3(0.4, 0.6, 1.0) * 1.3 * fl : vec3(1.0, 0.78, 0.5) * 1.25;
          c *= on;
        } else if (k < 2.5) {
          if (gSnow < 0.15) discard;
          if (fract(vGUv.x) > 0.45) discard;
          float i = mod(floor(vGUv.x), 5.0);
          vec3 b = i < 1.0 ? vec3(1.0, 0.15, 0.1) : i < 2.0 ? vec3(0.1, 1.0, 0.25) : i < 3.0 ? vec3(0.2, 0.4, 1.0) : i < 4.0 ? vec3(1.0, 0.8, 0.15) : vec3(1.0, 0.3, 0.8);
          c = b * (0.45 + gNight * 2.2 * (0.75 + 0.25 * sin(gTime * 3.0 + floor(vGUv.x) * 1.7)));
        } else { c *= 0.5 + gNight * 1.8; }
        diffuseColor.rgb = c;
      }`);
  };
  m.customProgramCacheKey = () => 'houseGlow';
  return m;
}
// The river (graphics pass, 2026-12-19): two layers of ripples drifting different ways (one small normal map sampled
// twice in world space) catch the sky and the sun; they fade out with distance, where they would only shimmer, and the
// surface gets a touch rougher there so the far river is a soft sheen rather than a mirror. Low: the plain surface.
function waveNormals() {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), img = g.createImageData(n, n), d = img.data, r = rng(321);
  const W = []; for (let k = 0; k < 14; k++) { const a = r() * Math.PI * 2, f = 1 + Math.floor(r() * (k < 5 ? 4 : 11)); W.push([Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), r() * 6.28, 1 / (1 + 0.6 * Math.hypot(Math.cos(a) * f, Math.sin(a) * f))]); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let h = 0; for (const [kx, ky, ph, a] of W) { const t = ((kx * x + ky * y) / n) * Math.PI * 2 + ph; h += Math.sin(t) * a + Math.sin(t * 2.0 + ph) * a * 0.25; }
    const v = Math.round(Math.min(1, Math.max(0, 0.5 + h * 0.14)) * 255), i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(heightToNormal(c, 3.2)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return t;
}
function waterMaterial(quality) {
  const m = new THREE.MeshStandardMaterial({ color: 0x3f6f7a, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.93 });
  if (quality === 'low') return m;
  m.normalMap = waveNormals(); m.normalScale.set(0.3, 0.3); m.envMapIntensity = 0.7;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.wTime = WX.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWaterP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWaterP = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWaterP; uniform float wTime;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat wDist = length(vViewPosition); roughnessFactor = mix(roughnessFactor, 0.2, smoothstep(80.0, 900.0, wDist));')
      .replace('texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0', `(texture2D(normalMap, vWaterP * 0.031 + vec2(wTime * 0.011, wTime * 0.004)).xyz + texture2D(normalMap, vWaterP * vec2(-0.057, 0.049) + vec2(-wTime * 0.006, wTime * 0.013)).xyz - 1.0)`)
      .replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * (1.0 - 0.8 * smoothstep(40.0, 500.0, wDist));');
  };
  m.customProgramCacheKey = () => 'river2';
  return m;
}
export const M = {};
export function initMaterials(quality = 'medium') {
  if (M.building) return M;
  loadCitySurfaces(quality); M.building = facadeMaterial(WX, GLOW);
  M.terrain = new THREE.MeshStandardMaterial({ vertexColors: true, map: noiseTex(256, '#d8d8d8', 0.18, 3), roughness: 0.95 });
  M.road = new THREE.MeshStandardMaterial({ vertexColors: true, map: noiseTex(256, '#bdbdbd', 0.22, 4, (g, s) => { g.fillStyle = 'rgba(0,0,0,.25)'; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(Math.random() * s, 0); g.lineTo(Math.random() * s, s); g.lineWidth = 1; g.strokeStyle = 'rgba(30,30,30,.25)'; g.stroke(); } }), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -20 });
  M.walk = new THREE.MeshStandardMaterial({ vertexColors: true, map: noiseTex(128, '#e4e1db', 0.12, 5, (g, s) => { g.fillStyle = 'rgba(80,80,80,.35)'; g.fillRect(0, 0, s, 2); g.fillRect(0, 0, 2, s); }), roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 });
  M.mark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -30 });
  // ground layers, bottom to top, each a clear step of depth offset apart (a few cm of lift alone fights at 150 m+):
  // terrain < crops -2 < sidewalks -6 < lots/driveways/aisles -10 < minor roads -14 < major roads + junctions -20 < paint -30
  M.lot = M.road.clone(); M.lot.polygonOffsetFactor = -1; M.lot.polygonOffsetUnits = -10;
  M.roadLo = M.road.clone(); M.roadLo.polygonOffsetUnits = -14;
  M.lod = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }); // far-LOD buildings (tile.js buildTileLite)
  M.signs = new THREE.MeshStandardMaterial({ map: signAtlas(false), emissiveMap: signAtlas(true), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  M.graffiti = new THREE.MeshStandardMaterial({ map: graffitiAtlas(), transparent: true, alphaTest: 0.3, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  M.rail = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -24 });
  M.water = waterMaterial(quality);
  M.far = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  M.farBox = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, emissive: 0xffc070, emissiveIntensity: 0 });
  // area-realism detail (src/city/areas.js): merged per tile, one draw call each
  M.wire = new THREE.LineBasicMaterial({ color: 0x23211f });
  M.crop = new THREE.MeshStandardMaterial({ vertexColors: true, map: cropTex(), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  // every text panel in one material: vertex 'atlas'.x = 1 glows at night (neon / shop / pylon), 0 doesn't (street, ghost signs)
  M.names = new THREE.MeshStandardMaterial({ map: nameTexture(), emissiveMap: nameTexture(), emissive: 0xffffff, emissiveIntensity: 0, alphaTest: 0.5, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  M.names.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 atlas; varying float vEm;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvEm = atlas.x;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEm;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vEm;');
  };
  M.names.customProgramCacheKey = () => 'namesGlow';
  M.namesLit = M.names;
  M.glow = glowMaterial();
  WX.puddles.value = puddleTex(); WX.macro.value = macroTex();
  weatherPatch(M.crop, 'ground'); weatherPatch(M.building, 'roof'); weatherPatch(M.terrain, 'ground'); weatherPatch(M.road, 'road'); weatherPatch(M.roadLo, 'road'); weatherPatch(M.lot, 'road'); weatherPatch(M.lod, 'roof'); weatherPatch(M.walk, 'walk'); weatherPatch(M.far, 'ground'); weatherPatch(M.farBox, 'roof');
  return M;
}
