// The ground's materials (Phase 11.f): the terrain blends eight surfaces by weights on its vertices (edges ragged by
// noise, not straight lines), and the roads, sidewalks and lots are drawn in road space: every vertex says what the strip
// is (GK), how wide the road is and how many lanes it has, and uv is metres across and along it. From that the shader
// lays wheel tracks, oil strips, tar lines, patches, manholes, gutters, slab joints and kerb stones where they belong.
import * as THREE from 'three';
import { CY, SF, CITY_GLSL, liteMaterial } from './surfaces.js';
import { lin } from './geom.js';

// what a strip is: [kind + 32 gutter on the left + 64 gutter on the right, half width x 8 (0 = no lanes), lanes, seed]
export const GK = { asphalt: 0, concrete: 1, brick: 2, gravel: 3, dirt: 4, lot: 5, drive: 6, walk: 8, kerb: 9, pavers: 10, corner: 11, tactile: 12, crop: 13 };
export const strip = (kind, hw = 0, lanes = 1, seed = 0, gut = 0) => [kind + gut * 32, Math.min(255, Math.round(hw * 8)), lanes, Math.floor(seed * 255)];

// the terrain's layers, in weight order, and the colour each has at full weight (vertex colours are a tint on it)
export const TERR = ['grass', 'meadow', 'leaves', 'dirt', 'gravel', 'rock', 'asphaltOld', 'walk'];
export const TERR_COL = [0x5b6a37, 0x84804a, 0x574f33, 0x6e5a40, 0x857c69, 0x6c665a, 0x4f4d4a, 0x8b867b].map(lin);
const list = (a) => a.map((v) => (typeof v === 'number' ? (Number.isInteger(v) ? v + '.0' : v.toFixed(4)) : v)).join(', ');

const ROUGH = 'roughnessFactor = clamp(gRough, 0.05, 1.0);'; // (mats.js weatherPatch puts it before the rain)
const COMMON = `${CITY_GLSL}
  varying vec3 vGp; vec3 gN = vec3(0.0); float gRough = 0.92;
  float gSq(float v) { return v * v; } // (pow() of something below nothing is no number on some graphics chips)
  float gMac(vec2 p) { return texture2D(wxMac, p).g; }
  #ifdef LITE
  #define gFine(p) 0.42
  #define GN12(k) vec2 n12 = texture2D(wxMac, vWxP * 0.031).gr; float n1 = n12.x, n2 = n12.y;
  #else
  #define gFine(p) gMac(p)
  #define GN12(k) float n1 = gMac(vWxP * 0.031), n2 = gMac(vWxP * k);
  #endif
`;
const vert = (sh, decl, set) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform vec2 cyOrg; varying vec3 vGp; ${decl}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvGp = vec3(position.x - cyOrg.x, position.y, position.z - cyOrg.y); ${set}`); };
const frag = (sh, head, body) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${head}`).replace('#include <color_fragment>', body)
    .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gN * (1.0 - 0.8 * wxSnow), 0.0)).xyz);');
};

