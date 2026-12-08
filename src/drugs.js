// Street drugs, GTA style: a stash (the profile's drg: how many of each you carry) bought from backstreet dealers
// (dealers.js) and used from the stash menu (K). Each one is a high for a while (screen effects and a perk), then a
// come-down. Too much at once (load reaches 1) and you pass out like a drunk blackout. Nothing here runs while sober:
// the screen pass is off and update() returns at once.
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import * as ui from './ui.js';

// hi / lo: the perks while high and during the come-down. Multipliers (1 = none): slow (game speed while aiming, solo
// only), regen (health regen), sprint, dmg (damage taken), sat, contrast. Added up: warp, blur, chroma, hueSpin,
// pulse, shake. tint: an RGB multiply. armor: added once when you take it. hurt: HP a second lost (down to 50).
export const DRUGS = [
  { id: 'weed', name: 'Kush', sub: 'Mellow: the world slows down when you aim, you heal faster', price: 40, sell: 85, dose: 0.22, dur: 120, down: 25, msg: 'Everything is sooo mellow',
    hi: { slow: 0.6, regen: 2.2, sprint: 0.92, sat: 1.3, tint: [0.92, 1.08, 0.86], warp: 0.35, blur: 0.45 }, lo: { sprint: 0.9, blur: 0.25 } },
  { id: 'pills', name: 'Happy Pills', sub: 'Colours pop and you can run for days', price: 60, sell: 125, dose: 0.3, dur: 90, down: 40, msg: 'You love everybody right now',
    hi: { sprint: 1.22, regen: 1.4, sat: 1.7, hueSpin: 0.5, warp: 0.25, pulse: 1 }, lo: { sprint: 0.85, regen: 0.6, sat: 0.6 } },
  { id: 'snow', name: 'Snow', sub: 'Fast, sharp, fearless: slow-mo aim and quicker feet', price: 120, sell: 240, dose: 0.35, dur: 75, down: 45, msg: 'You feel like you could fight a bear',
    hi: { sprint: 1.35, slow: 0.45, dmg: 0.85, contrast: 1.45, sat: 1.15, chroma: 0.6, shake: 0.5 }, lo: { sprint: 0.8, blur: 0.5, sat: 0.55, regen: 0.5 } },
  { id: 'ice', name: 'Blue Ice', sub: 'Wired: shrugs off bullets and tops up your armor', price: 90, sell: 180, dose: 0.4, dur: 90, down: 60, msg: 'Your heart is going like a drum',
    hi: { dmg: 0.6, sprint: 1.12, armor: 35, tint: [0.86, 1.0, 1.2], chroma: 0.9, shake: 1, contrast: 1.25 }, lo: { regen: 0.3, hurt: 0.6, sprint: 0.85, blur: 0.4 } },
];
export const MAX_CARRY = 20;
export const inv = DRUGS.map(() => 0); // how many of each you carry (saved: drg)
export const data = () => inv.slice();
export function setData(a) { if (Array.isArray(a)) DRUGS.forEach((_, i) => { inv[i] = Math.max(0, Math.min(MAX_CARRY, Math.round(+a[i] || 0))); }); }
export const held = () => inv.reduce((n, k) => n + k, 0);

const active = []; // [{ D, t }] what's in your system (t: seconds since taken)
let load = 0, warned = 0, hueAcc = 0, time = 0;
const LOAD_RATE = 1 / 150; // 1.0 -> 0 in 150 s
export const loadLevel = () => load;
export const high = () => active.length > 0;

