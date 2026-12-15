// Side job between Missions 2 and 3, "Payback" (Dain, 2026-12-14: something to do in the freeplay, "like you get a text
// from Tae to respond to"). Tae heard Lisa fired Flynn and says her car is parked out front of GBC (Geneseo Brewing
// Company, 102 S State St). Answer his text and it starts (index.js): grab the bat Tae left up the street, smash her car
// with it (Dain, 2026-12-15), lose the cops, Tae loses it.
// Dialogue is a placeholder for Dain to rewrite.
import * as THREE from 'three';
import * as W from '../../world.js';
import { weaponModel } from '../../character.js';
import { V } from '../../vehicles.js';
import { car, carGone, textReply, hazards, marker, dropMarker } from '../../events/kit.js';
import * as cut from '../cutscene.js';
import { LISA_CAR } from '../cast.js';

const GBC = { name: 'GBC', x: 35165, z: 7826 }; // the brewery's front on State St (Four Seasons, 110 S State, is just south)
const HITS = 8; // bat swings that land before it's trashed

// Tae's bat, lying in the grass up the street (a spot people can stand on, so it's never inside something)
function batSpot(k) {
  const tx = GBC.x - k.x, tz = GBC.z - k.z, tl = Math.hypot(tx, tz) || 1; // (towards the brewery: the sidewalk)
  const bx = k.x - Math.sin(k.h) * 38 + tx / tl * 5, bz = k.z - Math.cos(k.h) * 38 + tz / tl * 5;
  const s = W.sidewalkSpot?.({ x: bx, z: bz, r: 25 }) || W.standSpot(bx, bz) || { x: bx, z: bz };
  return { x: s.x, z: s.z };
}
function batMesh(ctx, p) {
  const g = new THREE.Group(), m = weaponModel('Bat');
  if (m) { m.rotation.set(Math.PI / 2, 0, 0.7); m.position.y = 0.05; g.add(m); }
  else { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.018, 0.84, 10), new THREE.MeshStandardMaterial({ color: 0xb98a52, roughness: 0.6 })); b.rotation.set(Math.PI / 2, 0, 0.7); b.position.y = 0.05; g.add(b); }
  g.position.set(p.x, W.groundHeight(p.x, p.z), p.z); ctx.scene.add(g); return g;
}

// the State St kerb in front of the brewery, on its side of the road
function kerb() {
  const q = W.nearestEdge(GBC.x - 6, GBC.z, 40);
  if (!q) return { x: GBC.x - 9, z: GBC.z, h: Math.PI };
  const side = Math.sign((GBC.x - q.x) * Math.cos(q.h) - (GBC.z - q.z) * Math.sin(q.h)) || 1;
  return { x: q.x + Math.cos(q.h) * side * 3, z: q.z - Math.sin(q.h) * side * 3, h: side > 0 ? q.h : q.h + Math.PI };
}

