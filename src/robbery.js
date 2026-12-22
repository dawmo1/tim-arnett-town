// Store hold-ups, online (Phase 10, ROB-01, ROB-02, ROB-04). Story mode keeps the old hold-up in main.js.
// main.js updateRobbery hands every frame to update(dt, room); use() takes E inside a room, shot() / melee() / blast()
// come from the gun, the fist and every explosion, onEvent() the two co-op events (robLook, robSplit: evto, to one player).
//
// The hold-up: point a gun at the clerk (right mouse, or E at the counter with a gun out) and they react their own way:
//   comply   hands up and fill the bag
//   stall    fumble and plead: the bar crawls unless you shout (E) at them
//   alarm    hit the silent alarm straight away
//   shotgun  duck under the counter and come up with a shotgun (rare; more at night and in gang turf). A shout while
//            they're down sometimes makes them think better of it; shooting them works too.
// Aiming (right mouse) and shouting hurry everyone. The register bar fills while you keep the gun on them. The take goes by
// the store (corner store, gas station, liquor store, bar, pawn shop, jewellery store) and the hour (evening tills are
// fullest, late at night most of it's been dropped in the safe), and drops the more stores you hit in a short time.
// A dead clerk leaves the till for you to empty yourself (E at the counter, slower, less).
// Every store has two CCTV cameras: while one works the police get a description at the alarm (unmasked: they follow you
// for a while; masked: only a moment), shot out they get nothing and the search starts partway run (wanted.js describe /
// headStart). Gas stations and pawn shops have a back-office safe: crack it (hold E to turn the dial, let go on the green;
// three misses jam it and its time lock opens it 40 s later) or blow it with a sticky or a grenade. Customers at a gas
// station's pumps run off or phone it in (and describe you if you're not masked).
// Rob with a friend: another player standing in the store while you hold it up is your lookout. With them by the door the
// bar fills faster and the take is a quarter bigger, split down the middle (the holder's game pays the lookout's half with
// a robSplit event, which the lookout's game only takes after the robLook that started it, from a player close by).
// Every place cools down after a hit, for everyone online (net.js robcd) and in this browser (localStorage `tat-robcd`).
import * as THREE from 'three';
import * as W from './world.js';
import * as fx from './fx.js';
import { wanted, describe, headStart, callCops } from './wanted.js';
import { sky } from './daynight.js';
import { turfAt } from './gangs.js';
import { addScripted, dropScripted, freeScripted, say, walkers } from './npc.js';
import { addBoxes, removeBoxes, makeBox } from './city/collide.js';
import { stores } from './economy.js';
import { addLoot, gained } from './robloot.js';
import { angDiff } from './util.js';

let ctx = null;
export function initRobbery(c) { ctx = c; }
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

// ---------- cool-downs (per place, per player, kept over a reload) ----------
const CDK = 'tat-robcd';
let mem = null; // (read once, then kept: a private window still has it for the session)
function cdMap() { if (!mem) { try { mem = JSON.parse(localStorage.getItem(CDK) || '{}') || {}; } catch { mem = {}; } } return mem; }
export const placeKey = (x, z, k = '') => `${k}${Math.round(x)},${Math.round(z)}`;
// a store's key goes by the real place it's for (rk, economy.js), not where its front ended up: a store slides along the
// street past the ones placed before it, so the same store can stand a few metres off in two players' games
const storeKey = (st, k = '') => placeKey(st.rk ? st.rk[0] : st.x, st.rk ? st.rk[1] : st.z, k);
// Shared with everyone online (net.js robcd: a store one player hit is shut for the others too), except the lookout's
// own split guard ('l...'), which is about that one player. srvCd holds the shared ends in server ms.
let srvCd = {}, srvBy = {};
export function setSharedCd(all) { srvCd = {}; srvBy = {}; for (const k in all || {}) if (Number.isFinite(all[k]?.e)) { srvCd[k] = all[k].e; srvBy[k] = all[k].u; } }
const byOther = (key) => sharedLeft(key) > 0 && !!srvBy[key] && srvBy[key] !== ctx.uid();
const sharedLeft = (key) => (srvCd[key] && ctx?.srvNow ? Math.max(0, (srvCd[key] - ctx.srvNow()) / 1000) : 0);
export function cdLeft(key) { return Math.max(0, ((cdMap()[key] || 0) - Date.now()) / 1000, sharedLeft(key)); }
export function setCd(key, secs) {
  if (key[0] !== 'l' && !(sharedLeft(key) > 0)) { ctx?.shareCd?.(key, secs); if (ctx?.srvNow) { srvCd[key] = ctx.srvNow() + secs * 1000; srvBy[key] = ctx.uid(); } }
  const m = cdMap(), now = Date.now();
  for (const k in m) if (!(m[k] > now)) delete m[k];
  m[key] = now + secs * 1000;
  try { localStorage.setItem(CDK, JSON.stringify(m)); } catch { /* private window: this session only (st.cooldown) */ }
}
// hold-ups in the last 20 minutes: each one takes 12% off the next till (40% at the least): driving store to store doesn't pay
const RK = 'tat-robrecent';
function recent() { try { const a = JSON.parse(localStorage.getItem(RK) || '[]'); return Array.isArray(a) ? a.filter((t) => t > Date.now() - 1200000) : []; } catch { return []; } }
function noteRecent() { const a = recent(); a.push(Date.now()); try { localStorage.setItem(RK, JSON.stringify(a.slice(-12))); } catch { /* private window */ } }
export const heatMul = () => Math.max(0.4, 1 - 0.12 * recent().length);

