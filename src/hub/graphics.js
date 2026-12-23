// Everything that draws the picture: the renderer, the scene with its sky, sun and camera, post-processing, the graphics
// settings (quality, battery saver, frame limit, auto quality) and the shader warm-up behind the loading pictures. The
// renderer, scene, camera and composer are made as this module loads and exported; the few things it asks main.js for
// come through initGraphics as getters (C.playing), since main.js makes some of them later.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { gradedOutputPass } from '../grade.js'; // (also patches the fog chunks: main.js imports it before anything compiles)
import { propLook } from '../city/stream.js';
import * as W from '../world.js';
import { makeCharacter, randomLook, disposeCharacter, setProp } from '../character.js';
import { setReach } from '../people/folk.js';
import { walkers } from '../npc.js';
import { landmarkMats } from '../landmarks.js';
import { rhythmMats } from '../rhythmsite.js';
import * as interior from '../interiors.js';
import { sky as weather, view as fogView } from '../daynight.js';
import { buildCarMesh, crashedCar, freeCarMesh, setCarQuality, carWarmMats, carTypeCount, sweepCarTemplates } from '../carmodel.js';
import { setOccupantBudget } from '../occupants.js';
import { setLightQuality } from '../carlights.js';
import { setGunDetail } from '../character.js';
import * as sky from '../parachute.js';
import * as police from '../police.js';
import * as chase from '../chase.js';
import * as trailer from '../trailer.js';
import * as lockdam from '../lockdam.js';
import * as storms from '../storms.js';
import * as holidays from '../holidays.js';
import { precipMeshes } from '../precip.js';
import { puffMesh, setPuffQuality } from '../puffs.js';
import { bridgeLightMesh } from '../bridgelights.js';
import { treeWarm } from '../city/trees.js';
import { animalWarm } from '../animals.js';
import { warmMats as itemMats } from '../people/item.js';
import { warmMats as arsenalMats } from '../arsenal.js';
import { warmMats as airportMats, warmObjects as airportObjects, setQuality as airportQuality } from '../airport/index.js';
import { warmMats as bankMats } from '../heistbank.js';
import { warmMats as casinoBackMats } from '../heistcasino.js';
import { warmMats as shopMats, warmInst as shopInst } from '../walkin.js';
import { setBreakQuality } from '../breakables.js';
import * as fx from '../fx.js';
import * as vfx from '../vehfx.js';
import * as ui from '../ui.js';
import { initCompass, setCompassOn, setCompassRate } from '../compass.js';
import { drunkPass } from '../drunk.js';
import { STORY } from '../story/mode.js';
import { initShadowCache, placeSun } from '../shadowcache.js';
import { mats as bankHallMats } from '../bankhall.js';
import { initDynRes, setDynResBase, setDynResOn, dynResAtLowest, dynResScale } from '../dynres.js';
import { firstPick, autoState, autoNote, autoFrame, resetAutoWatch } from '../autoquality.js';
import * as drugs from '../drugs.js';
import { keepPrograms } from '../progkeep.js';
import * as perfStats from '../perfwatch.js';
import { M as cityMats } from '../city/mats.js';
import { setNamesRenderer } from '../city/names.js';
import * as act from '../activities/index.js';
import { ScenePass, CLEAN } from '../ao.js';
import { warmDoorway } from '../doorway.js';
import { warmInst as entryInst, warmLobby } from '../entrydoors.js';
import { loadSurfaces, warmSurf, setDetail } from '../matlib.js';
import { warmPartMats } from '../partmat.js'; // the guns' and the street props' material

