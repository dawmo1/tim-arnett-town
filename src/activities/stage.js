// The stage for games played in the world itself (the arcade's machines, mini golf, axe throwing): the camera on the
// machine, your character standing at it and playing (src/anim.js pose), and the things you hold. The games
// (src/minigames/skeeball.js, hoops.js, claw.js, whack.js, cabinet.js, minigolf.js, axes.js) get this as opts.stage.
import * as THREE from 'three';
import { hold } from '../story/cutscene.js';
import * as anim from '../anim.js';
import { registerProp, setProp } from '../character.js';
import { Batch } from '../matlib.js';
import * as gamepad from '../gamepad.js';

let C = null;
export function init(ctx) {
  C = ctx;
  // (registered for everyone: another player's putter and mallet show too)
  registerProp('putter', ['handR', [0.01, -0.07, 0.02], [0, 0, 0]], () => { const b = new Batch(); b.cyl(0, -0.02, 0, 0.0135, 0.26, 'rubber', 0x17181a, { seg: 10 }).cyl(0, -0.43, 0, 0.006, 0.6, 'steel', 0xd4d8dc, { seg: 8 }).box(0.03, -0.735, 0.008, 0.115, 0.026, 0.036, 'steel', 0xb8bcc2, { bevel: 0.006 }); return b.mesh({ object: true, cast: true }); });
  registerProp('mallet', ['handR', [0, -0.09, 0.02], [Math.PI / 2, 0, 0]], () => { const b = new Batch(); b.cyl(0, 0.12, 0, 0.015, 0.36, 'wood', 0xc9a06a, { seg: 10 }).cyl(0, 0.32, 0, 0.062, 0.17, 'leather', 0xd42a2a, { seg: 18, rx: Math.PI / 2 }); for (const s of [-1, 1]) b.cyl(0, 0.32, s * 0.088, 0.064, 0.014, 'leather', 0x1b1b1d, { seg: 18, rx: Math.PI / 2 }); return b.mesh({ object: true, cast: true }); });
}

// a machine's own frame: local x across, y up, z out towards the player, turned by ry (the same way as Fit.at)
export function frameOf(x, y, z, ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry);
  return { x, y, z, ry, pt: (a, b, d) => [x + a * c + d * s, y + b, z - a * s + d * c], dir: (a, b, d) => [a * c + d * s, b, -a * s + d * c],
    local: (px, pz) => { const u = px - x, v = pz - z; return [u * c - v * s, u * s + v * c]; } };
}

// ---------- the camera: eases towards where a game wants it ----------
const cam = { on: false, p: new THREE.Vector3(), l: new THREE.Vector3() };
export function camTo(p, l, dt = 1, rate = 5) {
  if (!cam.on) { cam.on = true; cam.p.set(...p); cam.l.set(...l); }
  else { const k = 1 - Math.exp(-dt * rate); cam.p.x += (p[0] - cam.p.x) * k; cam.p.y += (p[1] - cam.p.y) * k; cam.p.z += (p[2] - cam.p.z) * k; cam.l.x += (l[0] - cam.l.x) * k; cam.l.y += (l[1] - cam.l.y) * k; cam.l.z += (l[2] - cam.l.z) * k; }
  hold([cam.p.x, cam.p.y, cam.p.z], [cam.l.x, cam.l.y, cam.l.z]);
}
export function camOff() { if (cam.on) { cam.on = false; hold(null); } }

// ---------- you ----------
export function stand(x, z, h, y) { const me = C.me(); me.x = x; me.z = z; me.h = h; if (y !== undefined) me.y = y; me.moveSpeed = 0; me.vy = 0; }
export const pose = (n, k, prop) => anim.pose(n, k, prop);
const hv = new THREE.Vector3();
// where your right hand is (world), or between both hands
export function hand(both = false) {
  const b = C.me().ch.bones; if (!b) return null;
  b.handR.getWorldPosition(hv); const o = [hv.x, hv.y, hv.z];
  if (both) { b.handL.getWorldPosition(hv); return [(o[0] + hv.x) / 2, (o[1] + hv.y) / 2, (o[2] + hv.z) / 2]; }
  return o;
}
export function shown(on) { C.me().hidden = !on; } // (main.js keeps you out of sight while it's set)
export function off(n) { camOff(); anim.stop(n); shown(true); }
export const pad = () => (gamepad.active() ? gamepad.sticks() : null);
export const me = () => C.me();
export const scene = () => C.scene;
export { setProp };