export function terrainMaterial(opt = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, ...opt }); m.userData.rough = ROUGH;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, CY);
    vert(sh, 'attribute vec4 ga, gb; varying vec4 vGa, vGb;', 'vGa = ga; vGb = gb;');
    frag(sh, `${COMMON} varying vec4 vGa, vGb; const int GL[8] = int[8](${TERR.map((k) => SF[k]).join(', ')}); const vec3 GC[8] = vec3[8](${TERR_COL.map((c) => `vec3(${list(c)})`).join(', ')});`, `{
      vec2 p = vGp.xz; vec2 dx = dFdx(p), dy = dFdy(p); GN12(0.173 + 0.37) float n3 = gMac(vWxP * 0.0071 + 0.61), far = clamp(length(fwidth(p)) * 0.8, 0.0, 1.0);
      #ifdef LITE
      vec4 wa = vGa + vec4(1.1, 1.1, 0.8, 0.8) * vec4(n1 - 0.5, 0.5 - n1, n2 - 0.5, 0.5 - n2) * min(vec4(1.0), 5.0 * max(vGa * (1.02 - vGa), 0.0)), wb = vGb; float a = wa.x; int ia = 0, ib = 0; // (one layer's grain; the colours blend)
      if (wa.y > a) { a = wa.y; ia = 1; } if (wa.z > a) { a = wa.z; ia = 2; } if (wa.w > a) { a = wa.w; ia = 3; } if (wb.x > a) { a = wb.x; ia = 4; } if (wb.y > a) { a = wb.y; ia = 5; } if (wb.z > a) { a = wb.z; ia = 6; } if (wb.w > a) { a = wb.w; ia = 7; }
      ib = ia; wa = max(wa, 0.0); wa *= wa; wb = max(wb, 0.0); wb *= wb; int L = GL[ia]; vec4 T = cyTab[L]; vec3 nr = vec3(0.5, 0.5, 0.8), s = texture(cyCol, vec3(p / T.w, float(L))).rgb / T.rgb;
      vec3 c = min(ia > 5 ? mix(vec3(1.0), s, 0.6) : s, vec3(2.6)) * (wa.x * GC[0] + wa.y * GC[1] + wa.z * GC[2] + wa.w * GC[3] + wb.x * GC[4] + wb.y * GC[5] + wb.z * GC[6] + wb.w * GC[7]) / max(dot(wa + wb, vec4(1.0)), 0.001);
      #define gW(i) (i == 0 ? vGa.x : i == 1 ? vGa.y : i == 3 ? vGa.w : vGb.y)
      #else
      float w[8] = float[8](vGa.x, vGa.y, vGa.z, vGa.w, vGb.x, vGb.y, vGb.z, vGb.w); float a = -1.0, b = -1.0; int ia = 0, ib = 0; float rag = 1.0 - 0.9 * min(1.0, 2.0 * (w[6] + w[7])); // (paving keeps a clean edge)
      for (int i = 0; i < 8; i++) { float q = w[i], e = fract(float(i) * 0.618); if (q > 0.004) q += (mix(n1, n2, e) - 0.5) * (i == 0 || i == 1 ? 1.1 : 0.8) * rag * min(1.0, 5.0 * q * (1.02 - q)) + (n2 - 0.5) * 0.12 * (e - 0.5); if (q > a) { b = a; ib = ia; a = q; ia = i; } else if (q > b) { b = q; ib = i; } }
      float t = b < 0.0 ? 0.0 : 0.5 * smoothstep(-0.16, 0.0, b - a) ; vec3 c = vec3(0.0); vec3 nr = vec3(0.0);
      for (int k = 0; k < 2; k++) { int l = k == 0 ? ia : ib; float f = k == 0 ? 1.0 - t : t; if (f < 0.004) continue;
        int L = GL[l]; vec4 T = cyTab[L]; vec3 s = textureGrad(cyCol, vec3(p / T.w, float(L)), dx / T.w, dy / T.w).rgb / T.rgb;
        if (l < 5) { vec2 r = vec2(p.x * 0.8 + p.y * 0.6, p.y * 0.8 - p.x * 0.6) / (T.w * 3.1); s *= mix(1.0, dot(cyBroad(vec3(r, float(L)), 2.0, T).rgb / T.rgb, vec3(0.333)), 0.55 * (1.0 - far)); } // (a second, bigger layer turned: hides the tiling)
        if (l > 5) s = mix(vec3(1.0), s / max(cyBroad(vec3(p / T.w, float(L)), 5.0, T).rgb / T.rgb, vec3(0.3)), l == 7 ? 0.5 : 0.8); // (its grain without its clouds)
        c += f * min(s, vec3(2.6)) * GC[l]; nr += f * cyBump(vec3(p / T.w, float(L)), dx / T.w, dy / T.w).rgb; }
      #define gW(i) w[i]
      #endif
      c *= vColor.rgb * 2.0; float green = max(0.0, gW(0) + gW(1)) * step(0.0, float(1 - ia));
      c = mix(c, c * vec3(1.22, 1.06, 0.7), smoothstep(0.5, 0.85, n3 * 0.6 + n1 * 0.4) * 0.7 * green); c *= mix(1.0, 0.72 + 0.56 * n3, ia == 7 ? 0.12 : ia == 6 ? 0.2 : 0.6); c *= ia > 5 ? 0.97 + 0.06 * n1 : 0.88 + 0.24 * n1;
      float wet = smoothstep(0.55, 0.0, vGp.y + (n2 - 0.5) * 0.5) * clamp(gW(5) + gW(3), 0.0, 1.0); c *= 1.0 - 0.55 * wet; c = mix(c, c * vec3(0.8, 0.92, 0.72), wet * step(0.45, n1));
      c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))) * vec3(1.2, 1.04, 0.66), clamp(green, 0.0, 1.0) * wxDorm * (0.5 + 0.3 * n1)); // (lawns go tan in winter: season.js)
      gN = vec3(nr.r * 2.0 - 1.0, 0.0, nr.g * 2.0 - 1.0) * (1.0 - far); gRough = mix(0.86 + 0.14 * nr.b, 0.35, wet); diffuseColor.rgb = c; }`);
  };
  m.customProgramCacheKey = () => 'terrain2';
  return liteMaterial(m);
}

