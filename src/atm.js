// ATMs: free-standing cash machines on the sidewalk in front of real banks (each region module's `atms`, [x, z, h] with
// h the way the screen faces). E in front of one opens Quad City Bank & Rust on the machine's screen (the phone
// browser's bank site, src/web/sites/bank.js). Built in code: a steel kiosk and one lit panel (the ATM sign and screen).
import * as THREE from 'three';
import * as W from './world.js';
import { onRegion } from './regions/index.js';

export const atms = []; // { x, z, h, fx, fz } (fx, fz: where you stand to use it)
let scene, bodyGeo, panelGeo, bodyMat, panelMat;
function makeShared() {
  bodyGeo = new THREE.BoxGeometry(0.72, 1.75, 0.5).translate(0, 0.875, 0);
  panelGeo = new THREE.PlaneGeometry(0.62, 1.2).translate(0, 1.12, 0.252);
  bodyMat = new THREE.MeshStandardMaterial({ color: 0x3a4250, roughness: 0.45, metalness: 0.6 });
  // the panel: the ATM sign on top, the bank's screen and the keypad below (one small canvas)
  const c = document.createElement('canvas'); c.width = 128; c.height = 248;
  const g = c.getContext('2d');
  g.fillStyle = '#1f4e8c'; g.fillRect(0, 0, 128, 70);
  g.fillStyle = '#fff'; g.font = 'bold 44px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('ATM', 64, 50);
  g.fillStyle = '#222831'; g.fillRect(0, 70, 128, 178);
  g.fillStyle = '#3d8fe0'; g.fillRect(14, 84, 100, 70);
  g.fillStyle = '#d9ecff'; g.font = 'bold 13px Arial, sans-serif'; g.fillText('BANK & RUST', 64, 112); g.font = '11px Arial, sans-serif'; g.fillText('Insert card', 64, 132);
  g.fillStyle = '#9aa3ad'; for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) g.fillRect(34 + k * 22, 170 + r * 16, 16, 11);
  g.fillStyle = '#111'; g.fillRect(30, 236, 68, 6);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  panelMat = new THREE.MeshBasicMaterial({ map: tex });
}
function place(a) {
  const [x, z, h = 0] = a;
  if (atms.some((o) => Math.hypot(o.x - x, o.z - z) < 1)) return;
  const y = W.groundHeight(x, z), grp = new THREE.Group();
  const body = new THREE.Mesh(bodyGeo, bodyMat); body.castShadow = true; body.receiveShadow = true;
  grp.add(body, new THREE.Mesh(panelGeo, panelMat));
  grp.position.set(x, y, z); grp.rotation.y = h;
  scene.add(grp);
  atms.push({ x, z, h, fx: x + Math.sin(h) * 0.85, fz: z + Math.cos(h) * 0.85, m: grp });
}
export function initAtms(s) {
  scene = s; makeShared();
  onRegion((r) => { for (const a of r.atms || []) place(a); });
}
// (a.gone: drilled out or dragged off by robtargets.js, back after its cool-down)
// the ATM you're standing at (in front of its screen, within r m), or null
export function atmNear(x, z, r = 1.3) {
  let best = null, bd = r;
  for (const a of atms) { if (a.gone) continue; const d = Math.hypot(a.fx - x, a.fz - z); if (d < bd) { bd = d; best = a; } }
  return best;
}