// ---------- the stores ----------
const SUB = { // till ($ range), cool-down (s), loot the clerk throws in, chance of a shotgun under the counter
  corner: { till: [180, 420], cd: 300, cigs: 0.55, lotto: 0.5, gun: 0.05, word: 'store' },
  fuel: { till: [220, 480], cd: 360, cigs: 0.6, lotto: 0.6, gun: 0.05, word: 'gas station', safe: [600, 1300] },
  liquor: { till: [260, 560], cd: 360, gun: 0.09, word: 'liquor store' },
  bar: { till: [160, 380], cd: 300, gun: 0.07, word: 'bar' },
  pawn: { till: [500, 1100], cd: 900, jewels: 0.8, gun: 0.12, word: 'pawn shop', safe: [900, 2000] },
  jewel: { till: [300, 650], cd: 1800, gun: 0.08, word: 'jewellery store' },
};
const subOf = (R) => (R.kind === 'bar' ? 'bar' : SUB[R.store?.sub] ? R.store.sub : 'corner');
const robbable = (R) => !!R && !!R.clerk && !R.own && !R.store?.noRob && !R.store?.story && R.kind !== 'casino' && (R.kind === 'rob' || R.kind === 'bar' || !!R.store?.robbable);
const hourMul = () => { const h = sky.hour ?? 12; return h >= 17 && h < 23 ? 1.25 : h >= 23 || h < 6 ? 0.65 : h < 11 ? 0.8 : 1; };
const late = () => { const h = sky.hour ?? 12; return h >= 22 || h < 5; };

const ROB_SHOUTS = ['Fill the bag!', 'Empty the register!', 'Hands up! The cash, now!', "Don't try anything!", 'Move it, move it!'];
const HURRY = ['FASTER!', 'Hurry up!', "I'm not asking twice!", 'Move it!', 'Quit stalling!', 'All of it, NOW!'];
const PLEAS = ['Okay, okay!', "Don't shoot!", 'Take it, take it!', 'Please!'];
const STALL = ["I-I can't get it open!", "It's stuck, I swear!", 'My hands are shaking!', "I don't know the code!", 'Give me a second!'];
const DUCK = ['Alright, alright...', 'Just let me get it from under here...', 'Hold on...'];
const BOOM = ['Get out of my store!', 'Not today!', 'Eat this!', 'I warned you people!'];
const GIVEUP = ['Okay! Okay! I give up!', "Don't shoot! Take it!", 'Forget it, take the money!'];

// ---------- room fit-out: cameras, the safe, jewellery cases ----------
const M = {};
function mats() {
  if (M.cam) return M;
  M.cam = new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: 0.5, metalness: 0.3 });
  M.lens = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.2, metalness: 0.6 });
  M.led = new THREE.MeshBasicMaterial({ color: 0xff2020 }); M.off = new THREE.MeshBasicMaterial({ color: 0x220808 });
  M.safe = new THREE.MeshStandardMaterial({ color: 0x3f4448, roughness: 0.45, metalness: 0.7 });
  M.dial = new THREE.MeshStandardMaterial({ color: 0xc9c9c9, roughness: 0.3, metalness: 0.9 });
  M.wood = new THREE.MeshStandardMaterial({ color: 0x2c1d14, roughness: 0.6 });
  M.glass = new THREE.MeshStandardMaterial({ color: 0xbfe3f0, transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.5, depthWrite: false });
  M.velvet = new THREE.MeshStandardMaterial({ color: 0x1b1f4a, roughness: 0.9 });
  M.gold = new THREE.MeshStandardMaterial({ color: 0xe8c45a, roughness: 0.25, metalness: 0.9, emissive: 0x3a2a00 });
  M.gem = new THREE.MeshStandardMaterial({ color: 0xbfefff, roughness: 0.05, metalness: 0.2, emissive: 0x2a5a6a });
  M.sign = new THREE.MeshBasicMaterial({ color: 0x8b1a1a });
  M.guitar = new THREE.MeshStandardMaterial({ color: 0xa0522d, roughness: 0.5 });
  return M;
}
const geo = {};
const G = (k, f) => geo[k] || (geo[k] = f(), geo[k].userData.keep = true, geo[k]); // (shared: interiors.js drop() leaves keep geometry alone)
function bx(g, m, sx, sy, sz, x, y, z, k) { const o = new THREE.Mesh(G(k || `${sx}|${sy}|${sz}`, () => new THREE.BoxGeometry(sx, sy, sz)), m); o.position.set(x, y, z); g.add(o); o.userData.robGeo = true; return o; }
// a point in the room's frame (x across, z from the door (-) to the back (+)) to the world
const wpos = (R, lx, lz) => ({ x: R.x + lx * R.cs + lz * R.sn, z: R.z - lx * R.sn + lz * R.cs });
const lpos = (R, x, z) => { const dx = x - R.x, dz = z - R.z; return { lx: dx * R.cs - dz * R.sn, lz: dx * R.sn + dz * R.cs }; };

