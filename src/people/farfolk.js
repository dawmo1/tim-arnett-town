// People too far off for a full body (Phase 11.g; they were two boxes in a random colour): one instanced figure of about
// 200 triangles in their own shirt, trousers, skin and hair, that walks, runs, sits or cycles in the vertex shader (each
// one's place in the stride goes up with the distance they walk, so nobody glides). One draw for the whole street.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SKIN, HAIRC, CLOTH, TOPS, isFemale } from './looks.js';

const FIXED = { police: 0x1b2744, medic: 0xd9dcdd, fire: 0x5e5135, swat: 0x24272b, mascot: 0x83868b, hivis: 0xff8f00 }; // uniforms keep their own colour

const MAX = 180;
// a bit of body: part 0 top, 1 trousers, 2 skin, 3 hair, 4 shoes · limb 0 none, 1 / 2 left / right leg, 3 / 4 left / right arm
function bit(g, part, limb, x, y, z) {
  g = g.index ? g.toNonIndexed() : g; g.translate(x, y, z); g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { a[i * 2] = part; a[i * 2 + 1] = limb; } g.setAttribute('bp', new THREE.BufferAttribute(a, 2)); return g;
}
const tube = (r0, r1, h, n = 6, sx = 1, sz = 1) => new THREE.CylinderGeometry(r0, r1, h, n, 1).scale(sx, 1, sz);
function figure() {
  const P = [bit(tube(0.2, 0.155, 0.52, 7, 1, 0.62), 0, 0, 0, 1.2, 0), bit(tube(0.155, 0.17, 0.18, 7, 1, 0.68), 1, 0, 0, 0.88, 0), bit(tube(0.05, 0.06, 0.12, 5), 2, 0, 0, 1.5, 0), bit(new THREE.SphereGeometry(0.105, 7, 6).scale(0.92, 1.18, 1), 2, 0, 0, 1.63, 0.01), bit(new THREE.SphereGeometry(0.115, 7, 5, 0, 6.29, 0, 1.75).scale(0.95, 1.12, 1.05), 3, 0, 0, 1.655, -0.015)];
  for (const s of [1, -1]) {
    const L = s > 0 ? 1 : 2, A = s > 0 ? 3 : 4;
    P.push(bit(tube(0.085, 0.062, 0.44, 6), 1, L, s * 0.09, 0.65, 0), bit(tube(0.062, 0.045, 0.38, 6), 1, L + 0.5, s * 0.09, 0.25, 0), bit(new THREE.BoxGeometry(0.095, 0.075, 0.25), 4, L + 0.5, s * 0.09, 0.04, 0.045));
    P.push(bit(tube(0.056, 0.045, 0.3, 5), 0, A, s * 0.235, 1.28, 0), bit(tube(0.043, 0.032, 0.26, 5), 2, A + 0.5, s * 0.235, 1.01, 0), bit(new THREE.BoxGeometry(0.05, 0.09, 0.07), 2, A + 0.5, s * 0.235, 0.84, 0));
  }
  return mergeGeometries(P);
}
const VERT = `
  attribute vec2 bp; attribute vec3 iBot; attribute vec3 iSkin; attribute vec3 iHair; attribute vec4 iMove; varying vec3 vPart; // iMove: stride phase, swing 0-1.4, sitting 0-1, sleeve / shorts
  void turnX(inout vec3 p, inout vec3 n, float y, float z, float a) { float c = cos(a), s = sin(a); vec2 q = vec2(p.y - y, p.z - z); p.y = y + q.x * c - q.y * s; p.z = z + q.x * s + q.y * c; q = n.yz; n.yz = vec2(q.x * c - q.y * s, q.x * s + q.y * c); }
  void stride(inout vec3 p, inout vec3 n) {
    float l = floor(bp.y), low = step(0.25, fract(bp.y)), sg = l == 1.0 || l == 4.0 ? 1.0 : -1.0, w = sin(iMove.x) * sg, sit = iMove.z;
    if (l > 0.5 && l < 2.5) { float bend = max(0.0, -cos(iMove.x) * sg) * 1.1 * iMove.y; if (low > 0.5) turnX(p, n, 0.45, 0.0, mix(bend, 1.5, sit)); turnX(p, n, 0.87, 0.0, mix(-w * 0.62 * iMove.y, -1.5, sit)); }
    else if (l > 2.5) { if (low > 0.5) turnX(p, n, 1.14, 0.0, -0.25 - 0.9 * max(0.0, iMove.y - 0.8) - sit * 0.9); turnX(p, n, 1.42, 0.0, -w * 0.55 * iMove.y - sit * 0.35); }
    p.y += abs(cos(iMove.x)) * 0.035 * iMove.y - sit * 0.4; if (l < 0.5) p.z += (p.y - 0.9) * 0.08 * iMove.y;
  }`;
