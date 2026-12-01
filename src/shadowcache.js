// Cached sun shadows. The city (tiles, instanced trees and props, the river) is drawn into its own shadow depth map
// only when something about it changes: the shadow box moves on (it steps in 8 m snaps behind the player), the sun
// turns by a quarter of a degree, a tile or the props are rebuilt, or shadows switch on or off. Every frame that map is
// copied into the real one and only what moves is drawn on top (cars, people, landmarks, debris), then three.js's VSM
// blur runs as usual. Nothing that moves lags (the player's own shadow included), but most of the static shadow draws
// a frame go away.
// Objects say which group they are in with layers: STATIC_LAYER = the cached city, SHADOW_ONLY_LAYER = drawn into the
// shadow map only (a car's one-mesh shadow stand-in, carmodel.js); everything else (layer 0) is redrawn every frame.
// It works by wrapping renderer.shadowMap.render (three.js calls it at the start of every scene render), so the two
// passes run with three's own depth materials, sides, receivers and per-object hooks. Never castShadow toggles here
// (CLAUDE.md: that recompiles every material). ?noshadowcache in the URL turns it off.
import * as THREE from 'three';

export const STATIC_LAYER = 2;
export const SHADOW_ONLY_LAYER = 3;
const SNAP = 8; // m: the shadow box (±70 m) moves in steps this big, so the static map is redrawn about once per 8 m
const TURN = 0.004; // rad: the sun's shadow direction follows the clock in steps this big
const MAX_AGE = 5000; // ms: redraw the static map at least this often anyway

let R = null, sun = null, scene = null, on = false;
let version = 0; // bumped by stream.js whenever the static city changes
export function staticChanged() { version++; }
const stat = { shadow: null, ver: -1, at: 0, far: 0, size: 0, pos: new THREE.Vector3(), dirty: true };
export function markShadowDirty() { stat.dirty = true; } // redraw the cached city shadows on the next frame
const dirUsed = new THREE.Vector3(0, 1, 0);
let blit = null;
export const stats = { staticDraws: 0 };