function dress(R) {
  R.dressed = true;
  if (!R.group || R.hall || !robbable(R)) return; // (a walk-in shop inside a region model: the hold-up works, no extras)
  const m = mats(), g = R.group, w = R.w, d = R.d, ch = R.store.inside ? 3.9 : 4.2, sub = subOf(R), boxes = [], owner = `rob_${Math.round(R.x)}_${Math.round(R.z)}`;
  const cb = (lx, lz, hx, hz, h) => { const p = wpos(R, lx, lz); boxes.push(makeBox(p.x, p.z, R.sn, R.cs, hx, hz, R.y - 0.5, h + 0.5)); };
  // two ceiling cameras: one in a back corner over the counter looking at the door, one by the door looking at the counter
  R.cams = [];
  for (const [lx, lz, yaw] of [[-w / 2 + 0.5, d / 2 - 0.5, Math.PI + 0.6], [w / 2 - 0.5, -d / 2 + 0.6, -0.5]]) {
    const c = new THREE.Group(); c.position.set(lx, ch - 0.25, lz); c.rotation.y = yaw; g.add(c);
    bx(c, m.cam, 0.08, 0.25, 0.08, 0, 0.1, 0, 'cmount'); const body = bx(c, m.cam, 0.18, 0.16, 0.36, 0, -0.06, 0.12, 'cbody'); body.rotation.x = 0.35;
    bx(c, m.lens, 0.12, 0.1, 0.03, 0, -0.13, 0.31, 'clens'); const led = bx(c, m.led, 0.03, 0.03, 0.03, 0.06, -0.01, 0.3, 'cled');
    const p = wpos(R, lx, lz);
    R.cams.push({ g: c, body, led, x: p.x, y: R.y + ch - 0.32, z: p.z, dead: false });
  }
  // the back-office safe (gas stations, pawn shops): in the back corner behind a STAFF ONLY partition
  if (SUB[sub].safe) {
    const lx = -w / 2 + 0.75, lz = d / 2 - 0.8;
    bx(g, m.safe, 0.9, 1.1, 0.8, lx, 0.55, lz, 'safe'); const dial = bx(g, m.dial, 0.16, 0.16, 0.05, lx + 0.12, 0.7, lz - 0.42, 'sdial');
    const door = bx(g, m.safe, 0.06, 0.95, 0.66, lx + 0.47, 0.55, lz, 'sdoor');
    bx(g, m.wood, 0.12, 2.4, 1.6, -w / 2 + 1.9, 1.2, d / 2 - 0.8, 'part'); bx(g, m.sign, 0.02, 0.22, 0.7, -w / 2 + 1.97, 1.9, d / 2 - 0.8, 'psign');
    cb(lx, lz, 0.45, 0.4, 1.1); cb(-w / 2 + 1.9, d / 2 - 0.8, 0.06, 0.8, 2.4);
    const p = wpos(R, lx + 0.9, lz); // (where you kneel at it: in front of the door side)
    R.safe = { x: p.x, z: p.z, dial, door, key: storeKey(R.store, 's'), open: cdLeft(storeKey(R.store, 's')) > 0 };
    if (R.safe.open) door.rotation.y = -1.4;
  }
  // jewellery cases (the jewellery store: two rows of four either side of the aisle; the pawn shop: three by the left wall)
  if (sub === 'jewel' || sub === 'pawn') {
    R.cases = [];
    const spots = sub === 'jewel' ? [[-5.8, -2.6], [-3.3, -2.6], [3.0, -2.6], [5.5, -2.6], [-5.8, 0.4], [-3.3, 0.4], [3.0, 0.4], [5.5, 0.4]] : [[-w / 2 + 1.0, -3.2], [-w / 2 + 1.0, -1.2], [-w / 2 + 1.0, 0.8]];
    const key = storeKey(R.store, 'c'), done = cdLeft(key) > 0;
    for (const [lx, lz] of spots) {
      const rot = sub === 'pawn' ? Math.PI / 2 : 0, sx = 1.7, sz = 0.75;
      const cg = new THREE.Group(); cg.position.set(lx, 0, lz); cg.rotation.y = rot; g.add(cg);
      bx(cg, m.wood, sx, 0.9, sz, 0, 0.45, 0, 'cbase'); bx(cg, m.velvet, sx - 0.1, 0.03, sz - 0.1, 0, 0.92, 0, 'cvel');
      const items = new THREE.Group(); cg.add(items);
      for (let i = 0; i < 5; i++) { bx(items, i % 2 ? m.gem : m.gold, 0.1, 0.06, 0.1, -0.6 + i * 0.3, 0.97, (i % 2 ? 0.12 : -0.1), 'gem'); }
      const glass = bx(cg, m.glass, sx, 0.38, sz, 0, 1.13, 0, 'cglass');
      cb(lx, lz, rot ? sz / 2 : sx / 2, rot ? sx / 2 : sz / 2, 1.3);
      const p = wpos(R, lx, lz);
      R.cases.push({ x: p.x, z: p.z, y: R.y + 1.1, lx, lz, rot, glass, items, broken: done, taken: done });
      if (done) { glass.visible = false; items.visible = false; }
    }
    if (sub === 'pawn') for (let i = 0; i < 4; i++) { const gt = bx(g, m.guitar, 0.4, 1.0, 0.08, -2 + i * 1.3, 2.2, d / 2 - 0.25, 'guitar'); gt.rotation.z = 0.1 * (i - 1.5); }
  }
  if (boxes.length) { addBoxes(owner, boxes); R.robOwner = owner; const prev = R.onLeave; R.onLeave = () => { removeBoxes(owner); prev?.(); }; R.robBoxes = owner; }
}

// ---------- state ----------
let lastR = null, dial = null, lookFor = null;
const out = { prompt: '', bar: null, aim: false, face: null };
const H0 = () => ({ phase: 0, t: 0, bar: 0, take: 0, persona: 'comply', alarm: false, shoutT: 0, lastShout: -9, look: null, lookName: '', id: '', gunT: 0, fireT: 0, act: '', tillT: 0, lookT: 0 });
const hu = (R) => R.hu || (R.hu = H0());
const onCd = (R) => R.store.cooldown > 0;

