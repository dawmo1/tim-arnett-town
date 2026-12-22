// Buying a ticket: a seat on a QuadJet from Quad Cities International to Davenport Municipal, or a loop over the river
// towns that lands back where it started. A real airliner flies the route by itself with you in seat 12A: look round it
// from outside (V), or out of the window (C); E ends it early. You always come out at the right end.
import * as THREE from 'three';
import * as W from '../world.js';
import { V } from '../vehicles.js';
import { pass } from './security.js';

let C = null; export function initTickets(ctx) { C = ctx; }
const CR = 390; // cruise (m over the river)
// the way: ground points from the take-off roll to the stop; td: the point (by index) where the wheels touch
const ROUTES = {
  dvn: { n: 'Davenport Municipal', price: 75, sub: 'One way · about 3 minutes', td: 9, y0: 3, y1: 55, end: { x: -548, z: -9843 },
    P: [[7060, 8285], [6300, 8271], [5000, 8244], [3500, 7500], [2550, 4700], [2250, 1200], [2150, -2600], [1500, -5400], [420, -7196], [-500, -8757], [-1110, -9790]] },
  loop: { n: 'River towns scenic flight', price: 60, sub: 'About 3 minutes · lands back here', td: 13, y0: 3, y1: 3, end: null,
    P: [[7060, 8285], [6300, 8271], [5000, 8244], [3300, 7300], [1300, 4600], [-300, 2100], [-200, 300], [1700, -250], [4300, -150], [6900, -500], [9900, 700], [11300, 4300], [9900, 7900], [7000, 8284], [5900, 8262]] },
};
let R = null; // the flight under way
export const flying = () => !!R;

