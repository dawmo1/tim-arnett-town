// Compass strip, top centre of the HUD: N / E / S / W with ticks every 15°, sliding with the camera, and the minimap's
// nearby blips (same icons and colours, from ui.drawBlip) hanging under it. Your map waypoint is always on it, with its
// distance; everything else only within RANGE metres and in front of you, fading and shrinking with distance.
// One small canvas: the heading redraws every frame it changes, the marker list is rebuilt a few times a second.
// Map coordinates: x east, z south. A yaw faces (sin yaw, cos yaw), so its bearing from north is atan2(sin, -cos).
import { drawBlip } from './ui.js';
import { fmtDist } from './util.js';

const RANGE = 420, RANGE2 = RANGE * RANGE; // metres
const SPAN = Math.PI, MIN_K = 2.3 * 180 / Math.PI; // the strip shows up to 180° (90° either side of the view), at least 2.3 px a degree when it's narrow
const MAX = 32; // markers kept (the nearest ones)
const SCAN_MS = 250; // marker search a few times a second
const H = 56, BAND = 22; // canvas height and the dark band's height (CSS px)
const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';
const F_BIG = `600 16px ${FONT}`, F_SMALL = `600 11px ${FONT}`, F_DIST = `600 13px ${FONT}`; // built once (no strings per frame)
const WP = '#b678ff'; // the minimap's waypoint purple
const LABELS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const TAU = Math.PI * 2, DEG15 = Math.PI / 12;

const cv = Object.assign(document.createElement('canvas'), { id: 'compass' });
cv.setAttribute('aria-hidden', 'true'); cv.style.display = 'none';
const g = cv.getContext('2d');
const narrow = matchMedia('(max-width: 600px)'); // no room between the help box and the cash on a phone held upright
let w = 0, dpr = 1, band = null, shown = false, on = true;
// marker pool: filled in place, nearest first
const pool = Array.from({ length: MAX }, () => ({ x: 0, z: 0, d: 0, b: null }));
let count = 0, lastScan = -1e9, dirty = true;
const wp = { on: false, x: 0, z: 0, text: '', d: -1 };
let lastH = NaN, lastX = NaN, lastZ = NaN, lastDraw = 0, gap = 0;

export function initCompass(hud) { hud.append(cv); addEventListener('resize', () => { if (shown) fit(); }); }
export function setCompassOn(v) { on = !!v; }
// Low quality redraws it at most every `ms` (a canvas of text and icons each frame adds up on a slow CPU)
export function setCompassRate(ms) { gap = ms; }

function fit() {
  w = cv.clientWidth; dpr = Math.min(2, devicePixelRatio || 1);
  if (!w) return;
  cv.width = Math.round(w * dpr); cv.height = Math.round(H * dpr);
  band = g.createLinearGradient(0, 0, w, 0); // dark in the middle, fading out at both ends
  band.addColorStop(0, 'rgba(0,0,0,0)'); band.addColorStop(0.16, 'rgba(0,0,0,.55)'); band.addColorStop(0.84, 'rgba(0,0,0,.55)'); band.addColorStop(1, 'rgba(0,0,0,0)');
  dirty = true;
}
const wrap = (a) => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };

// a few times a second: the nearby blips from the minimap's list (cops only while you're wanted), and the waypoint.
// route = the GPS route (its length is the waypoint distance, as on the minimap)
export function compassMarkers(blips, waypoint, route, px, pz, wanted) {
  const now = performance.now();
  if (!shown || now - lastScan < SCAN_MS) return;
  lastScan = now; count = 0;
  for (let i = 0; i < blips.length; i++) {
    const b = blips[i];
    if (b.cop && !wanted) continue;
    const dx = b.x - px, dz = b.z - pz, d2 = dx * dx + dz * dz;
    if (d2 > RANGE2 || d2 < 4) continue;
    // insertion into the nearest-first pool
    let j = count < MAX ? count++ : MAX;
    if (j === MAX) { if (d2 >= pool[MAX - 1].d) continue; j = MAX - 1; }
    const slot = pool[j];
    while (j > 0 && pool[j - 1].d > d2) { pool[j] = pool[j - 1]; j--; }
    pool[j] = slot; slot.x = b.x; slot.z = b.z; slot.d = d2; slot.b = b;
  }
  wp.on = !!waypoint;
  if (waypoint) {
    wp.x = waypoint.x; wp.z = waypoint.z;
    let d = 0;
    if (route && route.length > 1) { d = Math.hypot(route[0][0] - px, route[0][1] - pz); for (let i = 1; i < route.length; i++) d += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]); }
    else d = Math.hypot(waypoint.x - px, waypoint.z - pz);
    const r = Math.round(d / 5);
    if (r !== wp.d) { wp.d = r; wp.text = fmtDist(d); }
  }
  dirty = true;
}