export default {
  id: 'tae',
  title: 'Payback',
  side: true, // (not one of the story's missions: index.js SIDES)
  offer: { from: 'Tae', after: 'm2', before: 'm3', first: 30, // (half a minute into the freeplay after Mission 2)
    msg: "yo is it true lisa FIRED you?? 😭 her car's parked right out front of GBC rn. just saying 👀",
    yes: ['lmaooo say less. on my way', 'bet 👀 make it count'], no: ["nah i'm good", 'ur loss bro 😭'] },
  begin(run) {
    const { ctx } = run;
    run.checkpoint('go');
    run.st = 'go';
    run.wp = { x: GBC.x, z: GBC.z }; ctx.waypoint(GBC.x, GBC.z);
    run.line("Go to *GBC* on State St. Tae left a *bat* up the street.");
  },
  // a bat swing (main.js meleeLand): lands on her car when it's in front of him
  melee(run, x, z, fx, fz, r) {
    const L = run.lcar, ctx = run.ctx;
    if (run.st !== 'smash' || !L || carGone(L) || ctx.weaponName?.() !== 'Bat') return false;
    const dx = L.x - x, dz = L.z - z, d = Math.hypot(dx, dz);
    if (d > L.T.len / 2 + r || (dx * fx + dz * fz) / (d || 1) < 0.15) return false;
    const reach = Math.max(0.6, d - L.T.wid / 2), hx = x + fx * reach, hz = z + fz * reach;
    run.hits = (run.hits || 0) + 1;
    const high = run.hits % 2 === 0; // (every other swing goes at the glass)
    ctx.bash(L, hx, L.y + L.T.hgt * (high ? 0.78 : 0.5), hz, 1000 / HITS * 0.075);
    if (run.hits === 1) { hazards(L, 60); cut.sub('Flynn', 'This is for the possum.', 2.4); }
    if (run.hits === 4) cut.sub('Flynn', "And this is for my last paycheck!", 2.4);
    return true;
  },
  step(run, dt) {
    const { ctx } = run, me = ctx.me(), P = me.veh || me;
    const d = Math.hypot(P.x - GBC.x, P.z - GBC.z);
    // her car: made once he's close enough for the street to be there (far-off ground isn't loaded)
    if (!run.lcar && d < 250) { const k = kerb(); run.lcar = car(run, V.CROSSOVER, k.x, k.z, k.h, LISA_CAR); run.lcar.name = "Lisa's Equinox"; run.hp0 = run.lcar.hp; }
    const L = run.lcar;
    if (L && !run.bat && !run.hasBat) { run.batAt = batSpot(kerb()); run.bat = batMesh(ctx, run.batAt); run.props.push(run.bat); run.batMark = marker(run, run.batAt.x, run.batAt.z, 0xffd23f, 0.8, 1.4); }
    switch (run.st) {
      case 'go':
        if (run.bat && !run.hasBat && !me.veh && Math.hypot(me.x - run.batAt.x, me.z - run.batAt.z) < 1.8) {
          run.hasBat = true; ctx.scene.remove(run.bat); dropMarker(run, run.batMark); ctx.giveGun('Bat', 1);
          cut.sub('Flynn', "Tae's bat. Still sticky. Don't ask.", 2.8);
          run.st = 'smash'; run.hits = 0; run.line("Smash up #Lisa's car# with the *bat*.");
        } else if (L && d < 30 && !run.saw) { run.saw = true; cut.sub('Flynn', "There it is. Lisa's precious Equinox. Bat first.", 3.5); }
        return;
      case 'smash': {
        const gone = !L || carGone(L) || L.sunk;
        if (gone || run.hits >= HITS || L.hp <= run.hp0 * 0.4) {
          run.st = 'lose';
          cut.sub('Flynn', "Consider that my exit interview, Lisa.", 3.5);
          setTimeout(() => { if (run.done) return; if (!(ctx.stars() > 0)) ctx.callCops(); run.line('Lose the #cops#.'); }, 1200);
          run.loseT = 0;
        } else if (ctx.weaponName?.() !== 'Bat' && !me.veh && !run.nag) { run.nag = true; run.line("Smash up #Lisa's car# with the *bat* (weapon wheel)."); }
        else if (ctx.weaponName?.() === 'Bat' && run.nag) { run.nag = false; run.line("Smash up #Lisa's car# with the *bat*."); }
        return;
      }
      case 'lose':
        run.calmT = ctx.stars() > 0 ? 0 : (run.calmT || 0) + dt;
        if ((run.loseT += dt) > 4 && run.calmT > 2) {
          run.st = 'busy';
          textReply('Tae', "LMAOOO lisa just posted her car on facebook 💀💀 'whoever did this god sees you' bro you're a LEGEND", [["she had it coming", 'FACTS. free flynn 🙏'], ["don't tell anybody it was me", 'my lips are sealed bro 🤐']]);
          setTimeout(() => { if (!run.done) run.pass('Payback'); }, 2500);
        }
        return;
    }
  },
  end(run) { if (run.lcar) run.lcar.keep = false; },
  blips(run) {
    const L = run.lcar, out = [];
    if (run.st === 'go' && run.bat && !run.hasBat) out.push({ x: run.batAt.x, z: run.batAt.z, type: null, color: '#ffd23f', size: 5, label: '', name: "Tae's bat" });
    else if (run.st === 'go' || run.st === 'smash') out.push(L && !carGone(L) ? { x: L.x, z: L.z, type: null, color: '#e5484d', size: 5, label: '', name: "Lisa's car" } : { x: GBC.x, z: GBC.z, type: null, color: '#ffd23f', size: 6, label: '', name: 'GBC' });
    return out;
  },
};
