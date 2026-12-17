// Flynn's own car in story mode: the white Escape (Dain, 2026-12-14: "make it so Flynn actually owns the Ford Escape").
// Before this the missions made a fresh one each time and it went when the mission ended. Now it's one car, always his:
//  - kept where he left it (localStorage tat-story-escape, so it goes up with the story save), shown on the map
//  - built only while he's within LIVE m of it (a far-off car on unloaded ground would fall through) and put away again
//    once he's left it far behind; the record keeps its spot
//  - unlocked, no hotwire, no stolen-car report; wrecked or lost, it's back at 931 Robin Ct once he's out of sight of it
//  - missions move it where the story needs it (place()) instead of making their own
import { V } from '../vehicles.js';
import { K, car, carGone } from '../events/kit.js';
import { DRIVEWAY, ESCAPE_COLOR } from './cast.js';
import * as W from '../world.js';
import { tiles, tileKey, TILE } from '../city/data.js';
import { applyMods } from '../carmods.js';
// (the map tile under a spot is in: before it is, the ground there is only the coarse whole-map height, a metre or
// more off, and a car built on it sat sunk into the street once the real ground came in. Dain 2026-12-14)
const tileIn = (x, z) => tiles.has(tileKey(Math.floor(x / TILE), Math.floor(z / TILE)));

const SAVE = 'tat-story-escape', LIVE = 300, HOME_SPOT = { x: DRIVEWAY.x + 1, z: DRIVEWAY.z + 3.2, h: DRIVEWAY.h }; // (beside Tim's pickup)
let rec = null, v = null, me = () => null, hurtFn = null, wreckT = 0, saveT = 0;
// (also kept: its mods from a mod shop, and `hurt`, the damage it still carries from Mission 3's PIT until it's repaired)
try { const r = JSON.parse(localStorage.getItem(SAVE) || 'null'); if (r && Number.isFinite(r.x) && Number.isFinite(r.z)) rec = { x: r.x, z: r.z, h: +r.h || 0, mods: r.mods && typeof r.mods === 'object' ? r.mods : null, hurt: +r.hurt || 0 }; } catch { /* private mode */ }
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify({ x: Math.round(rec.x * 10) / 10, z: Math.round(rec.z * 10) / 10, h: Math.round(rec.h * 100) / 100, ...(rec.mods ? { mods: rec.mods } : {}), ...(rec.hurt ? { hurt: rec.hurt } : {}) })); } catch { /* private mode */ } };
if (!rec) rec = { ...HOME_SPOT };