function leftRoom(R) {
  if (dial?.R === R) closeDial();
  const H = R.hu;
  if (H && H.phase === 1) { if (!H.alarm && H.bar > 0.08) alarm(R, true); R.hu = null; }
  else if (H && H.phase === 2 && !H.alarm) { alarm(R, true); }
  R.clerkPose = null;
  if (R.robBoxes && !R.under) { removeBoxes(R.robBoxes); R.robBoxes = null; R.dressed = false; for (const o of [...(R.group?.children || [])]) if (o.userData.robGeo || o.children?.some((c) => c.userData.robGeo)) R.group.remove(o); R.cams = null; R.safe = null; R.cases = null; } // (a storefront you walk out of keeps standing: its extras come back when you're in it again)
}
function enteredRoom(R) {
  const st = R.store;
  if (st && robbable(R)) st.cooldown = cdLeft(storeKey(st));
  if (!R.dressed) dress(R);
}
// another player cleaned it out while we're standing in here: the till, the safe and the cases go for us as well
let syncT = 0;
// every other till, once a second: a store somebody else hit shows as emptied from the street too (the dimmed sign)
let allT = 0;
function storesSync(dt, R) {
  if ((allT -= dt) > 0) return;
  allT = 1;
  for (const s of stores) if (s !== R?.store && (s.kind === 'rob' || s.kind === 'bar' || s.robbable) && !s.noRob && !s.story) s.cooldown = cdLeft(storeKey(s));
}
function roomSync(R, dt) {
  if ((syncT -= dt) > 0) return;
  syncT = 0.5;
  const st = R.store, H = hu(R), till = storeKey(st);
  st.cooldown = cdLeft(till); // (the clock, not the frame count: it opens at the same moment for everyone)
  if (byOther(till)) {
    if (H.phase === 1 || H.act === 'till') { H.phase = 2; H.act = ''; H.tillT = 0; R.held = false; R.eRob = false; R.clerkPose = null; st.progress = 0; ctx.help('Somebody else just emptied the till', 3); }
  }
  if (R.safe && !R.safe.open && byOther(R.safe.key)) { R.safe.open = true; R.safe.lock = 0; R.safe.door.rotation.y = -1.4; if (dial?.R === R) { closeDial(); ctx.help('Somebody else got the safe open first', 3); } }
  if (R.cases && byOther(storeKey(st, 'c'))) for (const k of R.cases) if (!k.taken) { k.broken = k.taken = true; k.glass.visible = false; k.items.visible = false; }
}

// the silent alarm (quiet: you walked out and the clerk dialled): stars through wanted.js, then what the police know
function alarm(R, quiet = false) {
  const H = hu(R), st = R.store;
  if (H.alarm) return;
  H.alarm = true; st.alarm = st.alarmed = true;
  const y = R.y || 0, sub = subOf(R);
  ctx.crime(sub === 'jewel' ? 'jewels' : 'robbery', st.x, y, st.z);
  const cams = (R.cams || []).some((c) => !c.dead), masked = ctx.masked();
  if (cams) describe(masked ? 6 : 25); else headStart(0.4);
  if (!quiet) ctx.help(`The ${R.kind === 'bar' ? 'bartender' : 'clerk'} hit the silent alarm. ${!R.cams ? 'Police are on the way.' : !cams ? 'With the cameras out, the police have nothing to go on.' : masked ? 'The cameras only caught a mask.' : 'The cameras got a good look at you.'}`, 4.5);
}

function personaFor(R) {
  const sub = subOf(R), st = R.store;
  const gun = Math.min(0.25, SUB[sub].gun + (late() ? 0.06 : 0) + (turfAt(st.x, st.z) ? 0.07 : 0));
  const r = Math.random();
  return r < gun ? 'shotgun' : r < gun + 0.22 ? 'alarm' : r < gun + 0.47 ? 'stall' : 'comply';
}
function begin(R) {
  const H = hu(R), sub = subOf(R), st = R.store, c = R.clerk, me = ctx.me();
  Object.assign(H, H0(), { phase: 1, persona: personaFor(R), id: Math.random().toString(36).slice(2, 9) });
  const [a, b] = SUB[sub].till;
  H.take = Math.round((rnd(a, b) * hourMul() * heatMul()) / 5) * 5;
  noteRecent();
  say(me, pick(ROB_SHOUTS));
  say(c, H.persona === 'stall' ? pick(STALL) : H.persona === 'shotgun' ? pick(DUCK) : pick(PLEAS));
  H.gunT = rnd(1.1, 1.9);
  customersReact(st);
}

// the bag's done: pay out (half to a lookout), loot, the cool-down
function payout(R) {
  const H = hu(R), st = R.store, sub = subOf(R), S = SUB[sub];
  const lookOk = H.look && ctx.others().some((o) => o.uid === H.look && !o.dead && Math.hypot(o.x - st.x, o.z - st.z) < 40);
  const total = Math.round(H.take * (lookOk ? 1.25 : 1)), mine = lookOk ? Math.round(total / 2) : total;
  ctx.addCash(mine, `robbed ${st.name}`);
  if (lookOk) ctx.send('robSplit', { to: H.look, a: total - mine, n: st.name.slice(0, 40), id: H.id, x: Math.round(st.x), z: Math.round(st.z) });
  const bits = [];
  const give = (k, p, lo, hi) => { if (S[k] && Math.random() < S[k]) { const n = lo + Math.floor(Math.random() * (hi - lo + 1)), got = addLoot(k, n); bits.push(gained(k, n, got)); } };
  give('cigs', 0, 1, 3); give('lotto', 0, 2, 6); give('jewels', 0, 1, 3);
  st.cooldown = S.cd; setCd(storeKey(st), S.cd);
  H.phase = 2; R.held = false; R.eRob = false; st.progress = 0;
  R.clerkAct = { at: performance.now(), seq: [['give', 0.7]] }; R.clerkPose = null;
  ctx.playAnim('take', 0.6, { lock: false, prop: 'moneybag' });
  ctx.counted();
  ctx.announce(R.kind === 'bar' ? 'BAR ROBBED' : 'STORE ROBBED', `${st.name} · +${money(mine)}${lookOk ? ` · split with ${H.lookName}` : ''}`, '#8fe38a');
  if (bits.length) ctx.feed(bits.join(' · '));
  fx.soundCash();
}

