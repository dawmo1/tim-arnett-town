// A mall cop's Segway (story mode, Mission 1): two wheels either side of the rider's feet, a thin deck, the steering
// column up to waist height with a T bar. Hung on a scripted walker's character group, so it moves with them; the rider
// stands still on it (index / m1.js glide them with the legs still).
import * as THREE from 'three';

let parts = null;
function make() {
  const m = (c, r = 0.6, mt = 0.1) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: mt });
  parts = {
    tyre: new THREE.CylinderGeometry(0.24, 0.24, 0.1, 18).rotateZ(Math.PI / 2), hub: new THREE.CylinderGeometry(0.13, 0.13, 0.11, 12).rotateZ(Math.PI / 2),
    deck: new THREE.BoxGeometry(0.5, 0.06, 0.32), col: new THREE.CylinderGeometry(0.025, 0.03, 0.92, 8), bar: new THREE.CylinderGeometry(0.02, 0.02, 0.5, 8).rotateZ(Math.PI / 2),
    grip: new THREE.CylinderGeometry(0.028, 0.028, 0.1, 8).rotateZ(Math.PI / 2), lamp: new THREE.BoxGeometry(0.12, 0.05, 0.03),
    black: m(0x161616, 0.85), grey: m(0x9aa1a8, 0.35, 0.7), white: m(0xe8e8e8, 0.4), lampM: new THREE.MeshBasicMaterial({ color: 0xfff6d8 }),
  };
}
export function makeSegway() {
  if (!parts) make();
  const g = new THREE.Group(), add = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  for (const s of [-1, 1]) { add(parts.tyre, parts.black, s * 0.3, 0.24, 0.02); add(parts.hub, parts.grey, s * 0.3, 0.24, 0.02); }
  add(parts.deck, parts.white, 0, 0.05, 0.02);
  const c = add(parts.col, parts.grey, 0, 0.5, 0.2); c.rotation.x = -0.18; // leaning back toward the rider
  add(parts.bar, parts.black, 0, 0.95, 0.12); for (const s of [-1, 1]) add(parts.grip, parts.black, s * 0.22, 0.95, 0.12);
  add(parts.lamp, parts.lampM, 0, 0.3, 0.23);
  g.userData.segway = true;
  return g;
}
// ride: put it under walker w (feet on the deck: the rider stands a little higher)
export function mount(w) { const s = makeSegway(); w.ch.g.add(s); w.segway = s; return s; }
export function dismount(w) { if (w.segway) { w.segway.removeFromParent(); w.segway = null; } }
