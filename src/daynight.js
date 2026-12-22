// Time of day and weather, both driven by the shared clock so every player sees the same sky.
// The clock runs slower by day (Dain, 2026-12-15): 6:00-20:00 is 2 real seconds a game minute, 20:00-6:00 one second a
// minute, so a game day is 38 real minutes (28 of daylight). Weather changes every 6 minutes.
import * as THREE from 'three';
import { env } from './world.js';
import { WX } from './city/mats.js';
import { grade } from './grade.js';

const DAY_S = 14 * 60 * 2, NIGHT_S = 10 * 60; // real seconds of day (6:00-20:00) and of night
export const DAY_SECONDS = DAY_S + NIGHT_S; // one game day in real seconds
const PHASE = 1000; // (real seconds into the cycle at the clock's zero: only shifts what time it is right now)
// the time of day (0 = midnight, 0.5 = noon) at a clock reading in ms
export function todAt(ms) {
  const r = (((ms / 1000 + PHASE) % DAY_SECONDS) + DAY_SECONDS) % DAY_SECONDS; // 0 = 6:00
  const h = r < DAY_S ? 6 + r / 120 : 20 + (r - DAY_S) / 60;
  return (h % 24) / 24;
}
// real seconds into the cycle at which the clock reads `hour`
function cyc(hour) { const h = ((hour % 24) + 24) % 24; return h >= 6 && h < 20 ? (h - 6) * 120 : DAY_S + ((h - 20 + 24) % 24) * 60; }
// how many ms to add to a clock reading `ms` so it next reads `hour`
export function msToHour(ms, hour) { return ((((cyc(hour) - cyc(todAt(ms) * 24)) % DAY_SECONDS) + DAY_SECONDS) % DAY_SECONDS) * 1000; }
// the game-day number at a clock reading (changes at 6:00)
export const dayAt = (ms) => Math.floor((ms / 1000 + PHASE) / DAY_SECONDS);
export const sky = {
  hour: 12, day: 1, night: 0, dusk: 0, wet: 0, rain: 0, cloud: 0, storm: false, flash: 0, weather: 'clear', grip: 1, fog: 0, snow: 0, snowing: 0, tornado: 0,
  sunDir: new THREE.Vector3(0.45, 0.85, 0.25),
};
let R, stars, rain, rainPos, moon, snowP, snowPos;
const SNOW_N = 1600, SNOW_BOX = 70;
const RAIN_N = 1400, RAIN_BOX = 60;
const C = (h) => new THREE.Color(h);
const SKY = { // night is a deep blue, not black, so you can still see the street

  day: { top: C(0x2f8fe0), bot: C(0xa8def2) },
  dusk: { top: C(0x3b4a8c), bot: C(0xff9a5c) },
  night: { top: C(0x060d24), bot: C(0x22325a) },
  storm: { top: C(0x4a5260), bot: C(0x7d8794) },
};
const WEATHERS = ['clear', 'clear', 'clear', 'cloudy', 'cloudy', 'rain', 'rain', 'storm', 'fog', 'clear', 'cloudy', 'snow'];
const hash = (n) => { let x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
// by the season (Phase 10, ACT-27, real date in Central time): no snow from April to October (it rains instead),
// the old mix in November and March, and in December-February snow is common, with whole snow days (about one in five)
// on which it snows all day. Every game works out the same forecast from the clock.
const WINTER = ['clear', 'cloudy', 'cloudy', 'snow', 'snow', 'clear', 'fog', 'snow', 'cloudy', 'clear', 'snow', 'rain'];
export function weatherAt(nowMs) {
  const p = Math.floor(nowMs / 1000 / 360), m = new Date(nowMs - 21600000).getUTCMonth(), u = hash(p);
  if (m === 11 || m <= 1) {
    if (hash(Math.floor((nowMs - 21600000) / 86400000) * 0.37 + 5) < 0.2) return u < 0.85 ? 'snow' : 'cloudy'; // a snow day
    return WINTER[Math.floor(u * WINTER.length)];
  }
  const w = WEATHERS[Math.floor(u * WEATHERS.length)];
  return w === 'snow' && m >= 3 && m <= 9 ? 'rain' : w;
}
export const snowDay = (nowMs) => { const m = new Date(nowMs - 21600000).getUTCMonth(); return (m === 11 || m <= 1) && hash(Math.floor((nowMs - 21600000) / 86400000) * 0.37 + 5) < 0.2; };

// The sky also lights the world: a tiny copy of the sky (plus the ground's bounce color) is turned into
// an environment map every couple of seconds, so shadows and dark sides get soft, colored fill light.
let pmrem = null, envScene = null, envRT = null, envGround = null, envT = 0;
function initEnvLight() {
  pmrem = new THREE.PMREMGenerator(R.renderer);
  envScene = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), R.skyMat);
  envScene.add(dome);
  envGround = new THREE.Mesh(new THREE.CircleGeometry(9.5, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5f7a55, side: THREE.DoubleSide }));
  envGround.position.y = -0.5; envScene.add(envGround);
}
// (only when the sky has visibly changed since the last one: a cube render and its blur passes, every 2.5 s, were a
// hitch on a weak graphics chip while the midday sky stays the same for minutes)
const envSig = new Float32Array(12);
function envChanged() {
  const U = R.skyMat.uniforms, t = U.top.value, b = U.bottom.value, s = U.sunDir.value;
  const now = [t.r, t.g, t.b, b.r, b.g, b.b, s.x * 0.3, s.y * 0.3, s.z * 0.3, sky.cloud, U.sunVis ? U.sunVis.value : 0, U.dusk ? U.dusk.value : 0]; // (a 0.03 turn of the sun counts like a 0.01 colour step)
  let d = 0; for (let i = 0; i < 12; i++) d = Math.max(d, Math.abs(now[i] - envSig[i]));
  if (d < 0.01 && envRT) return false;
  envSig.set(now); return true;
}
function refreshEnvLight() {
  if (!pmrem || !envChanged()) return;
  envGround.material.color.copy(C(0x6f8a60).lerp(C(0x1a2236), sky.night).lerp(C(0x555a60), sky.cloud * 0.5));
  const rt = pmrem.fromScene(envScene, 0, 0.1, 50);
  if (!sky.room) R.scene.environment = rt.texture;
  if (envRT) envRT.dispose();
  envRT = rt;
}

