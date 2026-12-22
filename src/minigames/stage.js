// Minigames played in the real room instead of on a flat picture (bowling, darts, pool, the batting cages): the camera, the
// pose of your own character, one way to aim and one way to put power into a shot (mouse, trackpad, keys and controller
// alike), the pick-your-game card and the other player. minigames/index.js opens and closes the stage; hub/camera.js asks
// cam() for the picture and main.js act() for the pose.
import * as THREE from 'three';
import * as gamepad from '../gamepad.js';
import { el } from './core.js';

let C = null, S = null;
export function init(ctx) { C = ctx; } // { scene, me }
export const scene = () => C.scene;
export const me = () => C.me;
export const isOn = () => !!S;
export const act = () => S?.act || null;
export function open() { S = { act: null, hide: false, on: false, p: new THREE.Vector3(), l: new THREE.Vector3(), f: 50, tp: new THREE.Vector3(), tl: new THREE.Vector3(), tf: 50, rate: 0, things: [], folk: [] }; document.body.classList.add('mg-world'); return S; }
export function close() {
  if (!S) return; document.body.classList.remove('mg-world');
  for (const o of S.things) { o.removeFromParent(); o.traverse?.((m) => { if (m.isMesh && !m.userData.shared) m.geometry.dispose(); }); }
  for (const w of S.folk) S.drop?.(w); S = null;
}
// where the camera goes: rate 0 = cut there, else how quickly it glides (per second)
export function view(p, l, fov = 50, rate = 0) { if (!S) return; S.tp.set(...p); S.tl.set(...l); S.tf = fov; S.rate = rate; if (!S.on || !rate) { S.p.copy(S.tp); S.l.copy(S.tl); S.f = fov; S.on = true; } }
export function pose(n, k = 0, side = 1, prop, ik) { if (S) S.act = n ? { n, k, side, prop, ik } : null; }
export function hideMe(v) { if (S) S.hide = v; }
export function placeMe(x, z, h) { const m = C.me; m.x = x; m.z = z; m.vx = m.vz = 0; if (h !== undefined) m.h = h; }
export function cam(camera, dt) {
  if (!S?.on) return false;
  const k = S.rate ? 1 - Math.exp(-dt * S.rate) : 1; S.p.lerp(S.tp, k); S.l.lerp(S.tl, k); S.f += (S.tf - S.f) * k;
  camera.position.copy(S.p); camera.lookAt(S.l); const f = camera.aspect < 1 ? 2 * Math.atan(Math.tan(S.f * Math.PI / 360) / camera.aspect) * 180 / Math.PI : S.f; // (a tall narrow window sees as much from side to side as a square one)
  if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
  C.me.ch.g.visible = !S.hide; return true;
}
// a thing that lives as long as the game (a ball, a cue): taken out of the world when it closes
export function add(o, parent) { S.things.push(o); (parent || C.scene).add(o); return o; }

// ---------- the other player ----------
let npc = null;
export const ready = async () => { if (npc) return; const [n, c] = await Promise.all([import('../npc.js'), import('../character.js')]); npc = { addScripted: n.addScripted, dropScripted: n.dropScripted, say: n.say, propOn: (w, p, on) => c.setProp(w.ch, p, on) }; };
export function rival(look, x, y, z, h) {
  if (!npc || !S) return null; const w = npc.addScripted('man', x, z, h, look); w.floorY = y; w.fair = true; S.folk.push(w); S.drop = npc.dropScripted; return w;
}
export function dropRival(w) { if (!w || !S) return; S.folk = S.folk.filter((q) => q !== w); npc.dropScripted(w); }
export function rivalPose(w, n, k = 0, side = 1, prop, ik) {
  if (!w?.script) return; w.script.pose = n ? { act: { n, k, side }, ...(ik ? { ik } : {}) } : {}; prop = prop || null;
  if (w.stProp !== prop) { if (w.stProp) npc.propOn(w, w.stProp, false); if (prop) npc.propOn(w, prop, true); w.stProp = prop; }
}
export function rivalAt(w, x, z, h, speed = 0) { if (!w) return; w.x = x; w.z = z; if (h !== undefined) w.h = h; if (w.script) w.script.speed = speed; }
export const rivalSay = (w, t) => { if (w && !w.dead) npc?.say(w, t, 2.6); };

