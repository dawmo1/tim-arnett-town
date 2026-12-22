// Where a throw will go (Dain, 2026-12-22): with a grenade, sticky bomb, molotov or the grenade launcher in hand, a dotted
// arc from your hand to where it ends up, and a ring there. Faint while you just hold it, clear while you aim. Only on
// your own screen. The steps are the same ones updateGrenades (main.js) flies the real thing by.
import * as THREE from 'three';
import * as W from './world.js';

const N = 44, G = 18, STEP = 1 / 30;
let scene, dots = null, ring = null, dot = null, skip = 0; const o = new THREE.Object3D(), pts = [], nrm = new THREE.Vector3(), up = new THREE.Vector3(0, 0, 1);
function build() {
  dot = new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, depthWrite: false, toneMapped: false });
  dots = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), dot, N); dots.frustumCulled = false; dots.renderOrder = 6;
  ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40).toNonIndexed(), dot); ring.renderOrder = 6;
  scene.add(dots, ring); hide();
}
function hide() { if (dots) dots.visible = ring.visible = false; }
export function initThrowArc(s) { scene = s; }
// t: null (hide) or { x, y, z, vx, vy, vz, kind, fuse }; clear: aiming; ray(o, d, max) = main.js raycast
export function update(t, clear, ray) {
  if (!t) { hide(); return; } if (!dots) build();
  if (skip++ % 2) return; // (every other frame is plenty)
  let { x, y, z, vx, vy, vz } = t; pts.length = 0; pts.push(x, y, z); nrm.set(0, 1, 0);
  const stick = t.kind === 'sticky' || t.kind === 'gl', max = Math.min(t.fuse, stick || t.kind === 'molotov' ? 5 : 4);
  for (let s = 0; s < max; s += STEP) {
    if (stick) {
      vy -= G * STEP; const sp = Math.hypot(vx, vy, vz) || 1, d = { x: vx / sp, y: vy / sp, z: vz / sp }, len = sp * STEP, h = ray({ x, y, z }, d, len + 0.1);
      if (h.t < len + 0.1) { x = h.p.x; y = h.p.y; z = h.p.z; pts.push(x, y, z); if (y > W.groundHeight(x, z) + 0.3) nrm.set(-d.x, 0, -d.z).normalize(); break; }
      x += d.x * len; y += d.y * len; z += d.z * len; if (!W.isLand(x, z) && y < W.WATER_Y) { pts.push(x, y, z); break; }
    } else {
      vy -= G * STEP; x += vx * STEP; y += vy * STEP; z += vz * STEP;
      const land = W.isLand(x, z), gy = land ? W.groundHeight(x, z) + 0.07 : W.WATER_Y - 0.15;
      if (y < gy) { y = gy; if (t.kind === 'molotov') { pts.push(x, y, z); break; } if (land) { vy *= -0.35; vx *= 0.6; vz *= 0.6; } else { vx *= 0.2; vz *= 0.2; vy = 0; } }
      const p = W.pushOutCircle(x, z, 0.15); if (p.hit) { const vn = vx * p.nx + vz * p.nz; if (vn < 0) { vx -= 1.6 * vn * p.nx; vz -= 1.6 * vn * p.nz; } x = p.x; z = p.z; }
      if (Math.hypot(vx, vz) < 0.25 && y <= gy + 0.02) { pts.push(x, y, z); break; }
    }
    pts.push(x, y, z);
  }
  // the dots: evenly spaced along the path, smaller towards the end
  let L = 0; for (let i = 3; i < pts.length; i += 3) L += Math.hypot(pts[i] - pts[i - 3], pts[i + 1] - pts[i - 2], pts[i + 2] - pts[i - 1]);
  const gap = Math.max(0.45, L / N); let n = 0, need = 0.9, run = 0;
  for (let i = 3; i < pts.length && n < N; i += 3) {
    const l = Math.hypot(pts[i] - pts[i - 3], pts[i + 1] - pts[i - 2], pts[i + 2] - pts[i - 1]);
    while (l > 0 && need <= run + l && n < N) { const k = (need - run) / l; o.position.set(pts[i - 3] + (pts[i] - pts[i - 3]) * k, pts[i - 2] + (pts[i + 1] - pts[i - 2]) * k, pts[i - 1] + (pts[i + 2] - pts[i - 1]) * k); o.rotation.set(0, 0, 0); o.scale.setScalar(0.035 + 0.0022 * Math.min(25, need)); o.updateMatrix(); dots.setMatrixAt(n++, o.matrix); need += gap; }
    run += l;
  }
  dots.count = n; dots.instanceMatrix.needsUpdate = true; dots.visible = n > 0;
  const e = pts.length - 3; ring.position.set(pts[e] + nrm.x * 0.05, pts[e + 1] + 0.05, pts[e + 2] + nrm.z * 0.05); ring.quaternion.setFromUnitVectors(up, nrm); ring.scale.setScalar(t.kind === 'molotov' ? 1.6 : 0.8); ring.visible = true;
  dot.opacity = clear ? 0.95 : 0.4;
}
