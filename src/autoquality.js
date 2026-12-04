// Auto graphics quality (Settings: Auto, the default). Three steps:
// 1. Before anything is built: a first pick from what the browser says about the device: the graphics chip's name,
//    CPU cores, memory, the largest texture it takes, a ChromeOS user agent. Intel UHD / HD, phone and ARM chips
//    (Mali, Adreno, PowerVR) and software rendering (SwiftShader) start on Low; Apple M-series and separate NVIDIA /
//    AMD cards may start on High; the rest on Medium.
// 2. Behind the loading screen: a quick test (well under a second) of the CPU (the kind of matrix maths the game
//    does every frame) and the GPU (a few lit full-screen layers drawn off screen) to confirm or lower that pick.
// 3. In play (main.js watchFps -> autoFrame): a level down soon after frames stay slow (dynamic resolution goes first
//    unless the CPU is the bottleneck); a careful step up only after minutes of headroom, and a level that had to be
//    dropped again becomes this device's ceiling. Whatever it settles on is remembered for this device
//    (localStorage 'tat-auto'), so the next visit starts there instead of starting high and dropping.
import * as THREE from 'three';

const KEY = 'tat-auto', LEVELS = ['low', 'medium', 'high'];
const lv = (q) => Math.max(0, LEVELS.indexOf(q));
const NAME = { low: 'Low', medium: 'Medium', high: 'High' };

export function deviceInfo(renderer) {
  const gl = renderer.getContext();
  let gpu = '';
  try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || ''); } catch { /* blocked */ }
  const nav = navigator, ua = nav.userAgent || '';
  return {
    gpu, maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0,
    cores: nav.hardwareConcurrency || 0, mem: nav.deviceMemory || 0, // (deviceMemory: Chrome only, in GB, capped at 8)
    cros: /\bCrOS\b/.test(ua), mobile: /Android|iPhone|iPad|Mobile/i.test(ua),
    px: Math.round(screen.width * screen.height * Math.min(2, devicePixelRatio || 1) ** 2),
  };
}

// what kind of graphics chip the renderer string names: [best level it suits, why]
function gpuClass(g) {
  const s = g.toLowerCase();
  if (!s) return ['medium', ''];
  if (/swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/.test(s)) return ['low', 'software graphics, no graphics chip in use'];
  if (/mali|adreno|powervr|videocore|vivante|img tec|tegra/.test(s)) return ['low', 'a phone or ARM Chromebook graphics chip'];
  if (/geforce mx|mx\d{3}/.test(s)) return ['medium', 'an entry-level NVIDIA chip'];
  if (/nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|firepro|radeon r9|intel.*arc|\barc a\d/.test(s)) return ['high', 'a gaming graphics card'];
  if (/apple m\d|apple gpu/.test(s)) return ['high', 'an Apple graphics chip'];
  if (/iris/.test(s)) return ['medium', 'an Intel Iris graphics chip'];
  if (/intel/.test(s)) return ['low', 'a Chromebook-class Intel graphics chip'];
  if (/radeon|amd/.test(s)) return ['medium', 'AMD laptop graphics'];
  return ['medium', ''];
}

// Step 1: from hints only. Returns { level, why }.
export function hardwareGuess(info) {
  let [level, why] = gpuClass(info.gpu);
  const cap = (q, w) => { if (lv(q) < lv(level)) { level = q; why = w; } };
  if (info.maxTex && info.maxTex < 8192) cap('low', 'an older graphics chip');
  if (info.cores && info.cores <= 2) cap('low', `a ${info.cores}-core processor`);
  else if (info.cores && info.cores <= 4) cap('medium', `a ${info.cores}-core processor`);
  if (info.mem && info.mem <= 2) cap('low', `${info.mem} GB of memory`);
  else if (info.mem && info.mem <= 4) cap('medium', `${info.mem} GB of memory`);
  if (info.cros) { cap('medium', 'a Chromebook'); if ((info.cores && info.cores <= 4) || (info.mem && info.mem <= 4)) cap('low', 'a Chromebook'); }
  if (info.mobile) cap('low', 'a phone or tablet');
  if (level === 'high' && info.px > 6e6 && !/gaming/.test(why)) cap('medium', 'a very sharp screen');
  return { level, why: why || 'this device' };
}

