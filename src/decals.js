// Decals (the mod shops' Decals menu): sticker designs drawn on canvas and the player's own uploaded images, laid onto a
// car's painted panels. v.mods.dec is a short code, one entry per slot: slot letter (w full livery, h hood, r roof,
// t trunk, d doors) + design letter (a-n, DESIGNS) + colour (PALETTE index in hex), or slot + 'U' + a 6-character image
// id (an uploaded image). Example: "ha3db0" = white racing stripes on the hood, a checkered band on the doors. Saved
// with the car (gar ... mods.dec) and sent in the vehicle record (dc: the code only, never a picture).
// Custom images: the uploader's browser keeps the full-size copy (IndexedDB 'tat-decals'). A small copy (at most 40000
// characters as a data: URL) goes to the database at decalImg/{id} the first time a car of ours is sent wearing it
// (shareImage, from main.js writeVeh); other players fetch it once by id when a car's dc names a picture they don't have,
// and keep it ('tat-decals-net', the newest 150). The rules let only the uploader write it (once) and let the uploader
// or an admin delete it (console: decalimg). Until those rules are published, or for a picture an admin deleted, the
// others just see the car's paint there.
//
// How a decal is laid on: for each slot the car's painted triangles that face that way (the hood part's top, the doors'
// outsides below the windows, the roof above the glass...) are projected flat onto a rectangle, which gives them
// texture coordinates. The copy sits 4 mm off the paint and moves with its part (doors open, a hood flies off).
// The geometry is built once per car type and slot; materials once per design, colour and shape.
import * as THREE from 'three';
import { PALETTE } from './carmods.js';
import { net, getDecalImg, putDecalImg, delDecalImg, decalImgOwner } from './net.js';

export const SLOTS = { w: 'Full livery', h: 'Hood', r: 'Roof', t: 'Trunk', d: 'Doors' };
const ORDER = 'whrtd';
// cars that take decals: anything with a painted body you'd drive on the road (not bikes, boats, aircraft or tanks)
export const decalsOk = (T) => !!T && !T.bike && !T.ebike && !T.boat && !T.heli && !T.plane && !T.mil && !T.police;

// ---------- the code ----------
const RE = /([whrtd])(U[a-z0-9]{6}|[a-n][0-9a-f])/g;
export function parseDec(code) { const o = {}; if (typeof code === 'string') for (const m of code.slice(0, 64).matchAll(RE)) o[m[1]] = m[2]; return o; }
export const decCode = (o) => [...ORDER].filter((s) => o[s]).map((s) => s + o[s]).join('');
export const getDecal = (code, s) => parseDec(code)[s] || '';
export function setDecal(code, s, val) { const o = parseDec(code); if (val) o[s] = val; else delete o[s]; return decCode(o); }
// a clean copy for the save and the network (nothing but valid entries, at most 40 characters)
export const cleanDec = (code) => decCode(parseDec(code));
// the same code without the custom images (what an older save or another player can use)
export const sharedDec = (code) => { const o = parseDec(code); for (const s in o) if (o[s][0] === 'U') delete o[s]; return decCode(o); };

