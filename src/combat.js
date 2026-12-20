// Combat feel: everything about fighting that isn't "who got hit for how much" (main.js still owns targets and damage).
//  - aim: a smoothed 0..1 aim blend the camera eases its zoom, shoulder offset and field of view by, a sticky lock-on
//    that eases onto a target and lets go when you pull the mouse away, and a crosshair whose gap is the real spread
//  - guns: per-weapon recoil (a kick to the view that springs back), bloom from moving and firing that settles when
//    still, frame-rate independent fire timing, reload times, a hit-marker tick
//  - camera: smooth shake (layered sines scaled by "trauma", not per-frame random jumps) and a short hit pause
//  - melee: combos with wind-up, a contact frame (damage lands there, not on the click), recovery, and a buffered
//    next press; a stomp for people on the ground
//  - hit reactions: which way a person flinches from where they were hit (people/pose.js plays ch.react)
// Moves and hurt reactions reach other players as action codes in s[21]/s[22] (src/anim.js).
import { angDiff } from './util.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

// ---------- guns ----------
// kick: view climb per shot (radians), yaw: random sideways, rec: recovery rate, bloom: crosshair growth per shot,
// spread: the weapon's own spread multiplier while hip-firing/moving, trauma: camera shake per shot, reload: seconds
const FEEL = {
  Pistol: { kick: 0.032, yaw: 0.008, rec: 10, bloom: 0.45, trauma: 0.12, reload: 1.3, fov: 50 },
  SMG: { kick: 0.011, yaw: 0.009, rec: 12, bloom: 0.16, trauma: 0.07, reload: 1.5, fov: 52 },
  Shotgun: { kick: 0.085, yaw: 0.012, rec: 6, bloom: 0.9, trauma: 0.42, reload: 1.8, fov: 52 },
  Rifle: { kick: 0.02, yaw: 0.007, rec: 10, bloom: 0.22, trauma: 0.13, reload: 1.6, fov: 44 },
  Sniper: { kick: 0.075, yaw: 0.004, rec: 4, bloom: 1, trauma: 0.3, reload: 2.2, fov: 16 },
  RPG: { kick: 0.06, yaw: 0, rec: 5, bloom: 1, trauma: 0.5, reload: 2.4, fov: 50 },
  // 0.9.00
  Revolver: { kick: 0.07, yaw: 0.01, rec: 7, bloom: 0.8, trauma: 0.22, reload: 2.1, fov: 48 },
  'Heavy Pistol': { kick: 0.045, yaw: 0.009, rec: 9, bloom: 0.55, trauma: 0.16, reload: 1.4, fov: 50 },
  'Micro SMG': { kick: 0.013, yaw: 0.014, rec: 12, bloom: 0.2, trauma: 0.07, reload: 1.3, fov: 52 },
  'Sawed-Off': { kick: 0.11, yaw: 0.02, rec: 6, bloom: 1, trauma: 0.5, reload: 1.6, fov: 54 },
  'Auto Shotgun': { kick: 0.05, yaw: 0.012, rec: 8, bloom: 0.5, trauma: 0.3, reload: 2.2, fov: 52 },
  Carbine: { kick: 0.017, yaw: 0.006, rec: 11, bloom: 0.18, trauma: 0.11, reload: 1.5, fov: 44 },
  'Marksman Rifle': { kick: 0.055, yaw: 0.005, rec: 5, bloom: 0.8, trauma: 0.24, reload: 2.0, fov: 24 },
  LMG: { kick: 0.016, yaw: 0.012, rec: 9, bloom: 0.14, trauma: 0.13, reload: 3.4, fov: 46 },
  Minigun: { kick: 0.006, yaw: 0.01, rec: 14, bloom: 0.05, trauma: 0.12, reload: 4.0, fov: 50 },
  Flamethrower: { kick: 0, yaw: 0, rec: 10, bloom: 0, trauma: 0.02, reload: 2.6, fov: 52 },
  'Grenade Launcher': { kick: 0.07, yaw: 0.006, rec: 6, bloom: 1, trauma: 0.3, reload: 3.0, fov: 48 },
  Taser: { kick: 0.02, yaw: 0, rec: 8, bloom: 0.5, trauma: 0.05, reload: 1.8, fov: 50 },
};
const F0 = { kick: 0.02, yaw: 0.006, rec: 9, bloom: 0.3, trauma: 0.1, reload: 1.3, fov: 50 };
export const feel = (w) => FEEL[w.name] || F0;
const NOMOD = { kick: 1, yaw: 1, bloom: 1, trauma: 1, aimRate: 1, adsSpread: 1, hipSpread: 1, reload: 1, move: 1, zoom: 0 };
const modOf = (w) => (w && w.mod) || NOMOD; // (gun store parts: src/gunmods.js statsFor)
// tactical: there's still a round in the gun, so no slide / bolt to work: a fifth quicker
export const reloadTime = (w, tactical = false) => feel(w).reload * modOf(w).reload * (tactical ? 0.82 : 1);
// the field of view while aimed: a 4x / 8x scope zooms that much from a 70 degree view; a red dot / holo a touch closer
// than iron sights; the sniper's and marksman rifle's own scopes as before
export function aimFov(w) {
  const m = modOf(w), f = feel(w).fov;
  if (m.zoom >= 4) return 70 / m.zoom;
  return m.zoom > 0 ? f * m.zoom : f;
}
// mouse speed while aimed: slower the further you're zoomed in (iron sights at about 46 degrees = 0.0017 as before)
export const aimSens = (w) => Math.max(0.00028, 0.0017 * aimFov(w) / 46);
// the extra field of view a shot punches in (degrees), easing back
export const fovPunch = () => S.fk;

