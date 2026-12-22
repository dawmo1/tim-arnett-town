// Balmy's Quad Cities Casino, Rock Island (777 Bally Blvd), from the outside. The building is landmarks/balmys.glb
// (assets/src/balmys.py: hotel, casino, porte-cochere, event center, parking garage, the roadside sign); this file has its
// colour-shifting copper, the message board on the roadside sign and the front door. The rooms inside: src/casinobalmys.js.
import * as THREE from 'three';
import { addDoor } from './city/doors.js';
import { coverFar } from './city/stream.js';

export const AT = { x: -2964, z: 7120 };                       // the model's anchor
export const DOOR = { x: -3033.2, z: 7088.1, face: 0 };  // the front doors under the porte-cochere (face: the way in, south)
const SIGN = { x: -3012, z: 6904, a: (20 * Math.PI) / 180 };
// the casino in the game's store list (main.js; online only): walked into like the Arnett Belle
export const store = () => ({ name: "Balmy's Quad Cities Casino", kind: 'casino', pid: 'balmys', layout: 'balmys', bar: 'The Sunburn Bar', x: DOOR.x, z: DOOR.z - 1.2, face: DOOR.face, cooldown: 0, progress: 0, load: () => (floor ||= import('./casinobalmys.js').catch((e) => { floor = null; throw e; })) });
addDoor(DOOR.x, DOOR.z - 2, 5.5, true);

// The landmark models' entry (landmarks.js MODELS). clear: the map's own buildings that go (main block, garage, two sheds)
export const MODEL = { file: 'balmys', x: AT.x, z: AT.z, ground: true, dy: 0.04, load: 1100, lod: 330, clear: [[-2990, 7140, 78, 88], [-2900, 7050, 45, 40], [-3132, 7122, 68, 48], [-2981.5, 6911, 5, 6]] };

