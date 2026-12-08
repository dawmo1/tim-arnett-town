// Backstreet dealers (GTA style): shady people standing in alleys, under bridges and behind bars at hand-placed spots
// (the region modules' `dealers`: { x, z, h, name, night }). One appears while you're near (out of sight or 60 m+ off)
// and goes when you leave. Walk up and press E for their menu (drugs.js). Point a gun at one and they either hand
// over their cash or pull a gun of their own; a dead dealer drops cash and a bag of product. Y offers what you carry
// to the nearest passer-by: some buy at a markup, some say no, some phone the cops, and now and then it's an undercover
// cop. A deal a cop or a witness sees costs a star (wanted.js 'drugs').
import * as THREE from 'three';
import * as W from './world.js';
import { addScripted, dropScripted, freeScripted, provoke, say, walkers } from './npc.js';
import { DRUGS, inv, MAX_CARRY } from './drugs.js';
import { regionSpots } from './spots.js';
import { sky } from './daynight.js';

let ctx = null, spots = [];
export function initDealers(c) { ctx = c; regionSpots('dealers').then((L) => { spots = L.map((s) => ({ ...s, w: null, coolUntil: 0, loot: null })); }); }
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const now = () => performance.now() / 1000;
const isNight = () => (sky.hour ?? 12) >= 20 || (sky.hour ?? 12) < 5;
const open = (s) => !s.night || isNight();
export const dealerSpots = () => spots;

const HELLO = ['Psst. You buying?', "What you need?", 'Keep it quick.', "You ain't a cop, right?", 'Best stuff in the Quad Cities.', 'Cash only, friend.', "Don't stand there all day."];
const BYE = ['Pleasure doing business.', 'You never saw me.', 'Come back soon.', 'Stay safe out there.', 'Enjoy, friend.'];
const IDLE = ['...', 'Mm.', "Cold out here.", "Lotta cops tonight.", 'Keep walking.'];

// ---------- the dealers themselves ----------
function spawn(s) {
  const w = addScripted('crook', s.x, s.z, s.h || 0, null);
  w.temper = 'gunman'; w.hp = 140; w.dealer = s;
  w.script.pose = Math.random() < 0.5 ? { smoke: true } : { lean: true };
  s.w = w;
}
function despawn(s) { if (s.w) dropScripted(s.w); s.w = null; }
const LOOT_GEO = new THREE.BoxGeometry(0.35, 0.18, 0.25), LOOT_MAT = new THREE.MeshStandardMaterial({ color: 0x3e2723, roughness: 0.8 });
function dropLoot(s, x, z) {
  ctx.dropCash(x + 0.4, z, Math.round(rnd(150, 380)));
  const m = new THREE.Mesh(LOOT_GEO, LOOT_MAT); m.position.set(x - 0.4, W.groundHeight(x, z) + 0.1, z); ctx.scene.add(m);
  s.loot = { m, t: 90 };
}
let scanT = 0;
export function updateDealers(dt, me, threat) {
  if (!ctx || !spots.length) return;
  const px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z, cam = ctx.cam(), t = now();
  for (const s of spots) {
    if (s.loot) { // the dropped bag: walk over it for a few random bags of product
      s.loot.t -= dt; s.loot.m.rotation.y += dt * 2;
      if (!me.dead && !me.veh && Math.hypot(me.x - s.loot.m.position.x, me.z - s.loot.m.position.z) < 1.3) {
        const got = []; for (let k = 0; k < 3; k++) { const i = Math.floor(Math.random() * DRUGS.length); if (inv[i] < MAX_CARRY) { inv[i]++; got.push(DRUGS[i].name); } }
        ctx.feed(got.length ? `Picked up: ${got.join(', ')}` : 'Your pockets are full'); ctx.sound('cash'); s.loot.t = 0;
      }
      if (s.loot.t <= 0) { ctx.scene.remove(s.loot.m); s.loot = null; }
    }
    const w = s.w;
    if (!w) continue;
    if (!walkers.includes(w)) { s.w = null; continue; }
    const d = Math.hypot(w.x - px, w.z - pz);
    if (w.dead) { if (!s.looted) { s.looted = true; dropLoot(s, w.x, w.z); s.coolUntil = t + 600; } if (d > 150) { despawn(s); s.looted = false; } continue; }
    if (w.mode !== 'script') { if (d > 150) { despawn(s); s.coolUntil = t + 300; } continue; } // fighting or run off: gone once you're away
    if (d > 190 || (!open(s) && d > 40)) { despawn(s); continue; } // (a night dealer packs up at dawn once you're off)
    // held at gunpoint: hands up and pay, or fight back
    if (threat && threat.armed && threat.aimAt === w && !w.robbed && d < 15) {
      w.aimT = (w.aimT || 0) + dt;
      if (w.aimT > 1) {
        w.robbed = true; s.coolUntil = t + 600;
        if (Math.random() < 0.45) {
          w.script.pose = { handsUp: true }; say(w, pick(['Take it! Take it!', 'Easy! Here!', "You're dead, you know that?", 'Fine! FINE!']), 2.5);
          ctx.dropCash(w.x + Math.sin(w.h) * 0.8, w.z + Math.cos(w.h) * 0.8, Math.round(rnd(200, 450)));
          setTimeout(() => { if (walkers.includes(w) && w.mode === 'script') freeScripted(w, me.x, me.z); }, 2500);
        } else { say(w, pick(['Big mistake.', 'You picked the wrong guy.', "Oh, it's like that?", 'Wrong corner, pal.']), 2.2); provoke(w); }
        ctx.report('assault', w.x, w.z);
      }
    } else w.aimT = 0;
    // facing you when you're close, muttering now and then
    if (d < 6 && !me.veh) { w.h += Math.atan2(Math.sin(Math.atan2(px - w.x, pz - w.z) - w.h), Math.cos(Math.atan2(px - w.x, pz - w.z) - w.h)) * Math.min(1, dt * 4); if (!w.hiT || t - w.hiT > 12) { w.hiT = t; say(w, pick(HELLO), 2.4); } }
    else if (d < 25 && Math.random() < dt * 0.04) say(w, pick(IDLE), 1.6);
  }
  // spawn the ones you're coming up on (a few spots a frame is plenty)
  if ((scanT -= dt) > 0) return;
  scanT = 0.5;
  for (const s of spots) {
    if (s.w || t < s.coolUntil || !open(s)) continue;
    const d = Math.hypot(s.x - px, s.z - pz);
    if (d > 140 || d < 20) continue;
    const dx = s.x - cam.x, dz = s.z - cam.z, dc = Math.hypot(dx, dz) || 1;
    if (d < 60 && (dx * cam.fx + dz * cam.fz) / dc > 0.3) continue; // close and on screen: wait till you look away
    if (!W.tiles.has(`${Math.floor(s.x / 200)}_${Math.floor(s.z / 200)}`)) continue; // (the ground under them isn't in yet)
    spawn(s);
  }
}
// E next to a dealer: their menu. true = handled.
export function useDealer(me) {
  if (me.veh || me.dead) return false;
  const s = spots.find((q) => q.w && q.w.mode === 'script' && !q.w.robbed && !q.w.dead && Math.hypot(q.w.x - me.x, q.w.z - me.z) < 2.6);
  if (!s) return false;
  const w = s.w;
  say(w, pick(HELLO), 2.4);
  const items = () => DRUGS.map((D, i) => ({ label: `${D.name} (you have ${inv[i]})`, sub: D.sub, price: D.price, ok: () => inv[i] < MAX_CARRY, buy: () => { inv[i]++; ctx.dirty(); ctx.feed(`${D.name} is in your stash: take it with K, or the Stash app on your phone`); if (Math.random() < 0.3) say(w, pick(BYE), 2); } }));
  ctx.openShop(s.name || 'Dealer', items(), items);
  return true;
}