const S = {
  aim: 0, // 0..1 aim blend (camera zoom / shoulder / fov)
  rp: 0, rv: 0, ry: 0, ryv: 0, // recoil offsets (pitch, yaw) and their velocities
  bloom: 0, // 0..1 extra spread from firing
  move: 0, // 0..1 smoothed movement (spread)
  trauma: 0, shakeT: 0, // camera shake
  pause: 0, pauseScale: 1, // hit pause (real seconds left)
  lockPull: 0, // how hard you've pulled away from the lock-on
  burst: 0, since: 9, // shots in this burst (the recoil pattern) and seconds since the last shot
  fk: 0, // field-of-view punch from the last shots
  swayT: 0, sp: 0, sy: 0, // scope sway: its clock and the pitch / yaw it adds now
};
// a per-gun recoil pattern: each gun pulls its own way through a burst (a sideways wander with a little noise), and climbs
// harder over the first few shots before it levels off, like a real one. phase: where on the wander each gun starts.
const phase = (w) => { let h = 7; for (const ch of w.name) h = (h * 31 + ch.charCodeAt(0)) % 997; return h / 997 * Math.PI * 2; };

// once per frame, with the real (unscaled) dt
export function tick(dt, o) {
  // aim blend: fast in, a touch slower out (critically damped look: exponential with a high rate)
  S.aim += ((o.aiming ? 1 : 0) - S.aim) * ease(o.aiming ? 14 : 9, dt);
  if (Math.abs(S.aim - (o.aiming ? 1 : 0)) < 0.002) S.aim = o.aiming ? 1 : 0;
  // recoil: the kick is a velocity that dies fast, the offset springs back to rest
  const f = o.weapon ? feel(o.weapon) : F0, mod = modOf(o.weapon);
  if (o.aiming && mod.aimRate !== 1) S.aim += ((1 - S.aim) * ease(14 * (mod.aimRate - 1), dt)); // (an angled grip / holo: up faster; a scope / drum: slower)
  S.since += dt; if (S.since > 0.35) S.burst = 0;
  S.fk *= Math.exp(-dt * 12);
  // scope sway: a slow figure of eight while you look through a scope, less crouched, more on the move
  S.swayT += dt;
  const sw = o.scoped && S.aim > 0.6 ? 0.0028 * (o.crouch ? 0.35 : 1) * (1 + S.move * 2.5) * (mod.zoom >= 8 || (o.weapon && o.weapon.base && o.weapon.base.scope) ? 1.25 : 1) : 0;
  S.sp += (Math.sin(S.swayT * 1.3) * Math.cos(S.swayT * 0.7) * sw - S.sp) * ease(6, dt);
  S.sy += (Math.sin(S.swayT * 0.65) * sw * 1.3 - S.sy) * ease(6, dt);
  S.rp += S.rv * dt; S.rv *= Math.exp(-dt * 28); S.rp *= Math.exp(-dt * f.rec * (o.firing ? 0.35 : 1));
  S.ry += S.ryv * dt; S.ryv *= Math.exp(-dt * 28); S.ry *= Math.exp(-dt * f.rec);
  // spread: firing blooms it, standing still settles it
  S.bloom = Math.max(0, S.bloom - dt * (o.firing ? 1.4 : 3.2));
  S.move += ((o.moving ? 1 : 0) - S.move) * ease(8, dt);
  S.trauma = Math.max(0, S.trauma - dt * 1.6); S.shakeT += dt;
  S.lockPull = Math.max(0, S.lockPull - dt * 3);
  if (S.pause > 0) S.pause -= dt;
}
export const aimBlend = () => S.aim;
// the view offset recoil adds right now (radians: pitch up, yaw)
export const recoilPitch = () => S.rp + S.sp, recoilYaw = () => S.ry + S.sy;
// a shot went off: kick the view (along the gun's own pattern), bloom the crosshair, shake a little, punch the view in
export function shot(w, aiming) {
  const f = feel(w), m = modOf(w), k = aiming ? 1 : 0.7, n = S.burst;
  const climb = 1 + 0.45 * Math.min(n, 5) / 5;
  S.rv += f.kick * m.kick * 28 * k * climb * (0.9 + Math.random() * 0.2);
  const wander = Math.sin(n * 0.62 + phase(w)) * 0.85 + (Math.random() - 0.5) * 0.7;
  S.ryv += wander * f.yaw * m.yaw * 28 * (n === 0 ? 0.4 : 1);
  S.bloom = Math.min(1, S.bloom + f.bloom * m.bloom);
  addTrauma(f.trauma * m.trauma * (aiming ? 0.8 : 1));
  S.fk = Math.min(4, S.fk + f.trauma * m.trauma * (aiming ? 3 : 5));
  S.burst = n + 1; S.since = 0;
}
// the spread multiplier to apply to a weapon's base spread for the next shot
// (aimed, still and settled the first shot goes close to where the dot is; firing blooms it, as before)
// w (optional): its gun store parts (a sight steadies aimed shots, a laser hip shots)
export function spreadMul(aiming, crouch, w) {
  const m = modOf(w), first = aiming && S.burst === 0 && S.bloom < 0.05 && S.move < 0.15 ? 0.35 : 1; // (a careful first shot)
  return (aiming ? 0.6 * m.adsSpread : 1.8 * m.hipSpread) * (1 + S.move * 0.9 + S.bloom * 1.9) * (crouch ? 0.75 : 1) * first;
}
// time between shots, carrying the remainder so the rate doesn't depend on the frame rate
export function nextShot(cd, w, dt) { return Math.max(cd, -dt) + 1 / w.rate; }