// ---------- the copper: metal panels whose colour turns from orange to red to gold with the angle you see them from ----------
export function copperMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.34, metalness: 0.55 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCuW;').replace('#include <project_vertex>', '#include <project_vertex>\n\tvCuW = (modelMatrix * vec4(transformed, 1.0)).xyz - vec3(-2964.0, 0.0, 7120.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCuW;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float f = 1.0 - abs(dot(normal, normalize(vViewPosition))); vec3 wn = normalize(cross(dFdx(vCuW), dFdy(vCuW)));
        diffuseColor.rgb *= mix(vec3(1.12, 1.04, 0.9), vec3(1.05, 0.55, 0.5), smoothstep(0.15, 0.85, f));
        if (abs(wn.y) < 0.5) { vec2 t = normalize(vec2(-wn.z, wn.x) + vec2(1e-5, 0.0)), p = vec2(dot(vCuW.xz, t) / 1.5, vCuW.y / 0.9), w = fwidth(p) + 0.012, q = abs(fract(p) - 0.5); float j = max(smoothstep(0.5 - w.x, 0.5, q.x), smoothstep(0.5 - w.y, 0.5, q.y)); diffuseColor.rgb *= 1.0 - 0.38 * j * clamp(0.06 / max(w.x, w.y), 0.0, 1.0); }
      }`);
  };
  m.customProgramCacheKey = () => 'balmysCopper';
  return m;
}

// ---------- the message board ----------
const SAY = [["IT'S ALWAYS", '82° INSIDE'], ['LOOSEST SLOTS', 'IN THE PARKING LOT'], ['BUFFET $9.99', 'ALL YOU CAN REGRET'], ['TONIGHT', 'TWO HAWKS & A BANJO'], ['HIGH LIMIT ROOM', 'LOW LIMIT PARKING'], ["YOU'VE GOT", 'THAT GLOW'], ['HOTEL ROOMS', 'NO SNOW INSIDE'], ['GAMES ON 9 SCREENS', 'THE SUNBURN BAR']];
let bd = null;
function board() {
  if (bd) return bd;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  bd = { c, t, m: new THREE.MeshBasicMaterial({ map: t }), i: -1, at: 0 };
  return bd;
}
function drawBoard(i) {
  const { c, t } = board(), q = c.getContext('2d'), [a, b] = SAY[i % SAY.length], g = q.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#2a0a3a'); g.addColorStop(0.55, '#a8263a'); g.addColorStop(1, '#ff9a2e'); q.fillStyle = g; q.fillRect(0, 0, 512, 256);
  q.fillStyle = 'rgba(255,214,90,.9)'; q.beginPath(); q.arc(i % 2 ? 420 : 92, 262, 62, Math.PI, 0); q.fill();
  q.textAlign = 'center'; q.textBaseline = 'middle';
  const fit = (s, y, px, col) => { q.font = `900 ${px}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; const w = q.measureText(s).width; if (w > 470) q.font = `900 ${Math.floor((px * 470) / w)}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; q.fillStyle = 'rgba(0,0,0,.45)'; q.fillText(s, 259, y + 4); q.fillStyle = col; q.fillText(s, 256, y); };
  fit(a, 88, 84, '#ffe27a'); fit(b, 176, 78, '#ffffff');
  q.fillStyle = 'rgba(0,0,0,.26)'; for (let x = 0; x < 512; x += 4) q.fillRect(x, 0, 1, 256); for (let y = 0; y < 256; y += 4) q.fillRect(0, y, 512, 1); // (the lamps' grid)
  t.needsUpdate = true;
}
export const warmMats = () => [board().m];

// what's drawn here goes in the model's group with it (landmarks.js: onLoad / onUnload)
let screens = null, neon = null, neon0 = null;
export function onLoad(root, chase, tubes) {
  // its own neon, softer than the other landmarks' (big letters and wide lit ceilings), and a little on by day
  neon0 = tubes; if (!neon) { neon = tubes.clone(); neon.onBeforeCompile = tubes.onBeforeCompile; neon.customProgramCacheKey = tubes.customProgramCacheKey; neon.emissiveIntensity = 0.55; } root.traverse((o) => { if (o.isMesh && o.material === tubes) o.material = neon; });
  root.getObjectByName('balmys_chase')?.traverse((o) => { if (o.isMesh) { o.material = chase; o.castShadow = false; } });
  screens = new THREE.Group(); drawBoard(0);
  for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(9.9, 4.7), board().m), dx = Math.sin(SIGN.a) * s, dz = -Math.cos(SIGN.a) * s; p.position.set(SIGN.x - AT.x + dx * 0.79, 13.1, SIGN.z - AT.z + dz * 0.79); p.rotation.y = Math.atan2(dx, dz); screens.add(p); }
  { // a dim warm wall behind the doors, so the slits between them don't show daylight
    const q = new THREE.PlaneGeometry(11, 3.6).rotateY(Math.PI), C = new Float32Array(12).map((_, i) => [0.16, 0.08, 0.035][i % 3]); q.setAttribute('color', new THREE.BufferAttribute(C, 3)); const m = new THREE.Mesh(q, neon); m.position.set(DOOR.x - AT.x, 1.8, DOOR.z + 3 - AT.z); m.rotation.y = 0.097; screens.add(m);
  }
  root.add(screens); coverFar('balmys', MODEL.clear); // (no far boxes of the map's own buildings in front of it)
}
export function onUnload() { screens?.traverse((o) => o.geometry?.dispose()); screens = null; coverFar('balmys', null); }
// the floor plan comes in on its own once you're near (it isn't needed until you walk in)
let floor = null;
// each frame (landmarks.js): the board's next message, the same one for everyone (from the clock)
export function update(focus) {
  if (!floor && focus && Math.hypot(focus.x - DOOR.x, focus.z - DOOR.z) < 450) store().load().catch(() => {});
  if (neon0) neon.emissiveIntensity = 0.55 + neon0.emissiveIntensity * 0.24;
  if (!screens || !focus || Math.hypot(focus.x - SIGN.x, focus.z - SIGN.z) > 420) return;
  const i = Math.floor(Date.now() / 4500) % SAY.length; if (i !== bd.i) { bd.i = i; drawBoard(i); }
}
