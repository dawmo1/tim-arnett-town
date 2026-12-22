// The batting cages: a machine throws a round of pitches at the speed you pick. Put the bat's sweet spot where the ball is
// going to cross and swing in time: a little under the middle lifts it, late goes to right field, early pulls it left. The
// net stops the ball; the cage's screen works out how far it would have gone and marks it on the ball park.
// opts: { cage: { x, y, z, a (from the plate towards the machine), d (how far the machine is) }, done(score, n) }
import * as THREE from 'three';
import * as st from './stage.js';
import * as sport from '../fitsport.js';
import { el, sfx, clamp, gauss, money } from './core.js';
import { registerProp } from '../character.js';
import { drunk } from '../drunk.js';
import { best, record } from '../activities/prize.js';

export const TOKEN = 5;
const SP = [{ t: 'Slow', v: 'slow', sub: '45 mph', mph: 45, T: 1.0, k: 0.8 }, { t: 'Medium', v: 'med', sub: '62 mph', mph: 62, T: 0.78, k: 1 }, { t: 'Fast', v: 'fast', sub: '82 mph', mph: 82, T: 0.6, k: 1.25 }, { t: 'Mixed', v: 'mix', sub: 'Any of the three', T: 0, k: 1.1 }];
const REACH = 0.13; // from the click to the bat going through the zone, s
// how far a batted ball carries (ft): speed off the bat (mph), launch angle (degrees), with the air in the way
export function carry(mph, la) { let v = mph * 0.447, a = la * Math.PI / 180, x = 0, y = 1, vx = v * Math.cos(a), vy = v * Math.sin(a); const h = 1 / 60; for (let t = 0; t < 12 && y > 0; t += h) { const s = Math.hypot(vx, vy), d = 0.0052 * s, lift = 0.0024 * s * Math.max(0, Math.min(1, la / 25)); const ax = -d * vx - lift * vy * 0.6, ay = -9.8 - d * vy + lift * vx * 0.9; vx += ax * h; vy += ay * h; x += vx * h; y += vy * h; } if (la < 8) x += Math.max(0, 8 - la) * mph * 0.03; return x * 3.281; }
// the swing: err = bat's time - ball's (s), dx / dy = ball minus sweet spot (m) -> null (a miss) or what comes off the bat
export function contact(err, dx, dy, mph, hand = 1) {
  const W = 0.085, q1 = 1 - (err / W) ** 2, d = Math.hypot(dx / 0.21, dy / 0.12), q2 = 1 - d * d; if (q1 <= 0 || q2 <= 0) return null;
  const q = Math.pow(q1, 0.7) * Math.pow(q2, 0.6), ev = 45 + 51 * q + mph * 0.1 * q, la = 13 + (dy / 0.12) * 52 + gauss() * 3, sp = hand * (err / W) * 62 + gauss() * 3; // (dy > 0: the bat went under it; late = the other field)
  return { q, ev, la, sp, foul: Math.abs(sp) > 45 || la > 72 || la < -35, ft: la < -4 ? Math.max(20, ev * 0.9 + la * 2) : carry(ev, la) };
}
const wall = (sp) => 330 + 70 * Math.cos(sp * 2 * Math.PI / 180); // the fence: 330 ft down the lines, 400 in the middle

const slugger = () => { // a maple bat along its own +y: the hands near the knob, the sweet spot 0.55 m on
  const g = sport.tint(new THREE.LatheGeometry([[0.001, -0.17], [0.024, -0.168], [0.025, -0.155], [0.0135, -0.145], [0.0125, -0.05], [0.0135, 0.12], [0.02, 0.28], [0.031, 0.46], [0.0335, 0.56], [0.0335, 0.655], [0.026, 0.675], [0.001, 0.68]].map(([r, y]) => new THREE.Vector2(r, y)), 18), (x, y) => (y < 0.1 ? 0x17181a : y > 0.36 && y < 0.4 ? 0xc62828 : 0xc99a5b)); const m = new THREE.Mesh(g, sport.sportMat); m.castShadow = true; return m;
};
// the bat's way through a swing: when (in REACHes after the click), where the hands are (x, y, d), where the bat points
const PATH = [[0, [-0.5, 1.36, -0.2], [-0.22, 0.86, -0.46]], [0.5, [-0.46, 1.14, -0.02], [0.05, 0.1, -1]], [1, null, null], [1.5, [-0.38, 1.12, 0.4], [0.25, 0.2, 0.95]], [2.3, [-0.6, 1.32, 0.52], [-0.88, 0.36, 0.3]], [3.4, [-0.84, 1.4, 0.48], [-0.5, 0.36, -0.78]]];
registerProp('helmet', ['head', [0, 0.085, 0.005], [0, 0, 0]], () => {
  const c = 0x14305e, dome = sport.tint(new THREE.SphereGeometry(0.128, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56).scale(0.96, 1.02, 1.1), c), brim = sport.tint(new THREE.CylinderGeometry(0.105, 0.105, 0.008, 24, 1, false, -1.1, 2.2).scale(1, 1, 1.25).translate(0, -0.005, 0.075), c), ear = sport.tint(new THREE.SphereGeometry(0.052, 14, 10).scale(0.35, 1.25, 1).translate(0.116, -0.065, 0.005), c);
  const m = new THREE.Mesh(sport.join([dome, brim, ear]).scale(1.09, 1.07, 1.09), sport.sportMat); m.castShadow = true; return m;
});