// ---------- camera ----------
export function addTrauma(a) { S.trauma = Math.min(1, S.trauma + a); }
export function traumaAtLeast(a) { S.trauma = Math.max(S.trauma, Math.min(1, a)); }
// smooth shake offsets for the camera: { x, y, roll }; amount = trauma squared
export function shakeOffset() {
  const a = S.trauma * S.trauma, t = S.shakeT;
  if (a < 1e-4) return null;
  const n = (f, p) => Math.sin(t * f + p) * 0.6 + Math.sin(t * f * 2.13 + p * 1.7) * 0.4;
  return { x: n(31, 1) * a * 0.35, y: n(27, 4) * a * 0.3, roll: n(23, 7) * a * 0.05 };
}
// a short freeze-frame on a solid hit: sec of real time at the given speed
export function hitPause(sec, scale = 0.08) { if (sec > S.pause) { S.pause = sec; S.pauseScale = scale; } }
export const timeScale = () => (S.pause > 0 ? S.pauseScale : 1);

// ---------- lock-on ----------
// mouse movement while locked: a sharp pull lets go of the target (returns true)
export function pullLock(mx, my) { S.lockPull += Math.hypot(mx, my) * 0.012; return S.lockPull > 1; }
export function resetLock() { S.lockPull = 0; }
// how fast the view eases onto the target: snappy for the first moment, then sticky
export const lockRate = (heldFor) => (heldFor < 0.25 ? 16 : 8);

