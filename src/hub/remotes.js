// The other players on your screen: built, moved, animated, dressed and tagged from their network records once a frame.
// What it needs of main.js comes in through initRemotes: constants and functions by name, main.js variables that change
// through the ctx's getters (C.playing).
import { ride, rideHands, rideOf } from '../people/ride.js';
import { cabinFeet } from '../board.js';
import * as W from '../world.js';
import { makeCharacter, animateCharacter, placeCharacter, randomLook, nameTag, disposeTag, disposeCharacter, muzzleOf } from '../character.js';
import { scareTraffic } from '../traffic.js';
import { panicNear } from '../npc.js';
import * as interior from '../interiors.js';
import { sky as weather } from '../daynight.js';
import * as friends from '../friends.js';
import { startle } from '../life.js';
import { ragdoll, release, standUp, carHit, fallFrom as ragFall } from '../ragdoll.js';
import * as anim from '../anim.js';
import { isPlay, remotePlay } from '../people/play.js';
import * as drinks from '../drinks.js';
import * as combat from '../combat.js';
import * as sky from '../parachute.js';
import * as mil from '../military.js';
import * as fx from '../fx.js';
import * as ui from '../ui.js';
import { net } from '../net.js';
import { vehPredict, LEAD as NET_LEAD } from '../netsync.js';
import { angDiff } from '../util.js';
import * as ebikes from '../ebike.js';
import * as bounty from '../bounty.js';
import * as crews from '../crews.js';
import * as gunmods from '../gunmods.js';
import * as ray from '../raygun.js';
import * as jack from '../jack.js';
import { takeOut, driverOf } from '../occupants.js';

let C, WEAPONS, scene, camera, vehicles, vehById, remotes, me, farVeh, seatPos, braceOf, inOtherRoom, pullStep;
export function initRemotes(c) {
  C = c;
  ({ WEAPONS, scene, camera, vehicles, vehById, remotes, me, farVeh, seatPos, braceOf, inOtherRoom, pullStep } = c);
}

// Another player pulling a driver out (their 'carYank' action): this screen plays the driver's half itself, with the
// character that was sat in the car, till they're thrown; the real person then arrives with the townspeople (ambnet.js).
const thrown = [];
function pulling(r, ra, dt) {
  const k = ra.k, seat = ra.side < 0 ? 1 : 0;
  let J = r.pull;
  if (!J || k < J.k - 0.3) {
    let v = null, bd = 9; for (const o of vehicles) { const d = Math.hypot(o.x - r.x, o.z - r.z) - o.T.len / 2; if (d < bd && d < 2.5) { bd = d; v = o; } }
    J = r.pull = { v, k: 0, ch: null, uid: '' };
    if (v) { for (const [uid, p] of remotes) if (p !== r && p.veh === v.id && !(p.s?.[20] > 0)) J.uid = uid; J.ch = J.uid ? null : takeOut(v, 0, scene); }
  }
  J.k = k; J.at = performance.now();
  if (!J.v) return;
  const other = me.yanked?.v === J.v ? me.ch : J.uid ? remotes.get(J.uid)?.ch : J.ch || driverOf(J.v);
  if (J.ch) { if (k < jack.THROW) pullStep(J.ch, J.v, seat, Math.max(k, 0), dt); else letFall(J, seat); }
  if (other) jack.holdOn(r.ch, other, seat, k);
}
function letFall(J, seat) { const ch = J.ch; J.ch = null; ragdoll(ch, jack.throwVel(J.v, seat), { getUp: 1e9, stagger: 0 }); thrown.push({ ch, t: 1.1 }); }
function tidyPulls(dt) {
  for (const r of remotes.values()) if (r.pull?.ch && performance.now() - r.pull.at > 400) letFall(r.pull, 0); // (they were stopped half way)
  for (let i = thrown.length - 1; i >= 0; i--) if ((thrown[i].t -= dt) <= 0) { const { ch } = thrown[i]; release(ch); scene.remove(ch.g); disposeCharacter(ch); thrown.splice(i, 1); }
}

