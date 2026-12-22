// The vehicle display, bottom right (Dain, 2026-12-22: a different one for aircraft, none on bikes, better all round, and
// no more ghost of it flickering on take-off). One canvas per kind with every part in a fixed place, so nothing moves the
// rest around when a warning or the landing aid comes on (that was the ghost: lines under the old dial came and went, and
// the whole dial jumped with them). Drawn about 30 times a second; ui.js setSpeedo calls it.
//   car, boat, tank: the speed in big slanted figures, a rising rev bar, the gear, body and nitro
//   plane, helicopter: a flight display: horizon in the middle, speed left, height right, heading on top, throttle,
//   climb, landing aid and warning lamps below
import * as W from './world.js';
import { FT } from './util.js';
import { nitroOf } from './nitro.js';
import { topOf } from './handling.js';

const MPH = 2.23694, SIZE = { car: [250, 128], air: [300, 226] };
const NUM = '"Barlow Condensed", "Arial Narrow", sans-serif', WHITE = '#fff', DIM = 'rgba(255,255,255,.62)', OFF = 'rgba(255,255,255,.17)', GREEN = '#7cf29a', AMBER = '#ffc94a', RED = '#ff5148', BLUE = '#58c7ff';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, k) => a + (b - a) * k;
let box, cv, g, kind = '', dpr = 1, wait = 0, S = null;

export function start(el) {
  box = el; box.innerHTML = '<canvas></canvas><span class="stn"></span>';
  cv = box.firstChild; g = cv.getContext('2d');
}
// a vehicle's health as 0..1 (a missing or broken number reads as full, never as an empty bar)
const hpOf = (v) => { const m = v?.T?.hp, h = v?.hp; return m > 0 && Number.isFinite(h) ? clamp(h / m, 0, 1) : 1; };
export const kindOf = (T) => (T.heli || T.plane ? 'air' : T.bike ? '' : 'car');
export function reset(v) { S = { sp: Math.abs(v.speed || 0) * MPH, rpm: 0, hp: hpOf(v), lag: hpOf(v), lagT: 0, alt: null, vs: 0, y: v.y, pit: 0, rol: 0, thr: v.thr || 0, pop: 0, gear: '' }; wait = 0; }

const font = (px, w = 700) => { g.font = `${w} ${px}px ${NUM}`; };
// (mw: the widest it may be, so it stays clear of its neighbour even in a stand-in font)
function txt(s, x, y, px, col = WHITE, al = 'left', w = 700, mw = 999) { font(px, w); g.textAlign = al; g.lineWidth = Math.max(2.5, px * 0.13); g.strokeStyle = 'rgba(0,0,0,.72)'; g.strokeText(s, x, y, mw); g.fillStyle = col; g.fillText(s, x, y, mw); }
function slant(x, y, w, h, col) { const k = h * 0.32; g.fillStyle = col; g.beginPath(); g.moveTo(x + k, y); g.lineTo(x + w + k, y); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.fill(); }
function bar(x, y, w, h, f, col, lag = f) { slant(x - 1.5, y - 1.5, w + 3, h + 3, 'rgba(0,0,0,.55)'); slant(x, y, w, h, OFF); if (lag > f + 0.004) slant(x, y, w * lag, h, 'rgba(255,255,255,.85)'); if (f > 0.004) slant(x, y, w * f, h, col); }
const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