// ---------- crosshair ----------
let xh = null, xhGap = -1;
// px: the spread as a half-gap in pixels (0 hides the ticks)
export function crosshair(px) {
  if (!xh) { xh = document.getElementById('crosshair'); if (!xh) return; }
  const g = Math.round(clamp(px, 0, 60));
  if (g !== xhGap) { xhGap = g; xh.style.setProperty('--gap', g + 'px'); xh.classList.toggle('ticks', g > 0); }
}
// pixels on screen of an angular spread s at the camera's fov (degrees), screen height h
export const spreadPx = (s, fov, h) => (Math.atan(s) / ((fov * Math.PI) / 360)) * (h / 2);

// ---------- melee ----------
// dur: seconds, hit: contact as a fraction of dur, dmg/force (knockback), react: the victim's flinch,
// down: knocks them over (the combo finisher), pause: hit pause, lunge: metres stepped in during the wind-up
const MOVES = {
  jab: { dur: 0.3, hit: 0.4, dmg: 8, range: 1.75, force: 1.6, react: 'head', pause: 0.035, lunge: 0.25 },
  cross: { dur: 0.36, hit: 0.42, dmg: 11, range: 1.85, force: 2.2, react: 'head', pause: 0.045, lunge: 0.3 },
  hook: { dur: 0.42, hit: 0.48, dmg: 13, range: 1.75, force: 3, react: 'side', pause: 0.055, lunge: 0.2, stagger: 0.45 },
  upper: { dur: 0.62, hit: 0.42, dmg: 18, range: 1.8, force: 6.5, react: 'head', down: true, pause: 0.1, lunge: 0.35 },
  kick: { dur: 0.58, hit: 0.42, dmg: 16, range: 2.0, force: 6, react: 'gut', down: true, pause: 0.09, lunge: 0.2 },
  stomp: { dur: 0.52, hit: 0.55, dmg: 14, range: 1.7, force: 1, react: 'gut', low: true, pause: 0.06, lunge: 0.3 },
  slashR: { dur: 0.32, hit: 0.45, dmg: 22, range: 1.75, force: 2, react: 'side', pause: 0.04, lunge: 0.3 },
  slashL: { dur: 0.34, hit: 0.45, dmg: 22, range: 1.75, force: 2, react: 'side', pause: 0.04, lunge: 0.25 },
  stab: { dur: 0.5, hit: 0.45, dmg: 40, range: 1.8, force: 3.5, react: 'gut', pause: 0.08, lunge: 0.45, stagger: 0.5 },
  swingR: { dur: 0.55, hit: 0.5, dmg: 24, range: 2.4, force: 4, react: 'side', pause: 0.07, lunge: 0.25, stagger: 0.6 },
  swingL: { dur: 0.55, hit: 0.5, dmg: 24, range: 2.4, force: 4, react: 'side', pause: 0.07, lunge: 0.2, stagger: 0.6 },
  smash: { dur: 0.8, hit: 0.52, dmg: 38, range: 2.3, force: 7.5, react: 'head', down: true, pause: 0.12, lunge: 0.35 },
};
export const MOVE_NAMES = Object.keys(MOVES);
const COMBOS = { fists: ['jab', 'cross', 'hook', 'upper'], knife: ['slashR', 'slashL', 'stab'], bat: ['swingR', 'swingL', 'smash'] };
export const styleOf = (w) => (w.name === 'Knife' || w.name === 'Machete' ? 'knife' : w.kind === 'bat' ? 'bat' : 'fists');
export const moveInfo = (n) => MOVES[n];
// The move as a given melee weapon throws it: each style's moves are tuned for one weapon (fists, the Knife, the Bat:
// MREF = its dmg, range, force), and the others scale from it by their own numbers in WEAPONS (a Machete cuts 18%
// harder than the Knife, the Golf Club reaches further and shoves harder than the Bat)
const MREF = { fists: [12, 1.8, 1], knife: [34, 1.7, 3], bat: [30, 2.4, 6] };
export function weaponMove(mv, w) {
  const r = w && w.melee && MREF[styleOf(w)];
  if (!r) return mv;
  return { ...mv, dmg: (mv.dmg * (w.dmg || r[0])) / r[0], range: (mv.range * (w.range || r[1])) / r[1], force: (mv.force * (w.force || r[2])) / r[2] };
}

