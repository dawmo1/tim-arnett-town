// The one material of every gun, gun part and street prop built with assets/src/hard.py (weapons.glb, street.glb): what
// each piece is made of rides on its vertices, so a whole rifle (blued steel, polymer, walnut, rubber, brass) is one draw:
//   color.rgb = its colour, color.a = baked contact shading, uv = (roughness, metalness),
//   uv1 = (surface in src/matlib.js + 0.5, class): 0 never refinished, 1 body, 2 furniture (plated finishes only), 3 glows; + .25 =
//   its grain runs up and down
// A finish (gunmods.js) is uniforms, not another shader: every gun, plain or gold plated, runs the same program, so
// nothing compiles when somebody walks round a corner with a new camo. `street` is the same for the instanced props.
import * as THREE from 'three';
import { SURF } from './matlib-table.js';
import { U } from './matlib.js';

const N = SURF.length;
const px = (r, g, b, a) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
const NONE = px(255, 255, 255, 0);

// opt: scale (x the surfaces' tile size), bump, fin { color, rough, metal, all, map, tile }, liv (a see-through pattern)
function patch(m, { scale = 1, bump = 1, fin = null, liv = null } = {}) {
  const u = {
    pmSet: { value: new THREE.Vector4(scale, bump, fin?.tile || 7, fin?.all ? 1 : 0) },
    pmFin: { value: new THREE.Vector4(...new THREE.Color(fin?.color ?? 0xffffff).toArray(), fin ? 1 : 0) },
    pmRM: { value: new THREE.Vector4(fin?.rough ?? 1, fin?.metal ?? 0, fin?.map ? 1 : 0, liv ? 1 : 0) },
    pmMap: { value: fin?.map || NONE }, pmLiv: { value: liv || NONE },
  };
  m.userData.pm = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      #ifndef USE_UV1
      attribute vec2 uv1;
      #endif
      varying vec3 vPmP, vPmN; varying vec4 vPm;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vPmP = position; vPmN = normal; vPm = vec4(uv, uv1);')
      // (the detail's own bumps are turned into view space in the vertex's frame: instances turn it too)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;
      uniform sampler2DArray sfCol, sfNr; uniform vec4 sfTab[${N}], pmSet, pmFin, pmRM; uniform sampler2D pmMap, pmLiv;
      varying vec3 vPmP, vPmN; varying vec4 vPm; float pmRo, pmMe, pmAo; vec2 pmB; vec3 pmT, pmBt;`)
      .replace('#include <color_fragment>', `
      { diffuseColor.rgb *= vColor.rgb; pmAo = 1.0;
        #ifdef USE_COLOR_ALPHA
        pmAo = vColor.a;
        #endif
        int li = int(vPm.z); float cls = vPm.w;
        vec3 n0 = normalize(vPmN), an = abs(n0); vec4 tab = sfTab[li]; vec3 q = vPmP / (tab.w * pmSet.x), dx = dFdx(q), dy = dFdy(q), T, B;
        if (an.x >= an.y && an.x >= an.z) { T = vec3(0.0, 0.0, -sign(n0.x)); B = vec3(0.0, 1.0, 0.0); }
        else if (an.y >= an.z) { T = vec3(0.0, 0.0, 1.0); B = vec3(sign(n0.y), 0.0, 0.0); }
        else { T = vec3(sign(n0.z), 0.0, 0.0); B = vec3(0.0, 1.0, 0.0); }
        vec2 st = vec2(dot(q, T), dot(q, B)), gx = vec2(dot(dx, T), dot(dx, B)), gy = vec2(dot(dy, T), dot(dy, B)); if (fract(cls) > 0.1) { st = st.yx; gx = gx.yx; gy = gy.yx; }
        vec3 c = textureGrad(sfCol, vec3(st, float(li)), gx, gy).rgb, nr = textureGrad(sfNr, vec3(st, float(li)), gx, gy).rgb;
        diffuseColor.rgb *= clamp(c / max(tab.rgb, vec3(0.02)), 0.35, 1.8);
        pmB = (nr.rg * 2.0 - 1.0) * pmSet.y; pmT = T; pmBt = B; pmRo = vPm.x * mix(1.0, nr.b / 0.6, 0.35); pmMe = vPm.y;
        float body = step(0.5, cls) * step(cls, 1.5), f = pmFin.w * max(body, pmSet.w * step(1.5, cls) * step(cls, 2.5));
        vec3 tw = pow(an, vec3(4.0)); tw /= tw.x + tw.y + tw.z; vec3 tp = vPmP * pmSet.z, fc = pmFin.rgb;
        if (pmRM.z > 0.5) fc *= texture2D(pmMap, tp.zy).rgb * tw.x + texture2D(pmMap, tp.zx).rgb * tw.y + texture2D(pmMap, tp.xy).rgb * tw.z;
        diffuseColor.rgb = mix(diffuseColor.rgb, fc, f); pmRo = mix(pmRo, pmRM.x * mix(1.0, nr.b / 0.6, 0.25), f); pmMe = mix(pmMe, pmRM.y, f);
        if (pmRM.w > 0.5) { vec3 lp = vPmP * 4.0; vec4 lc = texture2D(pmLiv, lp.zy) * tw.x + texture2D(pmLiv, lp.zx) * tw.y + texture2D(pmLiv, lp.xy) * tw.z; lc.a *= body;
          diffuseColor.rgb = mix(diffuseColor.rgb, lc.rgb, clamp(lc.a, 0.0, 1.0)); pmMe *= 1.0 - 0.7 * lc.a; }
        totalEmissiveRadiance += diffuseColor.rgb * step(2.5, cls) * 2.2; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(pmRo, 0.06, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pmMe;')
      // the scan's bumps, turned into view space with the screen's own derivatives (works for a held gun and an instance)
      .replace('#include <normal_fragment_maps>', `{ vec3 vx = dFdx(-vViewPosition), vy = dFdy(-vViewPosition); vec3 ox = dFdx(vPmP), oy = dFdy(vPmP);
        vec3 r1 = cross(vy, normal), r2 = cross(normal, vx); float det = dot(vx, r1); vec2 dT = vec2(dot(ox, pmT), dot(oy, pmT)), dB = vec2(dot(ox, pmBt), dot(oy, pmBt));
        vec3 tv = r1 * dT.x + r2 * dT.y, bv = r1 * dB.x + r2 * dB.y; float k = inversesqrt(max(max(dot(tv, tv), dot(bv, bv)), 1e-30)) * sign(det); normal = normalize(normal + (tv * pmB.x + bv * pmB.y) * k); }`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= pmAo; reflectedLight.directDiffuse *= mix(1.0, pmAo, 0.6);
        reflectedLight.indirectSpecular *= pmAo * pmAo; reflectedLight.directSpecular *= pmAo;`);
  };
  m.customProgramCacheKey = () => 'partmat';
  return m;
}
const make = (name, opt) => { const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), opt); m.name = name; m.userData.shared = true; return m; };

// a gun's body: plain, or with a finish and / or a livery (one material each, all the same program)
const guns = new Map();
export function gunMat(key = '', fin = null, liv = null) {
  let m = guns.get(key);
  if (!m) { m = make('gun', { scale: 0.22, bump: 0.55, fin, liv }); guns.set(key, m); }
  return m;
}
// see-through pieces (a sight's window, a bottle)
let glass = null;
export function gunGlass() {
  return (glass ||= Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.42, depthWrite: false }), { name: 'gun_glass' }));
}
let street = null;
export const streetMat = () => (street ||= Object.assign(make('street', { scale: 0.7, bump: 0.8 }), { side: THREE.DoubleSide, shadowSide: THREE.FrontSide })); // (two-sided: leaves, cloth)
// puts the game's materials on a model straight from the GLB
export function dressParts(o) { o.traverse((c) => { if (c.isMesh) { const n = c.material.name; if (n === 'gun') c.material = gunMat(); else if (n === 'gun_glass') c.material = gunGlass(); else if (n === 'street') c.material = streetMat(); } }); return o; }
export const warmPartMats = () => [gunMat(), gunGlass(), streetMat()];