let C; // (from main.js: initGraphics)
// ---------- renderer & scene ----------
export const canvas = document.getElementById('game');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
setNamesRenderer(renderer); // (shop / street name slots go up one by one: city/names.js)
keepPrograms(renderer); // (shaders compile once a session, never again for the next townsperson or car of a kind)
perfStats.initPerfWatch(renderer); // (draw calls, frame times and late shader compiles for the console's perf)
renderer.localClippingEnabled = true; // (landmarks.js setLandmarkCut: the Davenport Bank's doorway cut out of its model)
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap; // blurred, soft-edged shadows
export const scene = new THREE.Scene();
sky.initChute(scene);
// World matrices are worked out once a frame by sceneMatrices (matrices.js), before the frame is drawn, not by
// three.js inside render(): it skips what hasn't moved and what's hidden.
scene.matrixWorldAutoUpdate = false;
scene.background = new THREE.Color(0xa8def2);
scene.fog = new THREE.Fog(0xa8def2, 260, 1100);
{ // gradient sky dome + sun
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    // gradient + sun disk and glow + sunset band toward the sun + drifting clouds
    uniforms: { top: { value: new THREE.Color(0x2f8fe0) }, bottom: { value: new THREE.Color(0xa8def2) }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(0xffffff) },
      cloud: { value: 0 }, cloudCol: { value: new THREE.Color(0xffffff) }, time: { value: 0 }, sunVis: { value: 1 }, dusk: { value: 0 }, clouds: { value: 1 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }', // (at the far plane, drawn last of the solid things: only where there's sky to see)
    fragmentShader: `
      uniform vec3 top, bottom, sunDir, sunCol, cloudCol; uniform float cloud, time, sunVis, dusk, clouds; varying vec3 vD;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec3 d = normalize(vD); float h = d.y;
        vec3 col = mix(bottom, top, clamp(pow(max(h, 0.0), 0.55), 0.0, 1.0));
        float sd = max(dot(d, normalize(sunDir)), 0.0);
        // sunset: warm band hugging the horizon on the sun's side
        col += sunCol * dusk * pow(sd, 6.0) * (1.0 - smoothstep(0.0, 0.35, h)) * 0.8;
        col += sunCol * sunVis * (pow(sd, 400.0) * 6.0 + pow(sd, 24.0) * 0.35);
        if (clouds > 0.5 && h > 0.0) {
          vec2 uv = d.xz / (h + 0.12) * 1.6 + vec2(time * 0.006, time * 0.002);
          float c = n2(uv) * 0.55 + n2(uv * 2.3 + 7.0) * 0.3 + n2(uv * 5.1 + 3.0) * 0.15;
          float cov = mix(0.62, 0.28, cloud);
          float a = smoothstep(cov, cov + 0.22, c) * smoothstep(0.0, 0.18, h) * (0.55 + 0.45 * cloud);
          vec3 cc = cloudCol * (0.85 + 0.25 * c) + sunCol * pow(sd, 8.0) * 0.4 * sunVis;
          col = mix(col, cc, a);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = 9;
  scene.userData.sky = sky;
  scene.add(sky);
}
export const camera = new THREE.PerspectiveCamera(70, 1, 0.3, 1500);
export const hemi = new THREE.HemisphereLight(0xffffff, 0x99bb99, 2.3);
scene.add(hemi);
export const sun = new THREE.DirectionalLight(0xfff4e0, 2.6);
sun.position.set(80, 140, 40);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 300 });
sun.shadow.bias = -0.0005;
sun.shadow.radius = 7; sun.shadow.blurSamples = 12;
scene.add(sun, sun.target);
initShadowCache(renderer, scene, camera, sun);
const SUN_OFF = new THREE.Vector3(60, 120, 30);
export function followSun(x, y, z) {
  scene.userData.sky.position.set(x, y, z);
  placeSun(x, y, z, weather.sunDir, 150); // (snapped to a grid: the city's shadows are cached, shadowcache.js)
}
// Post-processing: bloom makes lamps, headlights, fire and windows glow; OutputPass applies tone mapping.
export const composer = new EffectComposer(renderer);
const plainPass = new RenderPass(scene, camera), richPass = new ScenePass(scene, camera); // (High and Ultra: contact shadows, edge smoothing: ao.js)
composer.addPass(plainPass); composer.addPass(richPass);
// clamp blown-out pixels (shiny glass/wet road at a grazing angle) before bloom spreads them into black squares
const clampPass = new ShaderPass({ uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv; ${CLEAN} void main() { gl_FragColor = clean(tDiffuse, vUv); }` });
composer.addPass(clampPass);
export const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.5, 0.88);
// three.js cuts its blur off at one sigma, still 60% strong there, so a small bright dot (a bulb, a wet glint) glowed as a
// square. The same reach with the curve falling to nothing at the edge: round.
for (const m of bloom.separableBlurMaterials) { const c = m.uniforms.gaussianCoefficients.value, n = c.length; for (let i = 0; i < n; i++) c[i] = Math.exp(-0.5 * (i / (n * 0.42)) ** 2); }
composer.addPass(bloom);
// Medium blurs its glow at a third of the screen size instead of half (about 2.3x fewer pixels through the bright
// pass and the five blur levels); its bright pass averages 4 taps so small lamps don't flicker between pixels.
let bloomScale = 1;
{ const size = bloom.setSize.bind(bloom), hp = bloom.materialHighPassFilter;
  hp.uniforms.uTexel = { value: new THREE.Vector2(1 / 512, 1 / 512) };
  hp.fragmentShader = `uniform sampler2D tDiffuse; uniform vec3 defaultColor; uniform float defaultOpacity; uniform float luminosityThreshold; uniform float smoothWidth; uniform vec2 uTexel; varying vec2 vUv;
    vec4 bright(vec2 uv) { vec4 texel = texture2D(tDiffuse, uv); float v = dot(texel.xyz, vec3(0.299, 0.587, 0.114));
      texel.rgb *= min(1.0, 14.0 / max(0.001, max(texel.r, max(texel.g, texel.b)))); // (one blown-out wet pixel isn't a lamp)
      return mix(vec4(defaultColor.rgb, defaultOpacity), texel, smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, v)); }
    void main() {
      #ifdef BOX4
        vec2 o = uTexel * 0.75; gl_FragColor = 0.25 * (bright(vUv - o) + bright(vUv + o) + bright(vUv + vec2(o.x, -o.y)) + bright(vUv + vec2(-o.x, o.y)));
      #else
        gl_FragColor = bright(vUv);
      #endif
    }`;
  hp.needsUpdate = true;
  bloom.setSize = (w, h) => { hp.uniforms.uTexel.value.set(1 / w, 1 / h); size(Math.max(2, Math.round(w * bloomScale)), Math.max(2, Math.round(h * bloomScale))); };
}
composer.addPass(drunkPass); // after bloom so the glow warps with the scene; disabled while sober
composer.addPass(drugs.drugPass); // the same for drugs (drugs.js); off unless you're high
composer.addPass(gradedOutputPass()); // tone mapping + sRGB + the colour grade (grade.js)
// ---------- settings (remembered in this browser only) ----------
export const settings = { quality: 'auto', sens: 1, volume: 0.9, sfxVol: 1, radioVol: 1, musicVol: 1, invertY: false, dynRes: true, compass: true, fps: 'auto', saver: 'auto' };
// Frame rate limit (Dain 2026-12-10: "absolutely draining my battery"): the game used to draw every frame the screen
// shows, 120 a second on a 120 Hz laptop. Auto = 60, or 30 on battery (where the browser says); 30 / 60 / Max.
// The pause menu draws at 20 at most whatever the setting.
// Battery saver (Dain 2026-12-21: "why the game drains battery so bad"): what costs the battery is the graphics chip, and
// Auto picks High on a Mac (1.5x the screen's pixels, full bloom, big shadows, 60 a second). Saver = 30 a second, no more
// than one pixel a screen point, Medium at most under Auto quality. Auto turns it on while unplugged where the browser
// says (Chrome, Edge; Safari and Firefox don't tell, so On is there for them). The menu draws nothing (30 is plenty for
// its streaming), and a game window that isn't focused (another app in front) runs at 30 too.
let battery = null;
const onBattery = () => !!battery && !battery.charging;
const saverOn = () => settings.saver === 'on' || (settings.saver !== 'off' && onBattery());
let saverWas = null;
function saverCheck() { const on = saverOn(); if (saverWas !== null && on !== saverWas) applyQuality(settings.quality === 'auto' ? autoState().level : settings.quality); saverWas = on; }
export function fpsCap() {
  const f = settings.fps;
  let cap = f === 'max' ? 0 : f === '30' ? 30 : f === '60' ? 60 : saverOn() ? 30 : 60;
  if (saverOn() && cap > 30) cap = 30; else if (saverOn() && !cap) cap = 30;
  if (!C.playing && !C.creator.active) cap = Math.min(cap || 30, 30); // (the menu draws nothing)
  else if (C.playing && !document.hasFocus()) cap = Math.min(cap || 30, 30);
  return C.paused && C.playing ? Math.min(cap || 20, 20) : cap;
}
try { Object.assign(settings, JSON.parse(localStorage.getItem('tat-settings') || '{}')); } catch { /* private mode etc. */ }
const saveSettings = () => { try { localStorage.setItem('tat-settings', JSON.stringify(settings)); } catch { /* ignore */ } };
export let activeQuality = 'medium';
// Low: no shadows/bloom, lower resolution, shorter view. High: sharper shadows, full resolution, contact shadows. Ultra (never
// picked by Auto: for a gaming graphics card): up to 2x pixels, smoothed edges, the longest view, detail and shadows.
export function applyQuality(q) {
  const saver = saverOn(); saverWas = saver;
  if (saver && q === 'high' && settings.quality === 'auto') q = 'medium';
  activeQuality = q;
  const ultra = q === 'ultra', rich = ultra || q === 'high', hq = ultra ? 'high' : q; // (hq: for the parts that know three levels)
  const dpr = window.devicePixelRatio || 1;
  let pr = q === 'low' ? Math.min(dpr, 0.75) : q === 'medium' ? Math.min(dpr, 1) : Math.min(dpr, ultra ? 2 : 1.5);
  plainPass.enabled = clampPass.enabled = !rich; richPass.set(rich, { samples: ultra ? 4 : 0, taps: ultra ? 14 : 9 });
  loadSurfaces(q); setDetail(q); setReach(q);
  if (saver) pr = Math.min(pr, 1);
  // the composer's own render targets follow too (they kept the pixel ratio from startup, so Low drew the scene as sharp as High)
  renderer.setPixelRatio(pr); composer.setPixelRatio(pr); setDynResBase(pr);
  const shadowsWere = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = q !== 'low';
  const size = ultra ? 4096 : rich ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; } // (the size is a uniform: no shader changes)
  // shadows on or off changes the receiving materials' shaders, so they recompile; Medium <-> High only changes the map's
  // size, and marking every receiver then recompiled a hundred programs at once (a long freeze when auto quality stepped)
  if (shadowsWere !== renderer.shadowMap.enabled) scene.traverse((o) => { if (o.material && o.material.needsUpdate !== undefined && o.receiveShadow) o.material.needsUpdate = true; });
  bloom.enabled = q !== 'low';
  vfx.setVehFxQuality(hq); setPuffQuality(q); airportQuality(q);
  bloomScale = q === 'medium' ? 2 / 3 : 1;
  const hp = bloom.materialHighPassFilter, box = bloomScale < 1;
  if (!!hp.defines.BOX4 !== box) { if (box) hp.defines.BOX4 = 1; else delete hp.defines.BOX4; hp.needsUpdate = true; }
  weather.moonShadows = rich;
  setLightQuality(q, settings.quality === 'auto' && q === 'medium' ? 'high' : hq); setCarQuality(hq);
  setOccupantBudget(q === 'low' ? 4 : q === 'medium' ? 10 : 16);
  setCompassRate(q === 'low' ? 66 : 0);
  scene.userData.sky.material.uniforms.clouds.value = q === 'low' ? 0 : 1;
  // view distance + how much of the city is built in full detail
  viewFar = q === 'low' ? 900 : q === 'medium' ? 1500 : ultra ? 3200 : 2200; liftView(liftH + 60, true);
  W.setDetailRadius(q === 'low' ? 260 : q === 'medium' ? 400 : ultra ? 640 : 520);
  W.setPropQuality(q); setBreakQuality(hq); setGunDetail(q, camera);
  resize();
  const note = document.getElementById('qualityNote');
  if (note) note.textContent = settings.quality === 'auto' ? autoNote() : q === 'ultra' ? 'Ultra: for a gaming graphics card. Uses the most battery.' : '';
}
function initSettingsUi() {
  const qb = document.getElementById('qualityBtns');
  const mark = () => { for (const b of qb.querySelectorAll('button')) b.classList.toggle('on', b.dataset.q === settings.quality); };
  qb.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; settings.quality = b.dataset.q; saveSettings(); mark(); applyQuality(b.dataset.q === 'auto' ? autoState().level : b.dataset.q); });
  const sens = document.getElementById('sensSlider'), vol = document.getElementById('volSlider'), inv = document.getElementById('invertY');
  sens.value = settings.sens; vol.value = settings.volume; inv.checked = settings.invertY;
  const show = () => { document.getElementById('sensOut').textContent = Number(settings.sens).toFixed(2) + '×'; document.getElementById('volOut').textContent = Math.round(settings.volume * 100) + '%'; };
  sens.addEventListener('input', () => { settings.sens = +sens.value; saveSettings(); show(); });
  vol.addEventListener('input', () => { settings.volume = +vol.value; fx.setVolume(settings.volume); saveSettings(); show(); });
  // Effects, Radio and Music under it: each its own share of the volume
  for (const [id, key, bus] of [['sfxSlider', 'sfxVol', 'sfx'], ['radioSlider', 'radioVol', 'radio'], ['musicSlider', 'musicVol', 'music']]) {
    const e = document.getElementById(id), o = document.getElementById(id + 'Out'); if (!e) continue; // (a stale cached page)
    const put = () => { o.textContent = Math.round(settings[key] * 100) + '%'; fx.setMix({ [bus]: settings[key] }); };
    e.value = settings[key]; put(); e.addEventListener('input', () => { settings[key] = +e.value; saveSettings(); put(); });
  }
  inv.addEventListener('change', () => { settings.invertY = inv.checked; saveSettings(); });
  const dyn = document.getElementById('dynRes');
  if (dyn) { dyn.checked = settings.dynRes !== false; dyn.addEventListener('change', () => { settings.dynRes = dyn.checked; setDynResOn(dyn.checked); saveSettings(); }); }
  setDynResOn(settings.dynRes !== false);
  const cmp = document.getElementById('compassOn'); // the compass strip at the top of the screen (src/compass.js)
  if (cmp) { cmp.checked = settings.compass !== false; cmp.addEventListener('change', () => { settings.compass = cmp.checked; setCompassOn(cmp.checked); saveSettings(); }); }
  initCompass(ui.el.hud); setCompassOn(settings.compass !== false);
  const fb = document.getElementById('fpsBtns'), fnote = document.getElementById('fpsNote');
  const markF = () => {
    for (const b of fb.querySelectorAll('button')) b.classList.toggle('on', b.dataset.f === (settings.fps || 'auto'));
    if (fnote) fnote.textContent = settings.fps === 'auto' || !settings.fps ? (saverOn() ? 'Battery saver: 30 frames a second.' : '60 frames a second (30 with the battery saver).') : settings.fps === 'max' ? 'As fast as your screen goes: uses the most battery.' : '';
  };
  if (fb) { fb.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; settings.fps = b.dataset.f; saveSettings(); markF(); }); markF(); setInterval(markF, 5000); }
  const sb = document.getElementById('saverBtns'), snote = document.getElementById('saverNote');
  const markS = () => {
    for (const b of sb.querySelectorAll('button')) b.classList.toggle('on', b.dataset.s === (settings.saver || 'auto'));
    if (snote) snote.textContent = (saverOn() ? 'On now: ' : '') + (settings.saver === 'on' ? '30 frames a second, a little less sharp, lighter effects.' : settings.saver === 'off' ? 'Off: the full look even on battery.' : battery ? (onBattery() ? '30 frames a second, a little less sharp, lighter effects while unplugged.' : 'Turns on by itself when you unplug.') : "This browser doesn't say when you're on battery: pick On to save power.");
  };
  if (sb) { sb.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; settings.saver = b.dataset.s; saveSettings(); saverCheck(); markS(); markF(); }); markS(); setInterval(markS, 5000); }
  mark(); show(); fx.setVolume(settings.volume);
}
// Auto quality (autoquality.js): a level down when frames stay slow (after dynamic resolution, unless the CPU is the
// bottleneck), a careful step up after minutes of headroom. dt: the frame's real length, cpu: the game's own time (s).
let fpsWarm = 0;
export function restartFpsWatch() { fpsWarm = 0; resetAutoWatch(); } // (back from a hidden tab: no giant first frame, and the watcher waits)
export function watchFps(dt, cpu) {
  if (settings.quality !== 'auto' || C.paused || !C.playing || document.hidden) return;
  fpsWarm += dt; if (fpsWarm < 4) return; // (just started, back from a tab or a loading screen)
  const q = autoFrame(dt, cpu, dynResAtLowest(), dynResScale() === 1);
  if (q && q !== activeQuality) { applyQuality(q); fpsWarm = 0; resetAutoWatch(); }
}