// ---------- drawing ----------
const hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
const FONT = "'Pricedown Bl', 'Pricedown', Impact, sans-serif", SANS = "'Barlow Condensed', 'Arial Narrow', Arial, sans-serif";
const darker = (c, k = 0.55) => { const o = new THREE.Color(c).multiplyScalar(k); return '#' + o.getHexString(); };
const light = (c) => { const o = new THREE.Color(c); return 0.3 * o.r + 0.59 * o.g + 0.11 * o.b > 0.55; };
// text that fits a box (shrinks to the width)
function text(g, s, x, y, size, font, w, fill, stroke, lw = 0) {
  g.font = `${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (stroke && lw) { g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = stroke; g.strokeText(s, x, y, w); }
  g.fillStyle = fill; g.fillText(s, x, y, w);
}
// "stretch" designs draw in the car's frame: x from the front of the panel (0) to the back (L), y across it (0..A;
// on the sides 0 is the top edge). "contain" designs draw upright on a square, read the way you'd look at that panel.
function flames(g, L, A, c) {
  const base = A * 0.98, n = 7, gr = g.createLinearGradient(0, 0, L * 0.75, 0);
  gr.addColorStop(0, '#fff2a8'); gr.addColorStop(0.25, '#ffc21a'); gr.addColorStop(0.6, hex(c)); gr.addColorStop(1, darker(c, 0.8));
  const tongue = (k, inset) => {
    g.beginPath(); g.moveTo(-2, A * (0.12 + inset));
    for (let i = 0; i < n; i++) {
      const y0 = A * (0.12 + inset) + ((base - A * 0.24 - 2 * A * inset) * i) / n, y1 = y0 + (base - A * 0.24 - 2 * A * inset) / n;
      const len = L * k * (0.45 + 0.55 * Math.abs(Math.sin(i * 1.7 + 0.6)));
      g.quadraticCurveTo(len * 0.55, y0 - A * 0.06, len, y0 + (y1 - y0) * 0.2);
      g.quadraticCurveTo(len * 0.5, y0 + (y1 - y0) * 0.55, len * 0.3, y1);
    }
    g.lineTo(-2, A * (0.88 - inset)); g.closePath();
  };
  tongue(0.78, 0); g.fillStyle = gr; g.fill(); g.lineWidth = Math.max(2, A * 0.02); g.strokeStyle = darker(c, 0.35); g.stroke();
  tongue(0.42, 0.12); g.fillStyle = 'rgba(255,246,190,.85)'; g.fill();
}
function swoosh(g, L, A, c) {
  g.fillStyle = hex(c); g.strokeStyle = darker(c, 0.4); g.lineWidth = Math.max(2, A * 0.025);
  for (const [y, k, t] of [[0.55, 1, 0.16], [0.36, 0.7, 0.1]]) {
    g.beginPath(); g.moveTo(L * 0.02, A * y);
    g.bezierCurveTo(L * 0.25 * k, A * (y - 0.35), L * 0.5 * k, A * (y + 0.25), L * 0.95 * k, A * (y - 0.2));
    g.bezierCurveTo(L * 0.55 * k, A * (y + 0.25 + t), L * 0.3 * k, A * (y - 0.15 + t), L * 0.02, A * (y + t));
    g.closePath(); g.fill(); g.stroke();
    for (let i = 1; i < 4; i++) { const x = L * k * (0.2 + i * 0.17); g.beginPath(); g.moveTo(x, A * (y + t * 0.4 - 0.12 + i * 0.02)); g.lineTo(x + L * 0.08 * k, A * (y - 0.3 + i * 0.04)); g.lineTo(x + L * 0.03 * k, A * (y + t * 0.3 - 0.06)); g.closePath(); g.fill(); g.stroke(); }
  }
}
function checks(g, x0, y0, w, h, sq) {
  const nx = Math.ceil(w / sq), ny = Math.max(1, Math.round(h / sq)), s = h / ny;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; g.fillRect(x0 + i * sq, y0 + j * s, Math.min(sq, x0 + w - (x0 + i * sq)) + 0.5, s + 0.5); }
}
function roundel(g, S, c, num) {
  g.beginPath(); g.arc(S / 2, S / 2, S * 0.46, 0, Math.PI * 2); g.fillStyle = hex(c); g.fill();
  g.beginPath(); g.arc(S / 2, S / 2, S * 0.38, 0, Math.PI * 2); g.fillStyle = '#f6f6f2'; g.fill();
  text(g, num, S / 2, S * 0.54, S * (num.length > 2 ? 0.34 : 0.48), FONT, S * 0.66, '#111');
}
function sticker(g, S, h, bg, edge) { // a rounded sticker strip h tall across the square
  const y = (S - h) / 2, r = h * 0.18;
  g.beginPath(); g.roundRect(S * 0.04, y, S * 0.92, h, r); g.fillStyle = bg; g.fill();
  if (edge) { g.lineWidth = S * 0.018; g.strokeStyle = edge; g.stroke(); }
  return y;
}
function camo(g, L, A, c, ppm) {
  let s = 9; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const tones = [darker(c, 1), darker(c, 0.7), '#3b3a2a', '#1d1f19'];
  g.fillStyle = tones[0]; g.fillRect(0, 0, L, A);
  const blob = ppm * 0.35;
  for (let k = 1; k < 4; k++) for (let i = 0; i < (L * A) / (blob * blob) * 0.5; i++) {
    const x = rnd() * L, y = rnd() * A; g.fillStyle = tones[k]; g.beginPath();
    for (let a = 0; a < 7; a++) { const r = blob * (0.4 + rnd() * 0.6), ang = (a / 7) * Math.PI * 2; g[a ? 'lineTo' : 'moveTo'](x + Math.cos(ang) * r * 1.6, y + Math.sin(ang) * r); }
    g.closePath(); g.fill();
  }
}
// id = the letter in the code; slots it fits; fit; colour = takes a colour; dir = a direction (front to back), mirrored on
// the right side so it still starts at the front (no lettering); price for one slot (a full livery costs double)
export const DESIGNS = [
  { name: 'Racing stripes', slots: 'whrt', fit: 'stretch', colour: true, price: 900,
    draw(g, L, A, c, face) {
      g.fillStyle = hex(c); g.strokeStyle = light(c) ? '#1a1a1a' : '#f2f2f2'; g.lineWidth = A * 0.012;
      if (face === 'side') { g.fillRect(0, A * 0.62, L, A * 0.12); return; }
      for (const y of [0.33, 0.55]) { g.fillRect(0, A * y, L, A * 0.12); g.strokeRect(-4, A * (y - 0.02), L + 8, A * 0.16); }
    } },
  { name: 'Checkered band', slots: 'whrtd', fit: 'stretch', colour: false, price: 1200,
    draw(g, L, A, c, face, ppm) {
      const sq = ppm * 0.1;
      if (face === 'side') { checks(g, 0, A * 0.55, L, sq * 2, sq); return; }
      checks(g, 0, A * 0.3, L, sq * 2, sq); checks(g, 0, A * 0.7 - sq * 2, L, sq * 2, sq);
    } },
  { name: 'Pinstripes', slots: 'wd', fit: 'stretch', colour: true, dir: true, price: 500,
    draw(g, L, A, c, face) {
      g.strokeStyle = hex(c); g.lineCap = 'round';
      if (face !== 'side') { g.lineWidth = A * 0.012; for (const y of [0.08, 0.92]) { g.beginPath(); g.moveTo(0, A * y); g.lineTo(L, A * y); g.stroke(); } return; }
      for (const [y, w] of [[0.3, 0.035], [0.38, 0.018]]) { g.lineWidth = A * w; g.beginPath(); g.moveTo(L * 0.02, A * (y + 0.08)); g.quadraticCurveTo(L * 0.1, A * y, L * 0.3, A * y); g.lineTo(L * 0.97, A * y); g.stroke(); }
    } },
  { name: 'Flames', slots: 'whd', fit: 'stretch', colour: true, dir: true, price: 2500,
    draw(g, L, A, c, face) { if (face === 'side') flames(g, L * 0.9, A, c); else { g.save(); g.translate(0, A * 0.15); flames(g, L * (face === 'top' ? 0.45 : 0.95), A * 0.7, c); g.restore(); } } },
  { name: 'Tribal swoosh', slots: 'whd', fit: 'stretch', colour: true, dir: true, price: 1800,
    draw(g, L, A, c, face) { if (face === 'side') swoosh(g, L, A, c); else if (face === 'hood') { g.save(); g.translate(0, A * 0.1); swoosh(g, L, A * 0.8, c); g.restore(); } } },
  { name: 'Camo', slots: 'whr', fit: 'stretch', colour: true, price: 3000,
    draw(g, L, A, c, face, ppm) { camo(g, L, A, c, ppm); } },
  { name: 'Number 07', slots: 'dhr', fit: 'contain', colour: true, price: 700, draw(g, S, c) { roundel(g, S, c, '07'); } },
  { name: 'Number 563', slots: 'dhr', fit: 'contain', colour: true, price: 700, draw(g, S, c) { roundel(g, S, c, '563'); } },
  { name: 'JDM band', slots: 'dht', fit: 'contain', colour: true, price: 1000,
    draw(g, S, c) {
      const y = sticker(g, S, S * 0.36, hex(c), '#111');
      g.beginPath(); g.arc(S * 0.22, y + S * 0.18, S * 0.12, 0, Math.PI * 2); g.fillStyle = '#d7192f'; g.fill(); g.lineWidth = S * 0.012; g.strokeStyle = '#fff'; g.stroke();
      text(g, 'JDM', S * 0.62, y + S * 0.15, S * 0.2, FONT, S * 0.5, light(c) ? '#111' : '#fff');
      text(g, 'QUAD CITIES TUNED', S * 0.62, y + S * 0.29, S * 0.06, SANS, S * 0.56, light(c) ? '#333' : '#ddd');
    } },
  { name: 'Arnett Auto', slots: 'dht', fit: 'contain', colour: false, price: 600,
    draw(g, S) {
      const y = sticker(g, S, S * 0.34, '#0b2240', '#f2f2f2');
      text(g, 'ARNETT', S / 2, y + S * 0.12, S * 0.17, FONT, S * 0.8, '#fff', '#1d5c9e', S * 0.02);
      text(g, 'AUTO  ·  CUSTOMS', S / 2, y + S * 0.26, S * 0.075, SANS, S * 0.8, '#8fc3ff');
    } },
  { name: 'Bluff Oil', slots: 'dht', fit: 'contain', colour: false, price: 800,
    draw(g, S) {
      const y = sticker(g, S, S * 0.36, '#f4f1e6', '#127a3a');
      g.fillStyle = '#127a3a'; g.beginPath(); g.moveTo(S * 0.1, y + S * 0.3); g.lineTo(S * 0.22, y + S * 0.06); g.lineTo(S * 0.34, y + S * 0.3); g.fill(); // the bluff
      text(g, 'BLUFF OIL', S * 0.62, y + S * 0.15, S * 0.13, FONT, S * 0.54, '#c62828');
      text(g, 'MOTOR OIL  ·  BETTENDORF IA', S * 0.62, y + S * 0.28, S * 0.055, SANS, S * 0.54, '#127a3a');
    } },
  { name: 'Mighty Miss Mufflers', slots: 'dht', fit: 'contain', colour: false, price: 800,
    draw(g, S) {
      const y = sticker(g, S, S * 0.36, '#111', '#e0a526');
      text(g, 'MIGHTY MISS', S / 2, y + S * 0.13, S * 0.12, FONT, S * 0.8, '#e0a526');
      text(g, 'MUFFLERS & EXHAUST', S / 2, y + S * 0.27, S * 0.07, SANS, S * 0.8, '#fff');
    } },
  { name: 'Tim Arnett Town', slots: 'wdhrt', fit: 'contain', colour: true, price: 1500,
    draw(g, S, c, face) {
      if (face) { // full livery: big lettering along the sides, a band over the top
        const [L, A] = [S, c.A]; g.fillStyle = hex(c.c);
        if (face === 'side') { g.fillRect(0, A * 0.86, L, A * 0.05); text(g, 'TIM ARNETT TOWN', L * 0.5, A * 0.7, A * 0.2, FONT, L * 0.7, hex(c.c), light(c.c) ? '#111' : '#fff', A * 0.025); } // (below the windows)
        else g.fillRect(0, A * 0.44, L, A * 0.12);
        return;
      }
      g.beginPath(); g.arc(S / 2, S / 2, S * 0.45, 0, Math.PI * 2); g.fillStyle = '#0d0f12'; g.fill(); g.lineWidth = S * 0.03; g.strokeStyle = hex(c); g.stroke();
      text(g, 'TIM', S / 2, S * 0.33, S * 0.16, FONT, S * 0.6, '#fff');
      text(g, 'ARNETT', S / 2, S * 0.5, S * 0.2, FONT, S * 0.76, hex(c), '#000', S * 0.015);
      text(g, 'TOWN', S / 2, S * 0.68, S * 0.16, FONT, S * 0.6, '#fff');
    } },
  { name: 'Quad Cities 563', slots: 'dhrt', fit: 'contain', colour: true, price: 1000,
    draw(g, S, c) {
      const y = sticker(g, S, S * 0.4, hex(c), '#111'), ink = light(c) ? '#111' : '#fff';
      g.strokeStyle = ink; g.lineWidth = S * 0.014; // the I-74 bridge's twin arches
      for (const x of [0.3, 0.7]) { g.beginPath(); g.moveTo(S * (x - 0.17), y + S * 0.2); g.quadraticCurveTo(S * x, y - S * 0.02, S * (x + 0.17), y + S * 0.2); g.stroke(); }
      g.beginPath(); g.moveTo(S * 0.08, y + S * 0.2); g.lineTo(S * 0.92, y + S * 0.2); g.stroke();
      text(g, 'QUAD CITIES  563', S / 2, y + S * 0.31, S * 0.1, FONT, S * 0.84, ink);
    } },
];
DESIGNS.forEach((d, i) => { d.id = String.fromCharCode(97 + i); });
export const designOf = (val) => (val && val[0] !== 'U' ? DESIGNS[val.charCodeAt(0) - 97] || null : null);
export const priceOf = (d, s) => (s === 'w' ? d.price * 2 : d.price);
export const IMAGE_PRICE = { w: 5000, h: 2500, r: 2500, t: 2500, d: 3000 };

// ---------- custom images ----------
// id -> { state: 'loading' | 'ok' | 'missing', img, own (this browser uploaded it), wait: Set of cars to redo once it's in }
// Where a picture comes from: this browser's own uploads (IndexedDB 'tat-decals', full size), else this browser's copy
// of other players' pictures ('tat-decals-net'), else the database (decalImg/{id}, net.js getDecalImg), kept after that.
const images = new Map();
const dbps = {};
function db(name = 'tat-decals') {
  if (dbps[name]) return dbps[name];
  return (dbps[name] = new Promise((res) => {
    try {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('img');
      r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null);
    } catch { res(null); }
  }));
}
async function idb(mode, f, name) {
  const d = await db(name); if (!d) return null;
  return new Promise((res) => { try { const t = d.transaction('img', mode), q = f(t.objectStore('img')); q.onsuccess = () => res(q.result ?? null); q.onerror = () => res(null); } catch { res(null); } });
}
const NETDB = 'tat-decals-net', isPic = (u) => typeof u === 'string' && u.startsWith('data:image/');
// other players' pictures kept here: the newest 150 (their ids in localStorage, oldest first)
const lsList = (k) => { try { const a = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []; } catch { return []; } };
const lsSave = (k, a) => { try { localStorage.setItem(k, JSON.stringify(a)); } catch {} };
function keepNet(id, url) {
  idb('readwrite', (s) => s.put(url, id), NETDB);
  const a = lsList('tat-decal-cache').filter((x) => x !== id); a.push(id);
  while (a.length > 150) { const old = a.shift(); idb('readwrite', (s) => s.delete(old), NETDB); }
  lsSave('tat-decal-cache', a);
}
// a picture that isn't in the database (yet): its owner may be uploading it right now (the car's record and the
// upload go out together), so look again a few times before showing paint for the rest of the session
const RETRY = [2000, 4000, 8000, 20000, 60000];
function loadImage(id) {
  let e = images.get(id); if (e) return e;
  images.set(id, (e = { state: 'loading', img: null, own: false, wait: new Set() }));
  const show = (url) => {
    const im = new Image();
    im.onload = () => { e.img = im; e.state = 'ok'; for (const v of e.wait) if (v.mesh && v.mods?.dec?.includes('U' + id)) applyDecals(v); e.wait.clear(); };
    im.onerror = () => { e.state = 'missing'; e.wait.clear(); };
    im.src = url;
  };
  (async () => {
    let url = await idb('readonly', (s) => s.get(id));
    if (isPic(url)) { e.own = true; show(url); shareImage(id); return; } // (one of ours: make sure the others can see it)
    url = await idb('readonly', (s) => s.get(id), NETDB);
    if (isPic(url)) { show(url); return; }
    for (let k = 0; ; k++) {
      url = await getDecalImg(id);
      if (images.get(id) !== e) return; // (forgotten meanwhile: an admin deleted it)
      if (isPic(url) && url.length <= SHARE_MAX) { keepNet(id, url); show(url); return; }
      if (k >= RETRY.length) { e.state = 'missing'; e.wait.clear(); return; }
      await new Promise((r) => setTimeout(r, RETRY[k]));
    }
  })();
  return e;
}
// The copy the other players see: small, so a car's picture costs them one download of at most ~40 KB (once per browser;
// vehicle records only ever carry the id). A full livery as a JPEG of up to 256 x 128, a panel up to 160 x 160 as WebP
// (it keeps transparency; PNG where WebP can't be made), smaller and coarser until it fits.
const SHARE_MAX = 40000;
async function smallCopy(url) {
  const im = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });
  if (!im) return null;
  const wrap = im.naturalWidth >= im.naturalHeight * 1.5, c = document.createElement('canvas'), g = c.getContext('2d');
  for (const k of [1, 0.75, 0.5, 0.375]) {
    c.width = Math.round((wrap ? 256 : 160) * k); c.height = Math.round((wrap ? 128 : 160) * k);
    g.clearRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
    for (const q of [0.8, 0.6, 0.45]) {
      let out = c.toDataURL(wrap ? 'image/jpeg' : 'image/webp', q);
      if (!wrap && !out.startsWith('data:image/webp')) out = c.toDataURL('image/png');
      if (out.length <= SHARE_MAX) return out;
      if (out.startsWith('data:image/png')) break; // (no quality to turn down: smaller)
    }
  }
  return null;
}
// Put one of this browser's uploads in the database (once: the ids already up are remembered in localStorage). Called
// for every picture a car of ours is sent with (main.js writeVeh) and for our own pictures as they load. Refused (the
// rules not published yet) or offline: nothing happens, the others see the paint, and it's tried again next session.
const sharing = new Set(), markShared = (id) => lsSave('tat-decal-shared', [...lsList('tat-decal-shared').filter((x) => x !== id), id].slice(-200));
export async function shareImage(id) {
  if (sharing.has(id) || lsList('tat-decal-shared').includes(id)) return;
  sharing.add(id); // (one try a session: refused stays refused until the rules are published and the game reloads)
  const url = await idb('readonly', (s) => s.get(id)); if (!isPic(url)) return; // (not ours: somebody else's picture)
  const who = await decalImgOwner(id);
  if (who === undefined) { sharing.delete(id); return; } // offline: try again with the car's next write
  if (who) { if (who === net.uid) markShared(id); return; } // already up (this save on another browser, or it was cleared here)
  const d = await smallCopy(url); if (!d) return;
  const r = await putDecalImg(id, d);
  if (r) markShared(id); else if (r === undefined) sharing.delete(id);
}
export const shareImages = (code) => { for (const id of imageIds(code)) shareImage(id); };
// an admin deleted these pictures (admin.js): they go from this browser's copy and the cars wearing them show paint
// (our own uploads stay on our own screen)
export function forgetImages(ids, cars = []) {
  for (const id of ids) {
    if (typeof id !== 'string' || !/^[a-z0-9]{6}$/.test(id)) continue;
    idb('readwrite', (s) => s.delete(id), NETDB);
    const e = images.get(id); if (e?.own) continue;
    images.set(id, { state: 'missing', img: null, own: false, wait: new Set() });
    for (const v of cars) if (v.mesh && v.mods?.dec?.includes('U' + id)) applyDecals(v);
  }
}
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
// file -> a small re-encoded copy (no metadata, nothing fetched from anywhere): a full livery 512 x 256 JPEG cut to fit,
// a panel up to 256 x 256 keeping the whole picture and its transparency. Resolves to the new image id.
const TYPES_OK = /^image\/(png|jpeg|webp|gif)$/, MAX_BYTES = 10 * 1024 * 1024;
export async function importImage(file, wrap) {
  if (!file || !TYPES_OK.test(file.type)) throw new Error('Image files only: PNG, JPEG, WebP or GIF');
  if (file.size > MAX_BYTES) throw new Error('That image is over 10 MB');
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("That image couldn't be read")); i.src = url; });
    const w0 = im.naturalWidth, h0 = im.naturalHeight;
    if (w0 < 8 || h0 < 8 || w0 > 12000 || h0 > 12000) throw new Error("That image's size isn't supported");
    const c = document.createElement('canvas'), g = c.getContext('2d');
    let out;
    if (wrap) {
      c.width = 512; c.height = 256; const k = Math.max(512 / w0, 256 / h0);
      g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 256); g.drawImage(im, (512 - w0 * k) / 2, (256 - h0 * k) / 2, w0 * k, h0 * k);
      out = c.toDataURL('image/jpeg', 0.85);
    } else {
      c.width = c.height = 256; const k = Math.min(256 / w0, 256 / h0);
      g.drawImage(im, (256 - w0 * k) / 2, (256 - h0 * k) / 2, w0 * k, h0 * k);
      out = c.toDataURL('image/webp', 0.85); if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/png');
    }
    const id = newId();
    await idb('readwrite', (s) => s.put(out, id));
    const e = { state: 'loading', img: null, own: true, wait: new Set() }; images.set(id, e);
    await new Promise((res) => { const i = new Image(); i.onload = () => { e.img = i; e.state = 'ok'; res(); }; i.onerror = () => { e.state = 'missing'; res(); }; i.src = out; });
    return id;
  } finally { URL.revokeObjectURL(url); }
}
// drop stored images no car uses any more (ids = every image id still in the garage or on a car), and their shared copies
export async function pruneImages(ids) {
  const keys = await idb('readonly', (s) => s.getAllKeys()); if (!Array.isArray(keys)) return;
  const up = lsList('tat-decal-shared');
  for (const k of keys) {
    if (ids.has(k)) continue;
    idb('readwrite', (s) => s.delete(k)); images.delete(k);
    if (up.includes(k)) delDecalImg(k).then(() => lsSave('tat-decal-shared', lsList('tat-decal-shared').filter((x) => x !== k))).catch(() => {});
  }
}
export const imageIds = (code) => Object.values(parseDec(code)).filter((x) => x[0] === 'U').map((x) => x.slice(1));

// ---------- textures ----------
// "along": sets the canvas up so x runs along the car from the front of the panel and y across it
function along(g, w, h, frame) {
  if (frame === 'hood') { g.translate(0, h); g.rotate(-Math.PI / 2); return [h, w]; }
  if (frame === 'top') { g.translate(w, 0); g.rotate(Math.PI / 2); return [h, w]; }
  return [w, h];
}
const mats = new Map(); // key -> material (least recently used go first)
const pow2 = (x) => Math.max(64, Math.min(512, 2 ** Math.round(Math.log2(x))));
function material(key, w, h, paint) {
  let m = mats.get(key);
  if (m) { mats.delete(key); mats.set(key, m); return m; }
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.save(); paint(g); g.restore();
  g.clearRect(0, 0, w, 1); g.clearRect(0, h - 1, w, 1); g.clearRect(0, 0, 1, h); g.clearRect(w - 1, 0, 1, h); // a clear rim: outside the decal is clear
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  m = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.04, depthWrite: false, roughness: 0.42, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  mats.set(key, m);
  while (mats.size > 120) { const [k0, m0] = mats.entries().next().value; mats.delete(k0); m0.map.dispose(); m0.dispose(); }
  return m;
}
// part = { frame, du, dv, fit }: the panel's shape in metres
function decalMat(val, col, part, s) {
  const img = val[0] === 'U' ? images.get(val.slice(1)) : null, d = img ? null : designOf(val);
  if (part.fit === 'contain') {
    const S = 256;
    if (img) return material(`U${val}`, S, S, (g) => g.drawImage(img.img, 0, 0, S, S));
    return material(`${val}|c`, S, S, (g) => d.draw(g, S, col));
  }
  const a = part.du / part.dv, w = a >= 1 ? 512 : pow2(512 * a), h = a >= 1 ? pow2(512 / a) : 512, Lm = part.frame === 'side' ? part.du : part.dv;
  const face = part.frame, key = `${val}|${face}|${w}x${h}|${Math.round(Lm * 4)}|${s}`;
  return material(key, w, h, (g) => {
    const [L, A] = along(g, w, h, face), ppm = L / Lm;
    if (img) { g.drawImage(img.img, 0, 0, L, A); return; }
    if (d.fit === 'contain') { d.draw(g, L, { c: col, A }, face); return; } // (a lettered design's full-livery version)
    d.draw(g, L, A, col, face, ppm);
  });
}

// ---------- geometry ----------
// the faces a decal is projected from: n = facing, U / V = the texture's right / up in the car root's space
const FACES = {
  L: { n: [1, 0, 0], U: [0, 0, -1], V: [0, 1, 0], frame: 'side' },
  R: { n: [-1, 0, 0], U: [0, 0, 1], V: [0, 1, 0], frame: 'side' },
  Rm: { n: [-1, 0, 0], U: [0, 0, -1], V: [0, 1, 0], frame: 'side' }, // mirrored: a front-to-back design still starts at the front
  H: { n: [0, 1, 0], U: [1, 0, 0], V: [0, 0, -1], frame: 'hood' }, // read from in front of the car
  T: { n: [0, 1, 0], U: [-1, 0, 0], V: [0, 0, 1], frame: 'top' }, // read from behind
  B: { n: [0, 0, -1], U: [-1, 0, 0], V: [0, 1, 0], frame: 'top' }, // a tailgate
};
const dot = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z;
// every painted triangle of a car type, in the model root's space and in its part's own space (built once per type)
const sources = new Map();
function source(v) {
  const P = v.mesh.userData.parts, key = P.key;
  if (sources.has(key)) return sources.get(key);
  const root = v.mesh.userData.body.children[0];
  root.updateMatrixWorld(true);
  const rootInv = root.matrixWorld.clone().invert(), owners = new Map(Object.entries(P.parts).map(([k, c]) => [c, k]));
  const lo = new Set(P.lod ? P.lod.lo : []), ownerOf = (m) => { for (let o = m; o && o !== root; o = o.parent) { if (lo.has(o)) return null; if (owners.has(o)) return o; } return null; };
  const tris = [], toRoot = new THREE.Matrix4(), toOwn = new THREE.Matrix4(), nm = new THREE.Matrix3(), a = new THREE.Vector3(), n = new THREE.Vector3();
  const box = new THREE.Box3(), glass = { top: -Infinity, by: new Map() };
  root.traverse((m) => {
    if (!m.isMesh || !m.geometry.attributes.position) return;
    const own = ownerOf(m); if (!own) return;
    const mn = m.userData.mn;
    if (mn === 'glass') { // window lines: where door decals stop and the roof starts
      toRoot.multiplyMatrices(rootInv, m.matrixWorld);
      const Pz = m.geometry.attributes.position, nm0 = owners.get(own);
      for (let i = 0; i < Pz.count; i++) { a.fromBufferAttribute(Pz, i).applyMatrix4(toRoot); glass.top = Math.max(glass.top, a.y); glass.by.set(nm0, Math.min(glass.by.get(nm0) ?? Infinity, a.y)); }
      return;
    }
    if (mn !== 'paint' && mn !== 'paint2') return;
    const geo = m.userData.stockGeo || m.geometry, Pa = geo.attributes.position, Na = geo.attributes.normal, I = geo.index;
    toRoot.multiplyMatrices(rootInv, m.matrixWorld); toOwn.copy(own.matrixWorld).invert().multiply(m.matrixWorld); nm.getNormalMatrix(toOwn);
    const flip = toOwn.determinant() < 0, cnt = I ? I.count : Pa.count, name = owners.get(own);
    for (let t = 0; t + 2 < cnt; t += 3) {
      const rp = new Float32Array(9), lp = new Float32Array(9), ln = new Float32Array(9);
      for (let k = 0; k < 3; k++) {
        const i = I ? I.getX(t + (flip && k ? 3 - k : k)) : t + (flip && k ? 3 - k : k);
        a.fromBufferAttribute(Pa, i); const b = a.clone().applyMatrix4(toRoot); rp.set([b.x, b.y, b.z], k * 3); box.expandByPoint(b);
        a.applyMatrix4(toOwn); lp.set([a.x, a.y, a.z], k * 3);
        if (Na) { n.fromBufferAttribute(Na, i).applyMatrix3(nm).normalize(); ln.set([n.x, n.y, n.z], k * 3); }
      }
      // face normal in root space
      const ux = rp[3] - rp[0], uy = rp[4] - rp[1], uz = rp[5] - rp[2], vx = rp[6] - rp[0], vy = rp[7] - rp[1], vz = rp[8] - rp[2];
      let fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx; const fl = Math.hypot(fx, fy, fz) || 1;
      fx /= fl; fy /= fl; fz /= fl;
      if (!Na) for (let k = 0; k < 3; k++) ln.set([fx, fy, fz], k * 3); // (rough: root and part axes line up on these models)
      tris.push({ o: name, rp, lp, ln, n: [fx, fy, fz], cx: (rp[0] + rp[3] + rp[6]) / 3, cy: (rp[1] + rp[4] + rp[7]) / 3, cz: (rp[2] + rp[5] + rp[8]) / 3, area: fl / 2 });
    }
  });
  const S = { tris, box, glass };
  sources.set(key, S);
  return S;
}
// which triangles a slot covers, and from which face: [[face, triangles], ...]
function pick(S, P, s, dir) {
  const { tris, box, glass } = S, L = box.max.z - box.min.z, H = box.max.y - box.min.y, has = (k) => tris.some((t) => t.o === k);
  const facing = (f, min) => (t) => dot(FACES[f].n, ...t.n) > min;
  if (s === 'w') {
    const out = { L: [], [dir ? 'Rm' : 'R']: [], T: [] };
    for (const t of tris) { if (t.n[0] > 0.55) { if (t.cx > 0) out.L.push(t); } else if (t.n[0] < -0.55) { if (t.cx < 0) out[dir ? 'Rm' : 'R'].push(t); } else if (t.n[1] > 0.55) out.T.push(t); }
    return Object.entries(out);
  }
  if (s === 'h') {
    const src = has('hood') ? tris.filter((t) => t.o === 'hood') : tris.filter((t) => t.cz > box.min.z + 0.62 * L && t.cy < (glass.top > -Infinity ? glass.top : box.max.y) - 0.1);
    return [['H', src.filter(facing('H', 0.5))]];
  }
  if (s === 'r') {
    const top = glass.top > -Infinity ? glass.top - 0.06 : box.max.y - 0.2;
    let src = tris.filter((t) => t.o !== 'hood' && t.o !== 'trunk' && t.o !== 'cargo' && t.n[1] > 0.75 && t.cy >= Math.max(top, box.min.y + 0.55 * H));
    if (!src.length) { // (no painted roof above the glass: the highest flat paint there is, a box body's top on an ambulance)
      const up = tris.filter((t) => t.o !== 'hood' && t.o !== 'trunk' && t.n[1] > 0.75 && t.cy > box.min.y + 0.55 * H), hi = Math.max(...up.map((t) => t.cy));
      src = up.filter((t) => t.cy >= hi - 0.12);
    }
    return [['T', src]];
  }
  if (s === 't') {
    const src = has('trunk') ? tris.filter((t) => t.o === 'trunk') : tris.filter((t) => t.cz < box.min.z + 0.2 * L);
    const up = src.filter(facing('T', 0.5)), back = src.filter(facing('B', 0.5)), area = (a) => a.reduce((x, t) => x + t.area, 0);
    return area(up) >= area(back) ? [['T', up]] : [['B', back]];
  }
  // doors: below the side windows; cars without door parts (buses, vans) use the middle of the body's sides
  const out = [];
  for (const [side, keys, sgn] of [['L', ['doorL', 'doorL2'], 1], [dir ? 'Rm' : 'R', ['doorR', 'doorR2'], -1]]) {
    let src = tris.filter((t) => keys.includes(t.o));
    const zs = src.map((t) => t.cz);
    if (src.length && Math.max(...zs) - Math.min(...zs) > 3) src = src.filter((t) => t.o === keys[0]); // (a limo: the front doors only)
    const belt = Math.min(...keys.map((k) => glass.by.get(k) ?? Infinity));
    if (!src.length) { // (big panels: the picture's area is clipped to the middle half, below the windows)
      const g0 = glass.top > -Infinity ? Math.min(...[...glass.by.values()]) : -Infinity, b2 = g0 > box.min.y + 0.45 * H ? g0 : box.min.y + 0.7 * H;
      const lo = box.min.y + 0.15 * H, ys = (t) => [t.rp[1], t.rp[4], t.rp[7]];
      src = tris.filter((t) => t.o === 'body' && Math.max(...ys(t)) > lo && Math.min(...ys(t)) < b2);
      out.push([side, src.filter((t) => t.n[0] * sgn > 0.5 && t.cx * sgn > 0), { z: [box.min.z + 0.25 * L, box.min.z + 0.75 * L], y: [lo, b2 - 0.05] }]);
      continue;
    }
    if (Number.isFinite(belt)) src = src.filter((t) => t.cy < belt - 0.02);
    out.push([side, src.filter((t) => t.n[0] * sgn > 0.5 && t.cx * sgn > 0)]);
  }
  return out;
}
const geos = new Map(); // `${car key}|${slot}|${fit}|${dir}` -> [{ o, geo, frame, du, dv, fit }]
function build(v, s, fit, dir) {
  const P = v.mesh.userData.parts, k = `${P.key}|${s}|${fit}|${dir ? 1 : 0}`;
  if (geos.has(k)) return geos.get(k);
  const S = source(v), out = [];
  for (const [f, src, clip] of pick(S, P, s, dir)) {
    if (!src.length) continue;
    const F = FACES[f];
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    const cl = (x, r) => (r ? Math.max(r[0], Math.min(r[1], x)) : x);
    for (const t of src) for (let j = 0; j < 9; j += 3) { const px = t.rp[j], py = cl(t.rp[j + 1], clip?.y), pz = cl(t.rp[j + 2], clip?.z), u = dot(F.U, px, py, pz), w = dot(F.V, px, py, pz); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, w); v1 = Math.max(v1, w); }
    let du = u1 - u0, dv = v1 - v0; if (du < 0.05 || dv < 0.05) continue;
    let map;
    if (fit === 'contain') { const sz = 0.86 * Math.min(du, dv), cu = (u0 + u1) / 2, cv = (v0 + v1) / 2; map = (u, w) => [(u - cu) / sz + 0.5, (w - cv) / sz + 0.5]; du = dv = sz; }
    else { const iu = du * 0.015, iv = dv * 0.03; map = (u, w) => [(u - u0 - iu) / (du - 2 * iu), (w - v0 - iv) / (dv - 2 * iv)]; }
    const per = new Map();
    for (const t of src) {
      const uv = [];
      let lo0 = Infinity, hi0 = -Infinity, lo1 = Infinity, hi1 = -Infinity;
      for (let j = 0; j < 9; j += 3) { const q = map(dot(F.U, t.rp[j], t.rp[j + 1], t.rp[j + 2]), dot(F.V, t.rp[j], t.rp[j + 1], t.rp[j + 2])); uv.push(q[0], q[1]); lo0 = Math.min(lo0, q[0]); hi0 = Math.max(hi0, q[0]); lo1 = Math.min(lo1, q[1]); hi1 = Math.max(hi1, q[1]); }
      if (hi0 < 0 || lo0 > 1 || hi1 < 0 || lo1 > 1) continue; // nowhere near the picture
      let a = per.get(t.o); if (!a) per.set(t.o, (a = { p: [], n: [], uv: [] }));
      for (let j = 0; j < 9; j += 3) { a.p.push(t.lp[j] + t.ln[j] * 0.004, t.lp[j + 1] + t.ln[j + 1] * 0.004, t.lp[j + 2] + t.ln[j + 2] * 0.004); a.n.push(t.ln[j], t.ln[j + 1], t.ln[j + 2]); }
      a.uv.push(...uv);
    }
    for (const [o, a] of per) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(a.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(a.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(a.uv, 2));
      g.computeBoundingSphere();
      out.push({ o, geo: g, frame: F.frame, du: u1 - u0, dv: v1 - v0, fit });
    }
  }
  geos.set(k, out);
  return out;
}

// whether a slot shows anything on this car (the menu leaves out a hood on a cab-over truck, a roof on a soft top...)
export function slotOk(v, s) {
  const P = v.mesh?.userData.parts;
  if (!P || !P.model || !P.parts || !decalsOk(v.T)) return false;
  return build(v, s, s === 'w' ? 'stretch' : 'contain', false).some((p) => p.geo.attributes.position.count >= 6 && Math.min(p.du, p.dv) >= 0.25); // (not a thin strip)
}

// ---------- the entry point (carmods.js applyMods calls it) ----------
export function applyDecals(v) {
  const ud = v.mesh?.userData; if (!ud) return;
  if (ud.decals) { for (const m of ud.decals) m.parent?.remove(m); ud.decals = null; }
  const P = ud.parts, code = v.mods?.dec;
  if (!code || !P || !P.model || !P.parts || !decalsOk(v.T) || v.exploded || !ud.body?.children[0]) return;
  const o = parseDec(code), out = [];
  for (const s of ORDER) {
    const val = o[s]; if (!val) continue;
    let fit, dir = false, col = 0xffffff;
    if (val[0] === 'U') {
      const e = loadImage(val.slice(1));
      if (e.state !== 'ok') { if (e.state === 'loading') e.wait.add(v); continue; }
      fit = s === 'w' ? 'stretch' : 'contain';
    } else {
      const d = designOf(val); if (!d || !d.slots.includes(s)) continue;
      fit = s === 'w' ? 'stretch' : d.fit; dir = !!d.dir; col = PALETTE[parseInt(val[1], 16)]?.[1] ?? 0xffffff;
    }
    for (const part of build(v, s, fit, dir)) {
      const owner = P.parts[part.o]; if (!owner || !owner.parent) continue;
      const mesh = new THREE.Mesh(part.geo, decalMat(val, col, part, s));
      mesh.renderOrder = s === 'w' ? 1 : 2; mesh.castShadow = false; mesh.receiveShadow = false; mesh.userData.decal = true;
      owner.add(mesh); out.push(mesh);
    }
  }
  ud.decals = out;
}
