// Catfish Claw: steer the claw over a toy (the pointer over the glass, arrows / WASD, or the stick), drop it, hope. How
// well it's centred decides the grip; a poor grip slips on the way up. What you win is a plush toy to keep.
import * as THREE from 'three';
import { sfx } from './core.js';
import { input, hud, rounds, stage, tone } from './world.js';
import * as fa from '../fitarcade.js';
import { Batch, surf } from '../matlib.js';

const L = fa.CL, TOP = 1.6;
export default function claw(ctx) {
  const o = ctx.opts, fr = o.fr, i = o.m.i, C = o.live.claws[i], g = new THREE.Group(); g.position.set(fr.x, fr.y, fr.z); g.rotation.y = fr.ry; stage.scene().add(g); if (C.o) C.o.visible = false;
  const head = fa.clawHead(new Batch()).mesh({ object: true }), f0 = fa.clawFinger(new Batch()).mesh({ object: true }), rig = new THREE.Group(), fing = []; rig.add(head); for (let k = 0; k < 3; k++) { const p = new THREE.Group(); p.rotation.y = (k / 3) * Math.PI * 2; const m = new THREE.Mesh(f0.geometry, f0.material); p.add(m); rig.add(p); fing.push(m); } g.add(rig);
  const steel = surf('steel', { object: true }), cable = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 1, 6).translate(0, -0.5, 0), steel), bar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.74), steel), cart = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.05, 0.13), steel); bar.position.y = 1.8; cart.position.y = 1.775; g.add(cable, bar, cart);
  const toys = C.toys.map((t) => { const m = o.toyMesh(t); m.position.set(t.x, L.floor - 0.02, t.z); m.rotation.y = t.ry; g.add(m); return { t, m, vy: 0 }; }), shade = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.55, depthWrite: false })); g.add(shade);
  let st = 'idle', T = 0, x = 0, z = -0.1, y = TOP, op = 1, got = null, q = 0, slip = 0, hx = L.chute[0], hz = L.chute[1], won = 0, whirr = 0, ph = 0;
  const H = hud(ctx, [['t', 'Time'], ['w', 'Won now'], ['b', 'All time']]);
  const I = input(ctx, { digital: true, onPress() { if (!R.on) { if (R.over) R.begin(); return; } if (st === 'steer') { st = 'drop'; sfx.click(); } } });
  const R = rounds(ctx, { price: o.price, intro: 'Get the claw right over the middle of a toy, then drop it.', keys: 'Point, or <kbd>▲</kbd><kbd>◀</kbd><kbd>▼</kbd><kbd>▶</kbd> to steer &nbsp; <kbd>Space</kbd> or click: drop', start() { st = 'steer'; T = 20; I.kx = 0; ctx.say(''); sfx.coin(); if (toys.length < 5) refill(); } });
  const refill = () => { for (let n = 0; n < 60 && toys.length < 8; n++) { const a = (Math.random() - 0.5) * 0.66, b = (Math.random() - 0.5) * 0.58; if ((a < -0.02 && b > -0.02) || toys.some((o2) => Math.hypot(o2.t.x - a, o2.t.z - b) < 0.17)) continue; const t = { k: Math.floor(Math.random() * 6), x: a, z: b, ry: Math.random() * 6 }; C.toys.push(t); const m = o.toyMesh(t); m.position.set(a, 1.5, b); m.rotation.y = t.ry; g.add(m); toys.push({ t, m, vy: 0, fall: true }); } };
  const s = o.stand, ray = new THREE.Raycaster(), pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(fr.y + L.floor + 0.12)), hitP = new THREE.Vector3();
  const lose = (why) => { sfx.lose(); H.big(why, 'bad', 1100); };
  const end = (k) => { st = 'idle'; const n = k === null ? 3 : 10; if (k !== null) { won++; o.toy(k); sfx.jackpot(); H.big(`${fa.PLUSH[k]}!`, 'good', 1900); } const r = o.done(0, n); ctx.result(k !== null); R.on = false; setTimeout(() => { if (!ctx.closed) R.over = true; }, 600); ctx.say(k !== null ? `You won a <b>plush ${fa.PLUSH[k].toLowerCase()}</b>! Carry it from the I menu, or trade it in at the prize counter. <small>+${n} 🎟 · You have ${r.tickets}</small>` : `So close. <small>+${n} 🎟 for trying · You have ${r.tickets}</small>`, k !== null ? 'good' : ''); ctx.keys(`<kbd>Space</kbd> or click: play again for $${o.price}`); };
  return {
    key: I.key, keyup: I.keyup,
    frame(dt) {
      I.tick(dt); stage.stand(s.x, s.z, s.h, s.y); stage.pose('claw', 0); const deep = st === 'drop' || st === 'grab'; stage.shown(st === 'idle'); if (st === 'idle') stage.camTo(fr.pt(0.95, 1.85, 1.6), fr.pt(0, 1.2, 0), dt, 3); else stage.camTo(fr.pt(0.14, deep ? 1.62 : 1.84, 0.98), fr.pt(0, deep ? 1.02 : 1.12, -0.1), dt, 3);
      const mv = (tx, tz, sp) => { const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz), k = Math.min(1, (sp * dt) / (d || 1)); x += dx * k; z += dz * k; return d < 0.012; }; let moving = false;
      if (st === 'steer') { T -= dt; const v = 0.34; if (I.kx || I.ky) { x += I.kx * v * dt; z += I.ky * v * dt; moving = true; } else if (I.mouse) { ray.setFromCamera({ x: I.x, y: -I.y }, o.camera); if (ray.ray.intersectPlane(pl, hitP)) { const l = fr.local(hitP.x, hitP.z); moving = !mv(Math.max(-L.hw, Math.min(L.hw, l[0])), Math.max(-L.hd, Math.min(L.hd, l[1])), v); } } x = Math.max(-L.hw, Math.min(L.hw, x)); z = Math.max(-L.hd, Math.min(L.hd, z)); op += (1 - op) * Math.min(1, dt * 6); if (T <= 0) { T = 0; st = 'drop'; } }
      else if (st === 'drop') { y -= 0.46 * dt; moving = true; let b = null, bd = 0.13; for (const t of toys) { const d = Math.hypot(t.t.x - x, t.t.z - z); if (d < bd) { bd = d; b = t; } } const bot = L.floor + (b ? 0.255 : 0.2); if (y <= bot) { y = bot; st = 'grab'; q = 0; got = null; if (b) { const c = 1 - bd / 0.13; if (Math.random() < 0.18 + c * 0.86) { got = b; slip = Math.random() < 0.42 - c * 0.38 ? 0.15 + Math.random() * 0.7 : 9; } } } }
      else if (st === 'grab') { q += dt; op = Math.max(got ? 0.42 : 0.12, op - dt * 2.4); if (q > 0.5) { st = 'lift'; if (got) { got.ox = got.t.x - x; got.oz = got.t.z - z; } } }
      else if (st === 'lift') { moving = true; y += 0.4 * dt; if (got) { slip -= dt * 0.6; if (slip <= 0) { got.fall = true; got = null; op = 0.8; lose('It slipped!'); } } if (y >= TOP) { y = TOP; st = 'carry'; } }
      else if (st === 'carry') { moving = true; if (got) { slip -= dt * 0.35; if (slip <= 0) { got.fall = true; got = null; lose('It slipped!'); } } if (mv(hx, hz, 0.3)) { st = 'let'; q = 0; } }
      else if (st === 'let') { q += dt; op = Math.min(1, op + dt * 4); if (got && q > 0.18) { got.fall = true; got.chute = true; got = null; } if (q > 1.05 && !toys.some((t) => t.fall && t.chute)) { const w = toys.findIndex((t) => t.gone); if (w >= 0) { const t = toys.splice(w, 1)[0]; C.toys.splice(C.toys.indexOf(t.t), 1); g.remove(t.m); t.m.geometry.dispose(); end(t.t.k); } else { if (op >= 1 && !ph) lose('Missed'); end(null); } } }
      for (const t of toys) { if (t === got) { t.m.position.set(x + t.ox * 0.4, y - 0.255, z + t.oz * 0.4); t.m.rotation.z = Math.sin(performance.now() / 160) * 0.12; } else if (t.fall) { t.vy -= 7 * dt; t.m.position.y += t.vy * dt; const fl = t.chute ? L.floor - 0.42 : L.floor - 0.02; if (t.m.position.y <= fl) { t.m.position.y = fl; t.vy = 0; t.fall = false; t.t.x = Math.max(-0.34, Math.min(0.34, t.m.position.x)); t.t.z = t.m.position.z; t.m.rotation.z = 0; sfx.thud(); if (t.chute) { t.gone = true; t.m.visible = false; } } } }
      if (moving) { whirr -= dt; if (whirr <= 0) { whirr = 0.11; tone(st === 'drop' ? 150 : 180, 0.12, 'sawtooth', 0.012); } }
      rig.position.set(x, y, z); rig.rotation.y = Math.sin(performance.now() / 700) * 0.1; for (const m of fing) m.rotation.x = -(op * 0.62) + 0.25; cable.position.set(x, 1.78, z); cable.scale.y = Math.max(0.05, 1.78 - y - 0.05); bar.position.x = x; cart.position.set(x, 1.765, z); shade.visible = st === 'steer'; shade.position.set(x, L.floor + 0.02, z);
      H.set('t', Math.ceil(T)); H.set('w', won); H.set('b', o.toyCount?.() ?? won);
    },
    close() { stage.off('claw'); if (got) got.t.y = 0; stage.scene().remove(g); for (const t of toys) t.m.geometry.dispose(); for (const m of [head, f0, cable, bar, cart, shade]) m.geometry.dispose(); shade.material.dispose(); o.clawIdle(i); },
  };
}