// ---------- aiming and power ----------
// move(dx, dy): the aim, in screen pixels (a mouse or trackpad without pointer lock, pushed on when the pointer rests on
// the window's edge; a stick or the arrow keys give the same units a second). Hold the left button, Space, Enter, A or
// the right trigger to load a shot and let go to play it: down(), up(). cancel(): right click / B while loading.
export function controls(ctx, h) {
  const root = ctx.root, held = new Set(); let on = false, cx = innerWidth / 2, cy = innerHeight / 2, px = null, py = null, seen = false, rt = false, live = true;
  const press = () => { if (on || !live) return; if (h.down?.() !== false) on = true; }, let_go = () => { if (!on) return; on = false; h.up?.(); }, drop = () => { if (!on) return false; on = false; h.cancel?.(); return true; };
  const over = (e) => e.target.closest?.('button, .mg-setup, .mg-foot, a');
  const mm = (e) => { cx = e.clientX; cy = e.clientY; if (px !== null && !over(e)) h.move?.(cx - px, cy - py, e.shiftKey, 'mouse'); px = cx; py = cy; seen ||= cx > 12 && cy > 12 && cx < innerWidth - 12 && cy < innerHeight - 12; }; // (the screen's edges only count once the mouse has been inside)
  const md = (e) => { if (over(e)) return; if (e.button === 0) press(); else if (e.button === 2) drop(); }, mu = (e) => { if (e.button === 0) let_go(); };
  const wh = (e) => { if (over(e)) return; e.preventDefault(); h.wheel?.(Math.sign(e.deltaY || e.deltaX)); }, bl = () => { held.clear(); drop(); };
  root.addEventListener('mousemove', mm); root.addEventListener('mousedown', md); addEventListener('mouseup', mu, true); root.addEventListener('wheel', wh, { passive: false }); addEventListener('blur', bl);
  const AX = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  return {
    get held() { return on; }, down: (c) => held.has(c), mouse: () => [cx, cy],
    key(e) { if (e.code === 'Space' || e.key === 'Enter') { press(); return true; } if (h.key?.(e)) return true; held.add(e.code); return e.code in AX || /^Key[WASD]$/.test(e.code); },
    keyup(e) { if (e.code === 'Space' || e.key === 'Enter') let_go(); held.delete(e.code); },
    frame(dt) {
      let ax = 0, ay = 0; for (const k in AX) if (held.has(k)) { ax += AX[k][0]; ay += AX[k][1]; }
      const fine = held.has('ShiftLeft') || held.has('ShiftRight'), st = gamepad.active() ? gamepad.sticks() : null; const cv = (v) => (Math.abs(v || 0) < 0.14 ? 0 : v * Math.abs(v));
      if (st) { ax += cv(st.lx) || 0; ay += cv(st.ly) || 0; h.stick?.(cv(st.rx) || 0, cv(st.ry) || 0, dt); const r = (st.rt || 0) > 0.5; if (r !== rt) { rt = r; r ? press() : let_go(); } }
      if (seen && !st) { if (cx <= 2) ax -= 1; else if (cx >= innerWidth - 3) ax += 1; if (h.edgeY && cy <= 2) ay -= 1; else if (h.edgeY && cy >= innerHeight - 3) ay += 1; }
      if (ax || ay) h.move?.(ax * 420 * dt, ay * 420 * dt, fine, 'keys');
    },
    off() { live = false; on = false; root.removeEventListener('mousemove', mm); root.removeEventListener('mousedown', md); removeEventListener('mouseup', mu, true); root.removeEventListener('wheel', wh); removeEventListener('blur', bl); },
  };
}
// the shot meter: climbs, then falls back, for as long as it's held. at(t) -> 0..1
export const meterAt = (t, s = 1.15) => { const u = (t / s) % 2; return u < 1 ? u : 2 - u; };
export function meter(ctx, label = 'Power', good = null) {
  const m = el('div', 'mg-meter', `<span>${label}</span><i><u></u><b></b></i>`); ctx.body.append(m); const b = m.querySelector('b'), u = m.querySelector('u');
  if (good) { u.style.left = good[0] * 100 + '%'; u.style.width = (good[1] - good[0]) * 100 + '%'; } else u.remove();
  return { set(v) { m.classList.toggle('on', v !== null); if (v !== null) b.style.transform = `scaleX(${v})`; }, good(a, z) { u.style.left = a * 100 + '%'; u.style.width = (z - a) * 100 + '%'; }, el: m };
}
// a big word over the picture (STRIKE!, 180, SCRATCH) that fades by itself
export function shout(ctx, text, sub = '', tone = '') { ctx.body.querySelector('.mg-shout')?.remove(); const s = el('div', 'mg-shout ' + tone, `<b></b><span></span>`); s.firstChild.textContent = text; s.lastChild.textContent = sub; ctx.body.append(s); setTimeout(() => s.remove(), 2100); }