// In a room of your own under the street (sky.room, set by main.js: your place, a business) the fill light is the room's,
// not the sky's: a warm white from above, the floor's bounce from below (the sky and the grass tinted ceilings green)
let roomRT = null;
export function roomEnv(renderer) { // (renderer: the look check asks before there's a sky)
  if (!pmrem) { if (!renderer) return null; pmrem = new THREE.PMREMGenerator(renderer); }
  if (!roomRT) {
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), new THREE.MeshBasicMaterial({ color: 0xb8aea2, side: THREE.BackSide })));
    const top = new THREE.Mesh(new THREE.CircleGeometry(6, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff4e4, side: THREE.DoubleSide })); top.position.y = 6; s.add(top);
    const bot = new THREE.Mesh(new THREE.CircleGeometry(9.5, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5e5246, side: THREE.DoubleSide })); bot.position.y = -0.5; s.add(bot);
    roomRT = pmrem.fromScene(s, 0, 0.1, 50);
    s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }
  return roomRT.texture;
}
// refs: { scene, sun, hemi, skyMat, renderer }
// fog distances follow the graphics setting (set from main)
export const view = { near: 260, far: 1100 };
// The sky (graphics pass, 2026-12-19): the same gradient, sun and drifting clouds as before, plus a glow round the
// sun matching the fog's (grade.js: the far end of a street towards the sun and the sky behind it warm up together),
// clouds with a fourth level of detail, lit sides and shaded bellies (a second look at the noise a step towards the
// sun), a silver edge near the sun, and a band of haze over the horizon.
const SKY_FRAG = `
  uniform vec3 top, bottom, sunDir, sunCol, cloudCol; uniform float cloud, time, sunVis, dusk, clouds, glow; varying vec3 vD;
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 uv){ return n2(uv) * 0.5 + n2(uv * 2.3 + 7.0) * 0.27 + n2(uv * 5.1 + 3.0) * 0.15 + n2(uv * 11.3 + 1.7) * 0.08; }
  void main(){
    vec3 d = normalize(vD); float h = d.y;
    vec3 col = mix(bottom, top, clamp(pow(max(h, 0.0), 0.55), 0.0, 1.0));
    vec3 sdir = normalize(sunDir);
    float sd = max(dot(d, sdir), 0.0);
    float low = 1.0 - smoothstep(0.0, 0.35, h);
    // haze over the horizon: a little paler than the fog line, fading up into the blue
    col = mix(col, bottom * 1.06 + vec3(0.015), (1.0 - smoothstep(0.0, 0.16, abs(h))) * 0.35);
    col += sunCol * dusk * pow(sd, 6.0) * low * 0.8;
    col += sunCol * glow * pow(sd, 8.0) * (1.0 - smoothstep(0.0, 0.5, h)); // (as the fog's in-scatter, grade.js)
    col += sunCol * sunVis * (pow(sd, 400.0) * 6.0 + pow(sd, 24.0) * 0.35);
    if (clouds > 0.5 && h > 0.0) {
      vec2 uv = d.xz / (h + 0.12) * 1.6 + vec2(time * 0.006, time * 0.002);
      float c = fbm(uv);
      float cov = mix(0.62, 0.28, cloud);
      float a = smoothstep(cov, cov + 0.22, c) * smoothstep(0.0, 0.18, h) * (0.55 + 0.45 * cloud);
      float c2 = fbm(uv + sdir.xz * 0.35);
      float lit = clamp(0.5 + (c - c2) * 2.6, 0.0, 1.0); // thinner towards the sun = lit side
      vec3 cc = cloudCol * (0.72 + 0.42 * lit) + sunCol * pow(sd, 8.0) * 0.4 * sunVis;
      cc += sunCol * sunVis * pow(sd, 18.0) * (1.0 - smoothstep(cov, cov + 0.3, c)) * 1.2; // silver edge
      cc = mix(cc, bottom, (1.0 - smoothstep(0.0, 0.25, h)) * 0.55); // far clouds sink into the haze
      col = mix(col, cc, a);
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
export function initDayNight(refs) {
  R = refs;
  if (R.skyMat && R.skyMat.uniforms.sunDir) { R.skyMat.uniforms.glow = { value: 0 }; R.skyMat.fragmentShader = SKY_FRAG; R.skyMat.needsUpdate = true; }
  if (R.renderer) initEnvLight();
  const sp = [];
  for (let i = 0; i < 700; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, y = Math.abs(u) * 0.9 + 0.1;
    const r = Math.sqrt(1 - y * y);
    sp.push(Math.cos(a) * r * 330, y * 330, Math.sin(a) * r * 330);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  stars.renderOrder = -1;
  R.scene.add(stars);
  moon = new THREE.Mesh(new THREE.SphereGeometry(9, 16, 12), new THREE.MeshBasicMaterial({ color: 0xf2f4ff, fog: false, transparent: true, opacity: 0 }));
  R.scene.add(moon);
  rainPos = new Float32Array(RAIN_N * 6);
  for (let i = 0; i < RAIN_N; i++) resetDrop(i, 0, 0, Math.random() * 30);
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xaecbe6, transparent: true, opacity: 0.55, depthWrite: false }));
  rain.frustumCulled = false; rain.visible = false;
  R.scene.add(rain);
  // snowflakes: soft round points drifting down
  snowPos = new Float32Array(SNOW_N * 3);
  for (let i = 0; i < SNOW_N; i++) snowPos.set([(Math.random() - 0.5) * SNOW_BOX, Math.random() * 30, (Math.random() - 0.5) * SNOW_BOX], i * 3);
  const sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const fc = document.createElement('canvas'); fc.width = fc.height = 32; const fg = fc.getContext('2d'), gr = fg.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); fg.fillStyle = gr; fg.fillRect(0, 0, 32, 32);
  snowP = new THREE.Points(sgeo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(fc), size: 0.16, transparent: true, depthWrite: false, opacity: 0.9 }));
  snowP.frustumCulled = false; snowP.visible = false;
  R.scene.add(snowP);
}
function resetDrop(i, cx, cz, y) {
  const x = cx + (Math.random() - 0.5) * RAIN_BOX, z = cz + (Math.random() - 0.5) * RAIN_BOX;
  rainPos.set([x, y, z, x + 0.15, y + 0.9, z + 0.05], i * 6);
}
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const tmp = new THREE.Color(), tmp2 = new THREE.Color();

// Returns { thunder: delaySeconds } when lightning strikes (so main can play the sound), else null.
export function updateDayNight(dt, nowMs, cam) {
  const tod = todAt(nowMs); // 0 = midnight
  sky.hour = tod * 24;
  const ang = (tod - 0.25) * Math.PI * 2; // sunrise at 6:00, noon overhead, sunset 18:00
  const sunY = Math.sin(ang);
  sky.day = sm(-0.1, 0.25, sunY);
  sky.night = 1 - sm(-0.25, 0.05, sunY);
  sky.dusk = Math.max(0, 1 - Math.abs(sunY) / 0.3) * (1 - sky.night * 0.6);
  sky.sunDir.set(Math.cos(ang) * 0.9, Math.max(0.05, sunY), 0.72).normalize(); // (noon ~54 deg up in the south, as in the Quad Cities in spring / autumn: longer shadows than straight down)

  // weather eases toward the current period's type
  sky.weather = sky.force || (sky.tornado ? 'storm' : weatherAt(nowMs)); // (a tornado brings its storm: storms.js)
  const wantRain = sky.weather === 'rain' ? 0.7 : sky.weather === 'storm' ? 1 : 0;
  const wantSnow = sky.weather === 'snow' ? 1 : 0;
  const wantCloud = sky.weather === 'cloudy' ? 0.5 : wantRain || wantSnow ? 0.85 : sky.weather === 'fog' ? 0.6 : 0;
  // fog: thick in the morning when the weather calls for it, a light haze off the river at dawn otherwise
  const morning = sm(4, 6, sky.hour) * (1 - sm(9.5, 12, sky.hour));
  const wantFog = sky.weather === 'fog' ? 0.35 + 0.65 * morning : morning * 0.25 + wantSnow * 0.25;
  sky.rain += (wantRain - sky.rain) * Math.min(1, dt * 0.08);
  sky.snowing += (wantSnow - sky.snowing) * Math.min(1, dt * 0.08);
  sky.cloud += (wantCloud - sky.cloud) * Math.min(1, dt * 0.08);
  sky.fog += (wantFog - sky.fog) * Math.min(1, dt * 0.06);
  sky.wet = Math.min(1, Math.max(sky.rain > 0.15 ? sky.wet + dt * 0.05 : sky.wet - dt * 0.01, 0));
  // snow settles while it's snowing (about two minutes to cover the town) and melts slowly after
  sky.snow = Math.min(1, Math.max(sky.snowing > 0.3 ? sky.snow + dt * 0.008 : sky.snow - dt * 0.0035, 0));
  sky.storm = sky.weather === 'storm' && sky.rain > 0.5;
  sky.grip = 1 - 0.35 * sky.wet * (1 - sky.snow) - 0.5 * sky.snow;
  WX.wet.value = sky.wet; WX.snow.value = sky.snow;

  let thunder = null;
  if (sky.storm && Math.random() < dt * 0.07) { sky.flash = 1; thunder = 0.4 + Math.random() * 3; }
  sky.flash = Math.max(0, sky.flash - dt * 3.5);

  // sky colors
  const top = tmp.copy(SKY.day.top).lerp(SKY.dusk.top, sky.dusk).lerp(SKY.night.top, sky.night).lerp(SKY.storm.top, sky.cloud * sky.day * 0.8);
  const bot = tmp2.copy(SKY.day.bot).lerp(SKY.dusk.bot, sky.dusk).lerp(SKY.night.bot, sky.night).lerp(SKY.storm.bot, sky.cloud * sky.day * 0.8);
  if (sky.flash > 0) { top.lerp(C(0xdde6ff), sky.flash * 0.7); bot.lerp(C(0xdde6ff), sky.flash * 0.7); }
  const fogCol = C(0xc9d2d8).lerp(C(0x1a2236), sky.night).lerp(C(0xe9b48f), sky.dusk * 0.4);
  top.lerp(fogCol, sky.fog * 0.75); bot.lerp(fogCol, sky.fog * 0.9);
  const U = R.skyMat.uniforms;
  U.top.value.copy(top);
  U.bottom.value.copy(bot);
  if (U.sunDir) {
    U.sunDir.value.copy(sky.sunDir); U.time.value = (nowMs / 1000) % 20000; // keep it small: float precision
    U.sunCol.value.copy(C(0xfff1d6).lerp(C(0xff7a2e), sky.dusk));
    U.sunVis.value = sky.day * (1 - sky.cloud * 0.85) * (1 - sky.fog * 0.8) * (sky.night > 0.5 ? 0 : 1);
    U.dusk.value = sky.dusk * (1 - sky.cloud * 0.6);
    U.cloud.value = sky.cloud;
    U.cloudCol.value.copy(C(0xffffff).lerp(C(0x8c939c), sky.cloud * 0.7).lerp(C(0xffb48a), sky.dusk * 0.6).lerp(C(0x2a3350), sky.night));
    if (U.glow) U.glow.value = 0.055 * (2.4 * sky.day * (1 - 0.6 * sky.cloud)) * (1 - sky.fog * 0.5); // = the sun light's intensity x the fog's in-scatter
  }
  R.scene.fog.color.copy(bot);
  R.scene.background.copy(bot);
  const fogK = 1 - 0.55 * sky.rain - 0.3 * sky.snowing;
  const fk = Math.pow(sky.fog, 0.6);
  R.scene.fog.near = (view.near * (1 - 0.6 * sky.rain)) * (1 - fk) + 4 * fk; R.scene.fog.far = (view.far * fogK) * (1 - fk) + 130 * fk;

  // lights
  // the same light is the sun by day and the moon by night (cool, soft, still casting shadows)
  const moonLight = sky.night * (1 - sky.cloud * 0.7);
  const sunCol = C(0xfff4e0).lerp(C(0xff8a3d), sky.dusk).lerp(C(0x9fb6ff), sky.night);
  R.sun.color.copy(sunCol);
  R.sun.intensity = 2.4 * sky.day * (1 - 0.6 * sky.cloud) + 0.55 * moonLight;
  // moon shadows cost a lot of draw calls with a low light; only on High
  // Turning castShadow on/off recompiles every material (a freeze, and weather runs on the real clock, so
  // everyone froze at once). Instead the shadow camera collapses to a sliver: nothing casts, nothing is drawn.
  const shadowsOn = (sky.day > 0.25 && sky.cloud < 0.6) || (moonLight > 0.5 && sky.moonShadows);
  const sc = R.sun.shadow.camera, far = shadowsOn ? 300 : sc.near + 0.01;
  if (sc.far !== far) { sc.far = far; sc.updateProjectionMatrix(); }
  if (sky.night > 0.5) sky.sunDir.set(-sky.sunDir.x, Math.max(0.35, -Math.sin(ang)), sky.sunDir.z).normalize();
  R.hemi.intensity = 0.55 - 0.08 * sky.day + 0.53 * sky.day * (1 - 0.3 * sky.cloud) + sky.cloud * 0.1 + sky.flash * 3; // (a bit less flat fill than before by day: shade reads as shade; nights as before)
  R.hemi.color.copy(C(0xffffff).lerp(C(0x8ea2e0), sky.night));
  R.hemi.groundColor.copy(C(0x99bb99).lerp(C(0x2a3550), sky.night));
  if (sky.room) { R.hemi.intensity = 0.8; R.hemi.color.setHex(0xfff2e0); R.hemi.groundColor.setHex(0x6a5d50); R.sun.intensity *= 0.15; }
  if (pmrem) { const want = sky.room ? roomEnv() : envRT ? envRT.texture : R.scene.environment; if (want && R.scene.environment !== want) R.scene.environment = want; }

  // night lighting in the town
  const n = sky.night;
  // ripples on the river; windows going dark from 22:00 to 3:00
  WX.time.value = (nowMs / 1000) % 4000;
  { const h = sky.hour; WX.late.value = h >= 22 ? (h - 22) / 5 : h < 3 ? (h + 2) / 5 : h < 7 ? 1 : 0; }
  // colour grade (grade.js): a touch warm by day, warmer at sunset, cooler and a bit less saturated at night,
  // flatter in rain and fog; neutral in your own rooms
  { const dk = sky.dusk * (1 - sky.cloud * 0.5), gloom = Math.max(sky.cloud * 0.8, sky.fog, sky.rain);
    if (sky.room) { grade.tint.value.setRGB(1, 0.99, 0.97); grade.lift.value.setRGB(0, 0, 0); grade.sat.value = 1.05; grade.con.value = 1.04; grade.exp.value = 1; grade.shadow.value.setRGB(1, 1, 1); grade.high.value.setRGB(1, 1, 1); }
    else {
      grade.tint.value.setRGB(1.0 + 0.05 * dk - 0.04 * n, 0.995 - 0.015 * dk - 0.01 * n, 0.975 - 0.07 * dk + 0.06 * n);
      grade.lift.value.setRGB(0.008 * n, 0.011 * n, 0.022 * n);
      grade.sat.value = 1.13 + 0.05 * dk - 0.15 * n - 0.12 * gloom;
      grade.con.value = 1.1 - 0.05 * gloom - 0.1 * n; // (no crushed blacks at night)
      grade.exp.value = 1 + 0.07 * sky.day + 0.12 * n;
      const st = (1 - n) * (1 - gloom * 0.6); // split tone by day, softer in dull weather; at night all cool
      grade.shadow.value.setRGB(1 - 0.015 * st - 0.04 * n, 1 - 0.01 * n, 1 + 0.02 * st + 0.06 * n);
      grade.high.value.setRGB(1 + 0.035 * st + 0.03 * dk, 1 + 0.005 * st, 1 - 0.05 * st - 0.04 * dk);
    } }
  if (env.buildings) env.buildings.emissiveIntensity = n * 0.95;
  if (env.lampMat) env.lampMat.color.setScalar(0.75 + n * 0.25).multiply(C(0xfff3c4));
  if (env.poolMat) env.poolMat.opacity = n * 0.32;
  if (env.beam) { env.beam.material.opacity = n * 0.16; env.beam.rotation.y += dt * 0.9; }
  if (env.water) env.water.color.copy(C(0x4d7378).lerp(C(0x0b2230), n * 0.85).lerp(C(0x56676a), sky.cloud * 0.4));
  if (env.farBox) env.farBox.emissiveIntensity = n * 0.35;
  if (env.signs) env.signs.emissiveIntensity = n * 1.2;

  stars.material.opacity = Math.max(0, n - sky.cloud) * 0.9;
  stars.position.set(cam.x, 0, cam.z);
  moon.material.opacity = n * (1 - sky.cloud * 0.8);
  moon.position.set(cam.x - sky.sunDir.x * 300, 40 + Math.max(0, -Math.sin(ang)) * 220, cam.z - sky.sunDir.z * 300);

  envT -= dt;
  if (envT <= 0) { envT = 2.5; refreshEnvLight(); }

  // rain streaks around the camera
  rain.visible = sky.rain > 0.05 && !sky.indoors; // indoors: main.js sets it while you stand in a room
  if (rain.visible) {
    const count = Math.floor(RAIN_N * sky.rain);
    rain.geometry.setDrawRange(0, count * 2);
    const fall = 28 * dt;
    for (let i = 0; i < count; i++) {
      const o = i * 6;
      rainPos[o + 1] -= fall; rainPos[o + 4] -= fall;
      rainPos[o] -= fall * 0.15; rainPos[o + 3] -= fall * 0.15;
      if (rainPos[o + 1] < cam.y - 8 || Math.abs(rainPos[o] - cam.x) > RAIN_BOX / 2 + 4 || Math.abs(rainPos[o + 2] - cam.z) > RAIN_BOX / 2 + 4) resetDrop(i, cam.x, cam.z, cam.y + 10 + Math.random() * 15);
    }
    rain.geometry.attributes.position.needsUpdate = true;
  }
  // snowflakes around the camera
  snowP.visible = sky.snowing > 0.05 && !sky.indoors;
  if (snowP.visible) {
    const count = Math.floor(SNOW_N * sky.snowing), t = nowMs / 1000;
    snowP.geometry.setDrawRange(0, count);
    for (let i = 0; i < count; i++) {
      const o = i * 3;
      snowPos[o + 1] -= (1.2 + (i % 7) * 0.12) * dt;
      snowPos[o] += Math.sin(t * 0.8 + i) * 0.5 * dt; snowPos[o + 2] += Math.cos(t * 0.6 + i * 1.3) * 0.5 * dt;
      if (snowPos[o + 1] < cam.y - 6 || Math.abs(snowPos[o] - cam.x) > SNOW_BOX / 2 || Math.abs(snowPos[o + 2] - cam.z) > SNOW_BOX / 2) {
        snowPos[o] = cam.x + (Math.random() - 0.5) * SNOW_BOX; snowPos[o + 1] = cam.y + 6 + Math.random() * 18; snowPos[o + 2] = cam.z + (Math.random() - 0.5) * SNOW_BOX;
      }
    }
    snowP.geometry.attributes.position.needsUpdate = true;
  }
  return thunder;
}

export function clockText() {
  const h = Math.floor(sky.hour), m = Math.floor((sky.hour - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
