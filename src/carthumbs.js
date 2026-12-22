// Pictures of vehicles for the dealership and garage websites: the game's own model in the chosen colour, rendered
// once off screen (a three-quarter studio shot on a transparent background) and kept as an image URL.
// One render per animation frame, so opening a page full of cars never stalls the game. Without a renderer or the
// car models (the menu, a failed load) a drawn side view stands in.
import * as THREE from 'three';
import { TYPES, makeVehicleMesh } from './vehicles.js';
import { freeCarMesh, typeIn, needType } from './carmodel.js';
import { gltf } from './assets.js';

let R = null, world = null;
export function initThumbs(renderer, scene) { R = renderer; world = scene; }
const W = 480, H = 270, SS = 2; // drawn at twice the size, scaled down (smooth edges without MSAA)
const cache = new Map(), waiting = new Map(), queue = [];
let rt = null, cam = null, stage = null, px = null, cv = null, cv2 = null, busy = false;

// thumb(ti, color, cb): the URL now if it's ready (cb isn't called then), else null and cb(url) once it is
export function thumb(ti, color, cb) {
  const k = ti + ':' + color;
  if (cache.has(k)) return cache.get(k);
  if (!waiting.has(k)) { waiting.set(k, []); queue.push([ti, color, k]); }
  if (cb) waiting.get(k).push(cb);
  if (!busy) { busy = true; requestAnimationFrame(pump); }
  return null;
}
function pump() {
  const job = queue.shift();
  if (!job) { busy = false; return; }
  const [ti, color, k, tried] = job;
  if (R && gltf('cars') && !tried && !typeIn(ti)) { // (its model isn't here yet: the picture follows)
    needType(ti).then(() => { queue.push([ti, color, k, true]); if (!busy) { busy = true; requestAnimationFrame(pump); } });
    requestAnimationFrame(pump); return;
  }
  let url = null;
  try { url = R && gltf('cars') ? shoot(ti, color) : null; } catch (e) { console.warn('thumb', e); }
  if (!url) url = drawn(ti, color);
  cache.set(k, url);
  for (const cb of waiting.get(k) || []) cb(url);
  waiting.delete(k);
  requestAnimationFrame(pump);
}
function shoot(ti, color) {
  const T = TYPES[ti];
  if (!rt) {
    rt = new THREE.WebGLRenderTarget(W * SS, H * SS); rt.texture.colorSpace = THREE.SRGBColorSpace;
    cam = new THREE.PerspectiveCamera(28, W / H, 0.1, 400);
    stage = new THREE.Scene();
    stage.add(new THREE.HemisphereLight(0xeef4ff, 0x4a4036, 2.2));
    const key = new THREE.DirectionalLight(0xfff4e0, 3.2); key.position.set(6, 10, 8); stage.add(key);
    const rim = new THREE.DirectionalLight(0xbcd4ff, 1.6); rim.position.set(-8, 4, -6); stage.add(rim);
    px = new Uint8Array(W * SS * H * SS * 4);
    cv = document.createElement('canvas'); cv.width = W * SS; cv.height = H * SS;
    cv2 = document.createElement('canvas'); cv2.width = W; cv2.height = H;
  }
  stage.environment = world?.environment || null;
  const mesh = makeVehicleMesh(T, color, 0, ti);
  if (mesh.userData.driverHead) mesh.userData.driverHead.visible = false;
  stage.add(mesh);
  mesh.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(mesh), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  // front three-quarter view (cars face +z), framed on the whole body
  const dir = new THREE.Vector3(T.plane ? 1.3 : 1.05, T.heli || T.plane ? 0.55 : 0.42, 1.25).normalize();
  const r = size.length() / 2, d = r / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2)) * (T.plane ? 0.62 : 0.72);
  cam.position.copy(c).addScaledVector(dir, d); cam.lookAt(c.x, c.y - size.y * 0.05, c.z); cam.updateMatrixWorld();
  const prevT = R.getRenderTarget(), prevC = R.getClearColor(new THREE.Color()), prevA = R.getClearAlpha(), prevTM = R.toneMapping;
  R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear();
  R.render(stage, cam);
  R.readRenderTargetPixels(rt, 0, 0, W * SS, H * SS, px);
  R.setRenderTarget(prevT); R.setClearColor(prevC, prevA); R.toneMapping = prevTM;
  stage.remove(mesh); freeCarMesh(mesh);
  // rows come bottom-up: flip while copying into the canvas
  const g = cv.getContext('2d'), img = g.createImageData(W * SS, H * SS), row = W * SS * 4;
  for (let y = 0; y < H * SS; y++) img.data.set(px.subarray((H * SS - 1 - y) * row, (H * SS - y) * row), y * row);
  g.putImageData(img, 0, 0);
  const g2 = cv2.getContext('2d'); g2.clearRect(0, 0, W, H); g2.imageSmoothingQuality = 'high'; g2.drawImage(cv, 0, 0, W, H);
  return cv2.toDataURL('image/png');
}
// fallback: a simple side view in the car's colour (bikes, boats and aircraft get their own outline)
function drawn(ti, color) {
  const T = TYPES[ti] || TYPES[0], c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), hex = '#' + (color >>> 0).toString(16).padStart(6, '0').slice(-6);
  g.translate(W / 2, H * 0.66);
  const s = Math.min(380 / Math.max(T.len, 2), 120), L = T.len * s / 2, Hh = Math.min(T.hgt, 3.5) * s;
  g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, 6, L * 1.05, 10, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = hex; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 3;
  const wheel = (x, r) => { g.fillStyle = '#151515'; g.beginPath(); g.arc(x, -r, r, 0, Math.PI * 2); g.fill(); g.fillStyle = '#9aa0a6'; g.beginPath(); g.arc(x, -r, r * 0.5, 0, Math.PI * 2); g.fill(); };
  g.beginPath();
  if (T.boat) { g.moveTo(-L, -Hh * 0.7); g.lineTo(L, -Hh * 0.7); g.lineTo(L * 0.7, 0); g.lineTo(-L, 0); }
  else if (T.plane || T.heli) { g.ellipse(0, -Hh * 0.5, L, Hh * 0.3, 0, 0, Math.PI * 2); }
  else if (T.bike) { g.moveTo(-L * 0.6, -Hh * 0.6); g.lineTo(L * 0.5, -Hh * 0.75); g.lineTo(L * 0.3, -Hh * 0.4); g.lineTo(-L * 0.5, -Hh * 0.35); }
  else { g.moveTo(-L, -Hh * 0.25); g.lineTo(-L, -Hh * 0.55); g.lineTo(-L * 0.45, -Hh * 0.6); g.lineTo(-L * 0.25, -Hh); g.lineTo(L * 0.3, -Hh); g.lineTo(L * 0.55, -Hh * 0.6); g.lineTo(L, -Hh * 0.5); g.lineTo(L, -Hh * 0.25); }
  g.closePath(); g.fill(); g.stroke();
  if (!T.boat && !T.plane && !T.heli) { const r = Math.min(0.36 * s, Hh * 0.3); wheel(-L * 0.65, r); wheel(L * 0.65, r); }
  return c.toDataURL('image/png');
}
