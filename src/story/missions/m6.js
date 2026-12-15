// Mission 6, Last Call: Lisa's revenge, the end of Chapter 1 (Dain's outline, 2026-12-14):
//  1. A few minutes of freeplay after Mission 5, Lisa texts Flynn to show up at GBC, angry. He can say yes or no; no and
//     she threatens to call the cops, so the only answer left is yes. The start marker is GBC's front door on State St.
//  2. Inside GBC: she knows he trashed her car. He says he has no clue what she's talking about, she's crazy. She pulls up
//     the parking lot footage; he shrugs: so what, you fired me.
//  3. She pulls the dead possum from the other night out from under the bar and slaps him with it. A huge fist fight.
//  4. Beaten, she bans him from GBC (he doesn't work there anyway), he walks out, and Chapter 1 is over: a closing shot
//     and the END OF CHAPTER 1 card. Freeplay carries on (Tim's drops, the side jobs).
// Dialogue is a placeholder for Dain to rewrite.
import * as THREE from 'three';
import * as W from '../../world.js';
import { person, pose, live, critter, text, answer } from '../../events/kit.js';
import { provoke, dropScripted } from '../../npc.js';
import { LISA_LOOK } from '../cast.js';
import * as cut from '../cutscene.js';
import { keep } from '../mode.js';
import * as G from '../gbc.js';
import * as rage from '../rage.js';

const fwd = (h, d) => [Math.sin(h) * d, Math.cos(h) * d];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const GBC = { name: 'GBC', x: 35165, z: 7826 }; // the brewery's front on State St (tae.js)
const START = { x: 35162.5, z: 7826 }; // the sidewalk at the front door
const LISA_TAUNTS = ['That was a LEASE, Flynn!', 'Dishwasher!', 'Hold STILL!', 'You smell like possum!', "I'm gonna make you EAT that possum!", 'BANNED! You hear me?!'];
const FLYNN_HITS = ['Ow! Stop!', 'Lisa, it was ONE car!', 'Okay, OKAY!'];

