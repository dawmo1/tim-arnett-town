// Controllers (Phase 10, WHL-04): the Gamepad API read once a frame and fed into the game's own input layer. Buttons
// become the same key events the keyboard sends (so every menu, the phone, the wheel and the shops work unchanged),
// sticks and triggers are read straight by main.js (walking, steering, gas / brake, the camera), and the triggers fire
// and aim on foot. Standard mapping (Xbox names): A B X Y, LB RB, LT RT, Back Start, LS RS, d-pad.
//
// Aim assist (on foot, aiming with LT): a slight pull towards a townsperson or a cop near the crosshair. Players are
// never pulled towards: near one the stick only slows down a little, so a controller has no edge in a fight.

const DEAD = 0.18; // stick dead zone
const KEY = { Enter: 'Enter', Escape: 'Escape', Backspace: 'Backspace', Tab: 'Tab', Space: ' ', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', ShiftLeft: 'Shift', BracketLeft: '[', BracketRight: ']' };
const keyOf = (code) => KEY[code] || (code.startsWith('Key') ? code.slice(3).toLowerCase() : code.startsWith('Digit') ? code.slice(5) : code);

// what each button sends in each context (mode): a key code, or 'fire' / 'aim' / 'pause' / 'sprint' (handled here)
const MAP = {
  foot: { 0: 'Space', 1: 'KeyC', 2: 'KeyR', 3: 'KeyE', 4: 'Tab', 5: 'KeyF', 6: 'aim', 7: 'fire', 8: 'KeyM', 9: 'pause', 10: 'sprint', 11: 'KeyG', 12: 'tap:ArrowUp', 13: 'KeyI', 14: 'KeyK', 15: 'KeyP' },
  drive: { 0: 'Space', 1: 'KeyC', 2: 'ShiftLeft', 3: 'KeyE', 4: 'Tab', 5: 'fire', 8: 'KeyM', 9: 'pause', 10: 'KeyH', 11: 'KeyV', 12: 'tap:ArrowUp', 13: 'KeyI', 14: 'KeyG', 15: 'KeyN' },
  wheel: { 0: 'Enter', 1: 'Escape', 3: 'KeyF', 4: 'Tab', 5: 'KeyE', 14: 'BracketLeft', 15: 'BracketRight', 12: 'ArrowUp', 13: 'ArrowDown' },
  menu: { 0: 'Enter', 1: 'back', 2: 'KeyR', 3: 'Space', 4: 'BracketLeft', 5: 'BracketRight', 8: 'KeyM', 9: 'pause', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' },
};
const REPEAT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'BracketLeft', 'BracketRight']); // (held in a menu: steps again)

let ctx = null;
const st = { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0, at: -1e9, idx: -1 };
const held = new Map(); // button -> { code, t (repeat clock) }
let stickDir = '', stickT = 0, sprintOn = false, assistT = 0, assistTgt = null;

// ctx: { mode(), locked(), exitLock(), fire(down), aim(down), wheelAim(x, y), targets() -> [{ x, y, z, player }], los(x, y, z),
//   eye() -> { x, y, z, yaw }, back() -> 'Backspace' | 'Escape' }
export function initGamepad(c) { ctx = c; addEventListener('gamepadconnected', (e) => { if (st.idx < 0) st.idx = e.gamepad.index; }); }
// a controller was used in the last 20 s: firing and aiming work without the mouse grabbed
export const active = () => performance.now() - st.at < 20000;
export const sticks = () => st;
const dz = (v) => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));