function plot(r) { // the way as a dense line with its length, and how fast and how high along it
  const c = new THREE.CatmullRomCurve3(r.P.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'); c.arcLengthDivisions = 1600; const L = c.getLength(), lens = c.getLengths(), tp = r.td / (r.P.length - 1), sT = lens[Math.round(tp * (lens.length - 1))];
  return { c, L, sT };
}
const G = 0.052; // (a 3° approach)
function flown(q, s) { // height over the runway line at s
  const sR = 950, up = Math.max(0, s - sR), dn = Math.max(0, q.sT - s), a = up < 500 ? (up * up) / 500 * 0.09 : 45 + (up - 500) * 0.17, b = dn < 260 ? (dn * dn) / 260 * G * 0.5 : 130 * G + (dn - 260) * G, k = 60; // (rounded off at the top)
  const m = Math.min(a, b, CR), soft = -k * Math.log(Math.exp(-a / k) + Math.exp(-b / k) + Math.exp(-CR / k)); return m < 90 ? m : Math.max(90, soft);
}
function speed(q, s) { return Math.max(2, Math.min(Math.sqrt(2 * 3.0 * s) + 3, 138, Math.sqrt(66 * 66 + 2 * 1.0 * Math.max(0, q.sT - s)), s > q.sT ? Math.sqrt(2 * 2.6 * Math.max(0.5, q.L - s)) : 1e9)); }

function take(id) {
  const r = ROUTES[id]; C.closeShop(); C.board(() => {
    const q = plot(r), a = q.c.getPointAt(0), b = q.c.getPointAt(0.002), h = Math.atan2(b.x - a.x, b.z - a.z), v = C.liner(V.AIRLINER, a.x, a.z, h, 0x12325f); if (!v) return;
    v.noExit = true; R = { id, r, q, v, s: 0, t: 0, win: false, roll: 0, h }; pass.until = C.now() + 600000; C.ride(v, 2); C.feed(`QuadJet to ${id === 'dvn' ? 'Davenport' : 'the river towns'}: V camera, C window seat, E to skip ahead`); C.chime();
  }, a0(r));
}
const a0 = (r) => r.P[0];
const items = () => [
  { label: 'Quad Cities to Davenport Municipal', sub: ROUTES.dvn.sub, price: ROUTES.dvn.price, ok: () => true, buy: () => setTimeout(() => take('dvn'), 60) },
  { label: ROUTES.loop.n, sub: ROUTES.loop.sub, price: ROUTES.loop.price, ok: () => true, buy: () => setTimeout(() => take('loop'), 60) },
];
function desk() { const me = C.me(), rm = C.room(); if (!rm?.airport || me.veh || !rm.spots) return null; return rm.spots.find((s) => s.act === 'fly' && Math.hypot(s.x - me.x, s.z - me.z) < s.r) || null; }
export function hint() { return desk() ? 'Press <kbd>E</kbd> to buy a plane ticket' : ''; }
export function use() {
  if (R) { if (R.t > 1.5) finish(); return true; }
  const s = desk(); if (!s) return false;
  if (C.stars() > 0) { C.flash('Lose the cops first'); return true; }
  if (C.armed()) { C.flash('Put the gun away first'); return true; }
  C.openShop('QuadJet Airways', items(), null, { sub: 'Tickets', cash: true }); return true;
}
export function key(code) { if (!R || code !== 'KeyC') return false; R.win = !R.win; return true; }

function finish() {
  const F = R; if (!F || F.over) return; F.over = true;
  C.fadeTo(async () => {
    const e = F.r.end || C.curb(); await C.preload(e.x, e.z); const s = W.standSpot ? W.standSpot(e.x, e.z) : e; C.land(F.v, s.x, s.z, F.r.end ? 2.6 : e.h || 0); R = null; pass.until = C.now() + 30000;
    C.announce(F.id === 'dvn' ? 'DAVENPORT' : 'WELCOME BACK', F.id === 'dvn' ? 'Davenport Municipal Airport' : 'Quad Cities International', '#7cf29a');
  });
}
export function tick(dt) {
  if (!R) return; const v = R.v, me = C.me(), q = R.q;
  if (me.veh !== v || me.dead) { v.storyRide = v.noExit = false; C.remove(v); R = null; pass.until = 0; return; }
  if (R.over) return; R.t += dt; if (R.t < 2) return; // (doors shut, a moment on the runway)
  const sp = speed(q, R.s); R.s += sp * dt; if (R.s > q.L - 6) { finish(); return; }
  const u = R.s / q.L, a = q.c.getPointAt(u), b = q.c.getPointAt(Math.min(1, u + 60 / q.L)), h = Math.atan2(b.x - a.x, b.z - a.z); let w = h - R.h; w = Math.atan2(Math.sin(w), Math.cos(w)); R.h += w * Math.min(1, dt * 2.5);
  const y = flown(q, R.s), y2 = flown(q, R.s + 30), k = Math.min(1, R.s / q.sT), e = k * k * (3 - 2 * k), base = R.r.y0 + (R.r.y1 - R.r.y0) * e, gy = W.groundHeight(a.x, a.z), low = Math.max(0, 1 - y / 40), wr = Math.max(-0.45, Math.min(0.45, -Math.atan((w / 60 * 1.6) * sp * sp / 9.8)));
  R.roll += ((y > 8 ? wr : 0) - R.roll) * Math.min(1, dt * 1.2); const yy = Math.max(gy, base + (gy - base) * low + y);
  v.vx = Math.sin(R.h) * sp; v.vz = Math.cos(R.h) * sp; v.vy = (yy - v.y) / Math.max(dt, 1e-3); v.x = a.x; v.z = a.z; v.y = yy; v.h = R.h; v.speed = sp; v.alt = y; v.air = y > 0.3 ? 1 : 0;
  v.pitch = Math.atan2(y2 - y, 30) * 0.8 + (R.s > 820 && R.s < 1300 ? 0.13 * Math.sin((R.s - 820) / 480 * Math.PI) : 0) + (y < 45 && y > 0.2 && R.s > q.sT - 1500 ? 0.07 * (1 - y / 45) + 0.03 : 0); v.roll = R.roll; v.thr = R.s < 2500 ? 1 : R.s > q.sT ? (sp > 30 ? 0.8 : 0.1) : y < 200 ? 0.35 : 0.6;
}
// the window seat: just behind the wing on the left, looking out and round with the mouse
const E = new THREE.Vector3(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
export function camera(cam, yaw, pitch) {
  if (!R || !R.win || R.over) return; const v = R.v; let d = yaw - v.h; d = Math.atan2(Math.sin(d), Math.cos(d)); d = Math.max(0.35, Math.min(2.5, d < 0 ? 0.9 : d));
  E.set(2.12, 4.1, -5.2); eu.set(-(v.pitch || 0), v.h, v.roll || 0); E.applyEuler(eu); cam.position.set(v.x + E.x, v.y + E.y, v.z + E.z); const p = Math.max(-0.7, Math.min(0.4, pitch)); eu.set(-p * 0.8 - 0.06, v.h + d + Math.PI, 0); cam.quaternion.setFromEuler(eu); cam.updateMatrixWorld();
}