// every frame: yaw = camera yaw, px/pz = where you are; show = false hides it (menus, minigames, shops, interiors)
export function compassFrame(yaw, px, pz, show) {
  show = show && on && !narrow.matches;
  if (show !== shown) { shown = show; cv.style.display = show ? '' : 'none'; if (show) { fit(); lastScan = -1e9; } }
  if (!show || !w) return;
  const head = Math.atan2(Math.sin(yaw), -Math.cos(yaw)); // bearing from north, clockwise
  if (!dirty && Math.abs(wrap(head - lastH)) < 0.0004 && Math.abs(px - lastX) < 0.3 && Math.abs(pz - lastZ) < 0.3) return;
  const now = performance.now(); if (gap && now - lastDraw < gap) return;
  lastDraw = now; dirty = false; lastH = head; lastX = px; lastZ = pz;
  draw(head, px, pz);
}

function draw(head, px, pz) {
  const cx = w / 2, k = Math.max(w / SPAN, MIN_K), half = cx - 6, span = w / k; // k = pixels per radian
  const edge = (x) => Math.max(0, Math.min(1, (half - Math.abs(x - cx)) / (w * 0.12))); // fade near the ends
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, H);
  g.fillStyle = band; g.fillRect(0, 0, w, BAND);
  g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(w * 0.16, BAND - 1, w * 0.68, 1); // hairline under the band
  // ticks every 15°, longer for the intercardinals, letters for the cardinals (small ones for NE, SE...)
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const first = Math.ceil((head - span / 2) / DEG15);
  for (let i = first; i * DEG15 <= head + span / 2; i++) {
    const a = i * DEG15, x = cx + (a - head) * k, f = edge(x);
    if (f <= 0) continue;
    const n = ((i % 24) + 24) % 24; // 0 = N, 6 = E, ...
    g.globalAlpha = f;
    if (n % 6 === 0) {
      g.fillStyle = '#fff'; g.font = F_BIG;
      g.fillText(LABELS[n / 3], x, BAND / 2 + 1);
    } else if (n % 3 === 0) {
      g.fillStyle = 'rgba(255,255,255,.62)'; g.font = F_SMALL;
      g.fillText(LABELS[n / 3], x, BAND / 2 - 1);
      g.fillRect(x - 0.75, BAND - 5, 1.5, 4);
    } else { g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(x - 0.5, BAND - 6, 1, 5); }
  }
  g.globalAlpha = 1;
  // markers: far ones first so the nearest sit on top; behind you (off the strip) they're left off
  const y = BAND + 10;
  for (let i = count - 1; i >= 0; i--) {
    const m = pool[i], dx = m.x - px, dz = m.z - pz;
    const x = cx + wrap(Math.atan2(dx, -dz) - head) * k;
    const f = edge(x);
    if (f <= 0) continue;
    const t = Math.min(1, Math.sqrt(dx * dx + dz * dz) / RANGE); // (you may have moved since the last search)
    g.globalAlpha = f * (1 - 0.55 * t);
    const r = (m.b.type ? 7 : 5.5) * (1 - 0.35 * t);
    drawBlip(g, m.b, x, y, r);
  }
  // the waypoint: always on, pinned to an end with an arrow when it's off to the side or behind you
  if (wp.on) {
    const dx = wp.x - px, dz = wp.z - pz, off = wrap(Math.atan2(dx, -dz) - head);
    let x = cx + off * k; const out = Math.abs(x - cx) > half - 8;
    if (out) x = cx + Math.sign(off) * (half - 8);
    g.globalAlpha = 1;
    g.fillStyle = WP; g.strokeStyle = '#000'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, 6.5, 0, TAU); g.fill(); g.stroke();
    if (out) { const s = Math.sign(off); g.beginPath(); g.moveTo(x + s * 15, y); g.lineTo(x + s * 9, y - 4.5); g.lineTo(x + s * 9, y + 4.5); g.closePath(); g.fill(); g.stroke(); }
    g.font = F_DIST; g.textBaseline = 'top';
    g.textAlign = out ? (off > 0 ? 'right' : 'left') : 'center';
    const tx = out ? x + (off > 0 ? 8 : -8) : x;
    g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(wp.text, tx, y + 9);
    g.fillStyle = '#fff'; g.fillText(wp.text, tx, y + 9);
  }
  // centre mark: a small white notch under the band
  g.globalAlpha = 1; g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(cx, BAND - 4); g.lineTo(cx + 4.5, BAND + 2); g.lineTo(cx - 4.5, BAND + 2); g.closePath(); g.fill();
}