// ---------- per frame, inside ----------
export function update(dt, R) {
  out.prompt = ''; out.bar = null; out.aim = false; out.face = null;
  if (R !== lastR) { if (lastR) leftRoom(lastR); if (R) enteredRoom(R); lastR = R; }
  tickLookout(); storesSync(dt, R);
  if (!robbable(R)) return lookPrompt();
  const st = R.store, c = R.clerk, me = ctx.me(), H = hu(R), sub = subOf(R);
  roomSync(R, dt);
  if (dial && dial.R === R) { tickDial(dt); if (dial) return out; }
  if (R.safe?.lock > 0) { R.safe.lock -= dt; if (R.safe.lock <= 0) openSafe(R, 'lock'); }
  // a dead clerk: the till's yours to empty (E at the counter)
  if (c.dead) {
    if (H.act === 'till') {
      if (!ctx.held('KeyE') || !ctx.nearCounter() || me.dead) { H.act = ''; H.tillT = 0; }
      else { H.tillT += dt / 6; out.prompt = 'Emptying the till'; out.bar = Math.min(1, H.tillT); if (H.tillT >= 1) { H.act = ''; if (H.phase !== 1) H.take = Math.round((rnd(...SUB[sub].till) * hourMul() * heatMul()) / 5) * 5; H.take = Math.round(H.take * 0.6); if (!H.alarm) alarm(R); payout(R); } }
    }
    return lookPrompt();
  }
  const gun = ctx.gunOut(), cam = ctx.camYaw(), dC = Math.hypot(c.x - me.x, c.z - me.z), toC = Math.atan2(c.x - me.x, c.z - me.z);
  const facing = Math.abs(angDiff(cam, toC)) < 0.6 && dC < 16;
  const eRob = !!R.eRob && gun && dC < 9;
  if (!eRob) R.eRob = false;
  const started = H.phase === 1, aimed = facing && ctx.aiming();
  const pointing = gun && !onCd(R) && (aimed || eRob);
  out.aim = pointing;
  if (eRob && !ctx.aiming()) out.face = toC;
  R.held = pointing || started;
  st.progress = started ? Math.max(0.001, H.bar) : 0;
  if (!R.held && (ctx.nearExit() || ctx.canBuy())) return lookPrompt();
  if (onCd(R)) { const s = Math.ceil(st.cooldown); out.prompt = `The till is empty. Come back in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; return out; }
  if (!R.held) return lookPrompt();
  if (lookFor && lookFor.until > performance.now() && Math.hypot(lookFor.x - st.x, lookFor.z - st.z) < 25 && !started) { out.prompt = `${lookFor.name} is at the counter: you're watching the door`; R.held = false; R.eRob = false; out.aim = false; return out; }
  if (!started) begin(R);
  H.t += dt; H.shoutT -= dt;
  // a shot landing near the clerk or the till hurries them along
  if (R.robShot !== me.shotSeq) {
    if (R.robShot !== undefined && me.shot && Math.hypot(me.shot[0] - c.x, me.shot[2] - c.z) < 4) { H.bar += 0.06; say(c, pick(PLEAS)); if (H.persona === 'stall') H.shoutT = 1.5; }
    R.robShot = me.shotSeq;
  }
  // the lookout: another player in the store, best of all by the door
  if ((H.lookT -= dt) <= 0) {
    H.lookT = 0.5;
    const near = ctx.others().filter((o) => !o.dead && inRoom(R, o));
    if (!H.look && near.length) { const o = near[0]; H.look = o.uid; H.lookName = o.name; ctx.send('robLook', { to: o.uid, n: st.name.slice(0, 40), id: H.id, x: Math.round(st.x), z: Math.round(st.z) }); ctx.feed(`${o.name} is your lookout: the take's split`); }
    const lo = H.look && near.find((o) => o.uid === H.look);
    const door = wpos(R, 0, -R.d / 2 + 1);
    H.atDoor = !!lo && Math.hypot(lo.x - door.x, lo.z - door.z) < 4.5;
  }
  // the shotgun under the counter
  if (H.persona === 'shotgun') {
    if (c.hp !== undefined && c.hp < 55) { H.persona = 'comply'; R.clerkPose = null; say(c, pick(GIVEUP), 2.4); }
    else if (H.t > H.gunT && H.t < H.gunT + 0.9) { R.clerkPose = { crouch: true, scared: true }; if (!H.ducked) { H.ducked = true; if (!H.alarm) alarm(R); } }
    else if (H.t >= H.gunT + 0.9) {
      if (!H.up) { H.up = true; say(c, pick(BOOM), 2); H.fireT = 0.55; }
      R.clerkPose = { aim: true, weapon: 'gun', wmodel: ctx.weaponModel('Shotgun'), rifle: true, pitch: 0, face: Math.atan2(me.x - c.x, me.z - c.z) };
      if ((H.fireT -= dt) <= 0 && !me.dead) {
        H.fireT = 1.25;
        const d = Math.hypot(me.x - c.x, me.z - c.z), from = { x: c.x, y: (R.y || 0) + 1.35, z: c.z };
        fx.soundShot('shotgun', 0, c.x, c.z); fx.muzzleFlash(from, null, 1.4);
        if (d < 16 && Math.random() < 0.78) ctx.hurt(Math.max(10, 42 * (1 - d / 18)), c.x, c.z);
      }
      out.prompt = `The ${R.kind === 'bar' ? 'bartender' : 'clerk'} has a shotgun!`; out.bar = null;
      return out;
    }
  }
  // the bar fills: aiming and shouting hurry them, a stalling clerk crawls unless shouted at, a lookout on the door helps
  let rate = pointing ? (aimed ? 1.3 : 1) : gun ? 0.35 : 0;
  if (H.persona === 'stall') rate *= H.shoutT > 0 ? 1.3 : 0.38;
  else if (H.shoutT > 0) rate *= 1.5;
  if (H.atDoor) rate *= 1.25;
  if (!(H.persona === 'shotgun' && H.t > H.gunT)) H.bar += (rate * dt) / 8;
  if (H.persona === 'stall' && Math.random() < dt * 0.25) say(c, pick(STALL), 1.8);
  if (!H.alarm && (H.persona === 'alarm' ? H.t > 1.0 : H.bar > (H.persona === 'stall' ? 0.45 : 0.7))) alarm(R);
  st.progress = Math.max(0.001, Math.min(1, H.bar));
  out.prompt = `${H.bar < 0.5 ? `The ${R.kind === 'bar' ? 'bartender' : 'clerk'} is ${H.persona === 'stall' && H.shoutT <= 0 ? 'stalling' : 'emptying the till'}` : 'Your bag is filling up'}${pointing ? '' : ', keep your gun on them'}${H.look ? ` · ${H.lookName} ${H.atDoor ? 'on the door' : 'is with you'}` : ''}`;
  out.bar = Math.min(1, H.bar);
  if (H.bar >= 1) payout(R);
  return out;
}
const inRoom = (R, o) => { const p = lpos(R, o.x, o.z); return Math.abs(p.lx) < R.w / 2 && Math.abs(p.lz) < R.d / 2 && Math.abs((o.y || 0) - (R.y || 0)) < 3; };

// ---------- E inside a store ----------
// E: shout at the clerk during a hold-up, turn the safe's dial, take from a smashed case, empty a dead clerk's till.
// Returns true when it used the key (main.js then does nothing else with it).
export function use() {
  const R = ctx.room(), me = ctx.me();
  if (!R || me.dead || !R.dressed) return false;
  const H = R.hu;
  if (R.safe && !R.safe.open && Math.hypot(R.safe.x - me.x, R.safe.z - me.z) < 1.6) {
    if (R.safe.lock > 0) { ctx.help(`The time lock opens in ${Math.ceil(R.safe.lock)} s`); return true; }
    openDial(R); return true;
  }
  for (const k of R.cases || []) if (k.broken && !k.taken && Math.hypot(k.x - me.x, k.z - me.z) < 1.7) { takeCase(R, k); return true; }
  if (R.clerk?.dead && robbable(R) && ctx.nearCounter() && !onCd(R)) { const h = hu(R); h.act = 'till'; h.tillT = 0; return true; }
  if (H && H.phase === 1 && R.clerk && !R.clerk.dead) {
    if (performance.now() / 1000 - H.lastShout < 1.8) return true;
    H.lastShout = performance.now() / 1000; H.shoutT = 2.6;
    say(me, pick(HURRY), 1.6);
    if (H.persona === 'shotgun' && H.t > H.gunT && H.t < H.gunT + 0.9 && Math.random() < 0.5) { H.persona = 'comply'; R.clerkPose = null; say(R.clerk, pick(GIVEUP), 2.2); }
    else say(R.clerk, pick(PLEAS), 1.4);
    return true;
  }
  return false;
}
// E at the counter with a gun out (no right mouse on a trackpad): the hold-up starts without aiming
export function startHoldUp() {
  const R = ctx.room(), me = ctx.me();
  if (me.veh || !robbable(R) || R.clerk.dead || !ctx.gunOut()) return false;
  const c = R.clerk;
  if (!ctx.nearCounter() && Math.hypot(c.x - me.x, c.z - me.z) > 4.5) return false;
  if (onCd(R)) return false;
  if (!R.eRob) { R.eRob = true; R.robShot = undefined; ctx.turnTo(Math.atan2(c.x - me.x, c.z - me.z)); }
  return true;
}
export function hint() {
  const R = ctx.room(), me = ctx.me();
  if (!R?.dressed || me.dead) return '';
  if (R.safe && !R.safe.open && !dial && Math.hypot(R.safe.x - me.x, R.safe.z - me.z) < 1.6) return R.safe.lock > 0 ? '' : 'Press <kbd>E</kbd> to crack the safe';
  for (const k of R.cases || []) if (k.broken && !k.taken && Math.hypot(k.x - me.x, k.z - me.z) < 1.7) return 'Press <kbd>E</kbd> to grab the jewellery';
  if (R.clerk?.dead && robbable(R) && ctx.nearCounter() && !onCd(R) && R.hu?.act !== 'till') return 'Press <kbd>E</kbd> to empty the till';
  return '';
}

// ---------- the safe: hold E to turn the dial, let go with the needle on the green ----------
let dialEl = null;
function openDial(R) {
  if (!R.hu?.alarm && R.clerk && !R.clerk.dead) alarm(R); // (the clerk sees you at the safe)
  dial = { R, ang: Math.random() * 6.28, target: Math.random() * 6.28, hits: 0, miss: 0, holding: true, flash: 0 };
  if (!dialEl) { dialEl = document.createElement('canvas'); dialEl.id = 'robDial'; dialEl.width = dialEl.height = 180; document.body.appendChild(dialEl); }
  dialEl.hidden = false;
}
function closeDial() { dial = null; if (dialEl) dialEl.hidden = true; }
const HITS = 3, TRIES = 3, WIN = 0.26;
function tickDial(dt) {
  const me = ctx.me(), R = dial.R;
  if (me.dead || Math.hypot(R.safe.x - me.x, R.safe.z - me.z) > 2.4 || ctx.room() !== R) { closeDial(); return; }
  const held = ctx.held('KeyE');
  dial.flash = Math.max(0, Math.abs(dial.flash) - dt) * Math.sign(dial.flash);
  if (held) dial.ang = (dial.ang + dt * (2.1 + dial.hits * 0.6)) % (Math.PI * 2);
  if (dial.holding && !held) { // let go: on the green?
    if (Math.abs(angDiff(dial.ang, dial.target)) < WIN) { dial.hits++; dial.flash = 0.35; fx.soundLatch?.(); dial.target = (dial.ang + 1.6 + Math.random() * 3) % (Math.PI * 2); }
    else { dial.miss++; dial.flash = -0.35; fx.soundUi('click'); }
    if (dial.hits >= HITS) { const r = R; closeDial(); openSafe(r, 'dial'); return; }
    if (dial.miss >= TRIES) { R.safe.lock = 40; closeDial(); ctx.help('The dial jammed. The time lock will open it in 40 seconds.', 3.5); return; }
  }
  dial.holding = held;
  out.prompt = `SAFE ${dial.hits} / ${HITS} · ${TRIES - dial.miss} ${TRIES - dial.miss === 1 ? 'try' : 'tries'} left`; out.bar = dial.hits / HITS;
  drawDial();
}
function drawDial() {
  const g = dialEl.getContext('2d'), c = 90;
  g.clearRect(0, 0, 180, 180);
  g.fillStyle = 'rgba(12,14,16,.85)'; g.beginPath(); g.arc(c, c, 84, 0, 7); g.fill();
  g.strokeStyle = dial.flash > 0 ? '#69f0ae' : dial.flash < 0 ? '#ff5252' : '#8a9096'; g.lineWidth = 4; g.beginPath(); g.arc(c, c, 80, 0, 7); g.stroke();
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, r0 = i % 5 ? 66 : 60; g.strokeStyle = '#6d747a'; g.lineWidth = i % 5 ? 1 : 2; g.beginPath(); g.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0); g.lineTo(c + Math.sin(a) * 72, c - Math.cos(a) * 72); g.stroke(); }
  g.strokeStyle = 'rgba(46,204,113,.85)'; g.lineWidth = 10; g.beginPath(); g.arc(c, c, 72, dial.target - WIN - Math.PI / 2, dial.target + WIN - Math.PI / 2); g.stroke();
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(dial.ang) * 70, c - Math.cos(dial.ang) * 70); g.stroke();
  g.fillStyle = '#c9c9c9'; g.beginPath(); g.arc(c, c, 14, 0, 7); g.fill();
  g.fillStyle = '#e6e6e6'; g.font = '700 13px sans-serif'; g.textAlign = 'center';
  for (let i = 0; i < HITS; i++) { g.fillStyle = i < dial.hits ? '#69f0ae' : '#555'; g.beginPath(); g.arc(c - 18 + i * 18, c + 38, 5, 0, 7); g.fill(); }
}
function openSafe(R, how) {
  const s = R.safe;
  if (!s || s.open) return;
  s.open = true; s.lock = 0; s.door.rotation.y = -1.4;
  if (how === 'blast') s.dial.visible = false;
  const sub = subOf(R), [a, b] = SUB[sub].safe, cash = Math.round((rnd(a, b) * heatMul()) / 5) * 5;
  setCd(s.key, 1200);
  ctx.addCash(cash, `cracked the safe at ${R.store.name}`);
  const bits = [];
  if (sub === 'pawn') { const n = 2 + Math.floor(Math.random() * 3); bits.push(gained('jewels', n, addLoot('jewels', n))); }
  else { const n = 3 + Math.floor(Math.random() * 6); bits.push(gained('lotto', n, addLoot('lotto', n))); if (Math.random() < 0.6) { const m = 1 + Math.floor(Math.random() * 3); bits.push(gained('cigs', m, addLoot('cigs', m))); } }
  ctx.announce('SAFE OPEN', `${R.store.name} · +${money(cash)}`, '#8fe38a'); ctx.feed(bits.join(' · ')); fx.soundCash();
  if (!hu(R).alarm) alarm(R);
}