export function createFarPeople(scene) {
  const geo = figure(), add = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * k), k).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; };
  const bot = add('iBot', 3), skin = add('iSkin', 3), hair = add('iHair', 3), move = add('iMove', 4);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT)
      .replace('#include <beginnormal_vertex>', 'vec3 fp = position, objectNormal = normal; stride(fp, objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = fp; vPart = bp.x < 0.5 ? instanceColor : bp.x < 1.5 ? (iMove.w > 1.5 && fract(bp.y) > 0.25 ? iSkin : iBot) : bp.x < 2.5 ? (mod(iMove.w, 2.0) > 0.5 && bp.y > 2.5 && position.y > 0.89 ? instanceColor : iSkin) : bp.x < 3.5 ? iHair : vec3(0.03);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPart;').replace('#include <color_fragment>', 'diffuseColor.rgb = vPart;');
  };
  mat.customProgramCacheKey = () => 'farfolk';
  const m = new THREE.InstancedMesh(geo, mat, MAX); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.count = 0; m.frustumCulled = false; m.name = 'farfolk'; scene.add(m);
  const o = new THREE.Object3D(); let n = 0;
  const cols = (w) => { // their own clothes, worked out once
    const L = w.ch.look, F = (w.farLook = { t: new THREE.Color(), b: new THREE.Color(), s: new THREE.Color(), h: new THREE.Color(), fit: 0, k: 1 });
    const ok = Array.isArray(L) && L.length > 10; F.t.setHex(w.farCol || (ok ? FIXED[TOPS[L[6]]] ?? CLOTH[L[7]] : 0) || 0x5d6166); F.b.setHex((ok && CLOTH[L[10]]) || 0x2a2f36); F.s.setHex((ok && SKIN[L[3]]) || 0xc98e66); F.h.setHex((ok && (L[13] ? CLOTH[L[14]] : L[4] ? HAIRC[L[5]] : SKIN[L[3]])) || 0x2b1b12);
    if (ok) { F.fit = ([4, 5, 6, 7, 8, 9, 10, 17, 18, 20, 21, 25, 27, 28].includes(L[6]) ? 1 : 0) + (L[9] === 2 || L[9] === 8 ? 2 : 0); F.k = isFemale(L) ? 0.95 : 1; } return F;
  };
  return {
    mesh: m,
    begin() { n = 0; },
    put(w, speed, pose, dt) {
      if (n >= MAX) return; const F = w.farLook || cols(w), sit = w.pose === 'bike' || (w.mode === 'fixed' && w.fixed && /^(sit|bench)/.test(w.fixed.pose || '')) || pose.sit ? 1 : 0;
      const sp = w.pose === 'bike' ? 0 : Math.abs(speed); w.farPh = ((w.farPh ?? (w.seed || 0) % 63 / 10) + dt * sp * 3.4) % 6.2832; // (a step about every 0.9 m)
      o.position.set(w.x, w.y, w.z); o.rotation.set(0, w.h, 0); o.scale.setScalar(F.k); o.updateMatrix(); m.setMatrixAt(n, o.matrix); m.setColorAt(n, F.t);
      F.b.toArray(bot.array, n * 3); F.s.toArray(skin.array, n * 3); F.h.toArray(hair.array, n * 3); const q = n * 4; move.array[q] = w.farPh; move.array[q + 1] = Math.min(1.4, sp * 0.55); move.array[q + 2] = sit; move.array[q + 3] = F.fit; n++;
    },
    end() { m.count = n; if (!n) return; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = bot.needsUpdate = skin.needsUpdate = hair.needsUpdate = move.needsUpdate = true; },
  };
}
