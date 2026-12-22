// The lanes of a bowling alley, for the two of them (bowling.js: Highland Park Bowl; highfive.js: High Five Lanes): the
// beds and gutters, the pins, the wall over the pin decks with its picture, a live score screen over every lane, the ball
// returns. Everything is put down from the foul line: xs = the lanes' middles across it, -z = down the lanes.
import * as THREE from 'three';
import * as fsp from '../fitsport.js';
import { LANE, HALF, GUT_W } from '../minigames/pins.js';
import { canvasTex } from './kit.js';

const FAKE = [['MIKE', 'SARAH', 'DAD'], ['TEAM GUTTER', 'JO', 'KEV'], ['LUCY', 'BEN', 'ELI'], ['BAY 5', 'MOM', 'TY']];
const CELL_W = 384, CELL_H = 192;
function drawCell(c, x, y, no, name, players, N = 10, col = '#14507a') {
  c.save(); c.beginPath(); c.rect(x, y, CELL_W, CELL_H); c.clip(); c.translate(x, y);
  const g = c.createLinearGradient(0, 0, 0, CELL_H); g.addColorStop(0, '#061a3a'); g.addColorStop(1, '#02081a'); c.fillStyle = g; c.fillRect(0, 0, CELL_W, CELL_H); c.fillStyle = col; c.fillRect(0, 0, CELL_W, 38);
  c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.font = '800 30px "Barlow Condensed", Arial, sans-serif'; c.textAlign = 'left'; c.fillText(`LANE ${no}`, 12, 20); c.textAlign = 'right'; c.font = '700 22px "Barlow Condensed", Arial, sans-serif'; c.fillText(name, CELL_W - 12, 20);
  if (!players) { c.textAlign = 'center'; c.font = '800 58px "Barlow Condensed", Arial, sans-serif'; c.fillStyle = '#ffd24a'; c.fillText('OPEN', CELL_W / 2, 96); c.fillStyle = '#9fc4ea'; c.font = '700 26px "Barlow Condensed", Arial, sans-serif'; c.fillText('STEP UP AND BOWL', CELL_W / 2, 146); }
  else players.forEach((p, i) => { const yy = 50 + i * (players.length > 2 ? 46 : 62), h = players.length > 2 ? 42 : 56, w = 256 / N; c.fillStyle = p.on ? 'rgba(255,210,74,.28)' : 'rgba(255,255,255,.09)'; c.fillRect(6, yy, CELL_W - 12, h); c.fillStyle = '#fff'; c.textAlign = 'left'; c.font = '700 19px "Barlow Condensed", Arial, sans-serif'; c.fillText(p.n.toUpperCase().slice(0, 9), 10, yy + h / 2, 66);
    for (let k = 0; k < N; k++) { c.strokeStyle = 'rgba(160,200,240,.5)'; c.strokeRect(78 + k * w, yy + 2, w, h - 4); c.textAlign = 'center'; c.fillStyle = '#ffe08a'; c.font = '700 14px "Barlow Condensed", Arial, sans-serif'; c.fillText((p.m[k] || []).join(''), 78 + (k + 0.5) * w, yy + h * 0.28); c.fillStyle = '#fff'; c.font = '700 16px "Barlow Condensed", Arial, sans-serif'; if (p.f[k] != null) c.fillText(p.f[k], 78 + (k + 0.5) * w, yy + h * 0.7); }
    c.textAlign = 'right'; c.font = '800 28px "Barlow Condensed", Arial, sans-serif'; c.fillStyle = '#ffd24a'; c.fillText(p.t, CELL_W - 10, yy + h / 2); });
  c.restore();
}
// F: the room's Fit; g: its group (at wx, wy, wz, not turned). ox, oz: the middle of the foul line in the room, a: the way down.
export function lanes(F, g, { ox, oz, a, xs, x0, x1, name, art, led = [0x2ee6ff, 0xff3fa4], h = 2.05, wood = 0xd2a468, rnd, wx, wy, wz, no0 = 1, screenY = 2.75, seat = [0xd8327f, 0x3a2f90], busy = 0 }) {
  const ry = a + Math.PI, c = Math.cos(ry), s = Math.sin(ry), W = (x, z) => [wx + ox + x * c + z * s, wz + oz - x * s + z * c], out = [], n = xs.length;
  F.at(ox, oz, ry, () => {
    xs.forEach((x, i) => F.at(x, 0, 0, () => { const l = i ? (x - xs[i - 1]) / 2 : 9, r = i < n - 1 ? (xs[i + 1] - x) / 2 : 9; fsp.lane(F, { half: Math.min(l, r), led: led[i % led.length], wood, no: i }); }));
    // what's left over between lanes set further apart, and beside the outer ones
    const E = [x0, ...xs.flatMap((x, i) => { const hf = Math.min(i ? (x - xs[i - 1]) / 2 : 9, i < n - 1 ? (xs[i + 1] - x) / 2 : 9); return [x - hf, x + hf]; }), x1];
    for (let i = 0; i < E.length; i += 2) { const w = E[i + 1] - E[i]; if (w > 0.02) F.box((E[i] + E[i + 1]) / 2, -0.02, -9.7, w, 0.12, 19.4, 'powder', 0x1b1a30, { bevel: 0.006 }); }
    const face = fsp.deckEnd(F, xs, x0, x1, { h });
    F.glowBox((x0 + x1) / 2, face.y - h / 2 + 0.02, face.z + 0.02, x1 - x0, 0.03, 0.03, led[1]).glowBox((x0 + x1) / 2, face.y + h / 2 - 0.02, face.z + 0.02, x1 - x0, 0.03, 0.03, led[0]);
    for (let i = 0; i < n; i++) { const x = xs[i]; F.box(x, screenY, -0.7, 1.46, 0.78, 0.07, 'powder', 0x101116, { bevel: 0.012 }); for (const q of [-0.5, 0.5]) F.rod([x + q, screenY + 0.38, -0.72], [x + q, F.room.h, -0.72], 0.013, 'steel', 0x5a5f66, 6); }
    for (let i = 0; i + 1 < n; i += 2) F.at((xs[i] + xs[i + 1]) / 2, 0, 0, () => { fsp.ballReturn(F, 0x221d44, led[(i / 2) % led.length], 8, i); F.at(0, 6.15, 0, () => fsp.bowlSeat(F, ...seat)); });
  });
  // the picture on the masking wall: one print the whole width
  const face = { z: -LANE + 0.2, y: 1.02 + h / 2 }, plane = (m, w, hh, x, y, z) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), m); const p = W(x, z); o.position.set(p[0] - wx, y, p[1] - wz); o.rotation.y = ry; g.add(o); return o; };
  if (art) plane(new THREE.MeshBasicMaterial({ map: art }), x1 - x0, h - 0.1, (x0 + x1) / 2, face.y, face.z + 0.012);
  // the score screens: one sheet, a cell a lane
  const cols = Math.min(4, n), rowsN = Math.ceil(n / cols); let cv = null; const at = (i) => [(i % cols) * CELL_W, Math.floor(i / cols) * CELL_H], hue = ['#14507a', '#7a1f6a'];
  const fake = (i) => { const F2 = FAKE[i % 4]; return F2.map((q) => { const f = [], m = []; let t = 0; const upTo = 4 + (i * 3) % 6; for (let k = 0; k < upTo; k++) { const r = rnd(), v = r < 0.2 ? 'X' : r < 0.45 ? '/' : ''; t += v ? 14 + Math.floor(rnd() * 6) : 5 + Math.floor(rnd() * 5); m.push(v === 'X' ? ['X'] : [String(3 + Math.floor(rnd() * 6)), v || '-']); f.push(t); } return { n: q, m, f, t }; }); };
  const tex = canvasTex(cols * CELL_W, rowsN * CELL_H, (c2) => { cv = c2; for (let i = 0; i < n; i++) drawCell(c2, ...at(i), i + no0, name, i % 5 === 2 && busy ? fake(i) : null, 10, hue[i % 2]); });
  const G = []; for (let i = 0; i < n; i++) { const q = new THREE.PlaneGeometry(1.4, 0.7), U = q.attributes.uv, [u, v] = at(i); for (let k = 0; k < 4; k++) U.setXY(k, (u + U.getX(k) * CELL_W) / (cols * CELL_W), 1 - (v + (1 - U.getY(k)) * CELL_H) / (rowsN * CELL_H)); const p = W(xs[i], -0.658); q.rotateY(ry).translate(p[0] - wx, screenY, p[1] - wz); G.push(q); }
  g.add(new THREE.Mesh(fsp.join(G), new THREE.MeshBasicMaterial({ map: tex })));
  for (let i = 0; i < n; i++) { const p = W(xs[i], 0); out.push({ x: p[0], y: wy, z: p[1], a, n: i + no0, i }); }
  const pins = fsp.standingPins(out, wx, wy, wz); g.add(pins);
  for (const L of out) {
    L.show = (v) => pins.userData.lane(L.i, v);
    const side = L.i % 2 ? -1 : 1, q = W(xs[L.i] + side * (0.95 - 0) , 5.1); L.wait = [q[0], q[1], a];
    L.screen = (ps, cur, N) => { drawCell(cv, ...at(L.i), L.n, name, ps && ps.map((p, k) => ({ ...p, on: k === cur })), N, hue[L.i % 2]); tex.needsUpdate = true; };
  }
  return { lanes: out, at: W };
}
export { LANE, HALF, GUT_W };