export function initShadowCache(renderer, sc, camera, light) {
  R = renderer; scene = sc; sun = light;
  on = !/[?&]noshadowcache\b/.test(location.search);
  camera.layers.enable(STATIC_LAYER);
  if (!on) { camera.layers.enable(SHADOW_ONLY_LAYER); return; } // plain three.js shadows: proxies draw (invisibly) in the main pass too
  stat.shadow = new THREE.DirectionalLight().shadow; // its own camera and maps (DirectionalLightShadow itself is not exported)
  // The copy: a full-screen triangle drawn first in the moving-things pass (its customDepthMaterial is what the shadow
  // pass uses). It writes the cached depth (packed in RGBA, as three's VSM depth pass writes it) back as colour and depth.
  const mat = new THREE.ShaderMaterial({
    uniforms: { tMap: { value: null }, res: { value: new THREE.Vector2() } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: '#include <packing>\nuniform sampler2D tMap; uniform vec2 res;\nvoid main() { vec4 c = texture2D(tMap, gl_FragCoord.xy / res); gl_FragColor = c; gl_FragDepthEXT = unpackRGBAToDepth(c); }',
    depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth, blending: THREE.NoBlending,
  });
  mat.extensions.fragDepth = true;
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  blit = new THREE.Mesh(tri, new THREE.MeshBasicMaterial()); blit.customDepthMaterial = mat;
  blit.frustumCulled = false; blit.castShadow = true; blit.matrixAutoUpdate = false; blit.layers.set(SHADOW_ONLY_LAYER); blit.visible = false;
  blit.name = 'shadowcache-copy';
  scene.add(blit); scene.children.unshift(scene.children.pop()); // first child: the shadow pass draws it before anything else
  const sm = R.shadowMap, orig = sm.render;
  sm.render = function (lights, sc2, cam) {
    if (sc2 !== scene || lights.length !== 1 || lights[0] !== sun || !this.enabled || (!this.autoUpdate && !this.needsUpdate)) return orig.call(this, lights, sc2, cam);
    shadowFrame(orig.bind(this), lights, cam);
  };
}
export const cacheOn = () => on;

// Where the sun light sits for a shadow box around (x, y, z): snapped, with a direction that only moves in small steps
// (the light's direction also lights everything, but a quarter of a degree now and then can't be seen).
export function placeSun(x, y, z, dir, dist) {
  if (dirUsed.dot(dir) < Math.cos(TURN)) dirUsed.copy(dir);
  if (on) { x = Math.round(x / SNAP) * SNAP; y = Math.round(y / SNAP) * SNAP; z = Math.round(z / SNAP) * SNAP; }
  sun.position.set(x + dirUsed.x * dist, y + dirUsed.y * dist, z + dirUsed.z * dist);
  sun.target.position.set(x, y, z);
}

function shadowFrame(render, lights, cam) {
  const real = sun.shadow, mask = cam.layers.mask;
  if (!real.map || real.map.width !== real.mapSize.x || real.map.height !== real.mapSize.y) {
    // first frame, or a new map size (quality): a plain full pass makes the maps
    cam.layers.enable(SHADOW_ONLY_LAYER);
    try { render(lights, scene, cam); } finally { cam.layers.mask = mask; }
    stat.dirty = true;
    return;
  }
  sun.target.updateMatrixWorld();
  const now = performance.now();
  if (stat.dirty || stat.ver !== version || now - stat.at > MAX_AGE || stat.far !== real.camera.far || stat.size !== real.mapSize.x || !stat.pos.equals(sun.position)) {
    renderStatic(render, lights, cam);
    stat.dirty = false; stat.ver = version; stat.at = now; stat.far = real.camera.far; stat.size = real.mapSize.x; stat.pos.copy(sun.position);
  }
  // moving things on top of a copy of the static depth (no clear: the copy covers every texel), then the blur as usual
  blit.customDepthMaterial.uniforms.tMap.value = stat.shadow.map.texture;
  blit.customDepthMaterial.uniforms.res.value.set(real.map.width, real.map.height);
  blit.visible = true;
  cam.layers.set(0); cam.layers.enable(SHADOW_ONLY_LAYER);
  const clear = R.clear; let n = 0;
  R.clear = function (...a) { if (n++ === 0) return; return clear.apply(this, a); };
  try { render(lights, scene, cam); } finally { R.clear = clear; cam.layers.mask = mask; blit.visible = false; }
}

// The static map: three's shadow pass with the camera's layer mask narrowed to the city, into a second shadow object,
// minus the VSM blur (it has to stay raw depth so moving things can be drawn into a copy of it).
function renderStatic(render, lights, cam) {
  const real = sun.shadow, S = stat.shadow, sc = S.camera, rc = real.camera, mask = cam.layers.mask, rbd = R.renderBufferDirect, clear = R.clear;
  sc.left = rc.left; sc.right = rc.right; sc.top = rc.top; sc.bottom = rc.bottom; sc.near = rc.near; sc.far = rc.far; sc.updateProjectionMatrix();
  S.bias = real.bias; S.radius = real.radius; S.blurSamples = real.blurSamples;
  if (!S.mapSize.equals(real.mapSize)) { S.mapSize.copy(real.mapSize); S.map?.dispose(); S.map = null; S.mapPass?.dispose(); S.mapPass = null; }
  cam.layers.set(STATIC_LAYER);
  sun.shadow = S;
  // the blur's two full-screen draws carry VSM_SAMPLES in their defines: skip them and their clears
  R.renderBufferDirect = function (c, s, g, mat) { if (mat && mat.defines && mat.defines.VSM_SAMPLES !== undefined) return; return rbd.apply(this, arguments); };
  let n = 0;
  R.clear = function (...a) { if (n++ > 0) return; return clear.apply(this, a); };
  try { render(lights, scene, cam); } finally { R.renderBufferDirect = rbd; R.clear = clear; sun.shadow = real; cam.layers.mask = mask; }
  stats.staticDraws++;
}