export function initEscape(getMe, hurt) { me = getMe; hurtFn = hurt || null; }
export const vehicle = () => (v && !carGone(v) ? v : null);
export const spot = () => rec;
// the car as Flynn's: his to get in and drive off
function own(c) {
  c.keep = true; c.owned = true; c.name = 'Your Escape';
  c.unlocked = true; c.stolenOnce = true; c.needsHotwire = false; c.locked = false;
  return c;
}
function build() {
  v = own(car({ cars: [] }, V.SUV, rec.x, rec.z, rec.h, ESCAPE_COLOR));
  if (tileIn(rec.x, rec.z)) v.y = W.groundHeight(rec.x, rec.z);
  if (rec.mods) { v.mods = JSON.parse(JSON.stringify(rec.mods)); applyMods(v); }
  if (rec.hurt) hurtFn?.(v, rec.hurt);
  modsJ = JSON.stringify(v.mods || null);
  wreckT = 0;
  return v;
}
// (never while Flynn's in it or getting in: the car can't be taken from under him, and forgetting it here left it in the
// world as a second Escape next to the one build() made; 2026-12-17)
const held = () => { const p = me(); return !!(v && !carGone(v) && p && (p.veh === v || p.enter?.v === v)); };
function drop() { if (held()) return false; if (v && !carGone(v)) K.ctx?.remove?.(v); v = null; return true; }
// a mission wants it here (built now: the mission's going to use it)
export function place(x, z, h) {
  if (!drop()) { // he's in it: the same car, moved
    v.x = x; v.z = z; v.h = h; v.vx = v.vz = v.speed = 0; if (tileIn(x, z)) v.y = W.groundHeight(x, z);
    rec = { ...rec, x, z, h }; save();
    return v;
  }
  rec = { ...rec, x, z, h }; save();
  return build();
}
// parked by the nearest street to (x, z) (a rejoin mid-mission, or the phone's mechanic); built by update() once the
// ground under it is in, or now if build is set (the mechanic: he's right there)
export function parkNear(x, z, now = false) {
  const sp = W.roadSpot(x, z, 12, 60) || { x: x + 5, z, h: 0 };
  if (!drop()) return { x: v.x, z: v.z, h: v.h }; // (he's in it already)
  rec = { ...rec, x: sp.x, z: sp.z, h: sp.h }; save();
  if (now && tileIn(sp.x, sp.z)) build();
  return sp;
}
// back at home (lost, wrecked, or the story asks)
export function sendHome() { if (!drop()) return; rec = { ...rec, ...HOME_SPOT }; save(); }
// still banged up (Mission 3's PIT: the freeplay after Mission 4 has him get it fixed); fixed once a shop repairs it
let modsJ = 'null';
export function hurt(n) { rec.hurt = n; save(); if (vehicle()) hurtFn?.(v, n); }
export const isHurt = () => !!rec.hurt;
const healthy = (c) => c.hp >= c.T.hp && !c.flat && !(c.dz && c.dz.f + c.dz.b + c.dz.l + c.dz.r > 0);

// every frame from story index.js: follow it, build / put away by distance, bring it home when it's gone
export function update(dt, seen, busy = false) { // busy: a mission is on (it may be using the car: never put away then)
  const p = me(); if (!p || !K.ctx) return;
  const c = vehicle();
  if (v && !c) { v = null; if (!p.dead) lost(); return; } // (blown up and cleared, or towed off)
  if (c) {
    if (c.hp <= 0 || c.sunk) { // wrecked: once he's walked off and can't see it, it's back in the driveway
      wreckT += dt;
      if (!busy && p.veh !== c && wreckT > 8 && !seen(c.x, c.z) && drop()) lost();
      return;
    }
    if (p.veh !== c && Math.abs(c.speed || 0) < 0.5 && tileIn(c.x, c.z)) { // parked: sat on the real ground (not driven, so nothing else lifts it)
      const g = W.groundHeight(c.x, c.z, c.y + 2);
      if (c.y < g - 0.2) { c.y = g; c.vy = 0; } // (only ever up out of the ground: a deck or ramp above it is left alone)
    }
    rec.x = c.x; rec.z = c.z; rec.h = c.h;
    if ((saveT -= dt) <= 0) {
      saveT = 3;
      const j = JSON.stringify(c.mods || null); if (j !== modsJ) { modsJ = j; rec.mods = c.mods ? JSON.parse(j) : null; } // (bought at a mod shop: his for good)
      if (rec.hurt && healthy(c)) rec.hurt = 0; // (repaired)
      save();
    }
    if (!busy && p.veh !== c && Math.hypot(p.x - c.x, p.z - c.z) > LIVE + 150 && !seen(c.x, c.z)) { drop(); save(); } // (far behind: put away)
    return;
  }
  if (Math.hypot(p.x - rec.x, p.z - rec.z) < LIVE && tileIn(rec.x, rec.z)) build();
}
function lost() {
  rec = { ...rec, ...HOME_SPOT, hurt: 0 }; save(); // (a new one from the insurance: mods kept, the dents gone)
  K.ctx?.feed?.('Your Escape is back at 931 Robin Ct');
}
// the map: "Your Escape" while he isn't in it
export function blip() {
  const p = me(); if (!p || (v && p.veh === v)) return null;
  return { x: rec.x, z: rec.z, type: null, color: '#40c4ff', size: 5.5, label: '', name: 'Your Escape' };
}