export function streetMaterial(opt = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, ...opt }); m.userData.rough = ROUGH;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, CY);
    vert(sh, 'attribute vec4 gk; flat varying vec4 vGk; varying vec2 vR;', 'vGk = gk; vR = uv;');
    const S = (k) => SF[k];
    frag(sh, `${COMMON} flat varying vec4 vGk; varying vec2 vR;
      vec3 gT(int L, vec2 p, out vec3 nr, vec2 dx, vec2 dy) { vec4 T = cyTab[L]; nr = cyBump(vec3(p / T.w, float(L)), dx / T.w, dy / T.w).rgb; return min(textureGrad(cyCol, vec3(p / T.w, float(L)), dx / T.w, dy / T.w).rgb / T.rgb, vec3(2.4)); }
      float ln(float d, float w, float pw) { return clamp((w * 0.5 + 0.5 * pw - abs(d)) / pw, 0.0, 1.0) * min(1.0, w / pw + 0.0); }`, `{
      int fl = int(vGk.x + 0.5), kind = fl & 31; float hw = vGk.y / 8.0, lanes = max(1.0, vGk.z), sd = vGk.w / 255.0; vec2 p = vGp.xz, r = hw > 0.0 || kind > 7 ? vR : p; if (kind == 13) r = vR;
      vec2 dx = dFdx(p), dy = dFdy(p), rx = dFdx(vR), ry = dFdy(vR), pr = max(abs(rx) + abs(ry), vec2(0.002)); float pw = max(length(dx) , length(dy)); vec2 pp = max(abs(dx) + abs(dy), vec2(0.002));
      GN12(0.113 + 0.3) float n3 = gMac(vWxP * 0.0077 + 0.1), near = 1.0 - smoothstep(0.05, 0.3, pw); vec3 nr, c, base = vColor.rgb * (kind < 8 ? 0.62 : 0.72); float jo = 0.0, rg = 0.0;
      if (kind == 0 || kind == 5 || kind == 1) {
        bool conc = kind == 1; int L = conc ? ${S('concrete')} : sd < 0.42 || kind == 5 ? ${S('asphaltOld')} : ${S('asphalt')}; c = gT(L, p, nr, dx, dy); if (L == ${S('asphaltOld')}) { vec4 T = cyTab[L]; c = mix(vec3(1.0), c / max(cyBroad(vec3(p / T.w, float(L)), 5.0, T).rgb / T.rgb, vec3(0.3)), 0.6); } if (conc) c = mix(vec3(1.0), c, 0.8);
        c *= base * (0.9 + 0.2 * n1) * (0.88 + 0.24 * n3); float shine = 0.0;
        if (hw > 0.0) {
          float x = r.x, s = r.y, lw = 2.0 * hw / lanes, li = floor((x + hw) / lw), l = (fract((x + hw) / lw) - 0.5) * lw;
          float tr = exp(-gSq((abs(l) - 0.82) / 0.3)), oil = exp(-gSq(l / 0.3));
          c *= 1.0 - tr * (0.08 + 0.2 * n2); c *= 1.0 - oil * 0.3 * smoothstep(0.35, 0.75, n1); c *= 1.0 + 0.1 * (1.0 - tr) * (n3 - 0.3); shine = tr * 0.12 + oil * 0.1;
          if (conc) { float j = max(ln(fract(s / 4.6 + 0.5) * 4.6 - 2.3, 0.03, pr.y), ln(l - sign(l) * lw * 0.5, 0.025, pr.x)); c *= 1.0 - 0.65 * j; c *= 0.94 + 0.12 * cyH(vec2(li, floor(s / 4.6)) + sd * 91.0); }
          else {
            vec2 pc = vec2(li, floor(s / 9.0 + sd * 7.0)); float h = cyH(pc + sd * 57.0), sy = fract(s / 9.0 + sd * 7.0) * 9.0; // (patches: a darker rectangle with a tar seam round it)
            if (h < (sd < 0.42 ? 0.16 : 0.07)) { float h2 = fract(h * 97.0), y0 = 1.0 + 3.0 * h2, y1 = y0 + 1.6 + 3.5 * fract(h * 331.0), x0 = -lw * (0.12 + 0.36 * fract(h * 53.0)), x1 = lw * (0.2 + 0.28 * fract(h * 71.0));
              float ins = min(min(l - x0, x1 - l), min(sy - y0, y1 - sy)); float in1 = clamp(ins / pw + 0.5, 0.0, 1.0); c = mix(c, c * (h2 < 0.6 ? 0.62 : 1.25), in1); c *= 1.0 - 0.55 * ln(ins, 0.07, pw); }
            float gp = 13.0 + 6.0 * sd, tk = floor(s / gp), wob = gFine(vec2(x * 0.021 + tk * 0.37, sd)) - 0.5, ts = (fract(s / gp) - 0.5) * gp + wob * 3.0, on = step(0.4, cyH(vec2(tk, sd * 77.0))), wl = gFine(vec2(s * 0.012, sd)) - 0.5;
            float cr = on * ln(ts, 0.055, pr.y); cr = max(cr, step(0.42, n1) * ln(l - sign(l) * lw * 0.5 + wl * 0.3 + 0.03 * sin(s * 1.3), 0.045, pr.x)); // (tar poured in the cracks)
            c *= 1.0 - 0.6 * cr; shine += cr * 0.35;
            if ((fl & 96) != 0) { float mk = floor(s / 31.0 + sd), hm = cyH(vec2(mk, sd * 191.0)); if (hm < 0.55) { vec2 q = vec2(x - (fract(hm * 41.0) - 0.5) * hw, (fract(s / 31.0 + sd) - 0.2 - 0.6 * fract(hm * 13.0)) * 31.0); float d = length(q); if (d < 0.5) { float iron = clamp((0.34 - d) / pw + 0.5, 0.0, 1.0), pat = 0.75 + 0.5 * near * step(0.5, fract(q.x * 9.0)) * step(0.5, fract(q.y * 9.0)); c = mix(c * (1.0 - 0.45 * clamp((0.47 - d) / pw + 0.5, 0.0, 1.0)), vec3(0.075, 0.07, 0.065) * pat, iron); shine += 0.12 * iron; } } } // (manholes)
          }
          for (int k = 0; k < 2; k++) { float e = hw - (k == 0 ? -x : x); // distance in from this edge
            if ((fl & (k == 0 ? 32 : 64)) != 0) { if (e < 0.56) { vec3 n9; vec3 g = gT(${S('walk')}, p, n9, dx, dy) * vec3(0.21, 0.203, 0.188) * (0.86 + 0.22 * n2); float gi = clamp((0.46 - e) / pr.x + 0.5, 0.0, 1.0); g *= 1.0 - 0.5 * ln(fract(s / 3.0) * 3.0 - 1.5, 0.02, pr.y); g *= 0.5 + 0.5 * smoothstep(0.0, 0.2, e); c = mix(c * (1.0 - 0.4 * smoothstep(0.58, 0.46, e) * n2), g, gi); nr = mix(nr, n9, gi); c *= 1.0 - 0.6 * ln(e - 0.46, 0.03, pr.x); shine *= 1.0 - gi; } }
            else if (e < 0.7 && kind == 0) { vec3 n9; vec3 g = gT(${S('gravel')}, p, n9, dx, dy) * vec3(0.2, 0.18, 0.14); float q = smoothstep(0.42, 0.1, e + (n2 - 0.5) * 0.7 + (nr.b - 0.8) * 0.3); c = mix(c, g, q); nr = mix(nr, n9, q); } }
        } else { float cr = ln(gFine(p * 0.0125) - 0.5, 0.004 + pw * 0.02, 0.004 + pw * 0.02) * near; c *= 1.0 - 0.5 * cr * step(0.4, n3); if (kind == 5) { float o = smoothstep(0.62, 0.8, n2); c *= 1.0 - 0.3 * o; shine += o * 0.15; } }
        rg = nr.b - shine * 1.6;
      } else if (kind == 2 || kind == 10) { vec2 q = kind == 2 ? vec2(r.y, r.x) : r; vec2 qx = kind == 2 ? rx.yx : rx, qy = kind == 2 ? ry.yx : ry; if (hw == 0.0 && kind == 2) { q = p; qx = dx; qy = dy; } c = gT(${S('brickDark')}, q, nr, qx, qy) * base * (0.75 + 0.5 * n1); rg = nr.b;
        if (hw > 0.0) { float l = (fract((r.x + hw) / (2.0 * hw / lanes)) - 0.5) * 2.0 * hw / lanes; c *= 1.0 - 0.22 * exp(-gSq((abs(l) - 0.82) / 0.35)); } }
      else if (kind == 3 || kind == 4) { int L = kind == 3 ? ${S('gravel')} : ${S('dirt')}; c = gT(L, p, nr, dx, dy) * base * (0.8 + 0.4 * n1); rg = nr.b;
        if (hw > 0.0) { float x = abs(r.x), tr = exp(-gSq((mod(x, 1.9) - 0.9) / 0.35)); c *= 0.9 + 0.22 * tr; vec3 n9; vec3 g = gT(${S('grass')}, p, n9, dx, dy) * vec3(0.105, 0.145, 0.038); float q = max(smoothstep(0.5, 0.0, hw - x + (n2 - 0.5) * 1.2), kind == 4 ? 0.8 * smoothstep(0.45, 0.15, x + (n2 - 0.5) * 0.5) : 0.0); c = mix(c, g, q); } }
      else if (kind == 13) { // a field: rows of leaves over bare soil, 30 inches apart (hw < 1: how tall / full the crop is)
        float d = abs(fract(r.x / 0.762) - 0.5) * 0.762, full = (0.13 + 0.17 * hw) * (1.0 - 0.5 * wxDorm); vec3 n9, soil = gT(${S('dirt')}, p, n9, dx, dy) * vec3(0.105, 0.072, 0.046); vec3 lf = gT(${S('meadow')}, r * 1.7, nr, rx * 1.7, ry * 1.7); float lum = dot(lf, vec3(0.333)); vec2 g = vec2(r.x * 4.0, r.y * 2.6);
        float edge = full * (0.75 + 0.5 * gFine(r * vec2(0.31, 0.23)) + 0.25 * (lum - 1.0)), k = clamp((edge - d) / max(pr.x, 0.03) + 0.5, 0.0, 1.0); k = mix(k, clamp(edge * 2.0 / 0.762, 0.0, 1.0), smoothstep(0.25, 0.8, pr.x));
        vec3 leaf = vColor.rgb * mix(lum, 1.0, 0.35) * (0.7 + 0.45 * smoothstep(edge, 0.0, d)) * (0.85 + 0.3 * n1); { float cut = gMac(r * vec2(1.9, 0.37)), st = smoothstep(0.35, 0.62, cut + 0.5 * n1 - 0.2); // stubble from late fall to spring: broken, bleached stalks and chaff on the bare soil
        leaf = mix(leaf, vec3(0.2, 0.146, 0.08) * (0.45 + 0.6 * lum) * (0.7 + 0.5 * cut), wxDorm); k *= mix(1.0, 0.25 + 0.6 * st, wxDorm); soil = mix(soil, vec3(0.17, 0.125, 0.07) * lum, wxDorm * 0.55 * smoothstep(0.42, 0.7, gMac(p * 0.31) + 0.25 * (lum - 1.0))); }
        c = mix(soil * (1.0 - 0.45 * smoothstep(0.38, 0.1, d)), leaf, k); nr = mix(n9, nr, k); rg = 0.8; }
      else { // concrete you walk on: slabs with tooled joints, each poured a little different, some cracked
        { vec4 T = cyTab[${S('walk')}]; c = gT(${S('walk')}, p, nr, dx, dy) / (cyBroad(vec3(p / T.w, ${S('walk')}.0), 5.0, T).rgb / T.rgb); c = mix(vec3(1.0), c, 0.55) * base * 1.12; } // (the photo's grain without its clouds)
        rg = nr.b; vec2 q = kind == 11 || kind == 6 ? p : r, qp = kind == 11 || kind == 6 ? pp : pr; float sl = kind == 9 ? 3.0 : kind == 6 ? 2.5 : 1.6;
        vec2 id = floor(q / sl); if (kind != 11 && kind != 6) id.x = floor(q.x / sl + 0.31); float h = cyH(id + 3.0 + (kind == 6 ? 0.0 : sd * 71.0)); c *= (0.94 + 0.09 * h) * (0.97 + 0.06 * n2) * (0.97 + 0.06 * n3) * (1.0 - 0.1 * smoothstep(0.62, 0.8, gFine(vWxP * 0.43)) * near);
        jo = ln(fract(q.y / sl + 0.5) * sl - 0.5 * sl, 0.022, qp.y); if (kind == 11 || kind == 6 || hw > 2.4) jo = max(jo, ln(fract(q.x / sl + 0.5) * sl - 0.5 * sl, 0.022, qp.x));
        if (kind != 9 && h > 0.93) { float cl = (q.x - id.x * sl) * (h * 40.0 - 36.0) + (gFine(p * 0.05) - 0.5) * 1.6 - (q.y - id.y * sl - 0.8 * sl); jo = max(jo, 0.8 * ln(cl, 0.016, pw * 1.4)); }
        c *= 1.0 - 0.62 * jo; if (kind == 9) c *= 0.9 + 0.14 * n1;
        if (kind == 12) { vec2 k = fract(r * 14.0) - 0.5; c = base * (0.75 + 0.5 * n2) * (1.0 + near * (0.35 * smoothstep(0.32, 0.2, length(k)) - 0.15)); } }
      gN = vec3(nr.r * 2.0 - 1.0, 0.0, nr.g * 2.0 - 1.0) * near * 0.9; gRough = 0.72 + rg * 0.4; diffuseColor.rgb = c; }`);
  };
  m.customProgramCacheKey = () => 'street2';
  return liteMaterial(m);
}
// paint on the road: worn through where the wheels cross it, chipped along its edges
export function paintMaterial(opt = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, ...opt }); m.userData.rough = ROUGH;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, CY); vert(sh, '', '');
    frag(sh, COMMON, `{ vec2 p = vGp.xz; vec4 T = cyTab[${SF.asphalt}]; vec3 s = texture(cyCol, vec3(p / T.w, ${SF.asphalt}.0)).rgb / T.rgb; float n1 = gMac(vWxP * 0.037), n2 = gMac(vWxP * 0.29), k = smoothstep(0.42, 0.72, n1 * 0.55 + n2 * 0.35 + (1.0 - min(s.g, 1.6)) * 0.3);
      diffuseColor.rgb = mix(vColor.rgb * (0.72 + 0.2 * s.g), vec3(0.1, 0.098, 0.093) * s, 0.12 + 0.72 * k); gRough = 0.62 + 0.3 * k; }`);
  };
  m.customProgramCacheKey = () => 'paint1';
  return liteMaterial(m);
}
// bridge decks, piers and rail structures: the vertex colour as cast concrete, formwork seams and rain streaks down the sides
export function deckMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }); m.userData.rough = ROUGH;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, CY); vert(sh, '', '');
    frag(sh, COMMON, `{ vec3 a = abs(vWxN); bool top = a.y > 0.6; vec2 p = top ? vGp.xz : a.x > a.z ? vGp.zy : vGp.xy; vec4 T = cyTab[${SF.concrete}]; vec3 s = texture(cyCol, vec3(p / T.w, ${SF.concrete}.0)).rgb / T.rgb; float n1 = gMac(vWxP * 0.031), pw = max(length(fwidth(p)), 0.003);
      vec3 c = vColor.rgb * mix(vec3(1.0), min(s, vec3(2.0)), 0.7) * (0.86 + 0.28 * n1);
      if (!top) { c *= 1.0 - 0.3 * smoothstep(0.45, 0.85, gMac(vec2(p.x * 0.09, p.y * 0.012))); float j = clamp((0.03 + pw - abs(fract(p.x / 6.0) * 6.0 - 3.0)) / pw, 0.0, 1.0) * min(1.0, 0.03 / pw); c *= 1.0 - 0.45 * j; }
      gRough = 0.88; diffuseColor.rgb = c; }`);
  };
  m.customProgramCacheKey = () => 'deck1';
  return liteMaterial(m);
}