// ---------- selling to people on the street (Y) ----------
const CALM = new Set(['walk', 'link', 'fixed', 'watch']);
const YES = ['Oh, nice. Yeah, okay.', 'Finally! Gimme.', "Sweet. Don't tell my mom.", "You're a lifesaver.", 'Quick, before somebody sees.'];
const NO = ['No thanks, weirdo.', "I'm good.", 'Get away from me.', "I don't do that stuff.", 'Not today, pal.', 'Ew. No.'];
const SNITCH = ["I'm calling the cops!", "That's it, I'm calling 911!", 'Police! Somebody!', 'Disgusting. Calling the cops.'];
const COP = ["Police! You're under arrest!", "Freeze! Undercover cop!", 'Wrong buyer, pal. Police!'];
let offerAt = 0;
export function offer(me) {
  if (me.dead || me.veh || performance.now() - offerAt < 1500) return;
  const have = DRUGS.map((D, i) => i).filter((i) => inv[i] > 0);
  if (!have.length) { ctx.prompt("You've got nothing to sell"); return; }
  let best = null, bd = 3.2;
  for (const w of walkers) {
    if (w.dead || w.scripted || w.gang || w.drugAsked || w.ch?.rag || !CALM.has(w.mode)) continue;
    const d = Math.hypot(w.x - me.x, w.z - me.z);
    if (d < bd) { bd = d; best = w; }
  }
  if (!best) { ctx.prompt('Nobody close enough to sell to'); return; }
  offerAt = performance.now();
  const w = best, i = have.sort((a, b) => DRUGS[b].sell - DRUGS[a].sell)[0], D = DRUGS[i];
  w.drugAsked = true;
  say(me, pick([`Psst. Need some ${D.name}?`, `Want some ${D.name}? Good price.`, 'Hey. You looking for something?']), 2);
  me.h = Math.atan2(w.x - me.x, w.z - me.z);
  setTimeout(() => {
    if (w.dead || !walkers.includes(w)) return;
    w.h = Math.atan2(me.x - w.x, me.z - w.z);
    const r = Math.random(), x = me.x, z = me.z;
    if (r < 0.07) { // undercover: 2 stars on the spot, and they keep the product
      inv[i]--; ctx.dirty(); say(w, pick(COP), 2.5); ctx.crime('undercover', x, me.y, z); ctx.feed('The buyer was an undercover cop');
    } else if (r < 0.55) {
      const price = Math.round((D.sell * rnd(0.8, 1.25)) / 5) * 5;
      inv[i]--; ctx.dirty(); ctx.addCash(price, `Sold ${D.name}`); ctx.sound('cash'); ctx.anim('give'); say(w, pick(YES), 2.2);
      ctx.crime('drugs', x, me.y, z); // a cop or a witness who sees it: a star
    } else if (r < 0.85) say(w, pick(NO), 2);
    else { say(w, pick(SNITCH), 2.5); ctx.callCops(w, x, z); }
  }, 800);
}

// map blips: every dealer spot that's open now (the night ones only at night); minimap: within 250 m
export function dealerBlips(all, x, z) {
  const out = [];
  for (const s of spots) if (open(s) && (all || Math.hypot(s.x - x, s.z - z) < 250)) out.push({ x: s.x, z: s.z, type: 'dealer', name: s.name || 'Dealer', dim: now() < s.coolUntil });
  return out;
}
