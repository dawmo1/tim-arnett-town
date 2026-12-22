// Product pictures for the furniture shops (the Smashley HomeStore website): your own room, built off screen with the
// option in it, photographed at the piece (the sofa, the bed, the kitchen run...) or, for walls, floors and lighting,
// across the room from a corner. One picture per animation frame, kept per place and look, so a page full of options
// never stalls the game. Without a renderer the page keeps its colour chips.
import * as THREE from 'three';
import * as P from './property.js';
import * as F from './furniture.js';
import { roomEnv } from './daynight.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

let R = null, world = null;
export function initFurnThumbs(renderer, scene) { R = renderer; world = scene; }
const W = 320, H = 200;
const cache = new Map(), waiting = new Map(), queue = [];
let rt = null, out = null, quad = null, cam = null, stage = null, hemi = null, lamp = null, px = null, cv = null, busy = false;

// thumb(p, part, ci, oi, cb): the URL now if ready (cb not called), else null and cb(url) once it is (url null: no picture)
export function thumb(p, part, ci, oi, cb) {
  if (!R) return null;
  const k = `${p.id}:${part}:${ci}:${oi}:${F.choicesKey(p.id)}`;
  if (cache.has(k)) return cache.get(k);
  if (!waiting.has(k)) { waiting.set(k, []); queue.push([p, part, ci, oi, k]); }
  if (cb) waiting.get(k).push(cb);
  if (!busy) { busy = true; requestAnimationFrame(pump); }
  return null;
}
// A look round a whole place for a listing (Dynasty Ate): the home, garage or hangar from corner `v` (0 the door's side, 1 the far one)
export function roomShot(p, part, v, cb) { return thumb(p, part, -1, v, cb); }
// pictures nobody is waiting for any more (the page moved on) are skipped
export function cancel() { queue.length = 0; waiting.clear(); }
function pump() {
  const job = queue.shift();
  if (!job) { busy = false; return; }
  const [p, part, ci, oi, k] = job;
  let url = null;
  try { url = shoot(p, part, ci, oi); } catch (e) { console.warn('furniture picture', e); }
  if (cache.size > 300) cache.delete(cache.keys().next().value);
  cache.set(k, url);
  for (const cb of waiting.get(k) || []) cb(url);
  waiting.delete(k);
  requestAnimationFrame(pump);
}
const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
function shoot(p, part, ci, oi) {
  if (!rt) {
    // (drawn like the game: into a half-float picture, then its film curve, so white walls and lamps don't burn out)
    rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType }); out = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });
    quad = new FullScreenQuad(new THREE.RawShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: rt.texture }, toneMappingExposure: { value: R.toneMappingExposure } },
      vertexShader: 'precision highp float; attribute vec3 position; attribute vec2 uv; varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'precision highp float;\n#include <tonemapping_pars_fragment>\nuniform sampler2D t; varying vec2 v; void main() { vec3 c = ACESFilmicToneMapping(texture2D(t, v).rgb); gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(0.41666)) - 0.055, step(0.0031308, c)), 1.0); }' }));
    cam = new THREE.PerspectiveCamera(58, W / H, 0.05, 80);
    stage = new THREE.Scene();
    hemi = new THREE.HemisphereLight(0xffffff, 0x5a5046, 1.6); stage.add(hemi);
    lamp = new THREE.PointLight(0xffffff, 30, 30, 1.6); stage.add(lamp);
    px = new Uint8Array(W * H * 4);
    cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  }
  const room = ci < 0 ? P.photoRoom(p, part) : P.photoRoom(p, part, ci, oi);
  stage.add(room.group);
  stage.environment = roomEnv(R) || world?.environment || null;
  // the room's own light, a touch brighter than in game (a shop photo)
  const [lc, li] = room.light || [0xffffff, 1];
  hemi.color.set(0xfff2e0); hemi.intensity = 0.95;
  lamp.color.set(lc); lamp.position.set(room.lx ?? 0, (room.ly ?? 3) - 0.3, room.lz ?? 0); lamp.intensity = Math.min(70, 1.1 * (li || 12));
  room.group.updateMatrixWorld(true);
  if (ci < 0) across(room, oi); else aim(room, F.CATS[ci].k, part);
  const prevT = R.getRenderTarget(), prevC = R.getClearColor(new THREE.Color()), prevA = R.getClearAlpha();
  R.setRenderTarget(rt); R.setClearColor(0x15171a, 1); R.clear();
  R.render(stage, cam);
  R.setRenderTarget(out); quad.render(R); R.readRenderTargetPixels(out, 0, 0, W, H, px);
  R.setRenderTarget(prevT); R.setClearColor(prevC, prevA);
  stage.remove(room.group); P.freePhoto(room);
  const g = cv.getContext('2d'), img = g.createImageData(W, H), row = W * 4;
  for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * row, (H - y) * row), y * row); // (rows come bottom-up)
  g.putImageData(img, 0, 0);
  return cv.toDataURL('image/jpeg', 0.85);
}
// a whole room from one corner, high up, looking across it
function across(room, v) {
  const [hx, hz] = room.half || [4, 4], c = room.ceil || 3, s = v ? 1 : -1, zc = room.z || 0; // (built at the origin: z is how far a garage's middle sits from it)
  cam.fov = 72; cam.updateProjectionMatrix(); cam.position.set(s * (hx - 0.6), Math.min(c - 0.4, 1.95 + hx * 0.05), zc + s * (hz - 0.6)); cam.lookAt(-s * hx * 0.35, Math.min(1.1, c * 0.35), zc - s * hz * 0.35); cam.updateMatrixWorld();
}
// where to stand: at the piece, from the middle of the room; walls, floors, lighting (and anything without a spot) from
// the door's corner, high, across the room
const NEAR = { art: [2.4, 0.1], rug: [2.6, 1.9], bed: [3.3, 1.5], sofa: [3.0, 0.9], kitchen: [3.2, 0.3], neon: [2.6, 0.2], gsign: [3.2, 0.2], plants: [2.4, 0.9], lift: [4.2, 1.6], lounge: [3.6, 1.2], tools: [3.2, 0.4], bench: [2.6, 0.7] };
function aim(room, k, part) {
  cam.fov = 58; cam.updateProjectionMatrix(); const [hx, hz] = room.half || [4, 4], ceil = room.ceil || 3, f = room.focus?.[k], zc = room.z || 0;
  const inside = (v) => { v.x = Math.max(-hx + 0.35, Math.min(hx - 0.35, v.x)); v.z = Math.max(zc - hz + 0.35, Math.min(zc + hz - 0.35, v.z)); v.y = Math.max(0.6, Math.min(ceil - 0.2, v.y)); return v; };
  if (f) {
    const t = V3(f), [d, up] = NEAR[k] || [2.6, 0.8];
    let dir = new THREE.Vector3(-t.x, 0, -t.z); if (dir.lengthSq() < 0.01) dir.set(0, 0, -1); dir.normalize(); // (towards the middle of the room)
    const at = inside(t.clone().addScaledVector(dir, d).add(new THREE.Vector3(0, up + 0.4, 0)));
    cam.position.copy(at); cam.lookAt(t); cam.updateMatrixWorld();
    return;
  }
  const ex = room.exit || { x: 0, z: -hz };
  let sx = ex.x < 0 ? -1 : 1; const sz = ex.z < 0 ? -1 : 1;
  if (part === 'garage') sx = -sx;
  const low = k === 'floor' || k === 'gfloor';
  cam.position.set(sx * (hx - 0.5), Math.min(ceil - 0.25, low ? 2.4 : 2.0), zc + sz * (hz - 0.5));
  cam.lookAt(-sx * hx * 0.3, low ? 0 : 0.9, zc - sz * hz * 0.3);
  cam.updateMatrixWorld();
}