function send(code, down, repeat = false) {
  try { dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: keyOf(code), bubbles: true, cancelable: true, repeat })); } catch { /* old browser */ }
}
function pad() {
  const list = navigator.getGamepads ? navigator.getGamepads() : [];
  if (!list) return null;
  if (st.idx >= 0 && list[st.idx]?.connected) return list[st.idx];
  for (const g of list) if (g && g.connected && g.buttons?.length >= 12) { st.idx = g.index; return g; }
  return null;
}
function down(b, act, mode) {
  if (act === 'pause') { if (ctx.locked()) ctx.exitLock(); else { send('Escape', true); send('Escape', false); } return 'pause'; }
  if (act === 'fire') { ctx.fire(true); return act; }
  if (act === 'aim') { ctx.aim(true); return act; }
  if (act === 'sprint') { sprintOn = !sprintOn; send('ShiftLeft', sprintOn); return 'sprint'; }
  if (act === 'back') act = ctx.back();
  if (act.startsWith('tap:')) { const c = act.slice(4); send(c, true); send(c, false); return 'tap'; }
  send(act, true);
  return act;
}
function up(act) {
  if (act === 'fire') ctx.fire(false);
  else if (act === 'aim') ctx.aim(false);
  else if (act !== 'pause' && act !== 'sprint' && act !== 'tap') send(act, false);
}
// once a frame, before the game reads its input. dt: real seconds
export function poll(dt) {
  if (!ctx) return;
  const g = pad();
  if (!g) { if (held.size) { for (const h of held.values()) up(h.code); held.clear(); } st.lx = st.ly = st.rx = st.ry = st.lt = st.rt = 0; return; }
  const mode = ctx.mode(), map = MAP[mode] || {};
  const ax = g.axes || [];
  st.lx = dz(ax[0] || 0); st.ly = dz(ax[1] || 0); st.rx = dz(ax[2] || 0); st.ry = dz(ax[3] || 0);
  const bv = (i) => { const b = g.buttons[i]; return !b ? 0 : typeof b === 'object' ? (b.value || (b.pressed ? 1 : 0)) : b; };
  st.lt = bv(6); st.rt = bv(7);
  let used = Math.abs(st.lx) + Math.abs(st.ly) + Math.abs(st.rx) + Math.abs(st.ry) > 0 || st.lt > 0.1 || st.rt > 0.1;
  for (let i = 0; i < Math.min(16, g.buttons.length); i++) {
    const on = bv(i) > (i === 6 || i === 7 ? 0.35 : 0.5), h = held.get(i);
    if (on) used = true;
    if (on && !h) { const act = map[i]; if (act) held.set(i, { code: down(i, act, mode), t: 0.42 }); else held.set(i, { code: '', t: 0 }); }
    else if (!on && h) { held.delete(i); if (h.code) up(h.code); }
    else if (on && h && h.code && REPEAT.has(h.code) && mode !== 'foot' && mode !== 'drive') { h.t -= dt; if (h.t <= 0) { h.t = 0.12; send(h.code, true, false); send(h.code, false); } }
  }
  if (sprintOn && Math.hypot(st.lx, st.ly) < 0.3) { sprintOn = false; send('ShiftLeft', false); } // (sprint lasts while you keep the stick pushed)
  if (sprintOn && mode !== 'foot') { sprintOn = false; send('ShiftLeft', false); }
  if (used) st.at = performance.now();
  // the left stick in a menu: a flick steps like the d-pad (held: steps again)
  if (mode === 'menu') {
    const d = st.ly < -0.6 ? 'ArrowUp' : st.ly > 0.6 ? 'ArrowDown' : st.lx < -0.6 ? 'ArrowLeft' : st.lx > 0.6 ? 'ArrowRight' : '';
    if (d && d !== stickDir) { send(d, true); send(d, false); stickT = 0.42; } else if (d) { stickT -= dt; if (stickT <= 0) { stickT = 0.12; send(d, true); send(d, false); } }
    stickDir = d;
  } else stickDir = '';
  if (mode === 'wheel') { const x = st.rx || st.lx, y = st.ry || st.ly; if (Math.hypot(x, y) > 0.5) ctx.wheelAim(x, y); }
}
// how far walking / steering the left stick and the triggers push: { fwd, side } (on foot: the stick; driving: RT - LT
// and the stick across)
export function move(mode) {
  if (!active()) return { fwd: 0, side: 0 };
  return mode === 'drive' ? { fwd: st.rt - st.lt, side: st.lx } : { fwd: -st.ly, side: st.lx };
}
// the right stick turning the camera this frame: { yaw, pitch } in radians, with the aim assist on foot.
// aiming: LT held on foot. sens: the game's sensitivity setting (1 = default)
export function look(dt, aiming, sens = 1) {
  if (!active() || (!st.rx && !st.ry)) return assistPull(dt, aiming, 0);
  const curve = (v) => Math.sign(v) * v * v; // (fine control near the middle)
  let k = (aiming ? 1.5 : 3.2) * sens * dt;
  const near = aiming ? assistTarget() : null;
  if (near?.player) k *= 0.7; // a player near the crosshair: only a slowdown, never a pull
  else if (near) k *= 0.8;
  const r = assistPull(dt, aiming, 1);
  return { yaw: -curve(st.rx) * k + r.yaw, pitch: curve(st.ry) * k * 0.7 + r.pitch };
}
// the light pull: aiming with the stick moving or not, an NPC or cop within ~6 degrees of the crosshair draws the aim
// a little towards it (a third of the way a second); players never
function assistTarget() {
  if (performance.now() - assistT < 100) return assistTgt;
  assistT = performance.now(); assistTgt = null;
  const e = ctx.eye(); if (!e) return null;
  let best = 0.11;
  for (const t of ctx.targets()) {
    const dx = t.x - e.x, dz2 = t.z - e.z, d = Math.hypot(dx, dz2);
    if (d < 1.5 || d > 55) continue;
    let off = Math.atan2(dx, dz2) - e.yaw; off = Math.atan2(Math.sin(off), Math.cos(off));
    if (Math.abs(off) < best && ctx.los(t.x, t.y, t.z)) { best = Math.abs(off); assistTgt = t; }
  }
  return assistTgt;
}
function assistPull(dt, aiming, moving) {
  if (!aiming || !active()) return { yaw: 0, pitch: 0 };
  const t = assistTarget();
  if (!t || t.player) return { yaw: 0, pitch: 0 };
  const e = ctx.eye(); let off = Math.atan2(t.x - e.x, t.z - e.z) - e.yaw; off = Math.atan2(Math.sin(off), Math.cos(off)); // (worked out now: the cached target's spot, the camera as it is)
  if (Math.abs(off) > 0.14) return { yaw: 0, pitch: 0 };
  return { yaw: off * Math.min(1, dt * (moving ? 2.2 : 1.4)) * 0.45, pitch: 0 };
}
// the buttons, for the Controls panel and tests
export const MAPPING = MAP;