// ---------- cases ----------
function smash(R, k) {
  if (k.broken) return;
  k.broken = true; k.glass.visible = false;
  fx.soundGlass(0, 0.9); fx.sparks(k.x, k.y + 0.1, k.z, 6);
  setCd(storeKey(R.store, 'c'), 1800);
  if (!hu(R).alarm) alarm(R);
}
function takeCase(R, k) {
  k.taken = true; k.items.visible = false;
  const n = subOf(R) === 'jewel' ? 2 + Math.floor(Math.random() * 3) : 1 + Math.floor(Math.random() * 2), got = addLoot('jewels', n);
  ctx.playAnim('take', 0.5, { lock: false });
  ctx.feed(gained('jewels', n, got)); fx.soundUi('click');
}
const caseHit = (R, ox, oy, oz, dx, dy, dz, tmax) => { // a ray against the cases' glass tops (in each case's own frame)
  let best = null, bt = tmax;
  for (const k of R.cases || []) {
    if (k.broken) continue;
    const hx = k.rot ? 0.4 : 0.85, hz = k.rot ? 0.85 : 0.4;
    const p = lpos(R, ox, oz), q = lpos(R, ox + dx, oz + dz), ldx = q.lx - p.lx, ldz = q.lz - p.lz;
    let t0 = 0, t1 = bt;
    for (const [o, v, lo, hi] of [[p.lx, ldx, k.lx - hx, k.lx + hx], [oy, dy, (R.y || 0) + 0.9, (R.y || 0) + 1.35], [p.lz, ldz, k.lz - hz, k.lz + hz]]) {
      if (Math.abs(v) < 1e-6) { if (o < lo || o > hi) { t1 = -1; break; } continue; }
      let a = (lo - o) / v, b = (hi - o) / v; if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) break;
    }
    if (t0 <= t1 && t0 < bt) { bt = t0; best = k; }
  }
  return best;
};

