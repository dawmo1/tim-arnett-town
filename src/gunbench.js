// The gunsmith bench in your own garage (Phase 10, GUN-01): E at the bench opens the gun mod menu (main.js
// workshopMenu) and the camera swings down onto the bench, where the gun you're working on turns slowly on a mat with
// the parts you're looking at fitted (gunmods.dress). Purely local: nothing here is sent anywhere.
import * as THREE from 'three';

let ctx = null; // { scene, weapons, weaponModel(name), dress(m, model, code) }
let at = null; // { x, y, z, fx, fz }: the bench's display point and which way the room is from it
let rig = null, gun = null, gunKey = '', spin = 0, fit = { r: 0.3, cy: 0 };
const camPos = new THREE.Vector3(), look = new THREE.Vector3();

export function initGunbench(c) { ctx = c; }
export const on = () => !!at;

// spot: the property.js 'gunbench' spot ({ gx, gz, fx, fz }), y: the room's floor
export function open(spot, y) {
  if (!ctx) return;
  at = { x: spot.gx, y: y + (spot.gy ?? 0.97), z: spot.gz, fx: spot.fx, fz: spot.fz };
  if (!rig) {
    rig = new THREE.Group();
    const mat = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.012, 40), new THREE.MeshStandardMaterial({ color: 0x1d2a22, roughness: 0.95 })); // a gun mat on a turntable
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.295, 0.02, 40), new THREE.MeshStandardMaterial({ color: 0x6d6f72, roughness: 0.4, metalness: 0.8 }));
    ring.position.y = -0.007; rig.add(ring, mat);
    // (no lamp of its own: a new light in the scene would recompile every lit shader; the garage's strip lights do)
  }
  rig.position.set(at.x, at.y, at.z);
  ctx.scene.add(rig); rig.updateMatrixWorld(true);
}
export function close() {
  if (!at) return;
  at = null; gunKey = '';
  if (rig) ctx.scene.remove(rig);
}
// show gun i with fitted code c (the part being looked at in the menu)
export function preview(i, c) {
  if (!at || !ctx) return;
  const w = ctx.weapons[i]; if (!w) return;
  const key = `${w.model}`;
  if (key !== gunKey) {
    if (gun) rig.remove(gun);
    gun = ctx.weaponModel(w.model); gunKey = key;
    if (!gun) return;
    gun.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    rig.add(gun);
  }
  if (!gun) return;
  ctx.dress(gun, w.model, c | 0);
  // frame it: lie the gun flat on its side, middle over the mat, camera far enough off to fit its length
  const ry = rig.rotation.y; rig.rotation.y = 0; rig.updateMatrixWorld(true);
  gun.rotation.set(0, 0, Math.PI / 2); gun.position.set(0, 0, 0); gun.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gun), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  rig.worldToLocal(mid);
  gun.position.set(-mid.x, -mid.y + size.y / 2 + 0.03, -mid.z);
  rig.rotation.y = ry;
  fit = { r: Math.max(0.18, Math.max(size.x, size.z) / 2), cy: size.y / 2 + 0.03 };
}
// the camera while the bench is open: just over the bench's front edge, looking down onto the turning gun
export function cam(camera, dt) {
  if (!at || !rig) return false;
  spin += dt * 0.55;
  rig.rotation.y = spin; // (the turntable: the gun's offset turns with it)
  const d = 0.1 + fit.r * 2.0, rx = -at.fz, rz = at.fx, sx = d * 0.3; // (the gun sits right of the middle: the menu is on the left)
  camPos.set(at.x + at.fx * d + rx * sx, at.y + fit.cy + d * 0.42, at.z + at.fz * d + rz * sx);
  look.set(at.x + rx * sx, at.y + fit.cy, at.z + rz * sx);
  camera.position.copy(camPos); camera.lookAt(look);
  return true;
}