export default function batting(ctx) {
  const o = ctx.opts, C = o.cage, dx = Math.sin(C.a), dz = Math.cos(C.a), W = (x, y, d) => [C.x - dz * x + dx * d, C.y + y, C.z + dx * x + dz * d], D = C.d || 14; // (x to the catcher's right, d towards the machine)
  const g = new THREE.Group(); g.position.set(C.x, C.y, C.z); g.rotation.y = C.a + Math.PI; st.add(g); const ln = st.strokes(g);
  const ball = new THREE.Mesh(sport.tint(new THREE.SphereGeometry(0.0375, 18, 12), 0xf2d21c), sport.sportMat), lamp = new THREE.Mesh(sport.tint(new THREE.SphereGeometry(0.07, 12, 8), 0xffffff), new THREE.MeshBasicMaterial({ color: 0xff3a2a })); ball.visible = false; ball.castShadow = true; st.add(ball); lamp.position.set(...W(0.42, 1.62, D - 0.35)); st.add(lamp);
  const bat = slugger(), UP = new THREE.Vector3(0, 1, 0), bd = new THREE.Vector3(); g.add(bat);
  function hold(k, act, ak) { // k along PATH: the bat there, both hands on it
    let i = 1; while (i < PATH.length - 1 && k > PATH[i][0]) i++; const A = PATH[i - 1], B = PATH[i], u = clamp((k - A[0]) / (B[0] - A[0]), 0, 1), aim = [ax * 0.4 + 0.12, ay, 0.35], hit = [-0.36, 0.3 + ay * 0.72, 0.24], h0 = A[1] || hit, h1 = B[1] || hit, tw2 = k === 0 ? Math.sin(tw * 3.1) * 0.05 : 0, dir = (q) => q || [aim[0] - hit[0], aim[1] - hit[1], aim[2] - hit[2]], n0 = dir(A[2]), n1 = dir(B[2]), l0 = Math.hypot(...n0), l1 = Math.hypot(...n1), P0 = [0, 1, 2].map((j) => h0[j] + (h1[j] - h0[j]) * u), Q = [0, 1, 2].map((j) => n0[j] / l0 * (1 - u) + n1[j] / l1 * u);
    bat.position.set(P0[0] * lefty, P0[1], -P0[2]); bd.set((Q[0] + tw2) * lefty, Q[1], -Q[2] - tw2).normalize(); bat.quaternion.setFromUnitVectors(UP, bd);
    const at2 = (s) => { const w = W(P0[0] * lefty + bd.x * s - 0.045 * lefty, P0[1] + bd.y * s - 0.02, P0[2] - bd.z * s); return { x: w[0], y: w[1], z: w[2] }; }; st.pose(act, ak, 1, 'none', { R: at2(0.03), L: at2(-0.09) });
  }
  const map = el('canvas', 'mg-park'), info = el('div', 'mg-bat'); map.width = 300; map.height = 230; ctx.body.append(map, info); map.hidden = info.hidden = true;
  let phase = 'setup', card = null, n = 0, N = 10, sp = SP[0], hits = [], ax = 0, ay = 0.85, t = 0, P = null, swing = -1, tw = 0, fly = null, lefty = 1;
  const stand = () => { const [a, , b] = W(-0.72 * lefty, 0, 0.12); st.placeMe(a, b, C.a - Math.PI / 2 * lefty); }, look = (r) => st.view(W(0.5 * lefty, 1.58, -1.98), W(-0.06, 0.95, 4), 58, r);
  stand(); look(0); hold(0, 'batUp', 0); menu();
  function menu() {
    phase = 'setup'; map.hidden = info.hidden = true; ball.visible = false; ln.begin().end(); ctx.keys('');
    card = st.setup(ctx, 'Batting cage', [{ id: 's', label: 'Pitches', i: 1, opts: SP }, { id: 'n', label: 'Round', i: 0, opts: [10, 15, 20].map((v) => ({ t: `${v} pitches`, v })) }], { go: `Step in · ${money(TOKEN)} token`, note: () => `Longest hit: ${best('batft') ?? '-'}${best('batft') ? ' ft' : ''} · best round: ${best('bat') ?? '-'}` }); card.p.then((v) => { card = null; if (!ctx.charge(TOKEN)) { ctx.say(`A token is ${money(TOKEN)}`, 'bad'); return menu(); } sfx.coin(); sp = SP.find((q) => q.v === v.s); N = v.n; n = 0; hits = []; map.hidden = info.hidden = false; helmet(true); draw(); next(1.6); ctx.keys('<kbd>Mouse</kbd> <kbd>Arrows</kbd> Move the bat <kbd>Click</kbd> / <kbd>Space</kbd> Swing'); ctx.say('Watch the light: green, and it throws', '', 3000); });
  }
  const helmet = (on) => { try { const ch = st.me().ch; import('../character.js').then((c) => c.setProp(ch, 'helmet', on && !ctx.closed)); } catch (e) {} };
  function next(wait) { if (n >= N) return over(); const q = sp.v === 'mix' ? SP[Math.floor(Math.random() * 3)] : sp; n++; phase = 'wait'; t = -wait; swing = -1; P = { ...q, T: q.T * (1 + gauss() * 0.02), x: gauss() * 0.13, y: 0.82 + gauss() * 0.13, hit: null, sw: null }; P.x = clamp(P.x, -0.26, 0.26); P.y = clamp(P.y, 0.55, 1.12); ball.visible = false; draw(); }
  const at = (u) => { const T = P.T, h = 0.5 * 9.8 * 0.42 * T * T; return [P.x * u + 0.04 * (1 - u), 1.42 + (P.y - 1.42) * u + 4 * u * (1 - u) * h * 0.5, (D - 0.7) * (1 - u) + 0.35 * u]; }; // (u 0 = out of the wheels, 1 = over the plate)
  const drift = () => { const k = 0.006 + drunk.lvl * 0.05; return [k * Math.sin(tw * 2.1), k * Math.sin(tw * 2.9 + 1)]; };
  function resolve() { // the bat goes through the zone
    const err = t - P.T, [ex, ey] = drift(), c = contact(err, P.x - ax - ex, P.y - ay - ey, P.mph, lefty); P.sw = err; if (!c) return; P.hit = c; const s = c.sp * Math.PI / 180, l = c.la * Math.PI / 180, v = c.ev * 0.447, from = at(Math.min(1.05, t / P.T)); fly = { p: from, v: [Math.sin(s) * Math.cos(l) * v, Math.sin(l) * v, Math.cos(s) * Math.cos(l) * v], net: false, t: 0 }; sfx.bat(c.q); phase = 'flight'; t = 0;
  }
  function done() {
    const h = P.hit; let res; if (!h) res = { r: P.sw === null ? 'Took it' : Math.abs(P.sw) > 0.085 ? (P.sw < 0 ? 'Early' : 'Late') : 'Missed it', ft: 0 }; else if (h.foul) res = { r: 'Foul', ft: 0, h }; else { const f = Math.round(h.ft), hr = f > wall(h.sp) && h.la > 15; res = { r: hr ? 'HOME RUN' : h.la > 50 ? 'Pop fly' : h.la < 4 ? 'Ground ball' : h.la < 22 ? 'Line drive' : f > 250 ? 'Deep fly' : 'Fly ball', ft: f, h, hr }; }
    res.k = P.k; hits.push(res); if (res.ft) { record('batft', res.ft); st.shout(ctx, res.hr ? 'HOME RUN!' : `${res.ft} FT`, res.hr ? `${res.ft} ft · ${Math.round(h.ev)} mph off the bat` : `${res.r} · ${Math.round(h.ev)} mph`, res.hr || res.ft > 250 ? 'good' : ''); res.hr && sfx.win(); } else st.shout(ctx, res.r.toUpperCase(), P.sw !== null && !h ? `${Math.round(Math.abs(P.sw) * 1000)} ms ${P.sw < 0 ? 'early' : 'late'}` : '', 'bad'); draw(); phase = 'after'; t = 0;
  }
  const score = () => Math.round(hits.reduce((a, h) => a + (h.ft + (h.hr ? 60 : 0)) * h.k, 0) / Math.max(1, hits.length));
  function over() {
    phase = 'over'; const s = score(), hr = hits.filter((h) => h.hr).length, far = Math.max(0, ...hits.map((h) => h.ft)), got = o.done?.(s, N) || {}; if (got.pay) ctx.paid(got.pay); draw(); ball.visible = false; ln.begin().end(); st.shout(ctx, String(s), 'Round score', got.pay ? 'good' : ''); ctx.say(`${hr} home run${hr === 1 ? '' : 's'}, longest ${far} ft${got.rec ? ' · best round yet' : ''}${got.pay ? ` · prize <b class="mg-money">${money(got.pay)}</b>` : ''}`, got.pay ? 'good' : ''); got.pay && sfx.jackpot(); ctx.keys('<kbd>Space</kbd> Another round <kbd>Esc</kbd> Leave'); swing = -1;
  }
  function draw() {
    const c = map.getContext('2d'), w = 300, h = 230, X = 150, Y = 214, k = 0.46; c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(6,14,10,.82)'; c.fillRect(0, 0, w, h); const pt = (sp2, ft) => { const a = sp2 * Math.PI / 180; return [X + Math.sin(a) * ft * k, Y - Math.cos(a) * ft * k]; };
    c.beginPath(); c.moveTo(X, Y); for (let a = -45; a <= 45; a += 3) c.lineTo(...pt(a, wall(a))); c.closePath(); c.fillStyle = '#2f7a35'; c.fill(); c.strokeStyle = '#ffd23f'; c.lineWidth = 3; c.stroke(); c.beginPath(); c.moveTo(X, Y); for (let a = -45; a <= 45; a += 5) c.lineTo(...pt(a, 150)); c.closePath(); c.fillStyle = '#a8703c'; c.fill(); c.beginPath(); [[0, 12], [45, 90], [0, 127], [-45, 90]].forEach(([a, f], i) => { const p = pt(a, f); i ? c.lineTo(...p) : c.moveTo(...p); }); c.closePath(); c.fillStyle = '#3b8a40'; c.fill();
    c.font = '700 13px "Barlow Condensed", Arial, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#fff'; for (const a of [-45, 0, 45]) { const p = pt(a, wall(a) + 22); c.fillText(wall(a).toFixed(0), clamp(p[0], 14, w - 14), p[1] + 4); }
    hits.forEach((q, i) => { if (!q.h || q.h.foul) return; const p = pt(q.h.sp, q.ft), l = i === hits.length - 1; if (l) { c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 2; c.beginPath(); c.moveTo(X, Y); c.lineTo(...p); c.stroke(); } c.fillStyle = q.hr ? '#ffd23f' : '#fff'; c.beginPath(); c.arc(p[0], p[1], l ? 5 : 3.4, 0, 7); c.fill(); });
    const hr = hits.filter((q) => q.hr).length; info.innerHTML = `<div><b>${phase === 'over' ? N : Math.min(n, N)}</b>/${N}<span>Pitch</span></div><div><b>${hr}</b><span>Homers</span></div><div><b>${Math.max(0, ...hits.map((q) => q.ft))}</b><span>Longest, ft</span></div><div><b>${score()}</b><span>Score</span></div>`;
  }
  const ctl = st.controls(ctx, { edgeY: false,
    move(mx, my, fine) { if (phase === 'setup' || phase === 'over') return; const k = fine ? 0.0004 : 0.0013; ax = clamp(ax + mx * k, -0.38, 0.38); ay = clamp(ay - my * k, 0.4, 1.3); },
    down() { if ((phase === 'pitch' || phase === 'wait') && swing < 0) { swing = 0; sfx.card(); } return false; } });
  return {
    get dbg() { return { phase, t, P, ax, ay, hits, aim: (x, y) => { ax = x; ay = y; } }; },
    frame(dt) {
      tw += dt; ctl.frame(dt); if (phase === 'setup') { hold(0, 'batUp', 0); return; } t += dt;
      if (phase === 'wait') { lamp.material.color.setHex(t > -0.55 ? 0x38ff5a : 0xff3a2a); if (t >= 0) { phase = 'pitch'; sfx.thud(); } }
      if (phase === 'pitch') { const u = t / P.T, p = at(Math.min(u, 1)); if (u > 1) p[2] -= (u - 1) * P.T * (D / P.T); ball.visible = true; ball.position.set(...W(...p)); ball.rotation.x += dt * 30; if (p[2] < -1.4) { ball.visible = false; sfx.rail(0.5); done(); } }
      if (swing >= 0) { const s0 = swing; swing += dt; if (s0 < REACH && swing >= REACH && phase === 'pitch') { const back = swing - REACH; t -= back; resolve(); if (phase === 'pitch') t += back; } hold(swing / REACH, 'batSwing', Math.min(1, swing < REACH ? 0.36 * swing / REACH : 0.36 + (swing - REACH) * 1.6)); if (swing > 0.9) swing = phase === 'wait' ? -1 : 0.9; }
      else hold(0, 'batUp', phase === 'pitch' ? Math.min(1, t / P.T * 1.3) : 0);
      if (phase === 'flight') { fly.t += dt; const f = fly; if (!f.net) { for (let i = 0; i < 3; i++) f.p[i] += f.v[i] * dt; f.v[1] -= 9.8 * dt; if (Math.abs(f.p[0]) > 1.95 || f.p[1] > 3.45 || f.p[2] > D + 0.4) { f.net = true; f.p[0] = clamp(f.p[0], -1.95, 1.95); f.p[1] = Math.min(3.45, f.p[1]); f.p[2] = Math.min(D + 0.4, f.p[2]); f.v = [-f.v[0] * 0.05, f.v[1] * 0.04, -f.v[2] * 0.05]; sfx.thud(); } else if (f.p[1] < 0.04) { f.p[1] = 0.04; f.v[1] = Math.abs(f.v[1]) * 0.4; f.v[2] *= 0.8; } } else { f.v[1] -= 9.8 * dt; for (let i = 0; i < 3; i++) f.p[i] += f.v[i] * dt; if (f.p[1] < 0.04) { f.p[1] = 0.04; f.v[1] = 0; f.v[0] *= 0.95; f.v[2] *= 0.95; } } ball.position.set(...W(...f.p)); if (fly.t > 0.75) done(); }
      if (phase === 'after' && t > 1.7) next(0.9 + Math.random() * 0.6);
      stand(); look(8); aim();
    },
    key(e) { if (card) return card.key(e); if (phase === 'over' && (e.code === 'Space' || e.key === 'Enter')) { menu(); return true; } return ctl.key(e); }, keyup(e) { ctl.keyup(e); },
    close() { ctl.off(); helmet(false); lamp.material.dispose(); },
  };
  function aim() { // the strike zone and the bat's sweet spot; on slow pitches where the ball will cross
    ln.begin(); if (phase === 'over' || phase === 'setup') { ln.end(); return; } const z = -0.35, y0 = 0.5, y1 = 1.12, hw = 0.24, c = 0xffffff; ln.up(-hw, y0, hw, y0, z, 0.006, c, 0.45).up(-hw, y1, hw, y1, z, 0.006, c, 0.45).up(-hw, y0, -hw, y1, z, 0.006, c, 0.45).up(hw, y0, hw, y1, z, 0.006, c, 0.45);
    const [ex, ey] = drift(), x = ax + ex, y = ay + ey, q = 0.075, col = P?.hit ? 0x7dff8a : 0xffd23f; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832, b = (i + 1) / 24 * 6.2832; ln.up(x + Math.cos(a) * q * 1.6, y + Math.sin(a) * q, x + Math.cos(b) * q * 1.6, y + Math.sin(b) * q, z + 0.01, 0.01, col, 1); } ln.up(x - 0.012, y, x + 0.012, y, z + 0.01, 0.02, col, 1);
    if (phase === 'pitch') { const u = t / P.T, a = clamp((u - (P.v === 'slow' ? 0.1 : P.v === 'med' ? 0.25 : 0.35)) * 3, 0, 0.85), r = 0.04 + 0.12 * Math.max(0, 1 - u); if (a > 0 && u < 1.05) for (let i = 0; i < 20; i++) { const p = i / 20 * 6.2832, s = (i + 1) / 20 * 6.2832; ln.up(P.x + Math.cos(p) * r, P.y + Math.sin(p) * r, P.x + Math.cos(s) * r, P.y + Math.sin(s) * r, z + 0.02, 0.006, 0xffffff, a); } }
    ln.end();
  }
}