// The higher you are the further you see: from a jet at 4,000 ft the ground used to be past the far plane (just haze under
// you on Low). What's out there is cheap: the ground patches (city/farground.js) and the far blocks.
let viewFar = 1500, liftH = 0;
export function liftView(h, now = false) {
  liftH = Math.max(0, h - 60); const far = Math.min(Math.max(viewFar, 5200), viewFar + liftH * 2.6);
  if (!now && Math.abs(far - camera.far) < camera.far * 0.015) return;
  camera.far = far; camera.updateProjectionMatrix(); scene.userData.sky.scale.setScalar(far * 0.9); fogView.near = far * 0.2; fogView.far = far * 0.88;
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight);
  bloom.resolution.set(innerWidth / 2, innerHeight / 2);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}

// Compile the shaders that otherwise first show up mid-game (landmark models, explosions, fire, blood, glass, the city's
// own materials a tile only uses now and then, like graffiti) while the loading art is up, so the first landmark or
// gunfight doesn't hitch.
// which of the two a material is really used with (its own program key says what it is); one we can't tell gets both
const colourBoxes = (m, g3, g4) => { const k = m.customProgramCacheKey(); return /^(lm[A-Z]|chase|facade|street|terrain|partmat)/.test(k) ? [g4] : /^(surf|deck|paint|farcar|farDiscard|houseGlow|tree)/.test(k) || /^fit:/.test(m.name) ? [g3] : [g3, g4]; };
// Low draws straight to the screen (tone mapped in each material's shader) instead of into the composer's buffer: other
// programs. The warm-up has to aim at the same place, or all of it is for nothing and everything compiles again in play.
export const drawsDirect = () => activeQuality === 'low';
let copyTex = null; const copyAt = new THREE.Vector2(0, 0), copySize = new THREE.Vector2();
export function drawScene() {
  if (!drawsDirect()) { composer.render(); return; }
  renderer.setRenderTarget(null); renderer.render(scene, camera);
  // drunk or high on Low: the finished picture is copied and warped, so the scene keeps the programs it already has
  for (const p of [drunkPass, drugs.drugPass]) if (p.enabled) {
    renderer.getDrawingBufferSize(copySize);
    if (!copyTex || copyTex.image.width !== copySize.x || copyTex.image.height !== copySize.y) { copyTex?.dispose(); copyTex = new THREE.FramebufferTexture(copySize.x, copySize.y); copyTex.minFilter = copyTex.magFilter = THREE.LinearFilter; }
    renderer.copyFramebufferToTexture(copyAt, copyTex); p.uniforms.tDiffuse.value = copyTex; p.fsQuad.material = p.material; p.fsQuad.render(renderer);
  }
}
export function prewarmShaders() {
  const g = new THREE.Group(), geo = new THREE.BoxGeometry(0.01, 0.01, 0.01);
  // vertex-coloured materials get a box with RGB and one with RGBA colours too: three.js compiles a separate program
  // when the colours carry alpha (the landmark and region models' Blender colours do), so the bare box missed them
  const geo3 = geo.clone(), geo4 = geo.clone(), nv = geo.attributes.position.count;
  geo3.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(nv * 3).fill(1), 3));
  geo4.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(nv * 4).fill(1), 4));
  // (also the built-on-demand places: the walk-in shops and the casino, the bank's front, hall and vault, the casino's
  // back of house and the Arsenal base: each compiled its materials as you first walked up to it)
  const built = [...warmSurf(), ...warmDoorway(), ...warmPartMats(), ...interior.warmMats(), ...rhythmMats(), ...shopMats(), ...bankMats(), ...Object.values(bankHallMats()), ...casinoBackMats(), ...arsenalMats(), ...itemMats(), ...chase.warmMats(), police.spikeMaterial(), ...trailer.warmMats(), ...lockdam.warmMats(), ...storms.warmMats(), ...holidays.warmMats(), ...(STORY ? [] : [...act.warmMats(), ...airportMats()])];
  // castShadow: the shadow pass's own depth programs (one per side, alpha test, skinning, instancing) come from it too
  const seen = new Set();
  for (const m of [...landmarkMats(), ...fx.warmMats(), ...carWarmMats(), ...Object.values(cityMats), ...built]) {
    if (!m?.isMaterial || seen.has(m)) continue; seen.add(m);
    if (m.isSpriteMaterial) { g.add(new THREE.Sprite(m)); continue; } // (a sprite material on a plain mesh threw in three.js: it reads the sprite's own centre)
    for (const gg of m.vertexColors ? colourBoxes(m, geo3, geo4) : [geo]) { const o = new THREE.Mesh(gg, m); o.castShadow = !m.transparent || m.alphaTest > 0; o.receiveShadow = true; g.add(o); }
  }
  // the instanced kinds with a colour per copy (shop goods, the casino's ceiling lights): another program each
  const col = new THREE.Color(1, 1, 1);
  for (const m of [...interior.warmInst(), ...shopInst(), ...entryInst(), fx.chipMat]) { const im = new THREE.InstancedMesh(geo, m, 1); im.setMatrixAt(0, new THREE.Matrix4()); im.setColorAt(0, col); im.receiveShadow = true; g.add(im); }
  { const im = new THREE.InstancedMesh(geo, warmLobby(), 1); im.setMatrixAt(0, new THREE.Matrix4()); g.add(im); } // (what shows behind a shop's or a casino's doors)
  { const f = propLook('flagpole'); if (f.geo?.attributes.aFl) { const im = new THREE.InstancedMesh(f.geo, f.mat, 1); im.setMatrixAt(0, new THREE.Matrix4().makeScale(0.001, 0.001, 0.001)); im.castShadow = im.receiveShadow = true; g.add(im); } } // (flags in the wind)
  g.add(...animalWarm()); // (fur and feathers, a leash)
  for (const m of treeWarm()) g.add(m); // (leaves, the far trees' pictures, shrubs)
  for (const m of [...precipMeshes(), puffMesh()]) { const w = new THREE.Mesh(m.geometry.clone(), m.material); w.geometry.instanceCount = 1; w.frustumCulled = false; g.add(w); } // (rain, snow, splashes)
  { const b = bridgeLightMesh(); if (b) { const gg = b.geometry.clone(); gg.setDrawRange(0, 1); const w = new THREE.Points(gg, b.material); w.frustumCulled = false; g.add(w); } } // (the lit bridges)
  if (!STORY) g.add(...airportObjects()); // (the airfield's lamps)
  // The shadow pass's own programs: three.js draws every caster (and with VSM every receiver) with its own depth
  // material, one program per side (front / back / both), with or without an alpha-tested map, instanced or not. A
  // two-sided car body or an instanced decal made theirs mid-game. One small caster of each kind makes them all here.
  const px = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); px.needsUpdate = true;
  const extra = [px];
  for (const side of [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide]) for (const cut of [false, true]) {
    const m = new THREE.MeshBasicMaterial(cut ? { side, map: px, alphaTest: 0.5 } : { side }); extra.push(m);
    const o = new THREE.Mesh(geo, m); o.castShadow = true; g.add(o);
    const im = new THREE.InstancedMesh(geo, m, 1); im.setMatrixAt(0, new THREE.Matrix4()); im.castShadow = true; g.add(im);
  }
  // decals and marks: an instanced, see-through, textured lit material (fx.js markPool); see-through lines (the rain)
  for (const m of [new THREE.MeshStandardMaterial({ map: px, transparent: true, depthWrite: false })]) { extra.push(m); const im = new THREE.InstancedMesh(geo, m, 1); im.setMatrixAt(0, new THREE.Matrix4()); im.receiveShadow = true; g.add(im); }
  { const m = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }); extra.push(m); g.add(new THREE.LineSegments(geo, m)); }
  // a person: skinned, with alpha-tested hair and accessories, in both passes (the player's own one is hidden while loading)
  let warmCh = null;
  try { warmCh = makeCharacter(randomLook()); setProp(warmCh, 'cane'); warmCh.g.scale.setScalar(0.01); g.add(warmCh.g); } catch { warmCh = null; } // (a held prop: the person's own material on a plain mesh)
  for (const o of sky.warmObjects()) { o.scale.setScalar(0.001); g.add(o); } // the parachute canopy
  warmUp(g, () => {
    for (const o of g.children) if (o.isInstancedMesh) o.dispose();
    if (warmCh) { g.remove(warmCh.g); disposeCharacter(warmCh); }
    for (const x of extra) x.dispose();
    geo.dispose(); geo3.dispose(); geo4.dispose();
  });
}
// Every car type once, at rest and with the rust-bucket dirt (a few types' materials only show up that way), once the
// car models are in: the first beater or dump truck down the street used to compile its paint there and then.
export function prewarmCars() {
  const g = new THREE.Group();
  for (let i = 0; i < carTypeCount(); i++) for (const dirt of [0, 3]) { const m = buildCarMesh(i, 0x808080, { dirt, warm: true }); if (m) g.add(m); }
  { const m = crashedCar(0); if (m) g.add(m); }
  warmUp(g, () => { for (const m of g.children) freeCarMesh(m); sweepCarTemplates(); }); // (warm: the merged templates of types no car on the street uses go again: review PRF-05)
}
// Puts a group at the camera for one draw: compiled first in the background (three.js compileAsync, aimed at the
// render target the game draws into, so the programs it makes are the ones the game uses), then one real draw, which
// also makes what compile() leaves out (the landmarks' clipping planes). A stray geometry-less object elsewhere must
// never block Play, and the loading screen must never stop over this.
export const warmGroups = new Set();
function warmUp(g, after, tries = 0) {
  // the sky's reflection map is part of every lit material's program: warmed before daynight.js has made it, all of
  // them were the no-reflection versions and the real ones compiled mid-game anyway (it comes a frame or two in)
  if (!scene.environment && tries < 40) { setTimeout(() => warmUp(g, after, tries + 1), 250); return; }
  g.traverse((o) => { o.frustumCulled = false; });
  g.position.copy(camera.position);
  scene.add(g); warmGroups.add(g);
  let fin = false;
  const done = () => { scene.remove(g); warmGroups.delete(g); try { after?.(); } catch { /* (only tidying up) */ } };
  const draw = () => { if (fin) return; fin = true; clearTimeout(cap); if (g.parent) { try { drawScene(); } catch { /* see above */ } } done(); };
  // compileAsync waits on the graphics driver; one that never answers (a lost context, a driver that never reports a
  // program ready) left the group in the scene for good. It goes after 12 s whatever happens.
  const cap = setTimeout(draw, 12000);
  const rt = renderer.getRenderTarget();
  try { renderer.setRenderTarget(drawsDirect() ? null : composer.readBuffer); renderer.compileAsync(g, camera, scene).catch(() => {}).finally(draw); } catch { draw(); } finally { renderer.setRenderTarget(rt); }
}

// Called by main.js as soon as it runs: hooks up the resize and battery events, picks the quality and fills in Settings.
export function initGraphics(c) {
  C = c;
  perfStats.setClassifier((o, chain) => { // (draws by owner: what only main.js knows)
    const top = chain[chain.length - 1];
    if (C.vehicles.some((v) => v.mesh === top)) return 'vehicles';
    if (top === C.me.ch?.g) return 'you';
    if (o.isSkinnedMesh || walkers.some((w) => w.ch?.g === top)) return 'people';
    return null;
  });
  navigator.getBattery?.().then((b) => { battery = b; b.addEventListener?.('chargingchange', saverCheck); saverCheck(); }).catch(() => {});
  addEventListener('resize', resize);
  resize();
  // Auto (the default): a first pick from the device's hints (or what it settled on last time); main.js confirms it
  const autoPick = firstPick(renderer);
  applyQuality(settings.quality === 'auto' ? autoPick.level : settings.quality);
  initSettingsUi();
  // dynamic resolution (dynres.js): a step smaller or larger than the quality's pixel ratio
  initDynRes((pr) => { renderer.setPixelRatio(pr); composer.setPixelRatio(pr); resize(); });
}
