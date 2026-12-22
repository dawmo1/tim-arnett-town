// The studio every weapon picture is shot in: one set of softboxes and one camera, whatever the gun, so the wheel, the
// gun store, Arnett Arms, the kill feed and the ammo counter all match. The gun's right side faces the camera, muzzle to
// the right and a touch towards you, lifted a few degrees (long thin things more, so they fill the 2:1 frame). Used in the
// game for guns with parts on (weaponthumbs.js) and by tools/weapon-pics.cjs for the factory ones (assets/pics/weapons).
import * as THREE from 'three';

// how a thing lies in the frame, degrees: roll (muzzle up), yaw (towards the camera), pitch (the camera's height)
const GUN = { roll: 7, yaw: 14, pitch: 7 };
const POSE = {
  pistol: { roll: 5, yaw: 20, pitch: 8 }, heavypistol: { roll: 5, yaw: 20, pitch: 8 }, revolver: { roll: 5, yaw: 18, pitch: 8 }, microsmg: { roll: 5, yaw: 20, pitch: 8 }, taser: { roll: 5, yaw: 20, pitch: 8 }, raygun: { roll: 6, yaw: 20, pitch: 8 }, sawnoff: { roll: 8, yaw: 16, pitch: 8 },
  sniper: { roll: 12, yaw: 14, pitch: 7 }, rpg: { roll: 11, yaw: 14, pitch: 7 }, marksman: { roll: 10, yaw: 14, pitch: 7 },
  bat: { roll: 22, yaw: 8, pitch: 4 }, crowbar: { roll: 21, yaw: 14, pitch: 4 }, machete: { roll: 20, yaw: 8, pitch: 4 }, golfclub: { roll: 23, yaw: 16, pitch: 4 }, knife: { roll: 20, yaw: 12, pitch: 6 },
  grenade: { roll: -10, yaw: 60, pitch: 12 }, molotov: { roll: -26, yaw: 20, pitch: 8 }, sticky: { roll: 0, yaw: 62, pitch: 32 }, fist: { roll: 8, yaw: 52, pitch: 16 },
};
let S = null;
function build(R) {
  // the lights are bright panels in a dark room, baked to a reflection map: a big one overhead, a strip along the front,
  // a cool one behind for the edges, a warm floor
  const room = new THREE.Scene(), panel = (w, h, k, c, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k * 0.55), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.MeshBasicMaterial({ color: 0x30343a, side: THREE.BackSide })));
  panel(9, 5, 11, 0xffffff, -2, 7, 0); // overhead
  panel(12, 1.6, 7, 0xfff1de, -8, 2.4, 2); // the strip in front (the camera is at -X)
  panel(9, 7, 1.5, 0xe8eef6, -13, -0.5, -2); // a big dim one behind the camera (flat steel shows this)
  panel(4, 5, 5, 0xffe6c8, -5, 1, 8); // from the muzzle's end
  panel(3, 5, 8, 0xbfd8ff, 3, 3, -9); // cool, behind the stock
  panel(14, 2.5, 7, 0xd6e6ff, 8, 4, 0); // behind: the top edge's rim
  panel(14, 9, 0.55, 0xffdcb4, -1, -6, 0); // the floor's bounce
  const pm = new THREE.PMREMGenerator(R), scene = new THREE.Scene();
  const env = pm.fromScene(room, 0.015); pm.dispose(); scene.environment = env.texture;
  room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  const key = new THREE.DirectionalLight(0xfff4e6, 1.2), rim = new THREE.DirectionalLight(0xcfe2ff, 0.9); key.position.set(-5, 6, 3); rim.position.set(4, 5, -3); scene.add(key, rim);
  return { scene, cam: new THREE.PerspectiveCamera(16, 2, 0.01, 60), rt: null, grp: scene.add(new THREE.Group()).children.at(-1) };
}
const V = new THREE.Vector3(), Q = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), D = Math.PI / 180;