// ---------- shots, fists, blasts ----------
// a round from o along d that flies t m: a camera it meets goes dark, a case's glass breaks. Returns true on a hit.
export function shot(o, d, t) {
  const R = ctx.room();
  if (!R?.dressed) return false;
  let hit = false;
  for (const c of R.cams || []) {
    if (c.dead) continue;
    const ex = c.x - o.x, ey = c.y - o.y, ez = c.z - o.z, k = ex * d.x + ey * d.y + ez * d.z;
    if (k < 0 || k > t + 0.3) continue;
    if (Math.hypot(ex - d.x * k, ey - d.y * k, ez - d.z * k) < 0.32) { killCam(R, c); hit = true; }
  }
  const k = caseHit(R, o.x, o.y, o.z, d.x, d.y, d.z, t + 0.2);
  if (k) { smash(R, k); hit = true; }
  return hit;
}
function killCam(R, c) {
  c.dead = true; c.led.material = M.off; c.body.rotation.x = 1.1; c.body.rotation.z = 0.5;
  fx.sparks(c.x, c.y, c.z, 12); fx.soundSpark?.();
  if (R.cams.every((q) => q.dead)) { wanted.descT = 0; ctx.feed('Cameras out'); } // (no description: a live feed, nothing recorded)
}
export function melee(x, z, fx_, fz_, range) {
  const R = ctx.room();
  if (!R?.cases) return false;
  for (const k of R.cases) if (!k.broken && Math.hypot(k.x - (x + fx_ * range * 0.6), k.z - (z + fz_ * range * 0.6)) < 1.25) { smash(R, k); return true; }
  return false;
}
export function blast(x, y, z, rad) {
  const R = ctx.room();
  if (!R?.dressed) return;
  if (R.safe && !R.safe.open && Math.hypot(R.safe.x - x, R.safe.z - z) < 3) openSafe(R, 'blast');
  for (const k of R.cases || []) if (!k.broken && Math.hypot(k.x - x, k.z - z) < Math.min(rad, 4)) smash(R, k);
  for (const c of R.cams || []) if (!c.dead && Math.hypot(c.x - x, c.y - y, c.z - z) < Math.min(rad, 5)) killCam(R, c);
}

