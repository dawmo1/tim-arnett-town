// Dynamic resolution: when frames keep missing 60 fps because the GPU can't keep up, the render resolution drops a
// step (90%, 80%, 72% of the quality's pixel ratio); after a good while of on-time frames it tries a step back up, and
// if that brings the misses back it steps down again and waits longer before the next try (hysteresis).
// - Frames that are slow because of the game's own code (CPU) don't count: a smaller picture wouldn't help them.
// - If even the lowest step doesn't make frames any faster (the browser holds the page at 30 fps on battery, say),
//   it goes back to where it started and leaves it alone for a minute (then two, four...).
// - Auto quality (main.js watchFps) only drops a whole level once this is at its lowest step (or has given up).
const STEPS = [1, 0.9, 0.8, 0.72];
const TARGET = 1 / 60; // s: a 120 Hz screen doesn't make it chase 120
const WINDOW = 1.5; // s of frames judged together
let on = true, base = 1, step = 0, apply = null;
let winT = 0, winN = 0, winMiss = 0, goodT = 0, holdT = 0, probeWait = 8, probing = false, coolT = 0, coolWait = 60;
let fall = null; // while stepping down: { from: step, mean: frame time } where it started

export function initDynRes(fn) { apply = fn; }
export function setDynResOn(v) { on = !!v; if (!on && step) set(0); }
// the quality level's own pixel ratio (main.js applyQuality, which applies it itself): start again from full size
export function setDynResBase(pr) { base = pr; step = 0; probing = false; fall = null; coolT = 0; coolWait = 60; probeWait = 8; reset(); }
export const dynResAtLowest = () => !on || step === STEPS.length - 1 || coolT > 0;
export const dynResScale = () => STEPS[step];
function reset() { winT = winN = winMiss = 0; goodT = 0; holdT = 1; }
function set(i) { step = i; reset(); apply?.(base * STEPS[step]); }

// once a frame: dt = time since the last frame (s), cpu = time the game's own code took this frame (s)
export function dynResFrame(dt, cpu) {
  if (!on || !apply || dt <= 0) return;
  if (coolT > 0) coolT -= dt;
  if (dt > 0.25) return; // (a tab switch or a load, not a frame)
  if (holdT > 0) { holdT -= dt; return; } // just resized: let it settle
  const late = dt > TARGET * 1.45 && cpu < TARGET * 0.8;
  winT += dt; winN++; if (late) winMiss++;
  goodT = late ? 0 : goodT + dt;
  if (winT < WINDOW) return;
  const missRate = winMiss / winN, mean = winT / winN;
  winT = winN = winMiss = 0;
  if (missRate > 0.25) {
    if (coolT > 0) return;
    if (step < STEPS.length - 1) {
      if (probing) probeWait = Math.min(120, probeWait * 2); // the step up didn't hold: wait longer before the next try
      probing = false;
      if (!fall) fall = { from: step, mean };
      set(step + 1);
    } else if (fall && mean > fall.mean * 0.95) { // all the way down and frames are no faster: it isn't the resolution
      const from = fall.from; fall = null; coolT = coolWait; coolWait = Math.min(600, coolWait * 2); set(from);
    }
    return;
  }
  fall = null;
  if (probing && missRate < 0.05) { probing = false; probeWait = Math.max(8, probeWait * 0.75); }
  if (step > 0 && !probing && goodT > probeWait) { probing = true; set(step - 1); }
}