// ---------- the card you pick the game on ----------
// rows: [{ id, label, opts: [{ t, sub, v, off }], i }]; resolves with { id: v } on Start. Arrows and Enter, or the mouse.
export function setup(ctx, title, rows, { go = 'Start', note = '', change } = {}) {
  const box = el('div', 'mg-setup'); ctx.body.append(box); let r = 0, done = null; const p = new Promise((res) => (done = res));
  const val = () => Object.fromEntries(rows.map((q) => [q.id, q.opts[q.i]?.v]));
  const fix = () => { for (const q of rows) { q.i = Math.min(q.i ?? 0, q.opts.length - 1); if (q.opts[q.i]?.off) { let k = q.i; while (k > 0 && q.opts[k].off) k--; q.i = k; } } };
  const step = (q, d) => { let k = q.i + d; while (q.opts[k]?.off && k >= 0 && k < q.opts.length) k += d; if (q.opts[k] && !q.opts[k].off) { q.i = k; change?.(rows, q); fix(); ctx.sfx?.click(); draw(); } };
  function draw() {
    box.innerHTML = `<h3></h3>` + rows.map((q, i) => `<div class="mg-srow${i === r ? ' on' : ''}" data-r="${i}"><span>${q.label}</span><button type="button" data-d="-1" aria-label="Previous"${q.i > 0 ? '' : ' disabled'}>&#9664;</button><b><em></em><small></small></b><button type="button" data-d="1" aria-label="Next"${q.opts.slice(q.i + 1).some((o) => !o.off) ? '' : ' disabled'}>&#9654;</button></div>`).join('') + `<p></p><button type="button" class="mg-btn mg-big${r === rows.length ? ' on' : ''}" data-go>${go} <kbd>Enter</kbd></button>`;
    box.querySelector('h3').textContent = title; box.querySelector('p').textContent = typeof note === 'function' ? note(val()) : note;
    rows.forEach((q, i) => { const b = box.querySelectorAll('.mg-srow')[i]; b.querySelector('em').textContent = q.opts[q.i]?.t ?? ''; b.querySelector('small').textContent = q.opts[q.i]?.sub ?? ''; });
  }
  const start = () => { if (!done) return; const d = done; done = null; box.remove(); d(val()); };
  box.addEventListener('click', (e) => { if (e.target.closest('[data-go]')) return start(); const q = e.target.closest('.mg-srow'); if (!q) return; r = +q.dataset.r; const b = e.target.closest('[data-d]'); if (b) step(rows[r], +b.dataset.d); else draw(); });
  fix(); draw();
  return { p, key(e) { if (e.key === 'ArrowUp') r = Math.max(0, r - 1); else if (e.key === 'ArrowDown') r = Math.min(rows.length, r + 1); else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { if (rows[r]) step(rows[r], e.key === 'ArrowLeft' ? -1 : 1); return true; } else if (e.key === 'Enter' || e.code === 'Space') { if (!e.repeat) start(); return true; } else return false; draw(); return true; }, close() { done = null; box.remove(); } };
}

// lines drawn on a cloth or a lane (the aim): a flat strip mesh in `parent`'s frame, refilled every frame
export const lineMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
export function strokes(parent, max = 260) {
  const g = new THREE.BufferGeometry(), P = new Float32Array(max * 12), K = new Float32Array(max * 16), I = []; for (let i = 0; i < max; i++) I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(K, 4)); g.setIndex(I); const m = new THREE.Mesh(g, lineMat); m.frustumCulled = false; m.renderOrder = 4; add(m, parent); let n = 0; const c = new THREE.Color();
  return { m, begin() { n = 0; return this; }, end() { g.setDrawRange(0, n * 6); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; m.visible = n > 0; },
    seg(x0, z0, x1, z1, y, w, col, a0 = 1, a1 = a0) { if (n >= max) return this; const d = Math.hypot(x1 - x0, z1 - z0) || 1, ox = -(z1 - z0) / d * w / 2, oz = (x1 - x0) / d * w / 2; c.set(col); [[x0 + ox, z0 + oz, a0], [x0 - ox, z0 - oz, a0], [x1 + ox, z1 + oz, a1], [x1 - ox, z1 - oz, a1]].forEach(([x, z, a], i) => { const p = (n * 4 + i) * 3, k = (n * 4 + i) * 4; P[p] = x; P[p + 1] = y; P[p + 2] = z; K[k] = c.r; K[k + 1] = c.g; K[k + 2] = c.b; K[k + 3] = a; }); n++; return this; },
    up(x0, y0, x1, y1, z, w, col, a = 1) { const k0 = n; this.seg(x0, y0, x1, y1, z, w, col, a); if (n > k0) for (let i = 0; i < 4; i++) { const p = (k0 * 4 + i) * 3, t = P[p + 1]; P[p + 1] = P[p + 2]; P[p + 2] = t; } return this; }, // (the same standing up: x, y in a plane at z)
    ring(x, z, r, y, w, col, a = 1) { const N = 22; for (let i = 0; i < N; i++) { const p = i / N * 6.2832, q = (i + 1) / N * 6.2832; this.seg(x + Math.cos(p) * r, z + Math.sin(p) * r, x + Math.cos(q) * r, z + Math.sin(q) * r, y, w, col, a); } return this; },
    dash(x0, z0, x1, z1, y, w, col, a = 1, off = 0) { const d = Math.hypot(x1 - x0, z1 - z0), s = 0.045; if (d < 0.001) return this; for (let t = (off % (s * 2)) - s * 2; t < d; t += s * 2) { const p = Math.max(0, t), q = Math.min(d, t + s); if (q > p) this.seg(x0 + (x1 - x0) * p / d, z0 + (z1 - z0) * p / d, x0 + (x1 - x0) * q / d, z0 + (z1 - z0) * q / d, y, w, col, a); } return this; } };
}
