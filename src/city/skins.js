// What the landmark and region models are made of (Phase 11.f). Their files only carry a flat colour a face; this lays
// the city's photo surfaces (surfaces.js) over it by that colour: brick on brick reds, dressed stone on buffs, concrete
// on greys, gravel and seamed metal on roofs, along each wall whichever way it's turned. Glass catches
// the sky unevenly, and windowTrim puts frames, sills and blinds on every pane.
import * as THREE from 'three';
import { CITY_SURF } from './surf-table.js';
import { CY, SF, CITY_GLSL, ROOM_GLSL, liteMaterial } from './surfaces.js';

const VERT = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 cyOrg; varying vec3 vLmW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLmW = mat3(modelMatrix) * position + (modelMatrix[3].xyz - vec3(cyOrg.x, 0.0, cyOrg.y)); // (from the city\'s moving origin: out in Geneseo a world position is only good to 4 mm, which made the walls speckle)'); };
const HEAD = `${CITY_GLSL} uniform sampler2D lmMac; uniform vec2 cyOrg; uniform float lmSnow, lmWet; varying vec3 vLmW; vec3 kN = vec3(0.0); float kR = 0.85;
  vec3 lmN() { vec3 c = cross(dFdx(vLmW), dFdy(vLmW)); float l = length(c); return l > 1e-9 ? c / l : vec3(0.0, 1.0, 0.0); } // (from the surface itself: some files carry no normals)`;