const M = { cur: null, t: 0, i: -1, style: '', queued: false, chain: 0, hitDone: false, onHit: null, w: null, low: false };
// Press attack. low: the target in front is on the ground (stomp it). Returns true if something started or was queued.
export function meleePress(w, low, onHit) {
  const style = styleOf(w);
  if (M.cur) { // mid-move: buffer the next one (if we're past the wind-up)
    if (M.t / MOVES[M.cur].dur > 0.2) M.queued = { low };
    return true;
  }
  startNext(style, w, low, onHit);
  return true;
}
function startNext(style, w, low, onHit) {
  const list = COMBOS[style];
  if (M.style !== style || M.chain <= 0) M.i = -1;
  M.style = style; M.w = w; M.onHit = onHit || M.onHit;
  let n;
  if (low && style !== 'knife') { n = style === 'bat' ? 'smash' : 'stomp'; M.i = -1; }
  else { M.i = (M.i + 1) % list.length; n = list[M.i]; }
  M.cur = n; M.t = 0; M.hitDone = false; M.queued = false; M.low = low;
}
// advance the move playing (with the game's dt, so a hit pause freezes it too)
export function tickMelee(dt) {
  M.chain -= dt;
  if (!M.cur) return;
  const mv = MOVES[M.cur];
  M.t += dt;
  const k = M.t / mv.dur;
  if (!M.hitDone && k >= mv.hit) { M.hitDone = true; M.onHit?.(M.cur, mv, M.low); }
  // a buffered press cuts the recovery short (after the hit has landed and the arm is on its way back)
  const cancelAt = Math.max(mv.hit + 0.18, 0.72);
  if ((M.queued && k >= cancelAt) || k >= 1) {
    const q = M.queued;
    M.cur = null; M.chain = 0.5; // a short window to keep the combo going
    if (q) startNext(M.style, M.w, q.low);
    else if (M.i === COMBOS[M.style].length - 1) M.chain = 0; // finisher done: start over
  }
}
export function meleeCancel() { M.cur = null; M.queued = false; M.chain = 0; }
// the move playing: { n, k } or null
export const meleeNow = () => (M.cur ? { n: M.cur, k: Math.min(1, M.t / MOVES[M.cur].dur) } : null);
// still in the wind-up (before contact): the body turns toward the target and steps in
export const meleeWindup = () => !!M.cur && !M.hitDone;
// how much a move holds your feet: 1 = free, 0 = planted
export const meleeMoveScale = () => (M.cur ? 0.25 : 1);

// Pick a melee target in front: the nearest within reach and a wide cone, preferring what you're facing.
// list: [{ x, z, ref }]; returns the best entry or null
export function meleeTarget(x, z, h, list, reach = 2.6) {
  let best = null, bs = 1e9;
  for (const e of list) {
    const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz);
    if (d > reach || d < 0.05) continue;
    const off = Math.abs(angDiff(h, Math.atan2(dx, dz)));
    if (off > 1.1) continue;
    const s = d + off * 1.4;
    if (s < bs) { bs = s; best = e; }
  }
  return best;
}

