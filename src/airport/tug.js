// The baggage tug: the ones working the stands (service.js) and the one you drive (vehicles.js BAGTUG). Nose +z.
import * as THREE from 'three';
import { Batch, surfAll } from '../matlib.js';
export const wheels = (b, xs, zs, r, w = 0.24) => { for (const x of xs) for (const z of zs) { b.cyl(x, r, z, r, w, 'rubber', 0x1a1a1b, { rz: Math.PI / 2, seg: 14 }); b.cyl(x + Math.sign(x) * (w / 2 + 0.005), r, z, r * 0.5, 0.02, 'steel', 0xb9bdc0, { rz: Math.PI / 2, seg: 10 }); } };
export const tugParts = () => { const b = new Batch(); b.box(0, 0.62, 0.1, 1.36, 0.5, 2.7, 'powder', 0xf0f1ee, { bevel: 0.05 }); b.box(0, 0.98, 0.85, 1.3, 0.3, 1.1, 'powder', 0xf0f1ee, { bevel: 0.06 }); b.box(0, 0.9, -0.95, 1.3, 0.1, 0.75, 'rubber', 0x2a2b2d); for (const x of [-0.3, 0.3]) { b.box(x, 1.05, -0.35, 0.48, 0.12, 0.5, 'rubber', 0x1b1b1d, { bevel: 0.03 }); b.box(x, 1.32, -0.6, 0.48, 0.5, 0.1, 'rubber', 0x1b1b1d, { bevel: 0.03 }); } for (const x of [-0.62, 0.62]) for (const z of [0.35, -1.2]) b.box(x, 1.55, z, 0.06, 1.2, 0.06, 'steel', 0x3a3c3f); b.box(0, 2.16, -0.42, 1.36, 0.06, 1.75, 'powder', 0xf0f1ee); b.cyl(0, 1.32, 0.12, 0.17, 0.03, 'rubber', 0x111112, { rx: 1.0, seg: 14 }); b.box(0, 0.5, 1.5, 1.4, 0.22, 0.14, 'rubber', 0x1a1a1b); for (const x of [-0.45, 0.45]) b.box(x, 0.86, 1.42, 0.2, 0.13, 0.04, 'powder', 0xfff4d0); b.box(0, 2.24, -0.4, 0.18, 0.12, 0.18, 'powder', 0xff9a1a); b.box(0, 0.62, 0.1, 1.38, 0.09, 2.72, 'powder', 0xf2a21a, { bevel: 0 }); wheels(b, [-0.6, 0.6], [-0.85, 0.95], 0.34); return b; };
// the one you drive (vehicles.js): the same tug, on its own
let tugG = null;
export function tugMesh() {
  tugG ||= tugParts().mesh({ object: true }).geometry; const g = new THREE.Group(), body = new THREE.Group(), m = new THREE.Mesh(tugG, surfAll(true)), head = new THREE.Object3D(); m.castShadow = m.receiveShadow = true; m.userData.keep = true; body.add(m); g.add(body); head.visible = false; body.add(head);
  g.userData = { body, driverHead: head, parts: { wheels: [], glassMat: m.material, segL: 1, seats: { D: new THREE.Vector3(0.3, 1.32, -0.32), P: new THREE.Vector3(-0.3, 1.32, -0.32) } } }; return g;
}