export function draw(v, station, nitro, dt) {
  const k = kindOf(v.T), blink = performance.now() % 500 < 280;
  // eased every frame, drawn at 30 a second
  const mph = Math.abs(v.speed || 0) * MPH, e = (r) => 1 - Math.exp(-dt * r), air = k === 'air', geared = v.gearN != null && !air && !v.T.boat && !v.T.tank;
  S.sp = Number.isFinite(S.sp) ? lerp(S.sp, mph, e(16)) : mph;
  S.rpm = lerp(S.rpm, clamp(geared ? v.rpm || 0 : mph / (topOf(v.T) * MPH), 0, 1), e(20)) || 0;
  const hp = hpOf(v); if (hp < S.lag - 0.001) { if (S.lag - S.hp < 0.002) S.lagT = 0.55; } else S.lag = hp;
  S.hp = lerp(S.hp, hp, e(hp > S.hp ? 4 : 14)); if (S.lagT > 0) S.lagT -= dt; else S.lag = lerp(S.lag, S.hp, e(3.5)); S.lag = Math.max(S.lag, S.hp); S.pop = Math.max(0, S.pop - dt * 5);
  if (air) {
    const gy = W.isLand(v.x, v.z) ? W.groundHeight(v.x, v.z) : W.WATER_Y, alt = Math.max(0, (v.T.plane && Number.isFinite(v.alt) ? v.alt : v.y - gy)) * FT;
    S.alt = S.alt === null || !Number.isFinite(S.alt) ? alt : lerp(S.alt, alt, e(10)); const vy = clamp((v.y - S.y) / Math.max(dt, 1e-3), -90, 90); S.y = v.y; S.vs = lerp(S.vs, vy, e(4)) || 0;
    S.pit = lerp(S.pit, v.pitch || 0, e(14)) || 0; S.rol = lerp(S.rol, (v.T.plane ? v.roll : v.tilt) || 0, e(14)) || 0; S.thr = lerp(S.thr, v.T.plane ? v.thr || 0 : Math.abs(v.thrHeli || 0), e(10)) || 0;
  }
  wait -= dt; if (wait > 0 && kind === k) return; wait = 1 / 31;
  const R = Math.min(2, window.devicePixelRatio || 1);
  if (kind !== k || dpr !== R) { kind = k; dpr = R; const [w, h] = SIZE[k]; cv.width = w * R; cv.height = h * R; box.className = k; }
  const [w, h] = SIZE[k]; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.lineJoin = 'round'; g.textBaseline = 'alphabetic';
  (air ? drawAir : drawCar)(v, w, h, nitro, blink, geared, mph);
  const st = box.lastChild; if (st.textContent !== station) st.textContent = station;
}
const wear = (v, hp, blink) => { const dead = v.exploded || (Number.isFinite(v.hp) && v.hp <= 0) || !!v.burnAt; return [dead ? (v.exploded ? 'WRECK' : 'FIRE') : Math.ceil(hp * 100) + '%', dead || hp <= 0.3 ? (blink ? RED : '#ffb0ab') : hp <= 0.6 ? AMBER : WHITE]; };

function drawCar(v, w, h, nitro, blink, geared, mph) {
  const T = v.T, X = w - 8;
  // the speed: big and slanted, with the empty hundreds showing faintly
  const n = String(Math.round(S.sp)), red = geared && S.rpm > 0.9;
  g.save(); g.transform(1, 0, -0.16, 1, 12, 0); txt('MPH', X, 58, 17, DIM, 'right', 700, 28); font(66, 800); const x1 = X - 38, wd = g.measureText('0').width; g.textAlign = 'right';
  g.fillStyle = 'rgba(255,255,255,.13)'; g.fillText('0'.repeat(Math.max(0, 3 - n.length)), x1 - wd * n.length, 58); txt(n, x1, 58, 66, WHITE, 'right', 800); g.restore();
  // the gear, or what sort of thing this is
  const G = !geared ? '' : v.gearN === -1 ? 'R' : mph < 1 && !(v.rpm > 0.2) ? 'N' : String(v.gearN || 1); if (G !== S.gear) { S.gear = G; S.pop = 1; }
  if (G) { const px = 30 + 9 * S.pop; txt(G, 25, 57, px, red && blink ? RED : AMBER, 'center', 800); txt('GEAR', 25, 24, 11, DIM, 'center'); }
  // the rev bar: 30 slanted blocks that rise towards the red line
  const N = 30, bw = (w - 22) / N; for (let i = 0; i < N; i++) { const k = (i + 0.5) / N, hh = 5 + 12 * k * k, on = k < S.rpm; slant(8 + i * bw - 1, 84 - hh - 1, bw - 0.6, hh + 2, 'rgba(0,0,0,.5)'); slant(8 + i * bw, 84 - hh, bw - 2.4, hh, on ? (geared && k > 0.86 ? RED : geared && k > 0.72 ? AMBER : WHITE) : geared && k > 0.86 ? 'rgba(255,81,72,.3)' : OFF); }
  // body, then nitro or the tank's gun
  const [pct, col] = wear(v, S.hp, blink); txt('BODY', 8, 104, 13, DIM, 'left', 700, 31); bar(44, 95, 155, 8, S.hp, S.hp > 0.6 ? GREEN : S.hp > 0.3 ? AMBER : RED, S.lag); txt(pct, X, 104, 14, col, 'right', 700, 34);
  if (nitroOf(v)) { txt('NOS', 8, 122, 13, DIM); bar(44, 113, 155, 8, clamp(nitro, 0, 1), v.boosting && blink ? WHITE : BLUE); txt(Math.round(clamp(nitro, 0, 1) * 100) + '%', X, 122, 14, nitro > 0.02 ? BLUE : DIM, 'right'); }
  else if (T.tank && !(v.uiSeat > 1)) { const rdy = v.uiSeat === 1 || !(v.reload > 0); txt(v.uiSeat === 1 ? 'ROOF GUN' : 'MAIN GUN', 8, 122, 13, DIM); txt(rdy ? 'READY' : 'LOADING', X, 122, 14, rdy ? GREEN : AMBER, 'right'); }
}

