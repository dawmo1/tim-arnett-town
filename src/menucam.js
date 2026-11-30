// The main menu's live backdrop: slow cinematic flights over real Quad Cities spots, with dips to black between
// them (the next spot's streets build behind the black), and the GTA-style "switch" rise into the sky when you press
// Play. main.js drives it once a frame and streams the city around `focus`.
const ease = (k) => 0.5 - Math.cos(Math.PI * Math.min(1, Math.max(0, k))) / 2; // ease in-out (sine)
const easeIn = (k) => k * k * k;
// Shots: f = the spot the city streams around, a -> b = [camera x, y, z, look x, y, z] at the start and the end.
// Map metres: x east, z south; the river is at y ~0, downtown streets at 4-12 m.
export const SHOTS = [
  { name: 'Downtown Davenport', sub: 'Iowa', f: [-40, 120], fov: 36, dur: 12,
    a: [40, 16, 690, 120, 34, 160], b: [250, 20, 680, 210, 34, 160] },
  { name: 'The Arnett Belle', sub: 'Riverfront, Davenport', f: [380, 380], fov: 46, dur: 11,
    a: [420, 9, 610, 520, 8, 500], b: [640, 11, 590, 520, 8, 500] },
  { name: 'The Skybridge', sub: 'River Drive, Davenport', f: [230, 340], fov: 52, dur: 10,
    a: [330, 24, 470, 225, 16, 380], b: [320, 30, 330, 225, 14, 420] },
  { name: 'Government Bridge', sub: 'Davenport to Arsenal Island', f: [950, 480], fov: 50, dur: 12,
    a: [1130, 30, 370, 900, 12, 540], b: [1070, 22, 440, 880, 12, 610] },
  { name: 'I-74 Bridge', sub: 'Bettendorf, Iowa to Moline, Illinois', f: [5500, 300], fov: 46, dur: 12,
    a: [5230, 14, 690, 5500, 34, 455], b: [5300, 20, 760, 5520, 36, 455] },
  { name: 'Isle Casino', sub: 'Bettendorf', f: [5700, 160], fov: 48, dur: 10,
    a: [5760, 22, 330, 5870, 10, 40], b: [5900, 26, 330, 5870, 10, 40] },
  { name: 'Centennial Bridge', sub: 'Davenport to Rock Island', f: [-260, 640], fov: 48, dur: 12,
    a: [-60, 30, 990, -380, 22, 800], b: [-40, 42, 870, -430, 18, 680] },
];
const FADE_OUT = 0.5, FADE_IN = 0.9, WAIT_MAX = 4;

// GTA-style camera pulses: hold at heights[i] (slowly pushing in) for `hold` s, then a quick eased move to the next.
export function pulseHeight(t, heights, hold, move) {
  const n = heights.length, step = Math.min(n - 1, Math.floor(t / hold)), k = Math.min(1, (t - step * hold) / hold);
  const at = (s, kk) => heights[s] * (1 - 0.15 * kk);
  if (step === 0 || t - step * hold >= move) return at(step, k);
  const e = ease((t - step * hold) / move);
  return at(step - 1, 1) + (at(step, k) - at(step - 1, 1)) * e;
}

// ctx: { camera, ready(x, z, r) (the streets round a spot are built), black(on) (dip the screen), shot(s) (caption),
// whoosh(), still: prefers-reduced-motion }
export function createMenuCam(ctx) {
  const { camera } = ctx;
  const M = { focus: { x: SHOTS[0].f[0], z: SHOTS[0].f[1] }, i: 0, t: 0, state: 'play', w: 0, leaving: null, hover: null };
  const P = (s, k) => {
    const a = s.a, b = s.b, e = ctx.still ? 0.5 : ease(k);
    camera.position.set(a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e);
    camera.lookAt(a[3] + (b[3] - a[3]) * e, a[4] + (b[4] - a[4]) * e, a[5] + (b[5] - a[5]) * e);
    if (Math.abs(camera.fov - s.fov) > 0.01) { camera.fov = s.fov; camera.updateProjectionMatrix(); }
  };
  const next = () => (M.i + 1) % SHOTS.length;
  // frame the subject right of centre, in the gap between the list and the logo (wide layouts only)
  let viewKey = '';
  const offset = (k) => {
    const w = innerWidth, h = innerHeight, f = w > 820 && h > 520 ? 0.09 * k : 0, key = `${w}x${h}x${f.toFixed(3)}`;
    if (key === viewKey) return; viewKey = key;
    if (f) camera.setViewOffset(w, h, -f * w, 0, w, h); else camera.clearViewOffset();
  };
  M.start = () => { M.on = true; M.i = 0; M.t = 0; M.state = 'play'; P(SHOTS[0], 0); ctx.shot(SHOTS[0]); };
  M.update = (dt) => {
    if (M.hover) { // after Play: hang high over the spawn, looking straight down (where the spawn camera starts)
      offset(0); const h = 420; camera.position.set(M.hover.x, h, M.hover.z + h * 0.12); camera.lookAt(M.hover.x, 0, M.hover.z); M.focus = M.hover; return M.focus;
    }
    if (M.leaving) { // the switch: up into the sky in three pulses, looking down at where we were
      const L = M.leaving; L.t += dt;
      const step = Math.min(2, Math.floor(L.t / 0.55)); if (step !== L.step) { L.step = step; ctx.whoosh(); }
      const up = pulseHeight(L.t, [40, 150, 420], 0.55, 0.3), k = easeIn(Math.min(1, L.t / 1.2));
      offset(1 - Math.min(1, L.t / 0.8));
      camera.position.set(L.x + (L.gx - L.x) * k, L.y + up, L.z + (L.gz - L.z) * k);
      camera.lookAt(L.lx + (L.gx - L.lx) * k, L.ly * (1 - k), L.lz + (L.gz - 0.12 * up - L.lz) * k);
      return M.focus;
    }
    if (!M.on) { P(SHOTS[0], 0); return M.focus; } // behind the loading screen: hold the first shot
    offset(1);
    const s = SHOTS[M.i];
    M.t += dt;
    if (M.state === 'play') {
      P(s, M.t / s.dur);
      if (M.t >= s.dur - FADE_OUT) { M.state = 'out'; ctx.black(true); }
    } else if (M.state === 'out') {
      P(s, M.t / s.dur);
      if (M.t >= s.dur) { M.i = next(); const n = SHOTS[M.i]; M.focus = { x: n.f[0], z: n.f[1] }; M.state = 'wait'; M.w = 0; P(n, 0); }
    } else if (M.state === 'wait') {
      M.w += dt; P(s, 0);
      if (M.w > 0.25 && (ctx.ready(M.focus.x, M.focus.z, 260) || M.w > WAIT_MAX)) { M.state = 'play'; M.t = 0; ctx.black(false); ctx.shot(s); }
      else M.t = 0;
    }
    return M.focus;
  };
  // Play pressed: rise from the current shot (gx/gz: drift toward the middle of the view)
  M.leave = () => {
    const p = camera.position, d = camera.getWorldDirection(camera.position.clone().set(0, 0, 0));
    const look = { x: p.x + d.x * 120, y: Math.max(0, p.y + d.y * 120), z: p.z + d.z * 120 };
    M.leaving = { t: 0, step: -1, x: p.x, y: p.y, z: p.z, lx: look.x, ly: look.y, lz: look.z, gx: look.x, gz: look.z };
    ctx.black(false);
  };
  M.hoverOver = (x, z) => { M.hover = { x, z }; M.leaving = null; };
  M.FADE_IN = FADE_IN;
  return M;
}
