// Townspeople a long way off: one shared shape in two instanced draws (clothes take the person's colour, the head their
// skin), a few dozen triangles each: shoulders, arms, two legs mid-step and shoes instead of a box.
import * as THREE from 'three';
import { TOPS, CLOTH, SKIN } from './looks.js';

const FIXED = { police: 0x1b2744, medic: 0xd9dcdd, fire: 0x5e5135, swat: 0x24272b, mascot: 0x83868b, hivis: 0xff8f00 };
// the clothes' and the skin's colour of a look, for the far figures
export const farCols = (L) => [FIXED[TOPS[L[6]]] ?? CLOTH[L[7] % CLOTH.length] ?? 0x888888, new THREE.Color(SKIN[L[3] % SKIN.length] ?? 0xd9a77c).multiplyScalar(0.8).getHex()];

function part(rings, col, out) { // rings: [y, cx, cz, rx, rz]; six sides, closed at the top
  const n = 6, base = out.p.length / 3;
  for (const [y, cx, cz, rx, rz] of rings) for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; out.p.push(cx + Math.sin(a) * rx, y, cz + Math.cos(a) * rz); out.c.push(...col); }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) { const a = base + r * n + i, b = base + r * n + (i + 1) % n; out.i.push(a, b, a + n, b, b + n, a + n); }
  const t = base + (rings.length - 1) * n; for (let i = 1; i < n - 1; i++) out.i.push(t, t + i, t + i + 1);
}
function geo(out) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.c, 3)); g.setIndex(out.i); g.computeVertexNormals(); return g;
}
export function farGeos() {
  const b = { p: [], c: [], i: [] }, h = { p: [], c: [], i: [] }, W = [1, 1, 1], T = [0.32, 0.34, 0.4], S = [0.12, 0.11, 0.1], K = [0.8, 0.66, 0.55];
  part([[0.92, 0, 0, 0.17, 0.12], [1.12, 0, 0, 0.165, 0.115], [1.33, 0, 0.005, 0.215, 0.13], [1.44, 0, -0.005, 0.2, 0.09], [1.49, 0, -0.01, 0.07, 0.065]], W, b);
  for (const s of [1, -1]) {
    part([[0.05, s * 0.1, s * 0.17, 0.06, 0.065], [0.5, s * 0.1, s * 0.09, 0.072, 0.08], [0.95, s * 0.085, 0, 0.1, 0.115]], T, b);
    part([[0, s * 0.1, s * 0.17 + 0.04, 0.05, 0.13], [0.09, s * 0.1, s * 0.17 + 0.02, 0.045, 0.1]], S, b);
    part([[1.13, s * 0.27, -s * 0.05, 0.045, 0.05], [1.42, s * 0.215, 0, 0.065, 0.07]], W, b); part([[0.8, s * 0.28, -s * 0.13 + 0.05, 0.035, 0.045], [1.14, s * 0.27, -s * 0.05, 0.038, 0.04]], K, b);
  }
  part([[1.48, 0, 0.0, 0.055, 0.055], [1.55, 0, 0.012, 0.06, 0.075], [1.62, 0, 0.01, 0.078, 0.095], [1.7, 0, 0, 0.08, 0.1]], W, h);
  part([[1.6, 0, -0.03, 0.084, 0.08], [1.7, 0, -0.012, 0.09, 0.108], [1.76, 0, -0.012, 0.074, 0.088], [1.785, 0, -0.012, 0.03, 0.04]], [0.2, 0.15, 0.12], h);
  return [geo(b), geo(h)];
}