const CARD = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
function drawAir(v, w, h, nitro, blink) {
  const T = v.T, cx = w / 2, cy = 88, r = 56, up = v.air > 0;
  // backing: one quiet dark panel
  rr(1, 1, w - 2, h - 2, 12); g.fillStyle = 'rgba(8,12,17,.58)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1; g.stroke();
  // heading strip
  const hd = ((Math.atan2(Math.sin(v.h), -Math.cos(v.h)) * 180) / Math.PI + 360) % 360; g.save(); rr(58, 7, w - 116, 18, 4); g.clip();
  for (let a = Math.floor((hd - 60) / 15) * 15; a <= hd + 60; a += 15) { const x = cx + (a - hd) * 1.7, q = (a + 360) % 360; if (CARD[q]) txt(CARD[q], x, 21, q % 90 ? 12 : 15, q === 0 ? '#ff8a6a' : WHITE, 'center'); else { g.fillStyle = DIM; g.fillRect(x - 0.5, 13, 1, 6); } }
  g.restore(); g.fillStyle = AMBER; g.beginPath(); g.moveTo(cx - 4, 26); g.lineTo(cx + 4, 26); g.lineTo(cx, 31); g.fill();
  // the horizon: sky and ground turn with the bank and slide with the pitch
  g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip(); g.translate(cx, cy); g.rotate(-S.rol); const P = 95, y0 = clamp(S.pit * P, -r * 1.4, r * 1.4);
  g.fillStyle = '#2f7fc4'; g.fillRect(-90, -200, 180, 200 + y0); g.fillStyle = '#7a5532'; g.fillRect(-90, y0, 180, 220); g.fillStyle = WHITE; g.fillRect(-90, y0 - 0.9, 180, 1.8);
  for (let d = -40; d <= 40; d += 10) if (d) { const y = y0 - (d * Math.PI / 180) * P, l = d % 20 ? 8 : 15; g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(-l, y - 0.6, l * 2, 1.2); }
  g.restore(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, r + 1, 0, 7); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.2; g.beginPath(); g.arc(cx, cy, r + 2, 0, 7); g.stroke();
  g.strokeStyle = '#111'; g.lineWidth = 5; const wings = () => { g.beginPath(); g.moveTo(cx - 28, cy); g.lineTo(cx - 10, cy); g.lineTo(cx - 5, cy + 6); g.moveTo(cx + 28, cy); g.lineTo(cx + 10, cy); g.lineTo(cx + 5, cy + 6); g.stroke(); }; wings(); g.strokeStyle = AMBER; g.lineWidth = 2.6; wings(); g.fillStyle = AMBER; g.fillRect(cx - 1.5, cy - 1.5, 3, 3);
  // speed left, height right
  const slow = T.stall && up && Math.abs(v.speed || 0) < T.stall * 1.12;
  txt('SPEED', 12, 60, 11, DIM); txt(String(Math.round(S.sp)), 12, 90, 32, slow ? (blink ? RED : WHITE) : WHITE, 'left', 800); txt('MPH', 12, 104, 11, DIM);
  const A = S.alt; txt('HEIGHT', w - 12, 60, 11, DIM, 'right'); txt((A < 100 ? Math.round(A) : Math.round(A / 10) * 10).toLocaleString('en-US'), w - 12, 90, A >= 1000 ? 28 : 32, WHITE, 'right', 800, 70); txt('FT', w - 12, 104, 11, DIM, 'right');
  // climb or sink, coloured by what the gear takes when you're low
  const vs = Math.round((S.vs * 196.85) / 50) * 50, ap = T.plane ? v.appr : null, kk = ap ? Math.max(0, ap.sink) / ap.lim : 0;
  txt((vs > 0 ? '▲ ' : vs < 0 ? '▼ ' : '') + Math.abs(vs).toLocaleString('en-US'), w - 12, 128, 15, ap ? (kk < 0.55 ? GREEN : kk < 0.85 ? AMBER : RED) : DIM, 'right'); txt('FT/MIN', w - 12, 140, 9, DIM, 'right');
  // throttle and body
  txt(T.plane ? 'THROTTLE' : 'LIFT', 12, 166, 12, DIM, 'left', 700, 48); bar(66, 157, 74, 8, clamp(S.thr, 0, 1), v.ab ? '#ff9f43' : BLUE);
  const [pct, col] = wear(v, S.hp, blink); txt('BODY', 158, 166, 12, DIM, 'left', 700, 25); bar(189, 157, 58, 8, S.hp, S.hp > 0.6 ? GREEN : S.hp > 0.3 ? AMBER : RED, S.lag); txt(pct, w - 12, 166, 13, col, 'right', 700, 33);
  // the landing aid: always this row (empty when there's no runway ahead)
  const L = ap && ap.rw; rr(10, 174, w - 20, 22, 5); g.fillStyle = L ? 'rgba(88,199,255,.16)' : 'rgba(255,255,255,.05)'; g.fill();
  if (L) {
    const d = Math.round((L.steer * 180) / Math.PI), dist = L.dist < 30 ? 'OVER THE RUNWAY' : 'RUNWAY ' + (L.dist > 950 ? (L.dist / 1609).toFixed(1) + ' mi' : Math.round(L.dist * 3.281 / 50) * 50 + ' ft');
    txt(dist, 18, 190, 14, WHITE, 'left', 700, 122); txt(d > 2 ? `◄ ${d}°` : d < -2 ? `${-d}° ►` : '▲', cx + 18, 190, 14, Math.abs(d) > 2 ? AMBER : GREEN, 'center', 700, 40); txt(L.glide > 0 ? 'TOO HIGH' : L.glide < 0 ? 'TOO LOW' : 'ON PATH', w - 18, 190, 14, L.glide ? AMBER : GREEN, 'right', 700, 78);
  } else txt(!up ? 'ON THE GROUND' : T.heli ? 'IN THE AIR' : 'NO RUNWAY AHEAD', cx, 190, 12, 'rgba(255,255,255,.35)', 'center');
  // lamps: each has its own place and only lights up
  const gear = T.jet ? v.gear !== 0 : T.liner ? !v.gearUp : true, lamps = [['STALL', slow, RED], ['GEAR', gear, GREEN], T.jet ? ['A/B', !!v.ab, '#ff9f43'] : ['SINK', kk > 0.85, RED], T.jet ? [`MSL ${v.msl ?? 4}`, (v.msl ?? 4) > 0, BLUE] : ['ENGINE', S.hp > 0.3, GREEN]], lw = (w - 20 - 18) / 4;
  lamps.forEach(([t, on, c], i) => { const x = 10 + i * (lw + 6), hot = on && (c !== RED || blink); rr(x, 202, lw, 17, 4); g.fillStyle = hot ? c : 'rgba(255,255,255,.07)'; g.fill(); font(12, 800); g.textAlign = 'center'; g.fillStyle = hot ? '#0b0f14' : 'rgba(255,255,255,.38)'; g.fillText(t, x + lw / 2, 215); });
}
