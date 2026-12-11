// Pictures of the guns for Arnett Arms (the store counter's preview panel and the website's cards): the game's own model
// from weapons.glb, a side-on studio shot on a transparent background, rendered once and kept as an image URL. One per
// animation frame. Without a renderer or the models (still loading) there's no picture and the page carries on.
import * as THREE from 'three';
import { weaponModel } from './character.js';

let R = null, world = null;
export function initWeaponThumbs(renderer, scene) { R = renderer; world = scene; }
const W = 360, H = 180;
const cache = new Map(), waiting = new Map(), queue = [];
let rt = null, cam = null, stage = null, px = null, cv = null, busy = false;

// thumb(model, cb): the URL now if it's ready (cb isn't called then), else null and cb(url) once it is (url null: none)
export function weaponThumb(model, cb) {
  if (!model || !R) return null;
  if (cache.has(model)) return cache.get(model);
  if (!waiting.has(model)) { waiting.set(model, []); queue.push(model); }
  if (cb) waiting.get(model).push(cb);
  if (!busy) { busy = true; requestAnimationFrame(pump); }
  return null;
}
function pump() {
  const k = queue.shift();
  if (!k) { busy = false; return; }
  let url = null;
  try { url = shoot(k); } catch (e) { console.warn('weapon picture', e); }
  if (url) cache.set(k, url); // (no model yet: asked again next time)
  for (const cb of waiting.get(k) || []) cb(url);
  waiting.delete(k);
  requestAnimationFrame(pump);
}
function shoot(name) {
  const m = weaponModel(name); if (!m) return null;
  if (!rt) {
    rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
    cam = new THREE.PerspectiveCamera(22, W / H, 0.01, 50);
    stage = new THREE.Scene();
    stage.add(new THREE.HemisphereLight(0xf2f6ff, 0x3a332c, 2.4));
    const key = new THREE.DirectionalLight(0xfff2e0, 3.4); key.position.set(3, 5, 4); stage.add(key);
    const rim = new THREE.DirectionalLight(0xc8dcff, 2.0); rim.position.set(-4, 2, -3); stage.add(rim);
    px = new Uint8Array(W * H * 4);
    cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  }
  stage.environment = world?.environment || null;
  stage.add(m); m.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  // side-on, the barrel pointing right, a touch from above: the gun's long axis fills the frame
  const long = Math.max(size.x, size.y, size.z), along = size.z >= size.x ? 'z' : 'x';
  const side = along === 'z' ? new THREE.Vector3(1, 0.22, 0.12) : new THREE.Vector3(-0.12, 0.22, 1);
  const fitW = long / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / cam.aspect, fitH = Math.max(size.y, 0.05) / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  cam.position.copy(c).addScaledVector(side.normalize(), Math.max(fitW, fitH) * 1.18);
  cam.up.set(0, 1, 0); cam.lookAt(c); cam.updateMatrixWorld();
  const prevT = R.getRenderTarget(), prevC = R.getClearColor(new THREE.Color()), prevA = R.getClearAlpha();
  R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear();
  R.render(stage, cam);
  R.readRenderTargetPixels(rt, 0, 0, W, H, px);
  R.setRenderTarget(prevT); R.setClearColor(prevC, prevA);
  stage.remove(m);
  const g = cv.getContext('2d'), img = g.createImageData(W, H), row = W * 4;
  for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * row, (H - y) * row), y * row);
  g.putImageData(img, 0, 0);
  return cv.toDataURL('image/png');
}