// shoot(renderer, model object, its name, W, H, look) -> a canvas of W x H with a clear background
export function shoot(R, m, name, W = 640, H = 320) {
  S ||= build(R);
  const P = POSE[name] || GUN, { scene, cam, grp } = S, SW = W * 2, SH = H * 2; // (drawn twice as big and shrunk: smooth edges)
  if (!S.rt || S.rt.width !== SW || S.rt.height !== SH) { S.rt?.dispose(); S.rt = new THREE.WebGLRenderTarget(SW, SH, { samples: 4 }); S.rt.texture.colorSpace = THREE.SRGBColorSpace; }
  grp.rotation.set(-P.roll * D, 0, 0); grp.add(m); grp.updateMatrixWorld(true);
  // the camera looks along +X; how far round and up it stands
  const a = P.yaw * D, b = P.pitch * D; Z.set(-Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)).normalize(); X.crossVectors(Y.set(0, 1, 0), Z).normalize(); Y.crossVectors(Z, X);
  // fitted to what's really there: every few corners seen from the camera, the distance solved twice (perspective)
  const pts = [];
  m.traverse((o) => { if (!o.isMesh || !seen(o, m) || o.name === 'gm_beam') return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) pts.push(V.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).clone()); });
  if (!pts.length) { grp.remove(m); return null; }
  const t = Math.tan((cam.fov * D) / 2), C = new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3()); let d = 3;
  for (let k = 0; k < 4; k++) {
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (const p of pts) { Q.subVectors(p, C); const z = d - Q.dot(Z), x = Q.dot(X) / z / t / cam.aspect, y = Q.dot(Y) / z / t; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    C.addScaledVector(X, ((x0 + x1) / 2) * d * t * cam.aspect).addScaledVector(Y, ((y0 + y1) / 2) * d * t);
    d *= Math.max(x1 - x0, y1 - y0) / 2 / 0.955;
  }
  cam.position.copy(C).addScaledVector(Z, d); cam.up.set(0, 1, 0); cam.lookAt(C); cam.updateMatrixWorld();
  const was = [R.getRenderTarget(), R.getClearColor(new THREE.Color()), R.getClearAlpha(), R.toneMapping, R.toneMappingExposure, R.shadowMap.autoUpdate, R.info.autoReset];
  R.shadowMap.autoUpdate = false;
  R.setRenderTarget(S.rt); R.setClearColor(0x000000, 0); R.clear(); R.render(scene, cam);
  const px = new Uint8Array(SW * SH * 4); R.readRenderTargetPixels(S.rt, 0, 0, SW, SH, px);
  R.setRenderTarget(was[0]); R.setClearColor(was[1], was[2]); R.shadowMap.autoUpdate = was[5];
  grp.remove(m);
  // to a canvas: the picture is upside down and its colours carry the coverage already; a gentle film curve on the way
  const big = document.createElement('canvas'); big.width = SW; big.height = SH;
  const g = big.getContext('2d'), img = g.createImageData(SW, SH), o = img.data;
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) { const i = ((SH - 1 - y) * SW + x) * 4, j = (y * SW + x) * 4, al = px[i + 3]; if (!al) continue; const k = 255 / al; o[j] = LUT[Math.min(255, px[i] * k) | 0]; o[j + 1] = LUT[Math.min(255, px[i + 1] * k) | 0]; o[j + 2] = LUT[Math.min(255, px[i + 2] * k) | 0]; o[j + 3] = al; }
  g.putImageData(img, 0, 0);
  const out = document.createElement('canvas'); out.width = W; out.height = H; const c = out.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(big, 0, 0, W, H);
  return out;
}
const seen = (o, top) => { for (let q = o; q && q !== top.parent; q = q.parent) if (!q.visible) return false; return true; };
// lit a stop under and brought back up here, so a white or chrome gun rolls off instead of burning out; blacks lifted a little
const LUT = Uint8Array.from({ length: 256 }, (_, i) => { const v = (i / 255) ** 0.94 / 0.76, l = v < 0.62 ? v : 0.62 + 0.38 * Math.tanh((v - 0.62) / 0.46); return Math.round(255 * Math.min(1, l - 0.03 * Math.sin(Math.PI * 2 * Math.min(1, l)))); });
