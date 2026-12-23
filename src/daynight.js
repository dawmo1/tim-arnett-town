// Time of day and weather, both driven by the shared clock so every player sees the same sky.
// The clock runs slower by day (Dain, 2026-12-15): 6:00-20:00 is 2 real seconds a game minute, 20:00-6:00 one second a
// minute, so a game day is 38 real minutes (28 of daylight). Weather changes every 6 minutes.
import * as THREE from 'three';
import { env, groundHeight } from './world.js';
import { AIR } from './puffs.js';
import { initPrecip, updatePrecip } from './precip.js';
import { setWind, WDIR } from './city/flags.js'; // which way the wind blows
import { WX } from './city/mats.js';
import { grade } from './grade.js';
import { GUST } from './city/trees.js';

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
  hour: 12, day: 1, night: 0, dusk: 0, wet: 0, rain: 0, cloud: 0, storm: false, flash: 0, weather: 'clear', grip: 1, fog: 0, snow: 0, snowing: 0, tornado: 0, edge: 0,
  sunDir: new THREE.Vector3(0.45, 0.85, 0.25),
};
let R;
const C = (h) => new THREE.Color(h);
const SKY = { // night is a deep blue, not black, so you can still see the street

  day: { top: C(0x2f7fd0), bot: C(0xb9d9ea) },
  dusk: { top: C(0x41558f), bot: C(0xf59a66) },
  night: { top: C(0x060d24), bot: C(0x22325a) },
  storm: { top: C(0x4a5260), bot: C(0x7d8794) },
};
const hash = (n) => { let x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
// The weather by the season (real date, Central time): the same for everyone, worked out from the clock. A spell lasts
// 18 real minutes (half a game day; it changed every 6 until 2026-12-22) and two spells running are never opposites:
// a clear one doesn't turn straight into a storm, it clouds over first.
const SPELL = 1080000;
const SEASON = {
  // December-February: snow is common, with whole snow days (about one in five) on which it snows all day
  winter: ['clear', 'cloudy', 'cloudy', 'snow', 'snow', 'clear', 'fog', 'snow', 'cloudy', 'clear', 'snow', 'rain'],
  spring: ['clear', 'clear', 'cloudy', 'cloudy', 'rain', 'rain', 'storm', 'fog', 'clear', 'cloudy', 'rain', 'storm'],
  summer: ['clear', 'clear', 'clear', 'clear', 'cloudy', 'cloudy', 'rain', 'storm', 'storm', 'clear', 'clear', 'cloudy'],
  fall: ['clear', 'clear', 'clear', 'cloudy', 'cloudy', 'rain', 'fog', 'fog', 'clear', 'cloudy', 'rain', 'clear'],
};
const seasonOf = (nowMs) => { const m = new Date(nowMs - 21600000).getUTCMonth(); return m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'fall'; };
const rawAt = (p, nowMs) => { const L = SEASON[seasonOf(nowMs)]; return L[Math.floor(hash(p + 0.5) * L.length)]; };
const WETW = (w) => w === 'rain' || w === 'storm' || w === 'snow';
export function weatherAt(nowMs) {
  const p = Math.floor(nowMs / SPELL);
  if (snowDay(nowMs)) return hash(p) < 0.85 ? 'snow' : 'cloudy';
  const w = rawAt(p, nowMs);
  return (WETW(w) && rawAt(p - 1, nowMs - SPELL) === 'clear') || (w === 'clear' && WETW(rawAt(p - 1, nowMs - SPELL))) ? 'cloudy' : w;
}
// the spells to come (the phone's weather app): [{ t: starts (ms), w, hour: the game clock then }]
export function forecast(nowMs, n = 8) { const out = [], p = Math.floor(nowMs / SPELL); for (let i = 0; i < n; i++) { const t = (p + i) * SPELL, at = Math.max(t, nowMs); out.push({ t: at, w: weatherAt(t + 1000), hour: todAt(at) * 24 }); } return out; }
export const snowDay = (nowMs) => { const m = new Date(nowMs - 21600000).getUTCMonth(); return (m === 11 || m <= 1) && hash(Math.floor((nowMs - 21600000) / 86400000) * 0.37 + 5) < 0.2; };

// The sky also lights the world: a tiny copy of the sky (plus the ground's bounce color) is turned into
// an environment map every couple of seconds, so shadows and dark sides get soft, colored fill light.
let pmrem = null, envScene = null, envRT = null, envGround = null, envT = 0, envAt = 0, envJump = false;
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
const envSig = new Float32Array(13);
function envChanged() {
  const U = R.skyMat.uniforms, t = U.top.value, b = U.bottom.value, s = U.sunDir.value;
  const now = [t.r, t.g, t.b, b.r, b.g, b.b, s.x * 0.3, s.y * 0.3, s.z * 0.3, sky.cloud, U.sunVis ? U.sunVis.value : 0, U.dusk ? U.dusk.value : 0, Math.round((sky.paved || 0) * 3) / 3]; // (a 0.03 turn of the sun counts like a 0.01 colour step)
  let d = 0; for (let i = 0; i < 13; i++) d = Math.max(d, Math.abs(now[i] - envSig[i]));
  if (d < 0.01 && envRT) return false;
  envSig.set(now); return true;
}
function refreshEnvLight() {
  if (!pmrem || !envChanged()) return;
  envGround.material.color.copy(C(0x6f8a60).lerp(C(0x77736b), Math.round((sky.paved || 0) * 3) / 3).lerp(C(0x1a2236), sky.night).lerp(C(0x555a60), sky.cloud * 0.5));
  const amb = R.skyMat.uniforms.amb; if (amb) amb.value = 1;
  const rt = pmrem.fromScene(envScene, 0, 0.1, 50); if (amb) amb.value = 0;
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
// The sky (Phase 11.g): blue overhead paling to the horizon, a sunset that burns on the sun's side and goes mauve
// behind you, heaped clouds lit from the sun's side with grey bellies (a short walk through the noise towards the sun),
// thin high cloud over them, the towns' glow on the horizon at night, stars that twinkle, the Milky Way and a real
// moon. `amb` is 1 while the sky is drawn for the fill light (refreshEnvLight): paler, and without sun, stars or moon.
const SKY_FRAG = `
  uniform vec3 top, bottom, sunDir, sunCol, cloudCol, moonDir; uniform float cloud, time, sunVis, dusk, clouds, glow, night, amb; varying vec3 vD;
  float h2(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.77); }
  float h3(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  const mat2 R2 = mat2(0.8, 0.6, -0.6, 0.8);
  float fbm(vec2 p){ float s = n2(p) * 0.5; p = R2 * p * 2.1; s += n2(p) * 0.26; p = R2 * p * 2.2; s += n2(p) * 0.13; p = R2 * p * 2.3; s += n2(p) * 0.07; return s + n2(R2 * p * 2.3) * 0.04; }
  float fbm3(vec2 p){ float s = n2(p) * 0.5; p = R2 * p * 2.1; s += n2(p) * 0.27; return s + n2(R2 * p * 2.2) * 0.2; }
  void main(){
    vec3 d = normalize(vD); float h = d.y, hp = max(h, 0.0);
    vec3 sdir = normalize(sunDir); float sd = max(dot(d, sdir), 0.0);
    float az = dot(normalize(d.xz + 1e-5), normalize(sdir.xz + 1e-5)) * 0.5 + 0.5; // 1 towards the sun, 0 behind you
    vec3 bot = mix(bottom, mix(vec3(0.42, 0.33, 0.46), bottom * vec3(1.08, 0.98, 0.9), smoothstep(0.1, 0.95, az)), dusk * 0.85);
    vec3 col = mix(bot, top, clamp(pow(hp, 0.5) * 1.06, 0.0, 1.0));
    float low = 1.0 - smoothstep(0.0, 0.35, h);
    col = mix(col, bot * 1.05 + vec3(0.012), (1.0 - smoothstep(0.0, 0.16, abs(h))) * 0.4);
    col += sunCol * dusk * (pow(sd, 5.0) * low * 0.65 + pow(sd, 40.0) * 0.5);
    col += sunCol * glow * pow(sd, 8.0) * (1.0 - smoothstep(0.0, 0.5, h)); // (as the fog's in-scatter, grade.js)
    col += vec3(0.13, 0.085, 0.045) * night * pow(1.0 - smoothstep(0.0, 0.32, abs(h)), 2.0); // (the towns' lights on the haze)
    if (amb < 0.5) {
      col += sunCol * sunVis * (smoothstep(0.99985, 0.99994, sd) * 14.0 + pow(sd, 900.0) * 1.6 + pow(sd, 60.0) * 0.22 + pow(sd, 9.0) * 0.07);
      if (night > 0.02 && h > 0.0) {
        float cl = 1.0 - cloud * 0.95; vec3 sp = d * 190.0, si = floor(sp), sf = fract(sp) - 0.5; float r = h3(si), r2 = h3(si + 17.0);
        vec3 off = (vec3(r2, h3(si + 5.0), h3(si + 9.0)) - 0.5) * 0.5; float mag = step(0.9925, r) * (0.25 + 1.3 * pow(r2, 5.0));
        float tw = 0.75 + 0.25 * sin(time * (2.0 + r2 * 4.0) + r * 900.0);
        float band = exp(-pow(dot(d, normalize(vec3(0.55, 0.35, -0.75))) * 3.6, 2.0)); // the Milky Way
        col += mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.86, 0.7), r2) * mag * tw * smoothstep(0.24, 0.02, length(sf - off)) * night * cl * smoothstep(0.02, 0.25, h);
        col += vec3(0.05, 0.055, 0.085) * band * (0.3 + 1.1 * fbm3(d.xz * 7.0 + d.y * 5.0)) * night * cl * smoothstep(0.05, 0.4, h);
        vec3 md = normalize(moonDir); float m = dot(d, md); vec3 mx = normalize(cross(md, vec3(0.0, 1.0, 0.0))), my = cross(mx, md); vec2 mp = vec2(dot(d, mx), dot(d, my)) / 0.034; float mr = length(mp);
        float disc = smoothstep(1.0, 0.94, mr) * step(0.0, m); float sea = smoothstep(0.42, 0.62, fbm(mp * 1.7 + 4.0)); vec3 mc = vec3(1.05, 1.03, 0.96) * (1.0 - 0.38 * sea) * (0.78 + 0.22 * sqrt(max(0.0, 1.0 - mr * mr)));
        col = mix(col, mc * 1.15, disc * night * cl); col += vec3(0.55, 0.65, 0.9) * night * cl * (pow(max(m, 0.0), 700.0) * 0.16 + pow(max(m, 0.0), 40.0) * 0.045) * (1.0 - disc);
      }
    }
    if (clouds > 0.5 && h > 0.0) {
      vec2 base = d.xz / (h + 0.1);
      float ci = smoothstep(0.45, 0.85, fbm3(vec2(base.x * 0.55 + base.y * 0.2, base.y * 1.7) + time * 0.0016)); // thin high cloud, combed by the wind
      col = mix(col, mix(cloudCol, sunCol, 0.25 * dusk) * (0.95 + 0.35 * pow(sd, 6.0) * sunVis), ci * 0.32 * smoothstep(0.02, 0.3, h) * (1.0 - night * 0.75) * (1.0 - cloud));
      vec2 uv = base * 1.25 + vec2(time * 0.006, time * 0.002); float over = smoothstep(0.0, 0.85, cloud);
      float c = fbm(uv), cov = mix(0.55, 0.14, over), dens = c - cov, a = smoothstep(0.0, mix(0.075, 0.16, over), dens) * smoothstep(0.0, 0.12, h);
      if (a > 0.003) {
        vec2 st = sdir.xz / (sdir.y + 0.35) * 0.11; float th = max(0.0, fbm3(uv + st) - cov) + max(0.0, fbm3(uv + st * 2.3) - cov) * 0.8;
        float lit = exp(-th * mix(7.5, 3.2, over)), belly = smoothstep(0.0, 0.3, dens); // how much sun comes through, and how thick it is overhead
        vec3 shade = mix(cloudCol * vec3(0.56, 0.61, 0.7), bot, 0.22), cc = mix(shade, cloudCol * 1.1 + sunCol * (0.12 + 0.35 * dusk) * (1.0 - over * 0.8), lit * (1.0 - 0.45 * belly));
        cc *= mix(1.0, 0.74 + 0.4 * c, over); cc += sunCol * sunVis * pow(sd, 16.0) * (1.0 - smoothstep(0.0, 0.16, dens)) * 1.1; // silver edge
        cc = mix(cc, bot, (1.0 - smoothstep(0.0, 0.22, h)) * 0.6); // far clouds sink into the haze
        col = mix(col, cc, a);
      }
    }
    if (amb > 0.5) col = mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))) * vec3(1.0, 1.01, 1.05), 0.55);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
export function initDayNight(refs) {
  R = refs;
  if (R.skyMat && R.skyMat.uniforms.sunDir) { Object.assign(R.skyMat.uniforms, { glow: { value: 0 }, night: { value: 0 }, amb: { value: 0 }, moonDir: { value: new THREE.Vector3(0, 1, 0) } }); R.skyMat.fragmentShader = SKY_FRAG; R.skyMat.needsUpdate = true; }
  if (R.renderer) initEnvLight();
  initPrecip(R.scene);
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
  setWind(nowMs);
  { const s = nowMs / 1000 % 5000; GUST.value = 0.75 + 0.35 * sky.cloud + 0.5 * sky.rain + (sky.storm ? 0.7 : 0) + (0.25 + 0.4 * sky.rain) * (Math.sin(s * 0.31) * Math.sin(s * 0.17 + 1) + 0.3); } // (the wind comes in gusts)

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
    if (U.glow) U.glow.value = 0.055 * (2.75 * sky.day * (1 - 0.6 * sky.cloud)) * (1 - sky.fog * 0.5); // = the sun light's intensity x the fog's in-scatter
  }
  R.scene.fog.color.copy(bot);
  R.scene.background.copy(bot);
  const fogK = 1 - 0.55 * sky.rain - 0.3 * sky.snowing;
  const fk = Math.pow(sm(0.08, 0.8, Math.max(sky.fog, 0.4 * sky.edge)), 0.8); // (edge: haze closing in where the map ends)
  R.scene.fog.near = (view.near * (1 - 0.6 * sky.rain)) * (1 - fk) - 12 * fk; R.scene.fog.far = (view.far * fogK) * (1 - fk) + 95 * fk;

  // lights
  // the same light is the sun by day and the moon by night (cool, soft, still casting shadows)
  const moonLight = sky.night * (1 - sky.cloud * 0.7);
  const sunCol = C(0xfff4e0).lerp(C(0xff8a3d), sky.dusk).lerp(C(0x9fb6ff), sky.night);
  R.sun.color.copy(sunCol);
  R.sun.intensity = 2.75 * sky.day * (1 - 0.6 * sky.cloud) + 0.55 * moonLight;
  // moon shadows cost a lot of draw calls with a low light; only on High
  // Turning castShadow on/off recompiles every material (a freeze, and weather runs on the real clock, so
  // everyone froze at once). Instead the shadow camera collapses to a sliver: nothing casts, nothing is drawn.
  const shadowsOn = (sky.day > 0.25 && sky.cloud < 0.6) || (moonLight > 0.5 && sky.moonShadows);
  const sc = R.sun.shadow.camera, far = shadowsOn ? 300 : sc.near + 0.01;
  if (sc.far !== far) { sc.far = far; sc.updateProjectionMatrix(); }
  if (sky.night > 0.5) sky.sunDir.set(-sky.sunDir.x, Math.max(0.35, -Math.sin(ang)), sky.sunDir.z).normalize();
  if (U.night) { U.night.value = sky.night; U.moonDir.value.copy(sky.sunDir); if (sky.night <= 0.5) U.moonDir.value.set(-sky.sunDir.x, 0.35, sky.sunDir.z); } // (the moon hangs where its light comes from)
  R.hemi.intensity = 0.55 - 0.08 * sky.day + 0.53 * sky.day * (1 - 0.3 * sky.cloud) + sky.cloud * 0.1 + sky.flash * 3; // (a bit less flat fill than before by day: shade reads as shade; nights as before)
  R.hemi.color.copy(C(0xffffff).lerp(C(0x8ea2e0), sky.night));
  R.hemi.groundColor.copy(C(0x99bb99).lerp(C(0x7f7a72), sky.paved || 0).lerp(C(0x2a3550), sky.night)); if (sky.flood && !sky.room) { R.hemi.intensity += 0.75 * sky.flood; R.hemi.color.lerp(C(0xffe6bd), 0.75 * sky.flood); R.hemi.groundColor.lerp(C(0x8a7a60), 0.7 * sky.flood); } // (paved: concrete all round, the airport, so the light coming up isn't green: src/airport)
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
      grade.sat.value = 1.08 + 0.05 * dk - 0.15 * n - 0.12 * gloom;
      grade.con.value = 1.1 - 0.05 * gloom - 0.1 * n; // (no crushed blacks at night)
      grade.exp.value = 1 + 0.07 * sky.day + 0.12 * n;
      const st = (1 - n) * (1 - gloom * 0.6); // split tone by day, softer in dull weather; at night all cool
      grade.shadow.value.setRGB(1 - 0.015 * st - 0.04 * n, 1 - 0.01 * n, 1 + 0.02 * st + 0.06 * n);
      grade.high.value.setRGB(1 + 0.035 * st + 0.03 * dk, 1 + 0.005 * st, 1 - 0.05 * st - 0.04 * dk);
    } }
  if (env.buildings) env.buildings.emissiveIntensity = n * 0.95;
  if (env.lampMat) env.lampMat.color.setScalar(0.75 + n * 0.25).multiply(C(0xfff3c4));
  if (env.poolMat) env.poolMat.opacity = n * 0.35;
  if (env.beam) { env.beam.material.opacity = n * 0.16; env.beam.rotation.y += dt * 0.9; }
  if (env.water) env.water.color.setScalar(1).lerp(C(0x3a4a66), n * 0.85); // (the river's own colours: city/water.js)
  if (env.farBox) env.farBox.emissiveIntensity = n * 1.3; // (lit windows only: city/mats.js farWindows)
  if (env.signs) env.signs.emissiveIntensity = n * 1.2;

  envT -= dt; if (Math.abs(nowMs - envAt) > 20000) envJump = true; envAt = nowMs; if (envJump && envT < 2.2) { envT = 0; envJump = false; } // (the clock jumped: joined at night, slept, an admin's time. The river shone with the old daylight for up to 2.5 s)
  if (envT <= 0) { envT = 2.5; refreshEnvLight(); }

  AIR.sky.copy(R.hemi.color).multiplyScalar(R.hemi.intensity * 0.42 + 0.3 * sky.day + sky.flash * 0.4); AIR.sun.copy(R.sun.color).multiplyScalar(R.sun.intensity * 0.3); AIR.dir.copy(sky.sunDir); AIR.wind.x = 0.4 + 1.6 * GUST.value; AIR.wind.z = 0.25 + 0.6 * GUST.value; // (how smoke is lit and blown)
  updatePrecip(dt, nowMs / 1000, cam, { rain: sky.rain, snow: sky.snowing, wind: GUST.value, dir: WDIR.value, light: Math.max(sky.flash, (0.25 + 0.75 * sky.day) * (1 - 0.35 * sky.cloud)), indoors: sky.indoors }, groundHeight); // (indoors: main.js sets it while you stand in a room)
  return thunder;
}

export function clockText() {
  const h = Math.floor(sky.hour), m = Math.floor((sky.hour - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