// ---------- hit reactions ----------
// Set a flinch on a character. dx, dz: the direction the blow travelled; hy: height of the hit above their feet;
// big: 0..1 how hard. Kinds: head (snaps back), gut (doubles over), side (twists away), back (pitched forward), leg (buckles)
export function react(ch, h, dx, dz, hy = 1.2, big = 0.5, kind = null) {
  if (!ch) return null;
  const fx = Math.sin(h), fz = Math.cos(h), lx = Math.cos(h), lz = -Math.sin(h); // their forward and left
  const along = dx * fx + dz * fz, side = dx * lx + dz * lz; // + travelling the way they face (hit from behind), + pushed to their left
  if (!kind) {
    if (hy < 0.75) kind = 'leg';
    else if (along > 0.55) kind = 'back';
    else if (Math.abs(side) > 0.6) kind = 'side';
    else kind = hy > 1.43 ? 'head' : 'gut';
  }
  ch.react = { kind, t: 0, dur: 0.38 + big * 0.35, mag: 0.6 + big * 0.6, sx: side >= 0 ? 1 : -1 };
  return kind;
}
// a short code for a reaction kind, sent to other players (anim.js LIST)
export const REACT_CODE = { head: 'hurtHead', gut: 'hurtGut', side: 'hurtSide', back: 'hurtBack', leg: 'hurtLeg' };
export const CODE_REACT = Object.fromEntries(Object.entries(REACT_CODE).map(([k, v]) => [v, k]));

// Knockback: a person slides away from a blow over a moment (feet stay on the ground).
const pushes = [];
export function push(obj, dx, dz, dist, dur = 0.22) { const l = Math.hypot(dx, dz) || 1; pushes.push({ obj, x: dx / l, z: dz / l, v: dist / dur * 1.6, t: dur }); }
// collide(x, z) -> {x, z} keeps them out of walls
export function tickPushes(dt, collide) {
  for (let i = pushes.length - 1; i >= 0; i--) {
    const p = pushes[i], o = p.obj;
    p.t -= dt;
    if (p.t <= 0 || o.dead || o.ch?.rag) { pushes.splice(i, 1); continue; }
    const s = p.v * dt; p.v *= Math.exp(-dt * 7);
    const q = collide(o.x + p.x * s, o.z + p.z * s);
    o.x = q.x; o.z = q.z;
  }
}

// ---------- other players ----------
// what to send in s[21]/s[22]: the move playing, else a fresh flinch; null when neither
export function netAct(ch) {
  const m = meleeNow();
  if (m) return m;
  const r = ch && ch.react;
  if (r && r.t < r.dur) return { n: REACT_CODE[r.kind], k: r.t / r.dur };
  return null;
}
// a remote player's combat code -> pose fields (their move played on a local clock, so it stays smooth between
// updates), and their flinch started once. Returns null for any other code.
export function remoteFields(r, a, dt) {
  const n = a && a.n;
  if (n && CODE_REACT[n]) {
    if (r.cHurt !== n || a.k + 0.05 < (r.cHurtK ?? 1)) react(r.ch, r.h, 0, 0, 1.2, 0.5, CODE_REACT[n]);
    r.cHurt = n; r.cHurtK = a.k; r.cMove = null;
    return {};
  }
  r.cHurt = null;
  const mv = n && MOVES[n];
  if (!mv) { r.cMove = null; return null; }
  if (r.cMove !== n || a.k + 0.05 < r.cK) { r.cMove = n; r.cT = a.k * mv.dur; } else r.cT += dt;
  r.cK = a.k;
  return { melee: { n, k: Math.min(1, r.cT / mv.dur) } };
}