export const drugPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, sat: { value: 1 }, contrast: { value: 1 }, warp: { value: 0 }, blur: { value: 0 }, chroma: { value: 0 }, hue: { value: 0 }, pulse: { value: 0 }, tint: { value: [1, 1, 1] } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, sat, contrast, warp, blur, chroma, hue, pulse; uniform vec3 tint; varying vec2 vUv;
    vec3 hueRot(vec3 c, float a) { const vec3 k = vec3(0.57735); float ca = cos(a); return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca); }
    void main() {
      vec2 uv = vUv + warp * 0.006 * vec2(sin(vUv.y * 10.0 + time * 1.3), cos(vUv.x * 9.0 + time * 1.1)); // slow swim
      vec2 dir = (uv - 0.5) * chroma * 0.014; // colour fringes toward the edges
      vec3 c = vec3(texture2D(tDiffuse, uv + dir).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - dir).b);
      float b = 0.004 * blur;
      if (blur > 0.01) c = mix(c, 0.25 * (texture2D(tDiffuse, uv + vec2(b, 0.0)).rgb + texture2D(tDiffuse, uv - vec2(b, 0.0)).rgb + texture2D(tDiffuse, uv + vec2(0.0, b)).rgb + texture2D(tDiffuse, uv - vec2(0.0, b)).rgb), min(1.0, blur));
      c = hueRot(c, hue);
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, sat);
      c = (c - 0.5) * contrast + 0.5;
      c *= tint * (1.0 + pulse * 0.12 * sin(time * 5.0));
      c *= 1.0 - (0.18 * pulse + 0.12 * warp + 0.12 * blur) * smoothstep(0.4, 0.95, length(vUv - 0.5) * 1.5); // vignette
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`,
});
drugPass.enabled = false;

// the perks right now (recomputed each frame while anything is active)
const P = { slow: 1, regen: 1, sprint: 1, dmg: 1, sat: 1, contrast: 1, warp: 0, blur: 0, chroma: 0, hueSpin: 0, pulse: 0, shake: 0, hurt: 0, tint: [1, 1, 1] };
const MUL = ['slow', 'regen', 'sprint', 'dmg', 'sat', 'contrast'], ADD = ['warp', 'blur', 'chroma', 'hueSpin', 'pulse', 'shake', 'hurt'];
const clamp01 = (v) => Math.max(0, Math.min(1, v));
function mix() {
  for (const k of MUL) P[k] = 1;
  for (const k of ADD) P[k] = 0;
  P.tint = [1, 1, 1];
  for (const a of active) {
    const { D, t } = a, kHi = clamp01(t / 4) * clamp01((D.dur - t) / 5 + 0.2), kLo = clamp01((t - D.dur) / 4) * clamp01((D.dur + D.down - t) / 6);
    for (const [fx, k] of [[D.hi, t < D.dur ? kHi : 0], [D.lo, t >= D.dur ? kLo : 0]]) {
      if (k <= 0) continue;
      for (const n of MUL) if (fx[n] !== undefined) P[n] *= 1 + (fx[n] - 1) * k;
      for (const n of ADD) if (fx[n] !== undefined) P[n] += fx[n] * k;
      if (fx.tint) P.tint = P.tint.map((c, i) => c * (1 + (fx.tint[i] - 1) * k));
    }
  }
}
export const sprintMul = () => (active.length ? P.sprint : 1);
export const aimSlow = () => (active.length ? P.slow : 1);
export const regenMul = () => (active.length ? P.regen : 1);
export const dmgTaken = () => (active.length ? P.dmg : 1);

// Take one of drug i from the stash. me: the player (armor). Returns a line for the HUD, or null if you have none.
export function use(i, me) {
  const D = DRUGS[i];
  if (!D || inv[i] <= 0) return null;
  inv[i]--;
  const a = active.find((x) => x.D === D);
  if (a) a.t = Math.min(a.t, 4); else active.push({ D, t: 0 });
  load += D.dose;
  if (D.hi.armor && me) me.armor = Math.min(100, (me.armor || 0) + D.hi.armor);
  drugPass.enabled = true;
  return D.msg;
}
export function reset() { active.length = 0; load = 0; warned = 0; drugPass.enabled = false; }

// Per frame. Returns 'od' the frame you overdose (main.js passes you out), else null.
export function update(dt, me) {
  if (!active.length && load <= 0) return null;
  time += dt;
  load = Math.max(0, load - dt * LOAD_RATE);
  for (let i = active.length - 1; i >= 0; i--) { const a = active[i]; a.t += dt; if (a.t > a.D.dur + a.D.down) { active.splice(i, 1); if (!active.length) ui.addFeed('The high wears off'); } }
  if (load < 0.5) warned = 0;
  if (load >= 0.55 && warned < 1) { warned = 1; ui.addFeed("You're really high"); }
  if (load >= 0.8 && warned < 2) { warned = 2; ui.addFeed('Your heart is pounding. Maybe stop?'); }
  if (load >= 1) { // overdose: everything turns into a come-down, and main.js blacks you out
    load = 0.45; warned = 0;
    for (const a of active) a.t = Math.max(a.t, a.D.dur);
    return 'od';
  }
  mix();
  if (P.hurt > 0 && me && !me.dead && me.hp > 50) me.hp = Math.max(50, me.hp - P.hurt * dt);
  hueAcc += dt * P.hueSpin * 2;
  const u = drugPass.uniforms;
  drugPass.enabled = active.length > 0;
  u.time.value = time; u.sat.value = P.sat; u.contrast.value = P.contrast; u.warp.value = P.warp; u.blur.value = P.blur;
  u.chroma.value = P.chroma; u.hue.value = Math.sin(hueAcc) * P.hueSpin * 2.2; u.pulse.value = P.pulse; u.tint.value = P.tint;
  return null;
}
// call after camera.lookAt: a jittery buzz (snow, ice) and a slow sway (weed)
export function swayCamera(camera) {
  if (!active.length) return;
  const s = P.shake, w = P.warp, t = time;
  if (s > 0) { camera.rotateZ(s * (Math.sin(t * 23) * 0.004 + Math.sin(t * 31) * 0.003)); camera.rotateX(s * Math.sin(t * 27) * 0.003); }
  if (w > 0) camera.rotateZ(w * Math.sin(t * 0.6) * 0.03);
}
