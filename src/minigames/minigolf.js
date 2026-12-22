// A round at Li'l Mississippi Golf (the course: src/activities/minigolf.js, the holes: holes.js, the ball: rolling.js).
// Turn with the mouse, the arrows or the stick; hold for power and let go. Seven strokes a hole at most; in the water or
// over the rail is one more stroke from where you putted.
import * as THREE from 'three';
import { sfx, hiss, tone } from './core.js';
import { input, hud, wave, stage } from './world.js';
import { golfBall, golfStep, putt, GB } from '../activities/rolling.js';
import { HOLES, PAR } from '../activities/holes.js';
import { clock, FEE } from '../activities/minigolf.js';

const rel = (n) => (n > 0 ? `+${n}` : n < 0 ? `${n}` : 'E'), WORD = (s, p) => (s === 1 ? 'HOLE IN ONE!' : s <= p - 2 ? 'EAGLE!' : s === p - 1 ? 'BIRDIE' : s === p ? 'PAR' : s === p + 1 ? 'Bogey' : `${s} strokes`);
export default function minigolf(ctx) {
  const o = ctx.opts, g = new THREE.Group(); stage.scene().add(g); const ballM = new THREE.Mesh(new THREE.SphereGeometry(GB.R, 18, 12), new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.35, emissive: 0x7a2c00, emissiveIntensity: 0.35 })), dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.022, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }), 14); ballM.castShadow = true; dots.frustumCulled = false; g.add(ballM, dots);
  let i = -1, H = null, fr = null, b = null, st = 'fly', tm = 0, n = 0, cam = 0, last = null, pw = 0, ph = 0, sc = [], dir = [1, 0], roll = 0, face = 0, done = false, sink = 0, off = 0, away = 0;
  const HU = hud(ctx, [['h', 'Hole'], ['p', 'Par'], ['s', 'Strokes'], ['v', 'Round']]), card = document.createElement('table'); card.className = 'wg-card'; ctx.body.append(card);
  const total = () => sc.reduce((a, v) => a + v, 0), par = () => HOLES.slice(0, sc.length).reduce((a, h) => a + h.par, 0);
  const draw = () => { const cls = (k) => (sc[k] === undefined ? '' : sc[k] < HOLES[k].par ? 'un' : sc[k] > HOLES[k].par ? 'ov' : ''); card.innerHTML = `<tr><th>Hole</th>${HOLES.map((_, k) => `<td class="${k === i ? 'on' : ''}">${k + 1}</td>`).join('')}<td></td></tr><tr><th>Par</th>${HOLES.map((h) => `<td>${h.par}</td>`).join('')}<td>${PAR}</td></tr><tr><th>You</th>${HOLES.map((_, k) => `<td class="${k === i ? 'on ' : ''}${cls(k)}">${sc[k] ?? ''}</td>`).join('')}<td><b>${sc.length ? total() : ''}</b></td></tr>`; };
  const look = () => { const p = H.turn && b.x < 3.9 ? H.aim : H.cup; cam = Math.atan2(p[1] - b.z, p[0] - b.x); I.x = 0; off = 0; };
  const go = (k) => { i = k; H = HOLES[i]; const a = H.at; fr = stage.frameOf(a[0], o.y[i], a[1], a[2]); b = golfBall(H); n = 0; st = 'fly'; tm = 0; sink = 0; last = [b.x, b.z]; look(); draw(); HU.big(`${i + 1}. ${H.n}`, '', 1700); ctx.say(''); ctx.keys('Turn: mouse, <kbd>◀</kbd><kbd>▶</kbd> or stick &nbsp; hold <kbd>Space</kbd> or the button, let go to putt'); };
  const I = input(ctx, { digital: true, onPress() { if (done) { if (tm > 1) { if (o.again()) start(); else ctx.say(`Another round is $${FEE}`, 'bad'); } return; } if (st === 'aim') { st = 'power'; } }, onRelease() { if (st === 'power') { st = 'swing'; ph = 0.45; } } });
  const start = () => { done = false; sc = []; go(0); };
  const holed = () => { sc.push(Math.min(7, n)); const s = n, p = H.par; if (b.in) { s < p ? sfx.jackpot() : sfx.win(); HU.big(WORD(s, p), s <= p ? 'good' : '', 1700); } else HU.big('Pick it up: 7', 'bad', 1700); st = 'holed'; tm = 0; draw(); };
  const finish = () => { done = true; st = 'end'; tm = 0; const t = total(), d = t - PAR, rec = o.done(t), ace = sc[8] === 1, w = d <= -6 ? 250 : d <= -3 ? 150 : d <= 0 ? 75 : d <= 4 ? 25 : 0; let p = w ? o.pay.out(w, 'Mini golf prize') : 0; if (ace) p += o.pay.out(25, 'Hole in one on the Big Catfish'); if (p) ctx.paid(p); ctx.result(d <= 0); d <= 0 ? sfx.jackpot() : sfx.win(); HU.big(`${t} (${rel(d)})`, d <= 0 ? 'good' : '', 2600); ctx.say(`Round of <b>${t}</b>, ${d === 0 ? 'even par' : d < 0 ? `${-d} under par` : `${d} over par`}.${p ? ` You win <b>$${p}</b>.` : w || ace ? ' No more prizes today, but the bragging rights are yours.' : ' Four over or better wins a prize.'}${ace ? ' The Catfish pays extra for a hole in one!' : ''}${rec ? ' New course best!' : ` Best round: ${Math.min(o.best ?? 99, t)}.`}`, d <= 0 ? 'good' : ''); o.best = Math.min(o.best ?? 99, t); ctx.keys(`<kbd>Space</kbd> or click: another round for $${FEE}`); };
  const M = new THREE.Matrix4(); start();
  return {
    key: I.key, keyup: I.keyup,
    frame(dt) {
      I.tick(dt); tm += dt; const t = clock(), sp = Math.hypot(b.vx, b.vz); if (st === 'fly' && tm > 1.1) st = 'aim';
      // aim: the pointer turns you off the camera's line, and the camera comes round after it; the arrows and the stick turn both
      if (st === 'aim' || st === 'power') { const k = I.kx; roll = k ? roll + dt : 0; if (k) { cam += k * dt * Math.min(1.5, 0.22 + roll * 1.1); off += -off * Math.min(1, dt * 6); } else if (I.mouse) { off = I.x * 0.75; if (Math.abs(I.x) > 0.72 && st === 'aim') cam += Math.sign(I.x) * (Math.abs(I.x) - 0.72) * 4.5 * dt; } const a = cam + off; dir = [Math.cos(a), Math.sin(a)]; }
      if (st === 'power') pw = wave(I.t, 1.25); HU.power(st === 'power' ? pw : null);
      let k = 0; if (st === 'power') k = 0.45 * pw; else if (st === 'swing') { ph += dt * 1.7; k = Math.max(0, 0.45 * pw + (ph - 0.45) * (1 + (1 - pw) * 0.7)); if (k >= 0.6) { last = [b.x, b.z]; putt(b, dir[0], dir[1], pw * 0.86); n++; st = 'roll'; tm = 0; tone(900, 0.05, 'triangle', 0.12); hiss(0.03, 0.12, 2400, 900); } } else if (st === 'roll') k = Math.min(1, 0.6 + tm * 1.5);
      if (st === 'roll') { golfStep(H, b, dt, t); for (const [q, v] of b.hits) { if (q === 'rail') { hiss(0.03, 0.1 * v, 1500, 500); tone(240, 0.05, 'triangle', 0.09 * v); } else if (q === 'land') hiss(0.06, 0.08 * v, 700, 300); else if (q === 'cup') { sfx.pocket(); sink = 0.001; } } ballM.rotation.z -= sp * dt / GB.R * 0.4; if (tm > 13 && sp < 0.35) b.still = true;
        if (b.in) holed(); else if (b.out) { n++; hiss(0.4, 0.14, 900, 200); HU.big(b.out === 'wet' ? 'SPLASH! +1' : 'Over the rail! +1', 'bad', 1300); st = 'out'; tm = 0; } else if (b.still) { if (n >= 7) { holed(); } else { st = 'aim'; look(); } } }
      if (st === 'out' && tm > 1.2) { b = golfBall(H); [b.x, b.z] = last; b.y = H.h(b.x, b.z) + GB.R; if (n >= 7) holed(); else { st = 'aim'; look(); } }
      if (st === 'holed' && tm > 1.9) { if (i < 8) go(i + 1); else finish(); }
      // a mover can roll into a ball at rest: it gets pushed along
      if (st === 'aim' && H.moving) { const s = b.still; b.still = false; b.stop = 0; const x = b.x, z = b.z; golfStep(H, b, dt, t); if (Math.hypot(b.vx, b.vz) > 0.12) { st = 'roll'; tm = 0; } else { b.x = x; b.z = z; b.vx = b.vz = 0; b.still = s; } }
      if (sink) sink = Math.min(1, sink + dt * 4); const w = fr.pt(b.x, b.y - sink * 0.09, b.z); ballM.position.set(...w); ballM.visible = sink < 1;
      // the line you'll putt along
      const line = st === 'aim' || st === 'power'; dots.visible = line; if (line) { for (let q = 0; q < 14; q++) { const s = 0.16 + q * 0.15, x = b.x + dir[0] * s, z = b.z + dir[1] * s, p = fr.pt(x, H.h(x, z) + 0.008, z), c = 1 - q * 0.05; M.makeScale(c, 1, c).setPosition(...p); dots.setMatrixAt(q, M); } dots.instanceMatrix.needsUpdate = true; }
      // you, beside the ball: a right-hander, the hole to your left; you step off the felt's line once it's away
      const d = fr.dir(dir[0], 0, dir[1]); if (st !== 'roll' && st !== 'holed' && st !== 'out' && st !== 'end') { face = Math.atan2(-d[2], d[0]); away = 0; } else away = Math.min(1, away + dt * 1.5); const fx = Math.sin(face), fz = Math.cos(face), bl = st === 'aim' || st === 'power' || st === 'swing' || st === 'fly' ? [b.x, b.z] : last, wb = fr.pt(bl[0], H.h(...bl), bl[1]); const R = 0.5 + away * 0.16; stage.stand(wb[0] - fx * R, wb[2] - fz * R, face, wb[1]); stage.pose('putt', k >= 1 ? 0 : k, 'putter');
      // the camera: behind the ball down the line; it follows a rolling ball from a bit higher
      const ca = st === 'roll' || st === 'holed' ? cam : cam + off * 0.35, dx = Math.cos(ca), dz = Math.sin(ca), far = st === 'roll' ? 2.9 + Math.min(1.3, sp * 0.4) : st === 'holed' || st === 'end' ? 3.4 : 2.7, up = st === 'fly' ? 2.7 - Math.min(1, tm) * 0.95 : st === 'roll' ? 2.0 : st === 'end' ? 2.6 : 1.72; const r = 0.42; const p = fr.pt(b.x - dx * far - dz * r, H.h(b.x, b.z) + up, b.z - dz * far + dx * r), l = fr.pt(b.x + dx * 1.7, H.h(b.x, b.z) + 0.22, b.z + dz * 1.7); stage.camTo(p, l, dt, st === 'fly' ? 3.5 : 4.5);
      HU.set('h', `${i + 1}/9`); HU.set('p', H.par); HU.set('s', n); HU.set('v', sc.length ? rel(total() - par()) : 'E');
    },
    close() { stage.off('putt'); stage.scene().remove(g); ballM.geometry.dispose(); ballM.material.dispose(); dots.geometry.dispose(); dots.material.dispose(); dots.dispose(); },
  };
}