let snapRemotes = false; // back from a hidden tab: put everyone where they are now instead of sliding them there
export const snapRemotesNow = () => { snapRemotes = true; };
// a shot from someone else (player, cop, gunman) that passes within 2.5 m of your head without hitting you: the whiz
// of a near miss (at most one every 80 ms)
let whizT = 0;
export function nearMiss(a, b) {
  if (!C.playing || me.dead || interior.room) return;
  const now = performance.now(); if (now - whizT < 80) return;
  const px = me.veh ? me.veh.x : me.x, py = (me.veh ? me.veh.y : me.y) + 1.5, pz = me.veh ? me.veh.z : me.z;
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l2 = dx * dx + dy * dy + dz * dz;
  if (l2 < 1) return;
  const k = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy + (pz - a.z) * dz) / l2));
  if (k <= 0.02 || k >= 0.98) return; // (it stopped short of us, or ended on us: a hit, not a miss)
  const qx = a.x + dx * k - px, qy = a.y + dy * k - py, qz = a.z + dz * k - pz, d2 = qx * qx + qy * qy + qz * qz;
  if (d2 > 6.25 || d2 < 0.12) return;
  whizT = now; fx.soundWhiz(px + qx, pz + qz);
}
const rmP = { x: 0, z: 0, h: 0, y: 0, vx: 0, vz: 0 };
// a remote's animation, every other frame (with both frames' time) while they're in the half-rate tier
function carNear(x, z, R) { let best = null, bd = R; for (const v of vehicles) { const d = Math.hypot(v.x - x, v.z - z); if (d < bd && Math.hypot(v.vx || 0, v.vz || 0) > 3) { bd = d; best = v; } } return best; }
function animR(r, dt, o) {
  if (r.half) { r.adt = (r.adt || 0) + dt; if ((r.aflip = !r.aflip)) return; dt = r.adt; }
  r.adt = 0; animateCharacter(r.ch, dt, o);
}
export function updateRemotes(dt) {
  tidyPulls(C.dt || 1 / 60);
  for (const [uid, p] of Object.entries(net.players)) {
    if (uid === net.uid || !p || !Array.isArray(p.s)) continue;
    const s = p.s;
    let r = remotes.get(uid);
    if (!r) {
      const ch = makeCharacter(Array.isArray(p.c) ? p.c : randomLook());
      const tag = nameTag(String(p.n || '?').slice(0, 16));
      ch.g.add(tag); scene.add(ch.g);
      r = { uid, name: String(p.n || '?'), ch, tag, x: s[0], y: s[1], z: s[2], h: s[3], seq: s[9], vx: 0, vz: 0 };
      remotes.set(uid, r);
      ui.addFeed(`${r.name} joined`);
    }
    if (p !== r.pRef) { // (a new record arrives up to 10 times a second: name and outfit are checked then, not every frame)
      const nm = String(p.n || '?').slice(0, 16);
      if (nm !== r.name) { r.ch.g.remove(r.tag); disposeTag(r.tag); r.tag = nameTag(nm); r.ch.g.add(r.tag); r.name = nm; r.tagB = ''; } // renamed in Settings
      const lk = JSON.stringify(p.c || null);
      if (r.lookKey === undefined) r.lookKey = lk;
      else if (r.lookKey !== lk && Array.isArray(p.c) && !r.ch.rag) { r.lookKey = lk; const pos = r.ch.g.position.clone(); scene.remove(r.ch.g); disposeCharacter(r.ch); r.ch = makeCharacter(p.c); r.ch.g.add(r.tag); r.ch.g.position.copy(pos); scene.add(r.ch.g); }
      if (r.lookKey === lk || !Array.isArray(p.c)) r.pRef = p; // (in a ragdoll: try again next frame)
    }
    const tb = bounty.amount(uid), ct = crews.tagOf(uid); // a contract on them: the price, in red, on their name tag; their crew's tag (crewmates in the crew colour, rivals at war in red)
    const fr = friends.isFriend(uid); // (a friend: a green name tag)
    const tk = `${tb}|${ct ? ct.k + ct.c + ct.mate + ct.ally + ct.rival : ''}${r.passive ? '|p' : ''}${fr ? '|f' : ''}`; // (passive mode: a dove, in blue: src/passive.js)
    if ((r.tagB || '0|') !== tk) { const vis = r.tag.visible; r.ch.g.remove(r.tag); disposeTag(r.tag); r.tag = nameTag((r.passive ? '\u{1F54A} ' : '') + (ct ? `[${ct.k}] ` : '') + (tb ? `${r.name} ${bounty.short(tb)}` : r.name), r.passive ? '#9ed8ff' : tb || ct?.rival ? '#ff4a3d' : (ct?.mate || ct?.ally) ? ct.c : fr ? '#7ee79a' : '#ffffff'); r.tag.visible = vis; r.ch.g.add(r.tag); r.tagB = tk; }
    // full-rate records carry their velocity (s[24], s[25]): carry them on from where they were when it was sent,
    // since a walker who keeps going straight doesn't send anything new (netsync.js)
    const age = s.length > 25 && p.sAt ? Math.min(NET_LEAD, (performance.now() - p.sAt) / 1000) : 0;
    let tx = s[0] + (age ? (+s[24] || 0) * age : 0), tz = s[2] + (age ? (+s[25] || 0) * age : 0);
    // far off (outside our cells) only the slow copy comes, every 8 s and without a velocity: work one out from the
    // last two copies and carry them on with it, so their blip keeps moving instead of sitting 4 s behind (Dain, 2026-12-14)
    if (s.length <= 25 && p.sAt) {
      if (p.sAt !== r.slowAt) {
        const gap = r.slowAt ? (p.sAt - r.slowAt) / 1000 : 0;
        if (r.slowS && gap > 0.5 && gap < 18 && !r.dead) { r.svx = (s[0] - r.slowS[0]) / gap; r.svz = (s[2] - r.slowS[1]) / gap; if (Math.hypot(r.svx, r.svz) > 90) r.svx = r.svz = 0; }
        else r.svx = r.svz = 0;
        r.slowAt = p.sAt; r.slowS = [s[0], s[2]];
      }
      const sa = Math.min(12.5, (performance.now() - p.sAt) / 1000); // (the slow copy comes every 12 s: bandwidth 2026-12-19)
      if (r.svx || r.svz) { tx += r.svx * sa; tz += r.svz * sa; }
    } else r.slowAt = 0;
    // the velocity the guess is moving at, carried forward each frame so the easing below only takes out the error:
    // easing towards a moving target left them speed x 0.1 s behind, a sprinter 0.7 m (review NET-11)
    let fvx = age && age < NET_LEAD ? +s[24] || 0 : 0, fvz = age && age < NET_LEAD ? +s[25] || 0 : 0;
    if (s.length <= 25 && p.sAt && (performance.now() - p.sAt) / 1000 < 12.5) { fvx = r.svx || 0; fvz = r.svz || 0; }
    // in a car: where the car is. Their own record doesn't follow the car any more (netsync.js playerDelta, review
    // NET-03), and blips, the police, shot checks and sounds all read r.x / r.z
    const cv = s[5] ? vehById.get(s[5]) || farVeh.get(s[5]) : null;
    let ty = s[1];
    if (cv && Number.isFinite(cv.x) && Number.isFinite(cv.z)) {
      if (vehById.has(s[5])) { tx = cv.x; tz = cv.z; fvx = cv.vx || 0; fvz = cv.vz || 0; if (Number.isFinite(cv.y)) ty = cv.y; }
      else { const P = vehPredict(cv, (net.now() - (cv.t || 0)) / 1000, rmP); tx = P.x; tz = P.z; fvx = fvz = 0; } // (a car too far off to be built: its record, carried on)
    }
    if (!Number.isFinite(tx) || !Number.isFinite(tz)) { tx = s[0]; tz = s[2]; r.svx = r.svz = 0; } // (never let a bad guess hide them)
    if (!Number.isFinite(fvx) || !Number.isFinite(fvz) || Math.hypot(fvx, fvz) > 120) fvx = fvz = 0;
    if (!Number.isFinite(ty)) ty = s[1] || 0;
    if (!Number.isFinite(r.x) || !Number.isFinite(r.z) || !Number.isFinite(r.y)) { r.x = tx; r.y = ty; r.z = tz; }
    const k = snapRemotes ? 1 : Math.min(1, dt * 10), ox = r.x, oz = r.z;
    if (snapRemotes || (tx - r.x) ** 2 + (tz - r.z) ** 2 > 400) { r.x = tx; r.z = tz; } // (teleported, respawned: jump)
    else { const kp = Math.min(1, dt * 6); r.x += fvx * dt; r.z += fvz * dt; r.x += (tx - r.x) * kp; r.z += (tz - r.z) * kp; }
    r.y += (ty - r.y) * k; r.h += angDiff(r.h, s[3]) * k;
    r.vx = snapRemotes ? 0 : (r.x - ox) / dt; r.vz = snapRemotes ? 0 : (r.z - oz) / dt;
    const wasDead = r.dead;
    r.speed = snapRemotes || !(s[4] > 0) ? s[4] : (r.speed > 0 ? r.speed : 1) + (s[4] - (r.speed > 0 ? r.speed : 1)) * Math.min(1, dt * 8); // (their run builds up smoothly between updates)
    r.veh = s[5] || ''; r.hp = s[6]; r.dead = s[6] <= 0;
    if (r.dead && wasDead === false && performance.now() - (r.myHitAt || -1e9) < 3000) { ui.hitMarker(true); fx.soundHitMark(true); } // our shot finished them: the kill marker
    r.stars = s[7] || 0; r.weapon = (s[8] | 0) & 63; if (r.weapon !== r.wLast) { r.wPrev = r.wLast; r.wPrevAt = performance.now(); r.wLast = r.weapon; } r.gm = Math.floor((s[8] || 0) / 64); // (s[8]: weapon + 64 x its gun store parts, src/gunmods.js)
    r.search = !!s[13]; r.lkx = s[14] ?? r.x; r.lkz = s[15] ?? r.z; r.down = !!s[16]; r.away = s[23] === 1; r.shield = !!((s[17] | 0) & 128); r.passive = !!((s[17] | 0) & 512); // (bit 128: spawn protection; 512: passive mode)
    if (s[9] !== r.seq) {
      r.seq = s[9]; r.lastShot = performance.now();
      const gv = (s[20] | 0) === 1 ? vehById.get(s[5]) : null;
      if (gv && gv.T.tank) { mil.mgHeard(gv); panicNear(r.x, r.z, 30); startle(r.x, r.z, 30); scareTraffic(r.x, r.z, 60); } else {
      fx.soundY(r.y); // (sound.js: a shot in a room under the street isn't heard up on it, nor one up there down in a room)
      const mz = !r.vehObj && !r.far && r.ch.g.visible && muzzleOf(r.ch), rw = WEAPONS[r.weapon], rl = gunmods.remoteLook(r.gm); // (from their gun as drawn)
      const a0 = mz ? { x: mz.x, y: mz.y, z: mz.z } : { x: r.x + Math.sin(r.h) * 0.6, y: r.y + 1.35, z: r.z + Math.cos(r.h) * 0.6 };
      if (rw?.flame) { const dx = s[10] - a0.x, dy = s[11] - a0.y, dz = s[12] - a0.z, l = Math.hypot(dx, dy, dz) || 1; for (let k = 0; k < 4; k++) fx.flameJet(a0, { x: dx / l, y: dy / l, z: dz / l }, 12, 3); fx.soundFlame(r.x, r.z); }
      else if (rw?.taser) { fx.taserWire(a0, { x: s[10], y: s[11], z: s[12] }); fx.soundTaser(r.x, r.z); }
      else if (rw?.launcher) fx.soundLauncher(r.x, r.z);
      else if (rw?.ray) { ray.bolt(a0, { x: s[10], y: s[11], z: s[12] }); ray.zap(r.x, r.z); }
      else { fx.tracer(a0, { x: s[10], y: s[11], z: s[12] }, rl.tracer); nearMiss(a0, { x: s[10], y: s[11], z: s[12] }); if (rl.sup) fx.soundShotSup(rw?.name === 'Sniper' ? 'sniper' : rw?.snd || 'pistol', r.x, r.z); else { fx.soundShot(rw?.name === 'Sniper' ? 'sniper' : rw?.snd || 'pistol', 0, r.x, r.z); r.loudAt = performance.now(); } }
      fx.soundY(null);
      if (!rl.sup || rw?.flame || rw?.launcher || rw?.ray) { panicNear(r.x, r.z, 30); startle(r.x, r.z, 30); scareTraffic(r.x, r.z, 60); }
      }
    }
    const vo = r.veh ? vehById.get(r.veh) : null;
    r.vehObj = vo;
    const skyBits = (s[17] | 0) & 96, inSky = skyBits && !vo && !r.dead && !s[16] && !r.ch.rag; // skydiving / under a canopy (src/parachute.js)
    if (!inSky && r.rig) sky.remoteEnd(r);
    const wk = WEAPONS[r.weapon]?.kind || 'none';
    // distance tiers (review NET-08 / NET-IDEA-3): past ~500 m from the camera (beyond any scope) a player is a speck,
    // so they aren't placed or animated, just kept for the map, the list and their shots; from 150 m they're animated
    // every other frame. (Spectating moves the camera to them.)
    const dC = Math.hypot(r.x - camera.position.x, r.z - camera.position.z);
    r.far = r.far ? dC > 480 : dC > 520; r.half = !r.far && dC > 150;
    if (r.far && !r.ch.rag) {
      r.ch.g.visible = false;
    } else if (vo) {
      const seat = s[20] | 0; // > 0: riding as a passenger, sat in that seat
      const ra = anim.remoteAct(s[21], s[22]);
      r.ch.g.visible = true;
      // (bit 256: aiming out of the vehicle, s[19] the aim's yaw from the nose, s[18] its pitch)
      const sa = (s[17] | 0) & 256 ? { seatAim: { yaw: +s[19] || 0, pitch: +s[18] || 0 }, weapon: 'gun', wmodel: WEAPONS[r.weapon]?.model ?? null } : {};
      if (seat === 1 && vo.T.tank) { if ((s[17] | 0) & 256) { vo.mgY = +s[19] || 0; vo.mgP = (+s[18] || 0) / 57; } const sp = seatPos(vo, 1); r.ch.g.position.set(sp.x, sp.y, sp.z); r.ch.g.rotation.set(0, vo.h + (vo.mgY || 0), 0); animR(r, dt, { sit: true, weapon: 'none' }); } // (on the roof gun)
      else if (seat > 0 && rideOf(vo)) { animR(r, dt, Object.assign(ride(r.ch, vo, dt, seat), { weapon: wk }, sa)); rideHands(r.ch, vo, seat, !!sa.seatAim); }
      else if (seat > 0) { const sp = seatPos(vo, seat); r.ch.g.position.set(sp.x, sp.y, sp.z); r.ch.g.rotation.set(0, vo.h, 0); animR(r, dt, { sit: true, weapon: wk, ...sa }); }
      else if (vo.T.ebike) { animR(r, dt, { ...ebikes.rideEbike(r.ch, vo, dt, !!vo.netPedal), weapon: wk }); ebikes.afterRide(r.ch); }
      else if (rideOf(vo)) { animR(r, dt, Object.assign(ride(r.ch, vo, dt), { weapon: wk }, sa)); rideHands(r.ch, vo, 0, !!sa.seatAim); }
      else { const sp = seatPos(vo, 0); r.ch.g.position.set(sp.x, sp.y, sp.z); r.ch.g.rotation.set(0, vo.h, 0); animR(r, dt, ra && ra.n === 'carShut' ? { act: ra } : { drive: true, over: ra && anim.atWheel(ra.n) ? ra : null, steer: vo.steerVis || 0, brace: braceOf(vo, dt), ...sa }); cabinFeet(r.ch, vo); }
    } else if (r.veh && farVeh.has(r.veh) && !r.dead) {
      r.ch.g.visible = false; // in a car too far off to be built (a speck at that range): don't stand them in the road
    } else if ((r.dead || s[16]) && !r.ch.rag) {
      r.ch.g.visible = true;
      // their computer simulates the real fall; a new game sends its launch (fall* codes, ragdoll.js fallPack), so this
      // screen starts the same stagger and the same fall from the same seed (an old game's: a guess from their speed)
      const fa = anim.remoteAct(s[21], s[22]), ff = fa && ragFall(fa.n, fa.k);
      if (ff) { if (ff.car) { const hv = carNear(r.x, r.z, 7); if (hv) carHit(hv); } ragdoll(r.ch, ff.vel, { dead: r.dead, getUp: 1e9, seed: ff.seed, stagger: ff.stagger }); }
      else ragdoll(r.ch, { x: r.vx * 0.6, y: 2, z: r.vz * 0.6 }, { dead: true });
    } else if (r.ch.rag) {
      if (r.dead && !r.ch.rag.dead) r.ch.rag.dead = true;
      if (!r.dead && !s[16]) { const fa = anim.remoteAct(s[21], s[22]); standUp(r.ch, fa?.n === 'getUpFront' ? true : fa?.n === 'getUpBack' ? false : undefined); } // they're back up: play the get-up (the one they're playing)
    } else {
      r.ch.g.visible = true;
      placeCharacter(r.ch, r.x, r.y, r.z, r.h);
      const sw = r.y < W.SWIM_Y + 0.4 && r.y > W.SWIM_Y - 60, // (deeper than any dive: they are in a room built under the street, not in the water)
        bits = s[17] | 0, wr = WEAPONS[r.weapon];
      if (wr?.spin && r.ch.held?.userData.barrels && performance.now() - (r.lastShot || 0) < 500) r.ch.held.userData.barrels.rotation.z += dt * 40; // (their minigun spinning)
      let ra = anim.remoteAct(s[21], s[22]);
      if (ra && (ra.n === 'getUpFront' || ra.n === 'getUpBack')) { if (r.ch.getUp > 0) r.ch.getUp = Math.min(r.ch.getUp, (1 - ra.k) * (r.ch.getUpDur || 1.25) + 0.1); ra = null; } // (the get-up runs on its own clock from standUp: the code only keeps it in step)
      const k0 = ra?.k, sat = ra && isPlay(ra.n); if (sat) ra = remotePlay(r, ra, dt); else r.playQ = null; // (at a table: their gesture on our clock)
      if (drinks.remote(r, ra, dt, sat ? k0 : null)) ra = null; // (something to eat or drink in their hand)
      anim.holdProps(r.ch, inSky ? null : ra);
      if (inSky) {
        const had = !!r.rig, q = sky.remote(r, bits, +s[18] || 0, +s[19] || 0);
        if (!had && r.rig) fx.soundChute(r.x, r.z);
        animR(r, dt, { ...q.pose, over: ra && anim.isGest(ra.n) ? ra : null, weapon: 'none', wmodel: null });
        sky.place(r.ch, r.rig, r.x, r.y, r.z, r.h, q.bank, q.k);
      } else if (bits & 24) animR(r, dt, bits & 8 ? { climb: +s[19] || 0 } : { vault: +s[19] || 0 });
      else if (ra && ra.n !== 'phone' && ra.n !== 'call' && !anim.isCombat(ra.n) && !anim.isState(ra.n) && !anim.isGest(ra.n)) { animR(r, dt, { act: ra }); if (ra.n === 'carYank') pulling(r, ra, dt); }
      else {
        const cv = ra && ra.n.startsWith('cover') ? ra : null; // in cover: k = how far they've popped out
        r.coverLow = !!cv && !cv.n.endsWith('High') && cv.k < 0.5;
        const pf = anim.poseFields(ra);
        animR(r, dt, { ...pf, ...combat.remoteFields(r, ra, dt), moveRel: wk === 'gun' && r.speed > 0.5 ? angDiff(r.h, Math.atan2(r.vx, r.vz)) : 0, speed: r.speed, aim: wk === 'gun' && !sw && (cv ? cv.k > 0.55 : !(bits & 2)), swim: pf.swim || sw, dead: r.dead, crouch: !!(bits & 1), cover: !!(bits & 2) && !cv, reload: bits & 4 ? (performance.now() / 1300) % 1 : 0, pitch: +s[18] || 0, carry: !!wr?.long && wk !== 'gun', weapon: sw ? 'none' : wk, wmodel: sw ? null : wr?.model ?? null, rifle: !!wr?.long, inferAir: !sw });
      }
    }
    if (r.ch.held) gunmods.dress(r.ch.held, r.ch.heldName, r.gm), gunmods.beams(r.ch.held, weather.night, null);
    if (r.shield && !r.dead && r.ch.g.visible && !r.far) r.ch.g.visible = performance.now() % 600 < 420; // spawn protected: they flicker
    r.hideRoom = inOtherRoom(r); // in a room under the street that isn't the one we're in: not drawn, not hittable
    if (r.hideRoom) r.ch.g.visible = false;
    r.tagT = (r.tagT || 0) - dt;
    if (r.tagT <= 0) { r.tagT = 0.3; const d = Math.hypot(r.x - camera.position.x, r.z - camera.position.z); r.tagOn = !r.dead && d < 40 && ((interior.room && !r.hideRoom && Math.abs(r.y - me.y) < 12) || W.lineOfSight(camera.position.x, camera.position.y, camera.position.z, r.x, r.y + 2.2, r.z)); } // (indoors with you, any shop, arcade, casino...: the room is under the street, so the ground blocked every tag; Dain 2026-12-18)
    r.tag.visible = !!r.tagOn && !r.hideRoom;
  }
  for (const [uid, r] of remotes) if (!net.players[uid]) { sky.remoteEnd(r); scene.remove(r.ch.g); release(r.ch); disposeCharacter(r.ch); disposeTag(r.tag); remotes.delete(uid); ui.addFeed(`${r.name} left`); }
  snapRemotes = false;
}