// the parking lot footage on Lisa's phone: grainy night CCTV of Flynn going to town on her Equinox
let foot = null;
function footage(on) {
  if (!on) { foot?.el.remove(); foot = null; return; }
  if (foot) return;
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:50%;top:46%;transform:translate(-50%,-50%) rotate(-2deg);width:min(62vw,520px);aspect-ratio:9/6.4;background:#0b0b0d;border-radius:28px;padding:14px;box-shadow:0 18px 60px rgba(0,0,0,.7),0 0 0 3px #2a2a2e inset;z-index:25;pointer-events:none;opacity:0;transition:opacity .35s';
  const c = document.createElement('canvas'); c.width = 480; c.height = 300; c.style.cssText = 'width:100%;height:100%;border-radius:16px;display:block;filter:contrast(1.15) saturate(.55)';
  el.append(c); document.body.append(el); requestAnimationFrame(() => { el.style.opacity = '1'; });
  foot = { el, c, x: c.getContext('2d'), t: 0, cracks: [] };
}
function drawFootage(dt) {
  if (!foot) return;
  const F = foot, g = F.x, W2 = 480, H2 = 300; F.t += dt;
  const t = F.t, swing = (t * 1.6) % 1, hit = swing > 0.55 && swing < 0.62;
  if (hit && (!F.cracks.length || t - F.cracks[F.cracks.length - 1].t > 0.4)) F.cracks.push({ t, x: 200 + Math.random() * 150, y: 120 + Math.random() * 40 });
  // the lot from a pole camera: wet asphalt, parking lines, the sodium light
  const grd = g.createRadialGradient(300, 40, 10, 300, 120, 420); grd.addColorStop(0, '#6b6452'); grd.addColorStop(1, '#1c1d1f');
  g.fillStyle = grd; g.fillRect(0, 0, W2, H2);
  g.strokeStyle = 'rgba(230,230,200,.5)'; g.lineWidth = 3; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(40 + i * 110, 290); g.lineTo(90 + i * 95, 175); g.stroke(); }
  // the Equinox, side on
  g.fillStyle = '#0d0e10'; g.beginPath(); g.moveTo(150, 215); g.lineTo(150, 168); g.lineTo(200, 130); g.lineTo(330, 126); g.lineTo(372, 160); g.lineTo(392, 168); g.lineTo(392, 215); g.closePath(); g.fill();
  g.fillStyle = '#3a4650'; g.fillRect(206, 138, 56, 26); g.fillRect(268, 136, 58, 28);
  g.fillStyle = '#000'; for (const wx of [190, 350]) { g.beginPath(); g.arc(wx, 216, 20, 0, Math.PI * 2); g.fill(); }
  // cracks where the bat lands
  g.strokeStyle = 'rgba(220,235,255,.85)'; g.lineWidth = 1.2;
  for (const k of F.cracks) for (let i = 0; i < 7; i++) { const a = i * 0.9 + k.t; g.beginPath(); g.moveTo(k.x, k.y); g.lineTo(k.x + Math.cos(a) * 26, k.y + Math.sin(a) * 18); g.stroke(); }
  // Flynn: blonde, grey tee, shorts, a bat going up and down
  const fx = 420, fy = 214;
  g.fillStyle = '#8b8f95'; g.fillRect(fx - 14, fy - 76, 28, 36); // tee
  g.fillStyle = '#b9bcc0'; g.fillRect(fx - 13, fy - 40, 26, 16); // shorts
  g.fillStyle = '#d7b79a'; g.fillRect(fx - 11, fy - 24, 8, 24); g.fillRect(fx + 3, fy - 24, 8, 24); // legs
  g.beginPath(); g.arc(fx, fy - 88, 12, 0, Math.PI * 2); g.fillStyle = '#d7b79a'; g.fill();
  g.fillStyle = '#e6cf72'; g.beginPath(); g.arc(fx - 2, fy - 93, 12, Math.PI, Math.PI * 2.1); g.fill(); // blonde
  const a = -2.4 + Math.sin(swing * Math.PI) * 2.0; g.save(); g.translate(fx - 10, fy - 66); g.rotate(a); g.fillStyle = '#6d4c2e'; g.fillRect(0, -4, 70, 8); g.restore();
  // night CCTV: noise, scanlines, the overlay
  for (let i = 0; i < 380; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.12})`; g.fillRect(Math.random() * W2, Math.random() * H2, 2, 2); }
  g.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < H2; y += 3) g.fillRect(0, y, W2, 1);
  g.font = 'bold 14px monospace'; g.fillStyle = '#eaeaea';
  const s = 7 + Math.floor(t) % 60; g.fillText(`CAM 02  GBC LOT   11:42:${String(s).padStart(2, '0')} PM`, 14, 22);
  if (Math.floor(t * 2) % 2) { g.fillStyle = '#ff2d2d'; g.beginPath(); g.arc(446, 17, 6, 0, Math.PI * 2); g.fill(); g.fillStyle = '#eaeaea'; g.fillText('REC', 400, 22); }
}

// ---------- the text: yes, or no (and then yes) ----------
let sent = false; // (a reload loses the phone's threads: an unanswered text is sent again)
function sendText(prog, save) {
  sent = true;
  const yes = () => { prog.lisa = 'yes'; save(); };
  const forced = () => text('Lisa', "Wrong answer. I have the footage, Flynn. GBC in 20 or I'm calling the Geneseo PD and handing it over.", [
    { label: "...fine. I'm coming", act: () => { yes(); answer('Lisa', "That's what I thought."); } },
  ]);
  text('Lisa', 'GBC. Now. We need to talk.', [
    { label: 'on my way', act: () => { yes(); answer('Lisa', "Don't make me wait."); } },
    { label: "I don't work for you anymore, remember?", act: () => { prog.lisa = 'no'; save(); setTimeout(forced, 2600); } },
  ]);
}

export default {
  id: 'm6',
  title: 'Last Call',
  start: START,
  // a few minutes after Mission 5 (Tim's drops text comes first); the marker shows once he's said he's coming
  ready: (p) => p.free >= 170,
  gate: (p) => p.lisa === 'yes',
  sendText(prog, save) { if (!sent && prog.lisa !== 'yes') sendText(prog, save); },
  begin(run, cp) {
    if (cp === 'fight') return inside(run, true);
    inside(run, false);
  },
  step(run, dt) {
    const { ctx } = run, me = ctx.me();
    drawFootage(dt);
    holdPossum(run);
    if (run.st === 'fight') stepFight(run, dt);
    if (run.slap) stepSlap(run, dt);
    if (run.st === 'fight' && G.room() && Math.abs(me.y - G.room().y) > 3) { run.fail('You left GBC'); }
  },
  blips(run) {
    if (run.st === 'fight' && live(run.lisa)) return [{ x: run.lisa.x, z: run.lisa.z, type: null, color: '#e5484d', size: 4.5, label: '', name: 'Lisa' }];
    return [];
  },
  end(run) {
    footage(false);
    if (rage.busy()) rage.stop();
    if (run.lisa) { dropScripted(run.lisa); run.lisa = null; }
    if (G.room()) G.leave();
  },
};

// ---------- 1. inside GBC: the talk ----------
async function inside(run, toFight) {
  const { ctx } = run;
  run.st = 'busy';
  ctx.fade(true);
  ctx.holster?.();
  await wait(600); if (run.done) return;
  const R = G.enter(ctx.scene);
  // Lisa stands in the middle of the empty taproom (chairs up, after close); Flynn comes in the front door
  const L = G.world(1.0, 0.1), D = G.world(G.DOOR.x, G.DOOR.z);
  const lisa = run.lisa = person(run, 'worker', L.x, L.z, -Math.PI / 2, LISA_LOOK.slice()); lisa.floorY = R.y; lisa.y = R.y; lisa.name = 'Lisa';
  // the possum (from the other night, in a grocery bag in the walk-in, apparently): hidden behind her back for now
  run.possum = critter(run, 'possum', L.x, L.z); run.possum.g.visible = false;
  ctx.place(D.x, R.y, D.z, Math.PI / 2); ctx.camBehind(Math.PI / 2);
  await wait(400); if (run.done) return;
  if (toFight) { ctx.fade(false); const F = G.world(-1.4, 0.1); ctx.place(F.x, R.y, F.z, Math.PI / 2); run.possum.g.visible = true; run.held = true; return fight(run); }
  talk(run, R);
}
function talk(run, R) {
  const { ctx } = run, me = ctx.me(), L = run.lisa, y = R.y;
  const W0 = (lx, lz, up) => { const p = G.world(lx, lz); return [p.x, y + up, p.z]; };
  // he walks up to her (2.4 m off) as the scene opens
  const stand = G.world(-1.4, 0.1);
  const P = { px: 0, pz: 1 }; // (every camera keeps to the south side of the pair: the tables, not the tanks)
  const ots = (a, b, side = 0.6, back = 0.95) => { let ux = b.x - a.x, uz = b.z - a.z; const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d; return { fov: 34, cam: [a.x - ux * back + P.px * side, y + 1.68, a.z - uz * back + P.pz * side], look: [b.x, y + 1.52, b.z] }; };
  const walkIn = (k, dt) => { const d = Math.hypot(stand.x - me.x, stand.z - me.z); if (d > 0.08) { const h = Math.atan2(stand.x - me.x, stand.z - me.z); me.x += Math.sin(h) * Math.min(d, 1.4 * dt); me.z += Math.cos(h) * Math.min(d, 1.4 * dt); me.h = h; me.moveSpeed = 1.4; } else { me.moveSpeed = 0; me.h = Math.PI / 2; } };
  ctx.fade(false);
  run.cut([
    // the taproom after close: string lights, the tanks behind the glass, chairs up, one person waiting
    { dur: 5.0, title: 'Last Call', fade: 'in', fov: 40, cam: W0(-7.2, 5.3, 2.9), look: W0(1.5, -1.5, 1.3), to: { cam: W0(-5.2, 4.2, 2.2), fov: 34 }, slow: true, raw: true, each: walkIn },
    { dur: 3.0, fov: 30, cam: W0(3.6, 2.4, 1.7), look: W0(1.0, 0.1, 1.55), raw: true, line: ['Lisa', 'Sit down, Flynn.'], each: walkIn },
    () => { ctx.place(stand.x, y, stand.z, Math.PI / 2); return { dur: 2.6, ...ots(L, me), raw: true, line: ['Flynn', "I'm good standing. What's this about?"] }; },
    () => ({ dur: 3.6, ...ots(me, L), raw: true, shake: 0.02, line: ['Lisa', "You KNOW what it's about. Somebody beat my Equinox half to death in OUR lot."], at: () => pose(L, { point: true }) }),
    () => ({ dur: 3.6, ...ots(L, me), raw: true, line: ['Flynn', "I have no clue what you're talking about. You sound crazy, Lisa. Like, actually."], at: () => pose(L, 'stand') }),
    () => ({ dur: 2.6, ...ots(me, L, 0.45, 0.8), raw: true, line: ['Lisa', "Crazy. Okay. Funny you'd say that."], at: () => pose(L, { phone: true }) }),
    // the footage
    { dur: 5.6, fov: 26, cam: W0(-0.2, 0.9, 1.6), look: W0(1.0, 0.1, 1.35), raw: true, line: ['Lisa', 'Parking lot camera. Eleven forty-two. Nice swing, by the way.'],
      at: () => footage(true), each: (k) => { if (k > 0.93) footage(false); } },
    () => { footage(false); return { dur: 3.0, ...ots(L, me, 0.5, 0.85), raw: true, line: ['Flynn', '...Okay. So what? You FIRED me.'] }; },
    () => ({ dur: 3.4, ...ots(me, L), raw: true, line: ['Lisa', 'For throwing a POSSUM at me, Flynn. Which reminds me.'], at: () => pose(L, 'stand') }),
    // she brings it out from behind her back
    () => ({ dur: 2.8, fov: 30, cam: W0(-0.4, 1.4, 1.3), look: W0(1.0, 0.1, 1.2), raw: true, line: ['Lisa', 'I kept him. Remember him?'],
      at: () => { run.possum.g.visible = true; run.held = true; pose(L, { point: true }); } }),
    () => ({ dur: 2.2, ...ots(L, me, 0.5, 0.9), raw: true, line: ['Flynn', "Is that the same— Lisa, that's been in a FREEZER for—"] }),
    // the slap
    () => ({ dur: 2.0, fov: 42, cam: W0(-0.2, 3.3, 1.45), look: W0(-0.2, 0.1, 1.3), raw: true, // (both of them in frame: they were cut off at its edges)
      at: () => { run.slap = { t: 0, hit: false }; } }),
    { dur: 1.6, fov: 40, cam: W0(-3.6, 1.8, 1.2), look: W0(-1.6, 0.1, 0.8), shake: 0.08, raw: true, line: ['Lisa', 'THAT is for the possum.'] },
    () => ({ dur: 2.6, ...ots(me, L, 0.4, 0.8), raw: true, shake: 0.05, line: ['Lisa', 'And THIS is for my car.'] }),
  ], () => {
    // (skipped part-way: the footage off the screen, Flynn on his mark, the possum out, no half-swung slap)
    footage(false); run.slap = null;
    if (Math.hypot(me.x - stand.x, me.z - stand.z) > 2.5) ctx.place(stand.x, y, stand.z, Math.PI / 2);
    if (run.possum) run.possum.g.visible = true;
    if (live(L) && L.mode === 'script') L.script.pose = 'stand';
    fight(run);
  });
}
// the possum by the tail in Lisa's right hand
const _v = new THREE.Vector3();
function holdPossum(run) {
  const L = run.lisa, P = run.possum;
  if (!P || !run.held || !L) return;
  const hand = L.ch?.bones?.handR; if (!hand) return;
  hand.getWorldPosition(_v);
  const sw = run.slap && run.slap.t < 0.9 ? run.slap.arc : 0;
  P.g.rotation.set(Math.PI / 2 - sw * 1.1, L.h + sw * 1.6, 0, 'YXZ');
  P.g.position.set(_v.x + Math.sin(L.h + Math.PI / 2) * -0.05, _v.y - 0.62 + sw * 0.45, _v.z + Math.cos(L.h + Math.PI / 2) * -0.05);
}
// her big swing: wind up, the possum whips round, square on his face; he staggers
function stepSlap(run, dt) {
  const S = run.slap, L = run.lisa, { ctx } = run, me = ctx.me();
  S.t += dt;
  S.arc = S.t < 0.5 ? -S.t * 1.6 : S.t < 0.75 ? -0.8 + (S.t - 0.5) * 9 : Math.max(0, 1.45 - (S.t - 0.75) * 2);
  if (live(L) && L.mode === 'script') L.script.pose = { punch: { i: 2, t: Math.min(1, S.t / 1.0) } };
  if (!S.hit && S.t > 0.68) {
    S.hit = true;
    ctx.sfx?.('Hit', 'none', true); ctx.shakeCam?.(0.9);
    ctx.knock(Math.sin(L.h) * 2.5, 2.2, Math.cos(L.h) * 2.5, 1.6);
  }
  if (S.t > 1.6) { run.slap = null; if (live(L) && L.mode === 'script') L.script.pose = 'stand'; }
}

// ---------- 2. the fight ----------
function fight(run) {
  const { ctx } = run, L = run.lisa, me = ctx.me();
  run.checkpoint('fight');
  ctx.camBehind(me.h); ctx.holster?.();
  // she drops the possum to put her fists up
  run.held = false;
  if (run.possum) { const p = run.possum; p.x = L.x + 0.6; p.z = L.z + 0.5; p.g.rotation.set(0, 1.2, Math.PI / 2); p.g.position.set(p.x, G.room().y + 0.12, p.z); }
  L.temper = 'brawler'; L.hp = 4000; run.lisaHp = L.hp; run.hits = 0; run.taunt = 0; provoke(L);
  run.st = 'fight'; run.line('Fight #Lisa#.');
}
function stepFight(run, dt) {
  const { ctx } = run, L = run.lisa, me = ctx.me();
  if (!L || L.dead) { run.fail('You killed Lisa'); return; }
  L.modeT = Math.max(L.modeT || 0, 5); // (she never gives up on him)
  if (L.hp < run.lisaHp - 1) { run.hits++; run.lisaHp = L.hp; if (run.hits < 7 && Math.random() < 0.6) cut.sub('Lisa', LISA_TAUNTS[run.hits % LISA_TAUNTS.length], 1.6); }
  run.taunt -= dt;
  if (ctx.hp?.() < run.lastHp - 4 && run.taunt <= 0) { run.taunt = 6; cut.sub('Flynn', FLYNN_HITS[Math.floor(Math.random() * FLYNN_HITS.length)], 1.4); }
  run.lastHp = ctx.hp?.() ?? 100;
  if (run.hits >= 7 || L.hp < 400) beaten(run);
}
// ---------- 3. down, banned, the walk out, and the end of the chapter ----------
function beaten(run) {
  const { ctx } = run, me = ctx.me(), old = run.lisa, R = G.room(), y = R.y;
  run.st = 'busy';
  if (rage.busy()) rage.stop();
  const at = { x: old.x, z: old.z };
  dropScripted(old);
  const L = run.lisa = person(run, 'worker', at.x, at.z, Math.atan2(me.x - at.x, me.z - at.z), LISA_LOOK.slice()); L.floorY = y; L.y = y; L.name = 'Lisa';
  L.script.pose = { cower: true };
  me.h = Math.atan2(L.x - me.x, L.z - me.z);
  const P = { px: Math.cos(me.h), pz: -Math.sin(me.h) };
  const ots = (a, b, side = 0.6, back = 0.95, up = 1.68, lk = 1.5) => { let ux = b.x - a.x, uz = b.z - a.z; const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d; return { fov: 34, cam: [a.x - ux * back + P.px * side, y + up, a.z - uz * back + P.pz * side], look: [b.x, y + lk, b.z] }; };
  const door = G.world(G.DOOR.x, G.DOOR.z);
  const walkOut = (k, dt) => { const d = Math.hypot(door.x - me.x, door.z - me.z); if (d > 0.3) { const h = Math.atan2(door.x - me.x, door.z - me.z); me.x += Math.sin(h) * Math.min(d, 1.5 * dt); me.z += Math.cos(h) * Math.min(d, 1.5 * dt); me.h = h; me.moveSpeed = 1.5; } else me.moveSpeed = 0; };
  setTimeout(() => {
    if (run.done) return;
    run.cut([
      () => ({ dur: 3.2, ...ots(me, L, 1.5, 1.3, 1.5, 0.6), fov: 40, raw: true, line: ['Lisa', 'OKAY! Okay! Get OFF me!'] }), // (wide of his shoulder: his back filled the frame)
      () => { L.script.pose = 'stand'; return { dur: 3.8, ...ots(me, L, 0.55, 0.9), raw: true, line: ['Lisa', "You're BANNED. From GBC. For LIFE. Your picture's going on the wall."] }; },
      () => ({ dur: 3.2, ...ots(L, me, 0.55, 0.9), raw: true, line: ['Flynn', "I don't even work here anymore, Lisa."] }),
      () => ({ dur: 2.4, ...ots(L, me, 0.5, 1.1), raw: true, line: ['Flynn', 'Keep the possum.'], at: () => { me.h = Math.atan2(door.x - me.x, door.z - me.z); } }),
      // he walks out past the tanks and the string lights; she's left in the middle of the floor
      () => ({ dur: 4.4, fov: 38, cam: (() => { const p = G.world(4.6, 3.6); return [p.x, y + 2.3, p.z]; })(), look: [door.x, y + 1.2, door.z], raw: true, each: walkOut, fade: 'out' }),
    ], () => outro(run));
  }, 900);
}
async function outro(run) {
  const { ctx } = run;
  ctx.fade(true);
  footage(false);
  if (run.lisa) { dropScripted(run.lisa); run.lisa = null; }
  G.leave();
  const out = { x: START.x - 1.5, z: START.z };
  ctx.place(out.x, W.groundHeight(out.x, out.z), out.z, Math.PI); // (off up the sidewalk, north along State St)
  ctx.setHour?.(16.9); // (late afternoon for the last shot)
  await wait(700); if (run.done) return;
  ctx.fade(false);
  const me = ctx.me(), g = W.groundHeight(me.x, me.z), [fx, fz] = fwd(me.h, 1);
  run.cut([
    // out onto State St; the camera stays as he walks off and then lifts away over Geneseo
    // a dolly in front of him as he walks up the sidewalk (the camera backs off at his pace)
    { dur: 4.2, fov: 36, cam: [me.x + fx * 3.4 + fz * 1.2, g + 1.6, me.z + fz * 3.4 - fx * 1.2], look: [me.x, g + 1.45, me.z], raw: true, line: ['Flynn', '(Fired. Banned. Wanted. Good week.)'],
      each: function (k, dt) { me.x += Math.sin(me.h) * 1.3 * dt; me.z += Math.cos(me.h) * 1.3 * dt; me.moveSpeed = 1.3; const gg = W.groundHeight(me.x, me.z), d = 3.4 - k * 0.8; this.cam = [me.x + fx * d + fz * 1.2, gg + 1.6, me.z + fz * d - fx * 1.2]; this.look = [me.x, gg + 1.45, me.z]; } },
    { dur: 7.5, fov: 44, cam: [me.x + 8, g + 6, me.z + 10], look: [me.x, g + 1.5, me.z], to: { cam: [me.x + 60, g + 90, me.z + 120], look: [me.x - 40, g, me.z - 80] }, slow: true, raw: true,
      each: (k, dt) => { if (k < 0.5) { me.x += Math.sin(me.h) * 1.3 * dt; me.z += Math.cos(me.h) * 1.3 * dt; me.moveSpeed = 1.3; } else me.moveSpeed = 0; },
      at: () => setTimeout(() => chapterCard(), 2600) },
    { dur: 3.0, fov: 44, cam: [me.x + 60, g + 90, me.z + 120], look: [me.x - 40, g, me.z - 80], raw: true, fade: 'out' },
  ], async () => {
    ctx.camBehind(me.h);
    await wait(1800);
    ctx.fade(false);
    run.pass('Last Call');
  });
}
// END OF CHAPTER 1 (the big title over the closing shot)
function chapterCard() {
  if (document.getElementById('chapterEnd')) return;
  const el = document.createElement('div'); el.id = 'chapterEnd';
  el.innerHTML = keep('<div class="ce1">END OF</div><div class="ce2">CHAPTER 1</div><div class="ce3">TIM ARNETT TOWN V</div>');
  document.body.append(el);
  requestAnimationFrame(() => el.classList.add('on'));
  setTimeout(() => el.classList.remove('on'), 6200);
  setTimeout(() => el.remove(), 7600);
}