// Step 2: the quick test. CPU: about what one frame's matrix updates cost (~2-3 ms on a recent laptop core, 4-6x that
// on a throttled Chromebook). GPU: 6 lit, overlapping full-screen layers at the Medium resolution, timed to the
// finish with a pixel read-back (a weak chip takes 10 ms+, software rendering far longer).
function cpuTest() {
  const a = new THREE.Matrix4(), b = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), e = new THREE.Euler();
  const t0 = performance.now();
  for (let i = 0; i < 12000; i++) { e.set(i * 0.001, i * 0.002, 0); q.setFromEuler(e); p.set(i, 0, -i); a.compose(p, q, s); b.multiplyMatrices(a, b); }
  return performance.now() - t0 + (b.elements[0] > 1e300 ? 1 : 0);
}
function gpuTest(renderer) {
  const w = Math.min(1600, Math.round(innerWidth * Math.min(1, devicePixelRatio || 1))), h = Math.min(900, Math.round(innerHeight * Math.min(1, devicePixelRatio || 1)));
  const rt = new THREE.WebGLRenderTarget(w, h), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  sc.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1)); const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(1, 2, 3); sc.add(sun);
  for (let k = 0; k < 4; k++) { const l = new THREE.PointLight(0xffaa66, 3, 5); l.position.set(k - 1.5, 0.5, 1); sc.add(l); }
  const geo = new THREE.PlaneGeometry(2, 2, 8, 8), mats = [];
  for (let i = 0; i < 6; i++) { const m = new THREE.MeshStandardMaterial({ color: 0x8899aa, roughness: 0.5, metalness: 0.2, transparent: true, opacity: 0.9 }); mats.push(m); const o = new THREE.Mesh(geo, m); o.position.z = -1 - i * 0.1; sc.add(o); }
  cam.position.z = 1;
  const px = new Uint8Array(4), prevRT = renderer.getRenderTarget(), prevTM = renderer.toneMapping;
  const frame = () => { renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.readRenderTargetPixels(rt, 0, 0, 1, 1, px); };
  let ms = Infinity;
  try {
    frame(); // (compiles the shader)
    const times = [];
    for (let i = 0; i < 5; i++) { const t = performance.now(); frame(); times.push(performance.now() - t); if (times[times.length - 1] > 80) break; }
    times.sort((x, y) => x - y); ms = times[times.length >> 1];
  } catch { /* lost context etc.: no answer */ }
  renderer.setRenderTarget(prevRT); renderer.toneMapping = prevTM;
  rt.dispose(); geo.dispose(); for (const m of mats) m.dispose();
  return { ms, w, h };
}

let state = null; // { level, why, info, cpu, gpu, cap, from }
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, gpu: state.info.gpu, level: state.level, why: state.why, cap: state.cap, capT: state.capT || 0, t: Date.now() })); } catch { /* private mode */ } };
const CAP_DAYS = 3; // a ceiling learned from a failed step up is tried again after this long (a bad moment shouldn't stick forever)