// ---------- hitboxes ----------
// Bullets test the body as you see it: capsules along the skeleton's bones (last frame's pose, i.e. what was drawn),
// so crouching, cover, swimming, sitting on a bike, being knocked down or mid-stumble all move the hitbox with the
// body. Zones: head (x ZONE_MUL.head), body (and arms), limb (legs). A person whose skeleton isn't in the scene falls back to stacked
// spheres from the feet up (legs included; the old two spheres left everything below the knees unhittable and put the
// "head" sphere mostly above the head).
export const ZONE_MUL = { head: 2.5, body: 1, limb: 0.75 }; // limb = legs
// PvP: a player's health is worth about 2.6x everyone else's (main.js damageMe takes 0.38 of any hit); gun and melee
// hits from another player are scaled up by this before they're sent, so a pistol kills in about 6 body shots or
// 3 to the head instead of 11 / 5 (GTA Online-ish), while the police and townspeople hurt you as before
export const PVP_MUL = 1.8;
// Damage falloff by range (review CMB-12 / CMB-IDEA-3): a weapon's fo = [start, end, min]: full damage out to start m,
// then down in a straight line to min x at end m and beyond (out to the weapon's range, where a shot stops). Only ever
// lowers damage, so the receiver's cap (main.js hitCap) still holds. No fo = full damage all the way (snipers, the
// marksman rifle, melee). Per-weapon headshot: hs (default ZONE_MUL.head).
export function fallMul(w, t) {
  const f = w && w.fo;
  if (!f || !(t > f[0])) return 1;
  return t >= f[1] ? f[2] : 1 - (1 - f[2]) * (t - f[0]) / (f[1] - f[0]);
}
export const zoneMul = (w, zone) => (zone === 'head' && w && w.hs ? w.hs : zone ? ZONE_MUL[zone] : 1);
const SEGS = [ // [bone a, bone b, radius, zone]
  ['hips', 'chest', 0.17, 'body'], ['chest', 'neck', 0.16, 'body'], // (stops short of the head sphere)
  ['upper_armL', 'forearmL', 0.065, 'body'], ['forearmL', 'handL', 0.055, 'body'], // (arms hang over the body: a body shot)
  ['upper_armR', 'forearmR', 0.065, 'body'], ['forearmR', 'handR', 0.055, 'body'],
  ['thighL', 'shinL', 0.11, 'limb'], ['shinL', 'footL', 0.075, 'limb'],
  ['thighR', 'shinR', 0.11, 'limb'], ['shinR', 'footR', 0.075, 'limb'],
];
const HEAD_R = 0.14, HEAD_UP = 0.12;
const bw = (b) => b.matrixWorld.elements; // a bone's world position is elements 12-14
// ray (o, unit d) against the segment a-b with radius r: the distance along the ray, or Infinity
function rayCapsule(ox, oy, oz, dx, dy, dz, ax, ay, az, bx, by, bz, r) {
  const vx = bx - ax, vy = by - ay, vz = bz - az, wx = ox - ax, wy = oy - ay, wz = oz - az;
  const B = dx * vx + dy * vy + dz * vz, C = vx * vx + vy * vy + vz * vz, D = dx * wx + dy * wy + dz * wz, E = vx * wx + vy * wy + vz * wz;
  const den = C - B * B;
  let s = den > 1e-9 ? clamp((E - B * D) / den, 0, 1) : 0; // along the segment
  let t = B * s - D; // along the ray
  if (t < 0) { t = 0; s = C > 1e-9 ? clamp(E / C, 0, 1) : 0; }
  const qx = wx + dx * t - vx * s, qy = wy + dy * t - vy * s, qz = wz + dz * t - vz * s, q2 = qx * qx + qy * qy + qz * qz;
  if (q2 > r * r) return Infinity;
  return Math.max(0, t - Math.sqrt(r * r - q2));
}
function raySph(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const px = cx - ox, py = cy - oy, pz = cz - oz, t = px * dx + py * dy + pz * dz;
  if (t < -r) return Infinity;
  const q2 = px * px + py * py + pz * pz - t * t;
  if (q2 > r * r) return Infinity;
  return Math.max(0, t - Math.sqrt(r * r - q2));
}
// is this character's skeleton drawn (so its bones are this frame's pose)?
const live = (ch) => !!(ch && ch.bones && ch.bones.head && ch.g && ch.g.parent && ch.g.visible);
// where to aim at a person: their chest as drawn (crouched, in cover, on a bike...), else feet + 1.2
export function chestOf(ch, x, y, z, out) {
  if (live(ch)) { const e = bw(ch.bones.chest); out.x = e[12]; out.y = e[13]; out.z = e[14]; }
  else { out.x = x; out.y = y + 1.2; out.z = z; }
  return out;
}
// The ray against one person. x, y, z: their feet (the fallback); low: crouched behind cover (fallback only).
// Returns the distance along the ray (Infinity for a miss) and sets hb.zone.
export const hb = { zone: 'body' };
export function rayPerson(ch, x, y, z, ox, oy, oz, dx, dy, dz, maxT, low = false) {
  if (live(ch)) {
    const B = ch.bones, hp = bw(B.hips);
    if (raySph(ox, oy, oz, dx, dy, dz, hp[12], hp[13] + 0.2, hp[14], 1.25) > maxT) return Infinity; // nowhere near
    let best = Infinity;
    const h = bw(B.head), n = bw(B.neck);
    let ux = h[12] - n[12], uy = h[13] - n[13], uz = h[14] - n[14];
    const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    if (ul < 0.01) { ux = 0; uy = 1; uz = 0; }
    const th = raySph(ox, oy, oz, dx, dy, dz, h[12] + ux * HEAD_UP, h[13] + uy * HEAD_UP, h[14] + uz * HEAD_UP, HEAD_R);
    if (th < best) { best = th; hb.zone = 'head'; }
    for (let i = 0; i < SEGS.length; i++) {
      const S2 = SEGS[i], a = B[S2[0]], b = B[S2[1]];
      if (!a || !b) continue;
      const ea = bw(a), eb = bw(b);
      const t = rayCapsule(ox, oy, oz, dx, dy, dz, ea[12], ea[13], ea[14], eb[12], eb[13], eb[14], S2[2]);
      if (t < best) { best = t; hb.zone = S2[3]; }
    }
    return best;
  }
  const yy = y - (low ? 0.5 : 0);
  let best = Infinity, t;
  if ((t = raySph(ox, oy, oz, dx, dy, dz, x, yy + 1.6, z, 0.15)) < best) { best = t; hb.zone = 'head'; }
  if ((t = rayCapsule(ox, oy, oz, dx, dy, dz, x, yy + 0.95, z, x, yy + 1.38, z, 0.24)) < best) { best = t; hb.zone = 'body'; }
  if ((t = rayCapsule(ox, oy, oz, dx, dy, dz, x, yy + 0.1, z, x, yy + 0.85, z, 0.2)) < best) { best = t; hb.zone = 'limb'; }
  return best;
}
// A shot's direction: a random point in a cone of half-angle ~s around d (uniform over the disc, centre-weighted a
// little), instead of jittering each axis (a box, whose corners reach 1.7x further than its sides). out may be d.
export function coneDir(d, s, out) {
  if (!s) { out.x = d.x; out.y = d.y; out.z = d.z; return out; }
  // two axes across d
  let ax = -d.z, az = d.x, ay = 0, l = Math.hypot(ax, az);
  if (l < 1e-4) { ax = 1; ay = 0; az = 0; l = 1; }
  ax /= l; az /= l;
  const bx = d.y * az - d.z * ay, by = d.z * ax - d.x * az, bz = d.x * ay - d.y * ax;
  const r = s * Math.pow(Math.random(), 0.65), a = Math.random() * Math.PI * 2, c = Math.cos(a) * r, sn = Math.sin(a) * r;
  const x = d.x + ax * c + bx * sn, y = d.y + ay * c + by * sn, z = d.z + az * c + bz * sn, m = Math.hypot(x, y, z);
  out.x = x / m; out.y = y / m; out.z = z / m;
  return out;
}