export function skinBody(m, WX, house = false) { // house: painted siding on its pale walls, smooth trim and rooms
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, CY, { lmMac: WX.macro, lmSnow: WX.snow, lmWet: WX.wet }); VERT(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 nn = lmN(), c = diffuseColor.rgb, P = vLmW; bool top = abs(nn.y) > 0.8; vec2 t = top ? vec2(1.0, 0.0) : normalize(vec2(-nn.z, nn.x) + vec2(1e-5, 0.0)); vec2 p = top ? P.xz : vec2(dot(P.xz, t), P.y / max(0.35, sqrt(max(0.0, 1.0 - nn.y * nn.y)))); vec2 pw = fwidth(p);
        float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), sat = (mx - mn) / max(mx, 1e-3); int L = -1; float k = 0.85;
        if (top || nn.y > 0.35) { if (c.g > c.r * 1.25 && c.g > c.b) { L = nn.y > 0.8 && c.g > c.b * 1.5 ? ${SF.grass} : ${SF.seam}; k = 0.6; } else if (nn.y > 0.8 && sat < 0.45 && mx > 0.03) { L = mx > 0.35 ? ${SF.concrete} : ${SF.membrane}; k = 0.6; } else if (nn.y > 0.0 && nn.y <= 0.8 && mx > 0.015) { L = sat < 0.6 ? ${SF.shingle} : ${SF.seam}; k = 0.7; } }
        else if (c.r > c.g * 1.45 && c.g < c.b * 2.6 && c.r > 0.05 && c.r < 0.5 && c.g > 0.018 && (c.r > c.g * 2.6 || (c.r > 0.13 && c.g < c.b * 2.0))) L = c.r > c.g * 2.6 ? ${SF.brickOrange} : ${SF.brickDark};
        ${house ? `else if (sat < 0.35 && mx > 0.35) { if (mx < 0.82) { L = ${SF.siding}; k = 0.85; } }` : ''}
        else if (sat < 0.62 && c.r >= c.g * 0.98 && mx > 0.1) { L = sat > 0.2 && mx < 0.75 ? ${SF.stone} : ${SF.concrete}; k = sat > 0.2 ? 0.6 : 0.5; }
        else if (sat < 0.4 && mx > 0.08) { L = ${SF.stucco}; k = 0.5; }
        if (L >= 0) { vec4 T = cyTab[L]; vec2 q = p / T.w; vec3 s = min(texture(cyCol, vec3(q, float(L))).rgb / T.rgb, vec3(2.2)), n = texture(cyNr, vec3(q, float(L))).rgb; s = mix(vec3(dot(s, vec3(0.3333))), s, 0.5);
          c *= mix(vec3(1.0), s, k); vec2 b = (n.rg * 2.0 - 1.0) * k; kN = top ? vec3(b.x, 0.0, b.y) : vec3(t.x * b.x, b.y, t.y * b.x); kR = 0.62 + 0.36 * n.b; }
        c *= mix(1.0, 0.74, smoothstep(0.25, 0.75, mx)); // (weathered: clean paint blew out in the sun)
        float side = 1.0 - smoothstep(0.35, 0.75, abs(nn.y)), st = texture2D(lmMac, vec2(p.x * 0.083, p.y * 0.011)).g - 0.5, bl = texture2D(lmMac, vLmW.xz * 0.005).r - 0.5, b2 = texture2D(lmMac, p * 0.041).g - 0.5;
        c *= 1.0 + (st * 0.22 + bl * 0.14 + b2 * 0.12) * side + (bl * 0.14 + b2 * 0.24) * (1.0 - side);
        if (nn.y < -0.6) c *= vec3(0.72, 0.56, 0.68); // (undersides: less of the lawn's green light)
        float up = smoothstep(0.55, 0.9, nn.y); c *= 1.0 - 0.25 * lmWet * up * (1.0 - lmSnow); c = mix(c, vec3(0.5, 0.53, 0.58), lmSnow * up); kR = mix(kR, 0.3, lmWet * up * (1.0 - lmSnow)); diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(kR, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(kN, 0.0)).xyz);');
  };
  m.customProgramCacheKey = () => house ? 'lmSkin5h' : 'lmSkin5';
  return m;
}
// Glass (and lit windows: lit = true, which glow at night, each its own shade): the sky caught unevenly, darker low down
export function skinGlass(m, WX, lit) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, CY, { lmMac: WX.macro, lmSnow: WX.snow, lmWet: WX.wet }); VERT(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <color_fragment>', `#include <color_fragment>
      float kLit; { vec3 nn = lmN(), P = vLmW; vec2 t = abs(nn.y) > 0.8 ? vec2(1.0, 0.0) : normalize(vec2(-nn.z, nn.x) + vec2(1e-5, 0.0)); vec2 p = vec2(dot(P.xz, t), abs(nn.y) > 0.8 ? P.z : P.y);
        vec3 a = texture2D(lmMac, p * 0.031).rgb - 0.5, b = texture2D(lmMac, p * 0.11 + 0.37).rgb - 0.5; diffuseColor.rgb *= ${lit ? '0.8 + 0.5 * a.g' : '0.62 + 0.9 * a.r + 0.3 * b.g'}; ${lit ? '' : 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3333))), 0.55);'} kLit = clamp(0.62 + 1.5 * a.b + 0.5 * b.r, 0.18, 1.25);
        vec2 w = (a.rg * 0.05 + b.rg * 0.025); kN = vec3(t.x * w.x, w.y, t.y * w.x); kR = 0.07; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kR;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(kN, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= kLit * mix(vec3(1.0, 0.86, 0.7), vec3(0.85, 0.95, 1.1), step(1.0, kLit));');
  };
  m.customProgramCacheKey = () => (lit ? 'lmLit3' : 'lmGlass4');
  return m;
}
// ---------- brick rows built piece by piece (Geneseo's State Street: assets/src/regions/geneseo/state-street.mjs) ----------
// Nothing is guessed from the colour here: a vertex's alpha is its surface (surf-table.js index, 255 = paint), its colour
// the wall's mean colour (stored as the square root, so dark paint keeps its steps).
const NOTINT = [SF.brick, SF.brickOld, SF.brickDark, SF.brickTan, SF.brickOrange, SF.stone, SF.rubble];
const ALPHA = `#ifdef USE_COLOR_ALPHA
#define LM_A vColor.a
#else
#define LM_A 1.0
#endif`; // (the shader warm-up draws these on boxes without an alpha too)
export function skinRow(m, WX) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, CY, { lmMac: WX.macro, lmSnow: WX.snow, lmWet: WX.wet }); VERT(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}\n${ALPHA}`).replace('#include <color_fragment>', `
      { vec3 nn = lmN(), P = vLmW, c = vColor.rgb * vColor.rgb; bool top = abs(nn.y) > 0.75; vec2 t = top ? vec2(1.0, 0.0) : normalize(vec2(-nn.z, nn.x) + vec2(1e-5, 0.0)); vec2 p = top ? P.xz : vec2(dot(P.xz, t), P.y / max(0.35, sqrt(max(0.0, 1.0 - nn.y * nn.y)))); kR = 0.55;
        int L = int(LM_A * 255.0 + 0.5);
        if (L < ${CITY_SURF.length}) { vec4 T = cyTab[L]; vec2 q = p / T.w, qx = dFdx(q), qy = dFdy(q); vec3 s = min(textureGrad(cyCol, vec3(q, float(L)), qx, qy).rgb / T.rgb, vec3(2.4)); vec3 n = cyBump(vec3(q, float(L)), qx, qy).rgb; bool own = L <= ${Math.max(...NOTINT)};
          c *= mix(vec3(dot(s, vec3(0.3333))), s, own ? 0.75 : 0.25); vec2 b = (n.rg * 2.0 - 1.0) * (own ? 1.3 : 0.6); kN = top ? vec3(b.x, 0.0, b.y) : vec3(t.x * b.x, b.y, t.y * b.x); kR = 0.62 + 0.36 * n.b; }
        float side = 1.0 - smoothstep(0.35, 0.75, abs(nn.y)), st = texture2D(lmMac, vec2(p.x * 0.083, p.y * 0.011)).g - 0.5, bl = texture2D(lmMac, p * 0.043).r - 0.5;
        c *= (1.0 + (st * 0.26 + bl * 0.2) * side + bl * 0.2 * (1.0 - side)) * 0.94;
        float up = smoothstep(0.55, 0.9, nn.y); c *= 1.0 - 0.25 * lmWet * up * (1.0 - lmSnow); c = mix(c, vec3(0.5, 0.53, 0.58), lmSnow * up); kR = mix(kR, 0.3, lmWet * up * (1.0 - lmSnow)); diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(kR, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(kN, 0.0)).xyz);');
  };
  m.customProgramCacheKey = () => 'lmRow1';
  return liteMaterial(m);
}
// Panes with a room behind them (surfaces.js cyRoom). uv = metres along the room and over its floor, colour = [seed, width of
// the room / 25 m, 1 a shop / 0 a room upstairs, the pane's top / 5 m upstairs]. Blinds and curtains upstairs, lit rooms at night.
export function skinShop(m, WX, GLOW) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, CY, { cyLate: WX.late, cyNight: GLOW.night, lmMac: WX.macro, lmSnow: WX.snow, lmWet: WX.wet }); VERT(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRm = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}\n${ALPHA}\n${ROOM_GLSL}\nvarying vec2 vRm; vec3 kEm = vec3(0.0);`).replace('#include <color_fragment>', `
      { vec3 nn = lmN(); vec3 T = normalize(vec3(nn.z, 0.0, -nn.x) + vec3(1e-5, 0.0, 0.0)), V = -(vec4(vViewPosition, 0.0) * viewMatrix).xyz; vec2 p = vRm; float h = vColor.r, shop = step(0.5, vColor.b), w = max(vColor.g * 25.0, 1.0);
        vec4 rm = vec4(0.27, 0.24, 0.2, 4.0); vec3 vt = normalize(vec3(dot(V, T), V.y, max(-dot(V, nn), 0.02)));
        if (cyFine > 0.5) rm = shop > 0.5 ? cyRoom(vec3(p.x, p.y, 0.0), vt, vec3(w, 3.7, 6.0), h, true) : cyRoom(vec3(p.x, p.y, 0.0), vt, vec3(w, 2.9, 4.0), h, false);
        else if (shop > 0.5) rm.rgb *= 0.6 + 0.8 * cyH(floor(vec2(p.x * 1.7, p.y * 2.3)) + floor(h * 91.0));
        float hc = cyH(vec2(h * 91.7, 3.1)), cu = 0.0; vec3 cc = mix(vec3(0.62, 0.57, 0.46), vec3(0.5, 0.52, 0.52), step(0.6, fract(hc * 5.0)));
        if (shop < 0.5) { float tp = LM_A * 5.0 - p.y; cu = hc < 0.55 ? smoothstep(0.02, -0.02, tp - (0.25 + 1.3 * fract(hc * 41.0))) : 0.0; cc *= 0.92 + 0.08 * sin(p.y * 60.0); }
        float lit = shop > 0.5 ? step(cyH(vec2(h * 53.0, 7.0)), 0.8 - 0.35 * cyLate) : step(fract(hc * 17.0), 0.5 - 0.35 * cyLate);
        vec3 warm = shop > 0.5 ? vec3(1.3, 1.08, 0.78) : mix(vec3(1.35, 0.95, 0.52), vec3(1.1, 1.08, 0.95), step(0.7, fract(hc * 37.0)));
        vec3 a = texture2D(lmMac, p * 0.031 + h).rgb - 0.5, b = texture2D(lmMac, p * 0.11 + 0.37).rgb - 0.5; vec2 k = a.rg * 0.03 + b.rg * 0.012; kN = T * k.x + vec3(0.0, k.y, 0.0); kR = 0.06;
        diffuseColor.rgb = mix(rm.rgb * 0.09, cc * 0.5, cu); kEm = mix(mix(rm.rgb * (shop > 0.5 ? 0.2 : 0.07), cc * 0.03, cu), mix(rm.rgb, cc * 0.7, cu) * warm * lit * (shop > 0.5 ? 1.0 : 0.8) + 0.006, cyNight); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kR;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(kN, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = kEm;');
  };
  m.customProgramCacheKey = () => 'lmShop1';
  return liteMaterial(m);
}
// ---------- window frames: the models' windows are bare panes. For each upright pane in a model's near level this
// makes a sash or a shop front's bars, a sill, and here and there a blind, as one mesh (landmarks.js adds it while
// you're near). It's never part of the collision, which is made from the model file itself.
const FR = [[0.62, 0.59, 0.5], [0.5, 0.49, 0.45], [0.05, 0.047, 0.04], [0.64, 0.62, 0.56], [0.045, 0.07, 0.055], [0.12, 0.05, 0.035]], DARK = [0.04, 0.042, 0.045], BL = [[0.4, 0.36, 0.28], [0.44, 0.42, 0.37], [0.27, 0.24, 0.19]];
const h1 = (x) => { x = Math.sin(x * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export function windowTrim(root, max = 2600) { // root: the near level (its own space is the model's); skips rooms (_int)
  const pos = [], col = [], idx = [], inv = new THREE.Matrix4(), M = new THREE.Matrix4(), v = new THREE.Vector3(); let count = 0;
  root.updateWorldMatrix(true, true); inv.copy(root.matrixWorld).invert();
  const seen = new Set();
  const walk = (o) => {
    if (/_int$/.test(o.name) || o.userData.trim) return;
    if (o.isMesh && /^lm_(glass|lit)$/.test(o.material.userData.lm || '')) pane(o);
    for (const c of o.children) walk(c);
  };
  function pane(o) {
    const g = o.geometry, P = g.attributes.position, I = g.index, n = I ? I.count : P.count, Q = new Float32Array(P.count * 3), edges = new Map(); M.multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); Q[i * 3] = v.x; Q[i * 3 + 1] = v.y; Q[i * 3 + 2] = v.z; }
    const key = (a) => `${Math.round(Q[a * 3] * 100)},${Math.round(Q[a * 3 + 1] * 100)},${Math.round(Q[a * 3 + 2] * 100)}`;
    for (let t = 0; t < n && count < max; t += 3) {
      const T = [0, 1, 2].map((k) => (I ? I.getX(t + k) : t + k)); let best = -1, bl = 0;
      for (let k = 0; k < 3; k++) { const a = T[k] * 3, b = T[(k + 1) % 3] * 3, l = (Q[a] - Q[b]) ** 2 + (Q[a + 1] - Q[b + 1]) ** 2 + (Q[a + 2] - Q[b + 2]) ** 2; if (l > bl) { bl = l; best = k; } }
      if (bl < 0.4) continue;
      const a = T[best], b = T[(best + 1) % 3], c = T[(best + 2) % 3], ka = key(a), kb = key(b), e = ka < kb ? ka + '|' + kb : kb + '|' + ka, o2 = edges.get(e);
      if (o2) { edges.delete(e); quad(Q, a, b, c, o2); } else edges.set(e, c);
    }
  }
  function quad(Q, a, b, c, d) { // diagonal a-b, the other corners c and d; a, b, c wind outwards
    const A = a * 3, B = b * 3, C = c * 3, D = d * 3;
    const y0 = Math.min(Q[A + 1], Q[B + 1]), y1 = Math.max(Q[A + 1], Q[B + 1]), H = y1 - y0; if (H < 0.6 || H > 16) return;
    const ok = (k) => Math.min(Math.abs(Q[k + 1] - y0), Math.abs(Q[k + 1] - y1)) < 0.02; if (!ok(C) || !ok(D)) return;
    let ux = Q[B] - Q[A], uz = Q[B + 2] - Q[A + 2]; const W = Math.hypot(ux, uz); if (W < 0.35 || W > 60) return; ux /= W; uz /= W;
    const cu = (Q[C] - Q[A]) * ux + (Q[C + 2] - Q[A + 2]) * uz, co = (Q[C] - Q[A]) * uz - (Q[C + 2] - Q[A + 2]) * ux; if (Math.abs(co) > 0.02 || Math.min(Math.abs(cu), Math.abs(cu - W)) > 0.02) return; // (not an upright rectangle)
    // the outward normal, from the winding of a, b, c
    const e1y = Q[B + 1] - Q[A + 1], cy = Q[C + 1] - Q[A + 1], cx = Q[C] - Q[A], cz = Q[C + 2] - Q[A + 2], bx = Q[B] - Q[A], bz = Q[B + 2] - Q[A + 2];
    let nx = e1y * cz - bz * cy, nz = bx * cy - e1y * cx; const nl = Math.hypot(nx, nz); if (nl < 1e-6) return; nx /= nl; nz /= nl;
    let ox = Q[A], oz = Q[A + 2]; if (ux * nz - uz * nx < 0) { ox = Q[B]; oz = Q[B + 2]; ux = -ux; uz = -uz; } // u runs to the right seen from outside
    const id = `${Math.round((ox + ux * W / 2) * 5)},${Math.round(y0 * 5)},${Math.round((oz + uz * W / 2) * 5)}`; if (seen.has(id)) return; seen.add(id); count++;
    const at = (u, y, k) => [ox + ux * u + nx * k, y, oz + uz * u + nz * k];
    const face = (p, q, r, s, cc, m = 1) => { const i = pos.length / 3; for (const w of [p, q, r, s]) { pos.push(w[0], w[1], w[2]); col.push(Math.round(cc[0] * m * 255), Math.round(cc[1] * m * 255), Math.round(cc[2] * m * 255), 255); } idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
    const bar = (u0, u1, h0, h1_, k, cc, sides = 15) => { // a bar standing k off the pane: front, then left 1, right 2, top 4, bottom 8
      face(at(u0, h0, k), at(u1, h0, k), at(u1, h1_, k), at(u0, h1_, k), cc);
      if (sides & 1) face(at(u0, h0, 0), at(u0, h0, k), at(u0, h1_, k), at(u0, h1_, 0), cc, 0.8); if (sides & 2) face(at(u1, h0, k), at(u1, h0, 0), at(u1, h1_, 0), at(u1, h1_, k), cc, 0.8);
      if (sides & 4) face(at(u0, h1_, k), at(u1, h1_, k), at(u1, h1_, 0), at(u0, h1_, 0), cc); if (sides & 8) face(at(u0, h0, 0), at(u1, h0, 0), at(u1, h0, k), at(u0, h0, k), cc, 0.6);
    };
    const plane = Math.round((ox * nx + oz * nz) * 2) + Math.round(Math.atan2(nx, nz) * 8) * 977, hw = h1(plane), h = h1(ox * 7.3 + oz * 3.1 + y0 * 1.7), big = W > 2.7 || H > 3.3, f = big ? 0.05 : 0.065, cc = big ? DARK : FR[Math.floor(hw * FR.length)], K = 0.055;
    bar(0, f, y0, y1, K, cc, 3); bar(W - f, W, y0, y1, K, cc, 3); bar(f, W - f, y1 - f, y1, K, cc, 12); bar(f, W - f, y0, y0 + f, K, cc, 12);
    if (big) { const nc = Math.min(30, Math.max(1, Math.round(W / 1.45))), nr = H > 2.4 ? Math.max(1, Math.round((H - 0.7) / 2.2)) : 0; for (let i = 1; i < nc; i++) bar(W * i / nc - 0.025, W * i / nc + 0.025, y0 + f, y1 - f, K - 0.006, cc, 3); for (let i = 0; i < nr; i++) { const y = y1 - 0.75 - i * (H - 0.7) / nr; if (y > y0 + 0.4) bar(f, W - f, y - 0.025, y + 0.025, K - 0.012, cc, 12); } return; }
    if (H > 1.15) bar(f, W - f, y0 + H * 0.5 - 0.03, y0 + H * 0.5 + 0.03, K - 0.012, cc, 12);
    if (W > 1.35) bar(W / 2 - 0.05, W / 2 + 0.05, y0 + f, y1 - f, K - 0.006, cc, 3);
    if (y0 > 1) bar(-0.09, W + 0.09, y0 - 0.1, y0 + 0.012, 0.13, FR[1], 15);
    if (h < 0.42) { const y = y1 - f - (H - 2 * f) * (0.22 + 0.5 * h1(h * 91)); face(at(f, y, 0.016), at(W - f, y, 0.016), at(W - f, y1 - f, 0.016), at(f, y1 - f, 0.016), BL[Math.floor(h1(plane + 5) * 3)]); }
  }
  walk(root);
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Uint8BufferAttribute(col, 4, true)); g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1)); g.computeBoundingSphere();
  g.userData.windows = count; return g;
}