// The first pick (sync, from hints or what this device settled on last time).
export function firstPick(renderer) {
  const info = deviceInfo(renderer), g = hardwareGuess(info), mem = load();
  state = { info, hint: g.level, level: g.level, why: g.why, cap: 'high', remembered: false, tested: false };
  if (mem && mem.v === 1 && mem.gpu === info.gpu && LEVELS.includes(mem.level)) {
    state.level = mem.level; state.why = mem.why || g.why; state.remembered = true;
    if (LEVELS.includes(mem.cap) && Date.now() - (mem.capT || 0) < CAP_DAYS * 864e5) { state.cap = mem.cap; state.capT = mem.capT; }
  }
  return state;
}
// The quick test, once per device (a remembered level skips it). Returns the level to build the world with.
export async function confirmPick(renderer) {
  if (!state || state.remembered) return state;
  await new Promise((r) => setTimeout(r, 0)); // (let the loading screen paint first)
  const cpu = Math.min(cpuTest(), cpuTest()), gpu = gpuTest(renderer);
  state.cpu = +cpu.toFixed(1); state.gpu = gpu.ms === Infinity ? null : +gpu.ms.toFixed(1); state.tested = true;
  let level = state.level, why = state.why;
  const down = (q, w) => { if (lv(q) < lv(level)) { level = q; why = w; } };
  if (cpu > 14) down('low', 'a slow processor'); else if (cpu > 7) down('medium', 'a modest processor');
  if (!(gpu.ms < 14)) down('low', why && level === 'low' ? why : 'a slow graphics chip'); else if (gpu.ms > 5) down('medium', 'a mid-range graphics chip');
  // an unknown chip that's clearly quick on both counts may go up to High
  if (level === 'medium' && state.hint === 'medium' && !gpuClass(state.info.gpu)[1] && gpu.ms < 2 && cpu < 3.5 && !(state.info.cores && state.info.cores <= 4) && !(state.info.mem && state.info.mem <= 4)) { level = 'high'; why = 'a fast graphics chip'; }
  state.level = level; state.why = why;
  save();
  return state;
}
export const autoState = () => state;
export const autoNote = () => state ? `Auto: ${NAME[state.level]}${state.why ? ` (${state.from ? state.from + ', ' : ''}${state.why})` : ''}` : '';

// ---------- in play ----------
// Called once a frame while playing on Auto with the frame time and the game code's own time (s). Returns a new
// level when it should change, else null. dynLow: dynamic resolution is at its lowest step (or off / given up).
const WIN = 3; // s per verdict
let winT = 0, frames = [], cpuSum = 0, slowWins = 0, goodT = 0, probeAt = -1, probeWait = 150, settledT = 0, clock = 0;
export function resetAutoWatch() { winT = 0; frames = []; cpuSum = 0; slowWins = 0; goodT = 0; }
export function autoFrame(dt, cpu, dynLow, dynFull) {
  if (!state || dt <= 0 || dt > 0.5) return null;
  clock += dt; winT += dt; frames.push(dt); cpuSum += cpu;
  if (winT < WIN) return null;
  const sorted = frames.sort((a, b) => a - b), med = sorted[sorted.length >> 1], fps = 1 / med, cpuShare = cpuSum / frames.length / med;
  winT = 0; frames = []; cpuSum = 0;
  const L = lv(state.level);
  // slow: under ~27 fps for two verdicts in a row (6 s), or under 18 fps once; the GPU's share waits for dynamic resolution
  const slow = fps < 27, verySlow = fps < 18, cpuBound = cpuShare > 0.6;
  slowWins = slow ? slowWins + 1 : 0;
  if (L > 0 && (slowWins >= 2 || verySlow) && (dynLow || cpuBound)) {
    if (probeAt >= 0 && clock - probeAt < 60) { state.cap = state.level === 'high' ? 'medium' : 'low'; state.capT = Date.now(); probeWait = Math.min(1200, probeWait * 2); } // the step up didn't hold
    probeAt = -1; slowWins = 0; goodT = 0; settledT = 0;
    state.from = `lowered from ${NAME[state.level]}`; state.level = LEVELS[L - 1]; state.why = cpuBound ? 'the processor was struggling' : 'the graphics chip was struggling';
    save();
    return state.level;
  }
  // headroom: 55+ fps with the game code using under 45 % of the frame and full resolution, for minutes on end
  goodT = fps >= 55 && cpuShare < 0.45 && dynFull ? goodT + WIN : 0;
  if (probeAt >= 0 && clock - probeAt > 60) probeAt = -1; // the step up held
  settledT += WIN;
  if (settledT >= 60 && settledT < 60 + WIN) save(); // a minute on this level: what this device settled on
  if (L < 2 && L < lv(state.cap) && goodT >= probeWait && probeAt < 0) {
    goodT = 0; probeAt = clock; settledT = 0;
    state.from = `raised from ${NAME[state.level]}`; state.level = LEVELS[L + 1]; state.why = 'the game had room to spare';
    save();
    return state.level;
  }
  return null;
}