// ---------- customers at a gas station's pumps ----------
// While you're near a gas station (and not wanted), one or two people stand by its pumps (the real station's OSM point).
// When it's held up they run, or phone it in: their call is a star, and unless you're masked they describe you.
let custT = 0;
const custList = [];
function customersNear(dt, px, pz) {
  if ((custT -= dt) > 0) return;
  custT = 1;
  for (const st of stores) {
    if (st.sub !== 'fuel' || st.cust || !isFinite(st.px) || st.cooldown > 0 || wanted.stars > 0) continue;
    const d = Math.hypot(st.px - px, st.pz - pz);
    if (d > 110 || d < 25) continue;
    st.cust = [];
    for (let i = 0; i < 1 + (Math.random() < 0.6 ? 1 : 0); i++) {
      const a = Math.random() * 6.28, r = 3 + Math.random() * 5, p = W.pushOutCircle(st.px + Math.cos(a) * r, st.pz + Math.sin(a) * r, 0.5);
      if (!W.isLand(p.x, p.z) || W.noGo?.(p.x, p.z)) continue;
      const w = addScripted(Math.random() < 0.5 ? 'office' : 'worker', p.x, p.z, Math.random() * 6.28, null);
      w.script.pose = Math.random() < 0.5 ? { phone: true } : {}; w.robCust = st;
      st.cust.push(w); custList.push(w);
    }
  }
}
function customersReact(st) {
  if (!st.cust) return;
  for (const w of st.cust) {
    if (!walkers.includes(w) || w.dead || w.mode !== 'script') continue;
    if (Math.random() < 0.5) { say(w, pick(['Oh my god!', 'Robbery!', "I'm out of here!", 'Somebody call 911!']), 2); freeScripted(w, st.x, st.z); }
    else { w.script.pose = { phone: true }; say(w, "911? There's a robbery at the gas station!", 2.6); callCops(w, 1, st.x, st.z); w.robCall = true; }
  }
}
function tickCustomers(px, pz) {
  for (let i = custList.length - 1; i >= 0; i--) {
    const w = custList[i], st = w.robCust, gone = !walkers.includes(w);
    if (w.robCall && !w.call && !w.dead && !gone) { w.robCall = false; if (wanted.stars > 0 && !ctx.masked()) { describe(15); ctx.feed('A customer gave the police your description'); } }
    if (gone || Math.hypot(w.x - px, w.z - pz) > 170) {
      if (!gone && w.mode === 'script') dropScripted(w);
      custList.splice(i, 1);
      if (st.cust) { st.cust = st.cust.filter((q) => q !== w); if (!st.cust.length && Math.hypot(st.px - px, st.pz - pz) > 170) st.cust = null; }
    }
  }
  for (const st of stores) if (st.cust && !st.cust.length && Math.hypot(st.px - px, st.pz - pz) > 170) st.cust = null;
}

// ---------- the lookout's side ----------
function tickLookout() {
  if (lookFor && performance.now() > lookFor.until + 60000) lookFor = null;
}
function lookPrompt() {
  if (lookFor && performance.now() < lookFor.until) out.prompt = out.prompt || `Lookout: watch the door while ${lookFor.name} empties the till`;
  return out;
}
export function onEvent(e) {
  if (!ctx || !e || e.to !== ctx.uid()) return;
  const o = ctx.others().find((q) => q.uid === e.from), me = ctx.me();
  if (!o || Math.hypot(o.x - me.x, o.z - me.z) > 120) return;
  if (e.type === 'robLook') {
    lookFor = { from: e.from, name: o.name, id: String(e.id || ''), x: +e.x || 0, z: +e.z || 0, until: performance.now() + 45000 };
    ctx.help(`You're ${o.name}'s lookout. Watch the door; the take's split.`, 3.5);
  } else if (e.type === 'robSplit') {
    const a = Math.round(+e.a || 0), key = placeKey(+e.x || 0, +e.z || 0, 'l');
    if (!lookFor || lookFor.from !== e.from || lookFor.id !== String(e.id || '') || !(a > 0) || a > 3000 || cdLeft(key) > 0) return;
    lookFor = null; setCd(key, 300);
    ctx.addCash(a, `robbery split: ${String(e.n || 'a store').slice(0, 30)}`);
    ctx.announce('SPLIT', `${o.name} · +${money(a)}`, '#8fe38a'); fx.soundCash();
  }
}

// ---------- every frame (from main.js's update loop: outside and inside) ----------
export function tick(dt) {
  if (!ctx) return;
  const me = ctx.me(), px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z;
  customersNear(dt, px, pz); tickCustomers(px, pz);
}
export const busy = () => !!dial || !!(lastR?.hu?.phase === 1);
// (checks: the headless tests read this)
export const debug = () => ({ room: lastR ? { sub: subOf(lastR), hu: lastR.hu, cams: lastR.cams?.map((c) => c.dead), safe: lastR.safe && { open: lastR.safe.open, lock: lastR.safe.lock }, cases: lastR.cases?.map((k) => (k.taken ? 2 : k.broken ? 1 : 0)) } : null, dial: dial && { hits: dial.hits, miss: dial.miss, ang: dial.ang, target: dial.target }, lookFor, heat: heatMul() });
export const _dial = () => dial; // (test hook: the dial's state)
