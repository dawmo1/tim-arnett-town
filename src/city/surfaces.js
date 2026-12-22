// The city's walls, roofs and ground (Phase 11.f): 24 surfaces (tools/city-tex-build.py) in two texture arrays shared by
// every tile, and the facade shader. A tile's buildings are one mesh: every vertex says which surface it's made of and,
// on a wall, how its windows are laid out (bays x storeys), and the shader draws them: glass set back in the wall with
// jambs, sills, lintels and sashes, the sun's shadow in the opening, a room behind the glass, blinds, lit rooms at
// night. Nothing about a window is geometry, so a tile stays one draw call and a few thousand vertices.
import * as THREE from 'three';
import { CITY_SURF } from './surf-table.js';

const N = CITY_SURF.length;
export const SF = Object.fromEntries(CITY_SURF.map((s, i) => [s[0], i]));
const one = (r, g, b) => { const d = new Uint8Array(N * 4); for (let i = 0; i < N; i++) d.set([r, g, b, 255], i * 4); const t = new THREE.DataArrayTexture(d, 1, 1, N); t.needsUpdate = true; return t; };
const flat = () => { // (until the sheets arrive: each surface's mean colour, so a street never flashes grey)
  const d = new Uint8Array(N * 4), s = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); CITY_SURF.forEach((q, i) => d.set([...q[3].map(s), 255], i * 4));
  const t = new THREE.DataArrayTexture(d, 1, 1, N); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
};
export const CY = {
  cyCol: { value: flat() }, cyNr: { value: one(128, 128, 215) }, cyOrg: { value: new THREE.Vector2() /* the ground's texture origin: near the camera, whole 400 m */ },
  cyTab: { value: CITY_SURF.map((s) => new THREE.Vector4(...s[3], s[1])) }, cyFine: { value: 1 }, cyNight: { value: 0 }, cyLate: { value: 0 },
};
let size = 0, loading = null, lite = false, aniso = 8;
// Low's walls and ground are a shorter version of the same shaders (LITE): no bump maps, no depth-shifted windows, fewer
// noise lookups. Going to or from Low builds them again (Low's own programs are other ones anyway: it draws to the screen).
const LITES = new Set();
export function liteMaterial(m) { LITES.add(m); m.defines ||= {}; if (lite) m.defines.LITE = 1; return m; }
export function loadCitySurfaces(quality = 'medium') { // 'low' / 'medium' the half-size sheets, else full size; safe to call again
  const cell = quality === 'low' || quality === 'medium' ? 256 : 512;
  CY.cyFine.value = quality === 'low' ? 0 : 1; // (Low: no rooms behind the glass)
  aniso = quality === 'low' ? 2 : quality === 'medium' ? 4 : 8;
  if (lite !== (quality === 'low')) { lite = !lite; for (const m of LITES) { if (lite) m.defines.LITE = 1; else delete m.defines.LITE; m.needsUpdate = true; } }
  if (cell <= size || typeof document === 'undefined') return loading || Promise.resolve();
  size = cell; const suf = cell === 256 ? '_s' : '';
  const sheet = async (file, srgb) => {
    const im = new Image(); im.src = new URL(`../../assets/textures/${file}`, import.meta.url).href; await im.decode();
    const c = document.createElement('canvas'); c.width = c.height = cell; const g = c.getContext('2d', { willReadFrequently: true }), d = new Uint8Array(cell * cell * 4 * N);
    for (let i = 0; i < N; i++) {
      g.drawImage(im, (i % 6) * cell, Math.floor(i / 6) * cell, cell, cell, 0, 0, cell, cell); d.set(g.getImageData(0, 0, cell, cell).data, i * cell * cell * 4);
      if (i % 4 === 3) await new Promise((r) => setTimeout(r)); // (a few at a time: no long freeze)
    }
    const t = new THREE.DataArrayTexture(d, cell, cell, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; // (the graphics chip has its copy: 6-32 MB less in memory)
    return t;
  };
  return (loading = Promise.all([sheet(`city_col${suf}.webp`, true), sheet(`city_nr${suf}.jpg`, false)]).then(([a, b]) => {
    if (size !== cell) { a.dispose(); b.dispose(); return; }
    const o = [CY.cyCol.value, CY.cyNr.value]; CY.cyCol.value = a; CY.cyNr.value = b; o.forEach((t) => t.dispose());
  }, (e) => { size = 0; console.warn('city surfaces', e?.message || e); }));
}
export const CITY_GLSL = `precision highp sampler2DArray;
  uniform sampler2DArray cyCol, cyNr; uniform vec4 cyTab[${N}]; uniform float cyFine, cyNight, cyLate;
  #ifdef LITE
  #define cyBump(u, a, b) vec4(0.5, 0.5, 0.8, 1.0)
  #define cyBroad(u, l, T) vec4((T).rgb, 1.0)
  #else
  #define cyBump(u, a, b) textureGrad(cyNr, u, a, b)
  #define cyBroad(u, l, T) textureLod(cyCol, u, l)
  #endif
  float cyH(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float cyCov(float a, float b, float x, float w) { return clamp((min(x + 0.5 * w, b) - max(x - 0.5 * w, a)) / w, 0.0, 1.0); } // how much of a pixel w wide at x is between a and b
`;

// ---------- how a wall is described: at = [surface, style, seed, trim + 16 if the surface takes the vertex colour, bay metres, storey metres, storeys, bays] ----------
// style: what's drawn in every bay of every storey (ST), 0 = a plain surface with uv in metres
export const ST = { none: 0, sash: 1, arch: 2, loft: 3, house: 4, shutter: 5, ribbon: 6, curtain: 7, shop: 8, slider: 9, ramp: 10, church: 11, high: 12, garage: 13, door: 14, dock: 15, picture: 16, punched: 17, attic: 18, glassdoor: 19, louver: 20, back: 21, victorian: 22, glassbox: 23 };
export const TRIMS = [0xf2efe8, 0xd9cdb5, 0xbfb3a0, 0x9d9a93, 0x5b5f63, 0x24272a, 0x2f4a38, 0x23364f, 0x6b2f2a, 0x8a7560, 0xb8bcbf, 0xe6dcc2, 0x7d6a58, 0x3b2a1f, 0xc9b48a, 0x8f4a3a];
const NEUTRAL = new Set(['siding', 'stucco', 'block', 'metal', 'shingle', 'membrane', 'seam', 'concrete'].map((k) => SF[k])); // (white, grey: the building's own colour goes on them)
export const at = (surf, style = 0, seed = 0, trim = 0, bay = 1, storey = 1, floors = 255, bays = 255, own = NEUTRAL.has(SF[surf])) => [SF[surf] ?? 31, style, Math.floor(seed * 255), trim + (own ? 16 : 0), bay, storey, floors, bays];
const cols = TRIMS.map((h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`; }).join(', ');

export const ROOM_GLSL = `
  // a room behind the glass, looked at along rd (z into the building) from ro: sizes s; returns its colour, .w = how deep
  vec4 cyRoom(vec3 ro, vec3 rd, vec3 s, float h, bool shop) {
    rd = mix(rd, vec3(1e-3), vec3(lessThan(abs(rd), vec3(1e-3)))); ro.xy = clamp(ro.xy, vec2(0.002), s.xy - 0.002); vec3 k = (step(vec3(0.0), rd) * s - ro) / rd; k.z = s.z / max(rd.z, 0.02); float t = min(k.x, min(k.y, k.z)); vec3 q = ro + rd * t; vec3 c;
    vec3 wall = mix(vec3(0.62, 0.55, 0.44), mix(vec3(0.46, 0.5, 0.48), vec3(0.52, 0.43, 0.34), step(0.7, h)), step(0.45, h));
    if (t == k.y) { c = rd.y > 0.0 ? vec3(0.8) : (shop ? vec3(0.34, 0.31, 0.27) : vec3(0.3, 0.19, 0.11)); if (rd.y > 0.0 && shop) c += 2.2 * step(abs(fract(q.x * 0.55) - 0.5), 0.1) * step(0.2, fract(q.z * 0.5)); }
    else { c = wall; vec2 w = t == k.z ? q.xy : q.zy;
      if (shop) { float kind = floor(h * 41.0 - 6.0 * floor(h * 41.0 / 6.0)); // what the shop is: shelves (three kinds), a clothes rail, a bar or cafe, an office
        if (kind < 3.0) { vec2 g = vec2(w.x * (1.6 + kind), w.y * 2.3); float id = cyH(floor(g) + floor(h * 91.0)); vec2 f = fract(g); vec3 gd = mix(vec3(0.5, 0.42, 0.3), vec3(id, fract(id * 3.7), fract(id * 9.1)), 0.45) * (0.35 + 0.5 * fract(id * 5.3));
          if (w.y < 2.0) c = f.y < 0.1 ? vec3(0.38, 0.3, 0.21) : (f.x > 0.08 && f.y < 0.3 + 0.6 * fract(id * 7.7) ? gd : wall * 0.28); }
        else if (kind < 4.0) { float f = fract(w.x * 5.0), id = cyH(vec2(floor(w.x * 5.0), h)); if (abs(w.y - 1.0) < 0.42 && f > 0.12) c = mix(vec3(0.12), 0.7 * vec3(id, fract(id * 3.1), fract(id * 7.7)), 0.5); if (abs(w.y - 1.46) < 0.025) c = vec3(0.6); }
        else if (kind < 5.0) { c = wall * 0.45; if (w.y < 1.1) c = vec3(0.22, 0.12, 0.06) * (0.8 + 0.4 * step(0.06, fract(w.x * 1.1))); else if (abs(w.y - 1.75) < 0.4) { float id = cyH(floor(vec2(w.x * 9.0, w.y * 2.4))); c = mix(vec3(0.3, 0.2, 0.12), vec3(0.5, 0.6, 0.35) * id, step(0.3, fract(w.x * 9.0))); } }
        else { c = wall * 0.7; vec2 u = vec2((fract(w.x * 0.8) - 0.5) * 1.25, w.y - 1.65); float id = cyH(vec2(floor(w.x * 0.8), h)); vec2 z = abs(u) - vec2(0.17 + 0.16 * id, 0.22 + 0.1 * fract(id * 7.0)); float in1 = max(z.x, z.y); if (in1 < 0.0) c = in1 > -0.03 ? vec3(0.1, 0.07, 0.05) : in1 > -0.07 ? vec3(0.6, 0.57, 0.5) : mix(vec3(0.42, 0.5, 0.52), vec3(0.25, 0.3, 0.16), smoothstep(-0.05, 0.05, 0.06 * sin(u.x * 14.0 + id * 9.0) - u.y)); // (an office: framed prints over panelling, a desk)
          if (w.y < 1.0) c = vec3(0.24, 0.15, 0.085) * (w.y > 0.94 ? 1.5 : 0.8 + 0.3 * step(0.05, fract(w.x * 1.6))); if (w.y < 0.78 && fract(w.x * 0.27 + h) < 0.5) c = vec3(0.13, 0.085, 0.05); } }
      else { float a = floor(h * 5.0); // a picture, a cupboard or a sofa against the wall
        if (abs(w.x - s.x * (0.3 + 0.4 * fract(h * 17.0))) < 0.45 && abs(w.y - 1.65) < 0.32) c = vec3(0.3, 0.22, 0.15) + 0.5 * vec3(fract(h * 31.0), fract(h * 47.0), fract(h * 63.0)) * step(0.08, 0.32 - abs(w.y - 1.65));
        if (w.y < 0.85 && fract(w.x * 0.31 + h) < 0.55) c = mix(vec3(0.2, 0.12, 0.07), vec3(0.16, 0.2, 0.26), step(2.0, a)); } }
    c *= (0.45 + 0.55 * exp(-0.22 * q.z)) * (0.7 + 0.3 * smoothstep(0.0, 0.5, min(q.y, s.y - q.y))); return vec4(c, q.z); }`;
const HEAD = `${CITY_GLSL}
  flat varying vec4 vFac, vWin; varying vec2 vBay; varying vec3 vFp;
  const vec3 TRIM[16] = vec3[16](${cols});
  vec3 fEm = vec3(0.0), fN = vec3(0.0), fDiff = vec3(0.0); float fRough = 0.9, fMet = 0.0, fGlass = 0.0;
${ROOM_GLSL}`;

const FRAG = `{
  float lay = vFac.x, seed = vFac.z, fw = vFac.w, eave = step(127.5, fw), cR = step(63.5, fw -= 128.0 * eave), cL = step(31.5, fw -= 64.0 * cR), own = step(15.5, fw -= 32.0 * cL), ti = fw - 16.0 * own; int style = int(vFac.y + 0.5), li = int(min(lay, ${N - 1}.0) + 0.5);
  vec2 dim = vWin.xy, q = vBay * dim, qx = dFdx(q), qy = dFdy(q), pw = max(vec2(length(vec2(qx.x, qy.x)), length(vec2(qx.y, qy.y))), vec2(1e-4));
  vec3 N0 = normalize(vWxN), T = abs(N0.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(N0.z, 0.0, -N0.x)), B = cross(N0, T);
  float sx = dot(dFdx(vFp), T) * qx.x + dot(dFdy(vFp), T) * qy.x < 0.0 ? -1.0 : 1.0; T *= sx; // (T: the way the wall's metres run)
  vec3 V = -vFp, vt = vec3(dot(V, T), dot(V, B), max(dot(V, N0), 0.001)); vt /= length(vt);
  vec3 tint = vColor.rgb * vColor.rgb, wall = tint, TR = TRIM[int(ti + 0.5)]; vec3 nm = vec3(0.0); float rough = 0.62, up = step(0.5, abs(N0.y));
  if (lay < ${N}.0) { vec4 tab = cyTab[li]; vec2 o = q / tab.w + vec2(seed * 0.37, seed * 0.11) * step(2.0, 0.0);
    vec3 c = textureGrad(cyCol, vec3(o, lay), qx / tab.w, qy / tab.w).rgb, n = cyBump(vec3(o, lay), qx / tab.w, qy / tab.w).rgb;
    wall = tint * mix(c, c / max(tab.rgb, vec3(0.02)), own); nm = vec3(n.rg * 2.0 - 1.0, 0.0); rough = 0.62 + 0.38 * n.b; }
  // weather on the walls: grime rising from the ground, streaks and a broad unevenness
  #ifdef LITE
  vec2 g12 = texture2D(wxMac, vec2(q.x * 0.083, q.y * 0.011) + seed).gr; float g1 = g12.x, g2 = g12.y;
  #else
  float g1 = texture2D(wxMac, vec2(q.x * 0.083, q.y * 0.011) + seed).g, g2 = texture2D(wxMac, q * 0.043 + seed * 0.13).r;
  #endif
  wall *= mix(1.0, (0.9 + 0.2 * g2) * (1.0 - 0.13 * smoothstep(0.5, 0.85, g1)) * (0.8 + 0.2 * smoothstep(-0.2, 0.9 + g1, q.y)), step(up, 0.5) * step(lay, ${N}.0));
  vec3 col = wall; float met = lay == float(${SF.metal}) || lay == float(${SF.seam}) ? 0.25 : 0.0;
  if (cL + cR + eave > 0.0 && up < 0.5) { // a frame house: corner boards, a frieze under the eaves and the eaves' shade
    float bd = max(cL * cyCov(-0.01, 0.11, q.x, pw.x), cR * cyCov(-0.11, 0.01, q.x - vWin.w * dim.x, pw.x) * step(0.5, float(style))), td = vWin.z * dim.y - q.y;
    if (style > 0) { bd = max(bd, eave * (cL + cR > 0.0 ? 1.0 : 0.0) * cyCov(-0.01, 0.2, td, pw.y)); wall *= 1.0 - eave * 0.38 * smoothstep(0.75, 0.1, td); }
    col = mix(wall, TR * 0.96, bd); nm *= 1.0 - bd; }
  if (style > 0 && vBay.x > -0.001 && vBay.x < vWin.w + 0.001 && vBay.y > 0.0 && vBay.y < vWin.z) {
    vec2 cell = floor(vBay), p = (vBay - cell) * dim; float hc = cyH(cell + vec2(seed * 3.0, seed * 7.0)), hb = cyH(vec2(seed, 5.0));
    // the opening: a = width, height, sill height, arch rise; b = panes across, panes up, frame, set back; c = casing at the sides, over it, sill, glazing bar
    vec4 a = vec4(1.1, 1.85, 0.85, 0.0), b = vec4(1.0, 2.0, 0.055, 0.17), c = vec4(0.0, 0.24, 0.13, 0.035); vec3 frame = TR; float ribbon = 0.0;
    if (style == ${ST.arch}) { a = vec4(1.05, 2.05, 0.75, 0.2); c = vec4(0.0, 0.16, 0.14, 0.035); }
    else if (style == ${ST.loft}) { a = vec4(dim.x - 1.0, 2.2, 0.8, 0.0); b = vec4(floor(a.x / 0.5 + 0.5), 4.0, 0.05, 0.2); c = vec4(0.0, 0.2, 0.14, 0.032); frame = vec3(0.05, 0.065, 0.06); }
    else if (style == ${ST.house} || style == ${ST.shutter}) { a = vec4(0.95, 1.45, 0.8, 0.0); b = vec4(hb < 0.5 ? 1.0 : 2.0, 2.0, 0.05, 0.05); c = vec4(0.11, 0.14, 0.07, 0.024); }
    else if (style == ${ST.victorian}) { a = vec4(0.85, 1.85, 0.6, 0.0); b = vec4(1.0, 2.0, 0.05, 0.06); c = vec4(0.13, 0.24, 0.09, 0.024); }
    else if (style == ${ST.ribbon}) { a = vec4(dim.x + 0.01, 1.75, 0.95, 0.0); b = vec4(2.0, 1.0, 0.03, 0.16); c = vec4(0.0, 0.0, 0.08, 0.05); ribbon = 1.0; frame = vec3(0.12, 0.13, 0.14); }
    else if (style == ${ST.curtain}) { a = vec4(dim.x + 0.01, dim.y + 0.01, 0.0, 0.0); b = vec4(2.0, 1.0, 0.035, 0.03); c = vec4(0.0, 0.0, 0.0, 0.07); ribbon = 1.0; frame = TR; }
    else if (style == ${ST.slider}) { a = vec4(1.75, 1.3, 0.95, 0.0); b = vec4(2.0, 1.0, 0.05, 0.08); c = vec4(0.0, 0.0, 0.06, 0.045); }
    else if (style == ${ST.punched}) { a = vec4(1.5, 1.7, 0.9, 0.0); b = vec4(1.0, 1.0, 0.05, 0.22); c = vec4(0.0, 0.0, 0.07, 0.05); frame = vec3(0.1, 0.1, 0.11); }
    else if (style == ${ST.back}) { a = vec4(0.9, 1.5, 1.05, 0.12); b = vec4(1.0, 2.0, 0.05, 0.14); c = vec4(0.0, 0.0, 0.1, 0.03); }
    else if (style == ${ST.ramp}) { a = vec4(dim.x + 0.01, dim.y - 1.45, 1.05, 0.0); b = vec4(1.0, 1.0, 0.0, 0.4); c = vec4(0.0); ribbon = 1.0; }
    else if (style == ${ST.church}) { a = vec4(1.25, dim.y - 2.2, 1.1, 0.9); b = vec4(2.0, 5.0, 0.07, 0.28); c = vec4(0.12, 0.16, 0.16, 0.05); }
    else if (style == ${ST.high}) { a = vec4(dim.x - 0.9, 0.95, dim.y - 1.6, 0.0); b = vec4(floor(a.x / 0.8 + 0.5), 1.0, 0.04, 0.09); c = vec4(0.0, 0.0, 0.05, 0.03); frame = vec3(0.3, 0.32, 0.33); }
    else if (style == ${ST.picture}) { a = vec4(min(2.3, dim.x - 0.7), 1.45, 0.75, 0.0); b = vec4(3.0, 1.0, 0.06, 0.05); c = vec4(0.11, 0.13, 0.07, 0.05); }
    else if (style == ${ST.attic}) { a = vec4(0.75, 1.0, dim.y * 0.5 - 0.75, 0.0); b = vec4(2.0, 2.0, 0.05, 0.05); c = vec4(0.11, 0.14, 0.07, 0.024); }
    else if (style == ${ST.glassbox}) { a = vec4(dim.x - 0.25, dim.y - 1.0, 0.35, 0.0); b = vec4(max(1.0, floor(dim.x / 1.5)), 1.0, 0.06, 0.08); c = vec4(0.0, 0.0, 0.05, 0.05); frame = vec3(0.16, 0.17, 0.18); }
    float far = smoothstep(0.1, 0.34, max(pw.x, pw.y)); vec2 cs = -vt.xy / max(vt.z, 0.16);
    vec3 lt = vec3(0.0, 0.0, 1.0); float sunny = 0.0;
    #if NUM_DIR_LIGHTS > 0
      vec3 Lw = inverseTransformDirection(directionalLights[0].direction, viewMatrix); lt = vec3(dot(Lw, T), dot(Lw, B), dot(Lw, N0)); sunny = step(0.02, lt.z);
    #endif
    vec2 sh = lt.xy / max(lt.z, 0.12);
    if (style == ${ST.garage} || style == ${ST.dock} || style == ${ST.door} || style == ${ST.louver}) { // doors: panels pressed into the leaf, a window row, a handle
      float n = style == ${ST.garage} ? floor(dim.x / 0.62 + 0.5) : style == ${ST.door} ? 2.0 : 1.0, r = style == ${ST.garage} ? 4.0 : style == ${ST.door} ? 3.0 : floor(dim.y / (style == ${ST.dock} ? 0.5 : 0.09));
      vec2 u = p / dim * vec2(n, r), f = fract(u), e = min(f, 1.0 - f) * dim / vec2(n, r); float id = floor(u.y), edge = min(e.x, e.y), sw = max(pw.x, pw.y);
      col = tint; rough = 0.5; nm = vec3(0.0);
      if (style == ${ST.garage} || style == ${ST.door}) { float pn = smoothstep(0.05 - sw, 0.05 + sw, edge) - smoothstep(0.1 - sw, 0.1 + sw, edge); col *= 1.0 - 0.32 * pn * (f.y > 0.5 ? 1.0 : 0.35) * (1.0 - far); if (style == ${ST.garage}) col *= 1.0 - 0.5 * smoothstep(0.012 + sw, 0.0, e.y) * (1.0 - far);
        if ((style == ${ST.door} ? id == 2.0 : id == 3.0 && hb < 0.6) && edge > 0.07) { col = vec3(0.02, 0.03, 0.035); fGlass = 1.0; } 
        if (style == ${ST.door} && length((p - vec2(dim.x * 0.88, dim.y * 0.46)) * vec2(1.0, 1.0)) < 0.035) { col = vec3(0.65, 0.5, 0.22); met = 0.8; rough = 0.3; } }
      else { col *= 0.78 + 0.3 * f.y; col *= 1.0 - 0.45 * smoothstep(0.02 + sw, 0.0, e.y) * (1.0 - far); }
    } else if (style == ${ST.shop} || style == ${ST.glassdoor}) { // a shop front: stall riser, plate glass, a recessed door, transom lights, a fascia for the sign
      int pi = int(hc * 7.99); vec3 paint = TRIM[pi < 1 ? 5 : pi < 2 ? 6 : pi < 3 ? 7 : pi < 4 ? 8 : pi < 5 ? 13 : pi < 6 ? 0 : pi < 7 ? 15 : 14] * 0.85, tile = hc < 0.4 ? wall : paint; float pil = 0.28, H = 2.62, xd = 0.715 * dim.x, dw = 0.75;
      bool dz = abs(p.x - xd) < dw && p.y < H; float dep = dz ? 1.05 : 0.09; vec2 p2 = p + cs * dep; float yS = dz ? 0.0 : 0.52;
      float x0 = dz ? xd - dw : pil, x1 = dz ? xd + dw : dim.x - pil, y1 = dz ? H : 3.0;
      bool openR = p.x > x0 && p.x < x1 && p.y > yS && p.y < y1; if (!dz && abs(p2.x - xd) < dw && p2.y < H) p2.x = p2.x < xd ? xd - dw : xd + dw;
      col = p.x < pil || p.x > dim.x - pil ? (hb < 0.5 ? wall : paint * 0.9) : p.y > 3.0 ? paint * (p.y > 3.08 && p.y < 3.98 ? 0.75 : 1.15) : tile; if (col != wall) { rough = 0.5; nm = vec3(0.0); }
      if (p.y < 0.52 && !dz) { float pn = min(min(fract(p.x / 0.9), 1.0 - fract(p.x / 0.9)) * 0.9, min(p.y - 0.05, 0.47 - p.y)); col *= 1.0 - 0.3 * smoothstep(0.03, 0.08, pn) * (1.0 - far); }
      col *= 1.0 - 0.35 * smoothstep(0.03 + pw.y, 0.0, abs(p.y - 3.04)) - 0.35 * smoothstep(0.03 + pw.y, 0.0, abs(p.y - 4.02));
      if (openR) {
        bool hit = p2.x > x0 && p2.x < x1 && p2.y > yS && p2.y < y1; vec3 rev = p2.y <= yS ? vec3(0.4, 0.38, 0.35) : paint * 0.7;
        if (!hit) { col = rev * (dz ? 0.62 : 0.8); if (dz && p2.y > yS && p2.y < y1 && p2.y > 0.5) { fGlass = 0.6; col = vec3(0.05); } }
        else { float bx = dz ? min(p2.x - x0, x1 - p2.x) : min(abs(fract((p2.x - pil) / 1.42 + 0.5) - 0.5) * 1.42, min(p2.x - x0, x1 - p2.x)), by = dz ? min(min(p2.y - yS, y1 - p2.y), abs(p2.y - 2.15)) : min(min(p2.y - yS, y1 - p2.y), abs(p2.y - 2.6));
          float bar = max(1.0 - smoothstep(0.035 - pw.x * 0.5, 0.035 + pw.x * 0.5, bx), 1.0 - smoothstep(0.035 - pw.y * 0.5, 0.035 + pw.y * 0.5, by)); if (dz && p2.y < 2.15 && p2.y < 0.28) bar = 1.0; if (dz && abs(p2.y - 1.05) < 0.03 && p2.x > xd) bar = 1.0;
          vec4 rm = vec4(0.3, 0.27, 0.23, 4.0); if (cyFine > 0.5 && far < 0.99) rm = mix(cyRoom(vec3(p2, 0.0), vec3(-vt.xy, vt.z), vec3(dim.x, 3.3, 5.5), hc, true), rm, far);
          float open = step(cyH(cell + seed * 1.7), 0.75 - 0.5 * cyLate), sc = step(0.93, fract(hc * 13.0)); if (sc > 0.5) rm.rgb = vec3(0.45, 0.4, 0.33) * (0.9 + 0.1 * sin(p2.x * 9.0)); // (an empty shop: papered windows)
          col = frame * 0.0 + mix(vec3(0.05), paint * 0.5, 0.5) * bar; fGlass = 1.0 - bar; fDiff = rm.rgb * (0.12 + 0.25 * sc);
          fEm = rm.rgb * mix(vec3(0.16), vec3(1.25, 1.05, 0.78) * open * (1.0 - sc) + 0.015, cyNight) * (1.0 - bar) * (dz ? 0.8 : 1.0);
          float sd = lt.y > 0.0 && dz ? 0.55 : 1.0; fDiff *= sd; }
      }
    } else {
      a.x = min(a.x, dim.x - (ribbon > 0.5 ? -0.01 : 0.45)); a.y = min(a.y, dim.y - a.z - (ribbon > 0.5 ? -0.02 : 0.3)); b.x = max(b.x, 1.0);
      vec2 w = vec2(p.x - dim.x * 0.5, p.y - a.z); float hx = a.x * 0.5;
      #define TOP(x) (a.y - a.w * ((x) / hx) * ((x) / hx))
      float open = cyCov(-hx, hx, w.x, pw.x) * cyCov(0.0, TOP(clamp(w.x, -hx, hx)), w.y, pw.y);
      // casing or stone round it, the sill, shutters, and the shadow the sill drops
      float ox = hx + (c.x > 0.0 ? c.x : 0.14), casing = 0.0;
      if (c.x > 0.0) casing = cyCov(-ox, ox, w.x, pw.x) * cyCov(-0.02, TOP(clamp(w.x, -hx, hx)) + c.y, w.y, pw.y); else if (c.y > 0.0) casing = cyCov(-ox, ox, w.x, pw.x) * cyCov(TOP(clamp(w.x, -hx, hx)), TOP(clamp(w.x, -hx, hx)) + c.y, w.y, pw.y);
      float sillM = c.z > 0.0 ? cyCov(-ox - 0.04, ox + 0.04, w.x, pw.x) * cyCov(-c.z, 0.0, w.y, pw.y) : 0.0;
      vec3 stone = style == ${ST.loft} || style == ${ST.back} || style == ${ST.punched} || style == ${ST.ribbon} ? vec3(0.5, 0.47, 0.41) : TR;
      if (style == ${ST.back} && lay < 5.0) casing = 0.0;
      if (style == ${ST.shutter}) { float s = cyCov(hx + 0.13, hx + 0.5, abs(w.x), pw.x) * cyCov(0.0, a.y + 0.03, w.y, pw.y); vec3 sc = TRIM[4 + int(hb * 4.99)] * (0.72 + 0.4 * mix(fract(w.y * 14.0), 0.5, clamp(pw.y * 20.0, 0.0, 1.0))); col = mix(col, sc, s); nm *= 1.0 - s; }
      float drop = c.z > 0.0 ? cyCov(-ox - 0.04, ox + 0.04, w.x, pw.x) * smoothstep(-c.z - 0.02 - 0.09 * clamp(sh.y, 0.4, 3.0), -c.z, w.y) * step(w.y, -c.z) : 0.0; col *= 1.0 - 0.45 * drop;
      col *= 1.0 - 0.16 * smoothstep(0.35, 0.75, g1) * step(w.y, -c.z) * step(abs(w.x), ox) * smoothstep(-1.4, 0.0, w.y); // (what runs off the sill)
      vec3 cz = stone * (0.94 + 0.12 * g2); col = mix(col, cz, max(casing, sillM)); nm *= 1.0 - max(casing, sillM); rough = mix(rough, 0.65, max(casing, sillM));
      if (casing + sillM > 0.4) nm.y += (w.y > a.y ? 0.35 : 0.0) * smoothstep(0.03 + pw.y, 0.0, abs(w.y - TOP(0.0) - c.y));
      #ifdef LITE
      if (open > 0.0) { // (flat: panes, frame, some with blinds, some lit at night, the lintel's shade along the top)
        bool hit = true; vec3 g; float ux = (w.x + hx) / a.x * b.x, uy = w.y / a.y * b.y, tp = TOP(clamp(w.x, -hx, hx)), gl, bar = max(cyCov(-1.0, b.z, ribbon > 0.5 ? 9.0 : hx - abs(w.x), pw.x), cyCov(-1.0, b.z, min(w.y, tp - w.y), pw.y)), hw = c.w * 0.5;
        if (b.x > 1.5 || ribbon > 0.5) bar = max(bar, cyCov(-hw, hw, abs(fract(ux + 0.5) - 0.5) * a.x / b.x, pw.x)); if (b.y > 1.5) bar = max(bar, cyCov(-hw, hw, abs(fract(uy + 0.5) - 0.5) * a.y / b.y, pw.y));
        float ht = fract(hc * 23.0), cu = ht < 0.4 ? smoothstep(-0.02, 0.02, w.y - a.y * (0.15 + 0.75 * fract(hc * 41.0))) : 0.0, shd = mix(0.6, 1.0, smoothstep(0.0, 0.35, tp - w.y)); vec3 cc = mix(vec3(0.78, 0.74, 0.64), vec3(0.62, 0.66, 0.68), step(0.6, fract(hc * 5.0))), df, em;
        bool wide = style == ${ST.ribbon} || style == ${ST.curtain}, spandrel = style == ${ST.curtain} && w.y < 0.95; if (style == ${ST.church} || style == ${ST.high} || spandrel) cu = 0.0;
        float lit = step(cyH(cell * 3.0 + seed * 1.3 + 11.0), (wide ? 0.5 : 0.62) - 0.42 * cyLate); vec3 warm = wide ? vec3(1.05, 1.08, 1.0) : mix(vec3(1.35, 0.95, 0.52), vec3(1.15, 1.1, 0.95), step(0.7, fract(hc * 37.0)));
        df = mix(vec3(0.0085, 0.0075, 0.0065), cc * 0.5 * shd, cu); em = mix(vec3(0.015, 0.0135, 0.0117) * (1.0 - 0.6 * cu), mix(vec3(0.17, 0.15, 0.13), cc * 0.75, cu) * warm * lit * 1.1 + 0.004, cyNight); gl = 1.0 - bar;
        if (style == ${ST.church}) { float hp = cyH(floor(vec2(ux, uy)) + cell * 5.0 + seed); vec3 sg = 0.15 + 0.75 * vec3(fract(hp * 3.1), fract(hp * 5.3), fract(hp * 9.7)); df = sg * 0.12; em = mix(sg * 0.05, sg * vec3(1.2, 1.0, 0.7) * 0.7, cyNight); }
        if (spandrel) { df = TR * 0.1 + 0.02; em = vec3(0.0); if (abs(w.y - 0.95) < 0.04) bar = 1.0; }
        g = frame * bar * shd; em *= 1.0 - bar; df *= 1.0 - bar;
        if (style == ${ST.ramp}) { g = vec3(0.045 + 0.05 * clamp(1.0 - w.y / a.y, 0.0, 1.0)); df = vec3(0.0); em = vec3(0.01) + vec3(0.32, 0.3, 0.22) * cyNight; gl = 0.0; }
        nm = vec3(0.0);
      #else
      if (open > 0.0) {
        vec2 w2 = w + cs * b.w * (1.0 - far); if (ribbon > 0.5) w2.x = w.x + cs.x * b.w * (1.0 - far); float tp = TOP(clamp(w2.x, -hx, hx));
        bool hit = (ribbon > 0.5 || abs(w2.x) < hx) && w2.y > 0.0 && w2.y < tp; vec3 g; float gl = 0.0, lit = 0.0; vec3 em = vec3(0.0), df = vec3(0.0);
        // the sun on the set-back sash: the jamb's shadow
        vec2 w3 = w2 + sh * b.w; float sun = sunny * step(0.0, w3.y) * smoothstep(-0.02, 0.02, TOP(clamp(w3.x, -hx, hx)) - w3.y) * (ribbon > 0.5 ? 1.0 : smoothstep(-0.02, 0.02, hx - abs(w3.x))), shd = mix(0.5, 1.0, mix(sun, 0.8, far));
        if (!hit && far < 0.9) { float under = w2.y >= tp ? 0.45 : w2.y <= 0.0 ? 1.0 : 0.68; g = (w2.y <= 0.0 && c.z > 0.0 ? cz : c.x > 0.0 ? stone : wall) * under * mix(0.62, 1.0, sunny * (w2.y <= 0.0 ? 1.0 : step(0.0, -w2.x * lt.x))); }
        else {
          vec2 e = vec2(ribbon > 0.5 ? 9.0 : hx - abs(w2.x), min(w2.y, tp - w2.y)); float ux = (w2.x + hx) / a.x * b.x, uy = w2.y / a.y * b.y, dx = abs(fract(ux + 0.5) - 0.5) * a.x / b.x, dy = abs(fract(uy + 0.5) - 0.5) * a.y / b.y;
          if (b.x < 1.5 && ribbon < 0.5) dx = 9.0; if (b.y < 1.5) dy = 9.0; if (b.y == 2.0 && b.x == 2.0 && style != ${ST.attic}) { if (w2.y < a.y * 0.5) dx = 9.0; } // (two panes over one)
          float hw = c.w * 0.5, bar = max(max(cyCov(-1.0, b.z, e.x, pw.x), cyCov(-1.0, b.z, e.y, pw.y)), max(cyCov(-hw, hw, dx, pw.x), cyCov(-hw, hw, dy, pw.y)));
          vec2 pane = floor(vec2(ux, uy)); float hp = cyH(pane + cell * 5.0 + seed), hr = hc;
          bool spandrel = style == ${ST.curtain} && w2.y < 0.95;
          vec4 rm = vec4(0.17, 0.15, 0.13, 3.0); if (cyFine > 0.5 && far < 0.99 && style != ${ST.ramp} && style != ${ST.church} && !spandrel) rm = mix(cyRoom(vec3(w2.x + dim.x * 0.5, w2.y + a.z, 0.0), vec3(-vt.xy, vt.z), vec3(dim.x, dim.y - 0.2, style == ${ST.ribbon} || style == ${ST.curtain} ? 7.0 : 4.2), hr, false), rm, far);
          // blinds and curtains just behind the glass
          float cu = 0.0; vec3 cc = mix(vec3(0.78, 0.74, 0.64), mix(vec3(0.62, 0.66, 0.68), vec3(0.55, 0.4, 0.33), step(0.86, fract(hr * 7.0))), step(0.6, fract(hr * 5.0)));
          float ht = fract(hr * 23.0); if (ht < 0.36) { cu = smoothstep(-0.02, 0.02, w2.y - a.y * (0.15 + 0.75 * fract(hr * 41.0))); cc *= 0.82 + 0.3 * mix(fract(w2.y * 16.0), 0.5, clamp(pw.y * 22.0, 0.0, 1.0)); } else if (ht < 0.68 && ribbon < 0.5) { cu = smoothstep(0.0, 0.03, abs(w2.x) - hx * (0.42 + 0.3 * fract(hr * 29.0))); cc *= 0.82 + 0.2 * sin(w2.x * 42.0) * (1.0 - far); }
          if (style == ${ST.ramp} || style == ${ST.church} || style == ${ST.high} || spandrel) cu = 0.0;
          lit = step(cyH(cell * 3.0 + seed * 1.3 + 11.0), (style == ${ST.ribbon} || style == ${ST.curtain} ? 0.5 : 0.62) - 0.42 * cyLate); vec3 warm = mix(vec3(1.35, 0.95, 0.52), mix(vec3(1.15, 1.1, 0.95), vec3(0.45, 0.65, 1.15), step(0.8, fract(hr * 53.0))), step(0.7, fract(hr * 37.0))); if (style == ${ST.ribbon} || style == ${ST.curtain}) warm = vec3(1.05, 1.08, 1.0);
          vec3 inn = mix(rm.rgb, cc * 0.75, cu); df = mix(rm.rgb * 0.05, cc * 0.5 * shd, cu); em = mix(rm.rgb * 0.09 * (1.0 - 0.6 * cu), inn * warm * lit * 1.1 + 0.004, cyNight);
          gl = 1.0 - bar;
          if (style == ${ST.church}) { vec3 sg = 0.15 + 0.75 * vec3(fract(hp * 3.1), fract(hp * 5.3), fract(hp * 9.7)); df = sg * 0.12; em = mix(sg * 0.05, sg * vec3(1.2, 1.0, 0.7) * 0.7, cyNight); }
          if (style == ${ST.ramp}) { float d = clamp(1.0 - w2.y / a.y, 0.0, 1.0); df = vec3(0.045 + 0.05 * d); em = vec3(0.01) + vec3(0.32, 0.3, 0.22) * cyNight; gl = 0.0; bar = 0.0; }
          if (spandrel) { df = TR * 0.1 + 0.02; em = vec3(0.0); if (abs(w2.y - 0.95) < 0.04) bar = 1.0; }
          if (style == ${ST.slider} && w2.y < 0.42 && w2.x > 0.05 && w2.x < hx - 0.08 && hr < 0.45) { bar = 1.0; frame = vec3(0.45, 0.44, 0.41) * (0.6 + 0.5 * step(0.4, fract(w2.x * 24.0))); } // (an air conditioner in the window)
          if (style != ${ST.ramp}) { nm = vec3((hp - 0.5) * 0.035, (fract(hp * 7.0) - 0.5) * 0.035, 0.0); }
          g = frame * bar * shd; em *= 1.0 - bar; df *= 1.0 - bar; if (style == ${ST.ramp}) { g = df; df = vec3(0.0); } }
      #endif
        col = mix(col, g, open); fGlass = gl * open; fDiff = df * open; fEm = em * open; rough = mix(rough, 0.5, open); if (!hit) nm *= 0.3;
      }
    }
  }
  if (normalize(vWxN).y < -0.6) col *= vec3(0.5, 0.38, 0.46); // (undersides: the lawn's green light made every ledge glow)
  diffuseColor.rgb *= col; fRough = rough; fMet = met; fN = (T * nm.x + B * nm.y) * (1.0 - 0.9 * fGlass * step(0.05, abs(nm.x) + abs(nm.y))); }`;

// The building material. envIntensity etc. stay three.js's own; emissiveIntensity is moved by daynight.js (night).
export function facadeMaterial(WX, GLOW) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0 }); m.userData.rough = 'roughnessFactor = clamp(fRough, 0.05, 1.0);';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, CY, { cyLate: WX.late, cyNight: GLOW.night });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fac, win; flat varying vec4 vFac, vWin; varying vec2 vBay; varying vec3 vFp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFac = fac; vWin = vec4(max(win.xy, vec2(1.0)) * vec2(0.04, 0.025), win.zw); vBay = uv; vFp = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; // (from the camera: a far-off town\'s world positions are too coarse for the slopes below)\n')
      .replace('#include <uv_vertex>', '');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`)
      .replace('#include <lights_pars_begin>', '#include <lights_pars_begin>') // (the sun's direction is read from it)
      .replace('#include <color_fragment>', FRAG)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fMet;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(fN, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = fEm * mix(1.0, max(totalEmissiveRadiance.r, 0.35), cyNight);')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.diffuseColor = mix(material.diffuseColor, fDiff, fGlass); material.specularColor = mix(material.specularColor, vec3(0.07, 0.062, 0.053), fGlass); material.roughness = mix(material.roughness, 0.07, fGlass);`);
  };
  m.customProgramCacheKey = () => 'facade1';
  return liteMaterial(m);
}
