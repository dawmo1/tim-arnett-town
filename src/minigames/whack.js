// Whack-A-Carp: invasive silver carp jump out of nine holes; whack them before they duck. A gold one is worth five. Don't
// whack the game warden's walleye (the one in the hat). Mouse or trackpad: click them; keyboard: Q W E / A S D / Z X C
// (or the numpad) are the nine holes; controller: the stick picks a hole, A whacks.
import * as THREE from 'three';
import { sfx } from './core.js';
import { input, hud, rounds, stage, hiss, tone } from './world.js';
import * as fa from '../fitarcade.js';
import { Batch } from '../matlib.js';

const KEYS = { KeyQ: 0, KeyW: 1, KeyE: 2, KeyA: 3, KeyS: 4, KeyD: 5, KeyZ: 6, KeyX: 7, KeyC: 8, Numpad7: 0, Numpad8: 1, Numpad9: 2, Numpad4: 3, Numpad5: 4, Numpad6: 5, Numpad1: 6, Numpad2: 7, Numpad3: 8 };
export default function whack(ctx) {
  const o = ctx.opts, fr = o.fr, g = new THREE.Group(); g.position.set(fr.x, fr.y, fr.z); g.rotation.y = fr.ry; stage.scene().add(g);
  const src = [0, 1, 2].map((k) => fa.carpToy(new Batch(), k).mesh({ object: true })), holes = [];
  for (let i = 0; i < 9; i++) { const [x, y, z] = fa.whHole(i), h = { x, y, z, t: 0, st: 'down', k: 0, m: new THREE.Group() }; h.kinds = src.map((s) => { const m = new THREE.Mesh(s.geometry, s.material); m.visible = false; h.m.add(m); return m; }); h.m.position.set(x, y - 0.32, z); h.m.rotation.x = fa.WH.tilt * 0.4; g.add(h.m); holes.push(h); }
  // the holes are only drawn on the table, so a fish that's down is cut off at the table's top
  const n = new THREE.Vector3(0, Math.cos(fa.WH.tilt), Math.sin(fa.WH.tilt)).applyAxisAngle(new THREE.Vector3(0, 1, 0), fr.ry), pt = new THREE.Vector3(...fr.pt(0, fa.WH.y + 0.003, fa.WH.z0)), plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, pt), mat = src[0].material.clone(); mat.onBeforeCompile = src[0].material.onBeforeCompile; mat.customProgramCacheKey = src[0].material.customProgramCacheKey; mat.clippingPlanes = [plane]; mat.userData = { ...src[0].material.userData }; for (const h of holes) for (const m of h.kinds) m.material = mat;
  const mb = new Batch(); mb.cyl(0, 0, 0.3, 0.016, 0.5, 'wood', 0xc9a06a, { rx: Math.PI / 2, seg: 12 }).cyl(0, 0, 0, 0.068, 0.17, 'leather', 0xd42a2a, { seg: 22 }); for (const s of [-1, 1]) mb.cyl(0, s * 0.09, 0, 0.07, 0.016, 'leather', 0x17171a, { seg: 22 }); const mal = mb.mesh({ object: true }); g.add(mal);
  const star = new THREE.Mesh(new THREE.CircleGeometry(0.16, 9), new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); star.rotation.x = -Math.PI / 2; g.add(star);
  let T = 0, score = 0, hits = 0, combo = 0, next = 0, tgt = 4, swing = 0, sel = 4;
  const H = hud(ctx, [['s', 'Score'], ['t', 'Time'], ['c', 'Combo'], ['b', 'Best']]); H.set('b', o.best ?? 0);
  const v = new THREE.Vector3(), scr = (h) => { v.set(h.x, h.y + 0.1, h.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), fr.ry).add(g.position).project(o.camera); return [v.x, -v.y]; };
  const nearest = () => { let b = 4, bd = 9; const a = innerWidth / innerHeight; for (let i = 0; i < 9; i++) { const [x, y] = scr(holes[i]), d = Math.hypot((x - I.x) * a, y - I.y); if (d < bd) { bd = d; b = i; } } return b; };
  const hit = (i) => { if (!R.on || T <= 0) return; tgt = sel = i; swing = 1; const h = holes[i]; hiss(0.06, 0.12, 300, 120); sfx.thud();
    if (h.st === 'up' || h.st === 'rise') { h.st = 'bonk'; h.t = 0.16; star.position.set(h.x, h.y + 0.16, h.z); star.material.opacity = 0.9; if (h.k === 2) { score = Math.max(0, score - 5); combo = 0; tone([200, 0, 140], 0.4, 'sawtooth', 0.05); H.big('CITATION! -5', 'bad', 900); } else { hits++; combo++; const p = (h.k === 1 ? 5 : 1) * (combo >= 10 ? 2 : 1); score += p; tone([520 + combo * 12, 0, 780 + combo * 12], 0.12, 'square', 0.045); if (h.k === 1 || combo === 10) H.big(h.k === 1 ? `GOLD +${p}` : 'COMBO x2', 'good', 700); } } else combo = 0; };
  const I = input(ctx, { digital: true, onPress() { if (!R.on) { if (R.over) R.begin(); return; } if (I.mouse) hit(nearest()); else hit(sel); } });
  const R = rounds(ctx, { price: o.price, intro: 'Whack the silver carp. The gold one is worth five. Leave the walleye in the warden hat alone.', keys: 'Click a carp, or <kbd>Q</kbd><kbd>W</kbd><kbd>E</kbd> <kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> <kbd>Z</kbd><kbd>X</kbd><kbd>C</kbd> for the nine holes', start() { T = 40; score = hits = combo = 0; next = 0.7; for (const h of holes) { h.st = 'down'; h.t = 0; } ctx.say(''); H.big('GO!', 'good', 700); sfx.spin(); } });
  const s = o.stand;
  return {
    key(e) { if (R.on && KEYS[e.code] !== undefined) { I.mouse = false; hit(KEYS[e.code]); return true; } if (/^Arrow/.test(e.code) && R.on) { I.mouse = false; const c = sel % 3, r = Math.floor(sel / 3), nc = Math.max(0, Math.min(2, c + (e.code === 'ArrowRight') - (e.code === 'ArrowLeft'))), nr = Math.max(0, Math.min(2, r + (e.code === 'ArrowDown') - (e.code === 'ArrowUp'))); sel = nr * 3 + nc; return true; } return I.key(e); }, keyup: I.keyup,
    frame(dt) {
      I.tick(dt); stage.stand(s.x, s.z, s.h, s.y); stage.shown(!R.on); stage.pose('mallet', 0); if (R.on) stage.camTo(fr.pt(0, 2.08, 1.02), fr.pt(0, 0.86, -0.12), dt); else stage.camTo(fr.pt(1.25, 1.95, 1.75), fr.pt(0, 1.18, 0), dt); // (playing: over the table, with you out of the way)
      const p = stage.pad(); if (p && Math.hypot(p.lx, p.ly) > 0.35) sel = (p.ly < -0.35 ? 0 : p.ly > 0.35 ? 2 : 1) * 3 + (p.lx < -0.35 ? 0 : p.lx > 0.35 ? 2 : 1);
      if (R.on && T > 0) { T -= dt; next -= dt; const q = 1 - T / 40; if (next <= 0) { const free = holes.filter((h) => h.st === 'down'); const n2 = q > 0.6 && Math.random() < 0.4 ? 2 : 1; for (let i = 0; i < n2 && free.length; i++) { const h = free.splice(Math.floor(Math.random() * free.length), 1)[0], r = Math.random(); h.k = r < 0.08 ? 1 : r < 0.22 ? 2 : 0; h.st = 'rise'; h.t = 0; h.life = 1.15 - q * 0.55 - (h.k === 1 ? 0.2 : 0); h.kinds.forEach((m, j) => { m.visible = j === h.k; }); } next = 0.72 - q * 0.38 + Math.random() * 0.2; } if (T <= 0) { T = 0; const n2 = Math.round(score * 0.62) + (score >= 60 ? 20 : 0); score >= 40 ? sfx.jackpot() : sfx.win(); H.big(`${score}`, 'good', 1800); R.end(score, n2, `<b>${hits}</b> carp whacked for <b>${score}</b>.`); } }
      for (const h of holes) { let up = 0; if (h.st === 'rise') { h.t += dt * 7; up = Math.min(1, h.t); if (h.t >= 1) { h.st = 'up'; h.t = h.life; } } else if (h.st === 'up') { h.t -= dt; up = 1; if (h.t <= 0 || T <= 0) { h.st = 'sink'; h.t = 1; if (h.k !== 2 && T > 0) combo = 0; } } else if (h.st === 'sink') { h.t -= dt * 6; up = Math.max(0, h.t); if (h.t <= 0) h.st = 'down'; } else if (h.st === 'bonk') { h.t -= dt; up = Math.max(0, h.t / 0.16) * 0.7; if (h.t <= 0) h.st = 'down'; }
        h.m.position.y = h.y - 0.32 + up * 0.3; h.m.scale.set(1, h.st === 'bonk' ? 0.6 : 1, 1); h.m.rotation.z = h.st === 'up' ? Math.sin(performance.now() / 90 + h.x * 9) * 0.07 : 0; h.m.visible = h.st !== 'down'; }
      swing = Math.max(0, swing - dt * 5); star.material.opacity = Math.max(0, star.material.opacity - dt * 5); const hv = I.mouse && R.on ? nearest() : sel; const w = holes[swing > 0.3 ? tgt : hv], k = swing > 0.3 ? 1 : 0; const f = Math.min(1, dt * (swing > 0.3 ? 40 : 14)); mal.position.x += (w.x + 0.02 - mal.position.x) * f; mal.position.y += ((k ? w.y + 0.2 : w.y + 0.42) - mal.position.y) * f; mal.position.z += (w.z + (k ? 0.01 : 0.12) - mal.position.z) * f; mal.rotation.x += ((k ? 0.12 : -0.75) - mal.rotation.x) * f; mal.visible = R.on;
      H.set('s', score); H.set('t', Math.ceil(T)); H.set('c', combo);
    },
    close() { if (R.on && score > 0) o.done(score, Math.round(score * 0.62)); stage.off('mallet'); stage.scene().remove(g); for (const m of [...src, mal, star]) m.geometry.dispose(); mat.dispose(); star.material.dispose(); },
  };
}
