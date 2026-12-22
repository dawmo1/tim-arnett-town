// The gunsmith bench in your own garage (Phase 10, GUN-01): E at the bench opens the gun mod menu (main.js
// workshopMenu) and the camera swings down onto the bench, where the gun you're working on turns slowly on a mat with
// the parts you're looking at fitted (gunmods.dress). Purely local: nothing here is sent anywhere.
import * as THREE from 'three';
import { fullGuns, gunFull } from './character.js';

let ctx = null; // { scene, weapons, weaponModel(name), dress(m, model, code) }
let at = null; // { x, y, z, fx, fz }: the bench's display point and which way the room is from it
let rig = null, gun = null, gunKey = '', spin = 0, fit = { r: 0.3, cy: 0 };
const LIFT = 0.06, posts = [], ray = new THREE.Raycaster(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3();
const camPos = new THREE.Vector3(), look = new THREE.Vector3();

export function initGunbench(c) { ctx = c; }
export const on = () => !!at;

// spot: the property.js 'gunbench' spot ({ gx, gz, fx, fz }), y: the room's floor
export function open(spot, y) {
  if (!ctx) return;
  at = { x: spot.gx, y: y + (spot.gy ?? 0.97), z: spot.gz, fx: spot.fx, fz: spot.fz };
  if (!rig) {
    rig = new THREE.Group();
    // a rubber mat with a bright edge ring and inch marks on a steel turntable, and two posts for the gun to stand on
    const std = (color, roughness, metalness) => new THREE.MeshStandardMaterial({ color, roughness, metalness }), steel = std(0x9a9da1, 0.3, 0.95), post = std(0x24272b, 0.4, 0.6);
    const mat = new THREE.Mesh(new THREE.CylinderGeometry(0.352, 0.352, 0.012, 64), std(0x15181a, 0.92, 0));
    const ring = new THREE.Mesh(new THREE.LatheGeometry([[0.381, -0.02], [0.381, 0.002], [0.374, 0.009], [0.356, 0.009], [0.351, 0.004]].map((q) => new THREE.Vector2(...q)), 64), steel);
    const marks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0014, 0.0012, 0.012), std(0xd8a83a, 0.5, 0.4), 72), q = new THREE.Object3D();
    for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2, long = i % 6 ? 1 : 2; q.rotation.y = a; q.position.set(Math.sin(a) * (0.34 - long * 0.006), 0.0066, Math.cos(a) * (0.34 - long * 0.006)); q.scale.z = long; q.updateMatrix(); marks.setMatrixAt(i, q.matrix); }
    for (const o of [ring, mat, marks]) o.scale.set(0.77, 1, 0.77); rig.add(ring, mat, marks); // (it has to fit on the bench)
    for (let k = 0; k < 2; k++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.006, 1, 12).translate(0, 0.5, 0), post); p.position.y = 0.006; posts.push(p); rig.add(p); }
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
    gun = ctx.weaponModel(w.model); gunKey = key; if (gun) { const G = gun; gunFull(G); fullGuns().then(() => gunFull(G)); }
    if (!gun) return;
    gun.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    rig.add(gun);
  }
  if (!gun) return;
  ctx.dress(gun, w.model, c | 0);
  gun.traverse((o) => { if (o.name === 'gm_beam') o.visible = false; }); // (the lamp is off on the bench)
  // stood upright on two posts over the mat, side on as it turns; the posts reach up to whatever is above them
  const ry = rig.rotation.y; rig.rotation.y = 0; rig.updateMatrixWorld(true);
  gun.rotation.set(0, 0, 0); gun.position.set(0, 0, 0); gun.updateMatrixWorld(true);
  const box = new THREE.Box3(), one = new THREE.Box3(), M = [];
  // (each mesh's own box: expandByObject takes its children too, and a flashlight's beam is 7 m long)
  gun.traverseVisible((o) => { if (!o.isMesh || o.name === 'gm_beam') return; M.push(o); if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.union(one.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); });
  const mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  rig.worldToLocal(mid);
  gun.position.set(-mid.x, -mid.y + size.y / 2 + LIFT, -mid.z); gun.updateMatrixWorld(true);
  posts.forEach((p, k) => {
    let y = 0;
    for (const f of [0.26, 0.32, 0.2, 0.38, 0.14, 0.06]) { ray.set(V.set(0, 0.012, (k ? 1 : -1) * f * size.z).applyMatrix4(rig.matrixWorld), UP); const hit = ray.intersectObjects(M, false)[0]; if (hit && hit.distance > 0.03) { y = hit.distance; p.position.z = (k ? 1 : -1) * f * size.z; break; } }
    p.visible = y > 0; p.scale.y = Math.max(0.01, y + 0.004);
  });
  rig.rotation.y = ry;
  fit = { r: Math.max(0.18, Math.max(size.x, size.z) / 2), cy: size.y / 2 + LIFT };
}
// the camera while the bench is open: just over the bench's front edge, looking down onto the turning gun
export function cam(camera, dt) {
  if (!at || !rig) return false;
  spin += dt * 0.55;
  rig.rotation.y = spin; // (the turntable: the gun's offset turns with it)
  const d = 0.1 + fit.r * 2.0, rx = -at.fz, rz = at.fx, sx = d * 0.3; // (the gun sits right of the middle: the menu is on the left)
  camPos.set(at.x + at.fx * d + rx * sx, at.y + fit.cy + d * 0.3, at.z + at.fz * d + rz * sx);
  look.set(at.x + rx * sx, at.y + fit.cy, at.z + rz * sx);
  camera.position.copy(camPos); camera.lookAt(look);
  return true;
}
