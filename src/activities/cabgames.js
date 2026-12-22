// The arcade's own video games, drawn on a 320 x 240 screen: Mayfly Plow (clear the hatch off the I-74 bridge at night)
// and River Rat Run (a rat, a levee, too many geese). Plain games: step(dt, input) and draw(g); input = { x, y (-1..1),
// a (just pressed), held }. src/minigames/cabinet.js plays them, and src/activities/arcade.js runs them by themselves
// (demo()) on every cabinet's screen while nobody's playing.
export const SW = 320, SH = 240;
const F = '900 {}px Impact, "Arial Black", sans-serif', f = (g, px) => { g.font = F.replace('{}', px); };
const txt = (g, t, x, y, px, c, al = 'center') => { f(g, px); g.textAlign = al; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(t, x + 1.5, y + 1.5); g.fillStyle = c; g.fillText(t, x, y); };
const R = (a, b) => a + Math.random() * (b - a), hearts = (g, n) => { for (let i = 0; i < 3; i++) { g.fillStyle = i < n ? '#ff3f5e' : '#3a2a3a'; const x = 300 - i * 15; g.beginPath(); g.moveTo(x, 14); g.arc(x - 3, 9, 3.4, 2.5, 6.1); g.arc(x + 3, 9, 3.4, 3.4, 7); g.fill(); g.fillRect(x - 1, 8, 2, 4); } };
const sfxOf = (s, n) => s.ev.push(n);

// ---------- Mayfly Plow ----------
// Four lanes of the bridge coming at you from above. Drifts of dead mayflies lie on the road: run the plow through them
// (bigger drifts, more points; the same lane again and again builds a streak). Stalled cars hurt. Swarms round the
// lamps splatter the windshield: wipers (the button), three tanks of washer fluid, a jug to pick up.
export class Plow {
  constructor() { this.name = 'MAYFLY PLOW'; this.help = '<kbd>◀</kbd><kbd>▶</kbd> steer &nbsp; <kbd>Space</kbd> wash the windshield'; this.reset(); }
  reset() { Object.assign(this, { t: 0, x: 160, lives: 3, score: 0, streak: 0, over: false, things: [], next: 0.4, d: 0, splat: 0, wash: 3, wipe: 0, inv: 0, ev: [], pop: [], sp: 92, swing: 0 }); this.fl = Array.from({ length: 46 }, () => ({ x: R(0, SW), y: R(0, SH), a: R(0, 6) })); }
  lane(i) { return 91 + i * 46; }
  step(dt, inp) {
    this.ev.length = 0; if (this.over) return; this.t += dt; this.sp = Math.min(235, 92 + this.t * 2.1); this.d += this.sp * dt; this.inv = Math.max(0, this.inv - dt);
    this.x = Math.max(76, Math.min(244, this.x + inp.x * 185 * dt)); this.swing += (inp.x - this.swing) * Math.min(1, dt * 9);
    if (inp.a && this.wash > 0 && this.splat > 0.08) { this.wash--; this.wipe = 0.7; sfxOf(this, 'wash'); }
    if (this.wipe > 0) { this.wipe -= dt; this.splat = Math.max(0, this.splat - dt * 1.9); }
    if ((this.next -= dt) <= 0) {
      const l = Math.floor(R(0, 4)), q = Math.random(), k = q < 0.6 ? 'drift' : q < 0.6 + Math.min(0.26, 0.1 + this.t * 0.004) ? 'car' : q < 0.95 ? 'swarm' : 'jug';
      const n = k === 'drift' ? 1 + Math.floor(R(0, 3)) : 1; for (let i = 0; i < n; i++) this.things.push({ k, x: this.lane(l) + R(-7, 7), y: -24 - i * 34, r: k === 'drift' ? R(9, 19) : k === 'swarm' ? 22 : 12, c: Math.floor(R(0, 4)), s: Math.random() * 9 });
      if (k === 'car' && this.t > 20 && Math.random() < 0.4) this.things.push({ k, x: this.lane((l + 2) % 4), y: -40, r: 12, c: Math.floor(R(0, 4)), s: 0 });
      this.next = R(0.35, 0.75) * (110 / this.sp + 0.35);
    }
    for (const o of this.things) {
      o.y += this.sp * dt * (o.k === 'swarm' ? 1.12 : 1); if (o.k === 'swarm') o.x += Math.sin(this.t * 3 + o.s) * 26 * dt; if (o.hit) continue; const dx = Math.abs(o.x - this.x), dy = o.y - 186;
      if (o.k === 'drift' && dy > -8 && dy < 14 && dx < 19 + o.r * 0.55) { o.hit = 1; this.streak++; const p = Math.round(o.r) * 5 * Math.min(5, 1 + Math.floor(this.streak / 6)); this.score += p; this.pop.push({ x: o.x, y: 176, t: 0.6, s: '+' + p, n: o.r }); sfxOf(this, 'plow'); }
      else if (o.k === 'swarm' && dy > -16 && dy < 30 && dx < 24) { o.hit = 1; this.splat = Math.min(1, this.splat + 0.42); sfxOf(this, 'splat'); }
      else if (o.k === 'jug' && dy > -10 && dy < 34 && dx < 24) { o.hit = 1; this.wash = Math.min(5, this.wash + 2); this.score += 100; this.pop.push({ x: o.x, y: 176, t: 0.8, s: 'WASHER +2' }); sfxOf(this, 'pick'); }
      else if (o.k === 'car' && !this.inv && dy > -28 && dy < 40 && dx < 25) { o.hit = 1; o.sm = 1; this.lives--; this.streak = 0; this.inv = 1.6; sfxOf(this, 'crash'); if (this.lives <= 0) { this.over = true; sfxOf(this, 'over'); } }
      if (o.k === 'drift' && o.y > 214 && !o.hit) { o.hit = 2; this.streak = 0; }
    }
    this.things = this.things.filter((o) => o.y < SH + 40 && !(o.hit === 1 && !o.sm)); for (const p of this.pop) { p.t -= dt; p.y -= 26 * dt; } this.pop = this.pop.filter((p) => p.t > 0);
  }
  draw(g) {
    g.fillStyle = '#04122c'; g.fillRect(0, 0, SW, SH); for (let i = 0; i < 16; i++) { const y = ((i * 41 + this.d * 0.5) % 270) - 15; g.fillStyle = i % 2 ? '#0a2a52' : '#0d3563'; g.fillRect(i % 2 ? 4 : 268, y, 46, 3); g.fillRect(i % 2 ? 274 : 12, y + 14, 30, 2); }
    g.fillStyle = '#2b2f36'; g.fillRect(62, 0, 196, SH); g.fillStyle = '#c9ced4'; g.fillRect(62, 0, 5, SH); g.fillRect(253, 0, 5, SH);
    const o = this.d % 40; g.fillStyle = '#e8e2c8'; for (let i = -1; i < 7; i++) for (let l = 1; l < 4; l++) g.fillRect(66 + l * 46.5, i * 40 + o, 3, 18);
    for (let i = -1; i < 3; i++) { const y = i * 130 + (this.d % 130); for (const s of [0, 1]) { const x = s ? 262 : 58; g.fillStyle = '#8a94a0'; g.fillRect(x - 2, y, 4, 34); const q = g.createRadialGradient(x, y, 2, x, y, 42); q.addColorStop(0, 'rgba(255,236,170,.75)'); q.addColorStop(1, 'rgba(255,220,120,0)'); g.fillStyle = q; g.fillRect(x - 42, y - 42, 84, 84); } }
    for (const t of this.things) {
      if (t.k === 'drift') { if (t.hit === 1) continue; g.fillStyle = '#6a5a34'; g.beginPath(); g.ellipse(t.x, t.y, t.r * 1.25, t.r * 0.7, 0, 0, 7); g.fill(); g.fillStyle = '#b8a468'; for (let i = 0; i < 9; i++) g.fillRect(t.x + Math.sin(i * 2.3 + t.s) * t.r, t.y + Math.cos(i * 3.1 + t.s) * t.r * 0.5, 4, 1.6); }
      else if (t.k === 'car') { const c = ['#d8323a', '#2a7fe0', '#e8e8ec', '#3fae5a'][t.c]; g.fillStyle = '#0a0a0e'; g.fillRect(t.x - 15, t.y - 17, 4, 9); g.fillRect(t.x + 11, t.y - 17, 4, 9); g.fillRect(t.x - 15, t.y + 9, 4, 9); g.fillRect(t.x + 11, t.y + 9, 4, 9); g.fillStyle = c; g.fillRect(t.x - 13, t.y - 23, 26, 46); g.fillStyle = '#16202c'; g.fillRect(t.x - 10, t.y - 12, 20, 8); g.fillRect(t.x - 10, t.y + 10, 20, 6); g.fillStyle = Math.sin(this.t * 14) > 0 ? '#ffb020' : '#5a3a10'; for (const [a, b] of [[-13, 19], [9, 19], [-13, -23], [9, -23]]) g.fillRect(t.x + a, t.y + b, 4, 4); if (t.sm) for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(200,200,200,.5)'; g.beginPath(); g.arc(t.x + Math.sin(this.t * 5 + i) * 9, t.y - 20 - i * 7, 5 + i * 2, 0, 7); g.fill(); } }
      else if (t.k === 'swarm') { g.fillStyle = '#f2e6b0'; for (let i = 0; i < 22; i++) { const a = i * 2.4 + this.t * (2 + (i % 3)), r = t.r * (0.3 + (i % 5) * 0.17); g.fillRect(t.x + Math.cos(a) * r, t.y + Math.sin(a) * r, 3, 1.6); g.fillRect(t.x + Math.cos(a) * r + 1, t.y + Math.sin(a) * r - 1.5, 1.4, 4); } }
      else { g.fillStyle = '#2ee6ff'; g.fillRect(t.x - 7, t.y - 9, 14, 18); g.fillStyle = '#fff'; g.fillRect(t.x - 3, t.y - 14, 6, 5); g.fillRect(t.x - 5, t.y - 3, 10, 6); }
    }
    if (!(this.inv && Math.floor(this.t * 14) % 2)) { g.save(); g.translate(this.x, 200); g.rotate(this.swing * 0.12); g.fillStyle = '#0a0a0e'; for (const s of [-1, 1]) for (const y of [-6, 16]) g.fillRect(s * 15 - 3, y, 6, 12); g.fillStyle = '#f08a1a'; g.fillRect(-13, -12, 26, 42); g.fillStyle = '#c86a0a'; g.fillRect(-11, 10, 22, 19); g.fillStyle = '#6a5a34'; g.fillRect(-9, 12, 18, 14); g.fillStyle = '#9fdcff'; g.fillRect(-10, -7, 20, 8); g.fillStyle = Math.sin(this.t * 9) > 0 ? '#ffe14a' : '#8a5a10'; g.fillRect(-4, 3, 8, 4); g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(-23, -16); g.lineTo(23, -20); g.lineTo(22, -12); g.lineTo(-22, -9); g.fill(); g.restore(); }
    const h = g.createLinearGradient(0, 60, 0, 185); h.addColorStop(0, 'rgba(255,250,210,0)'); h.addColorStop(1, 'rgba(255,250,210,.2)'); g.fillStyle = h; g.beginPath(); g.moveTo(this.x - 10, 184); g.lineTo(this.x - 44, 60); g.lineTo(this.x + 44, 60); g.lineTo(this.x + 10, 184); g.fill();
    g.fillStyle = '#efe4a8'; for (const b of this.fl) { b.x = (b.x + Math.sin(this.t * 2 + b.a) * 0.7 + SW) % SW; b.y = (b.y + 1.1) % SH; g.fillRect(b.x, b.y, 2, 1); }
    for (const p of this.pop) txt(g, p.s, p.x, p.y, 15, '#ffe14a');
    if (this.splat > 0) { g.fillStyle = `rgba(210,196,120,${0.75 * Math.min(1, this.splat * 1.4)})`; for (let i = 0; i < Math.round(this.splat * 90); i++) { const x = (i * 73.7) % SW, y = 20 + ((i * 41.3) % 200); g.beginPath(); g.ellipse(x, y, 5 + (i % 5) * 2.4, 3 + (i % 4) * 1.6, i, 0, 7); g.fill(); } }
    if (this.wipe > 0) { g.strokeStyle = 'rgba(10,10,14,.9)'; g.lineWidth = 6; const a = -Math.PI / 2 + Math.sin(this.wipe * 13) * 1.1; for (const x of [90, 230]) { g.beginPath(); g.moveTo(x, 240); g.lineTo(x + Math.cos(a) * 210, 240 + Math.sin(a) * 210); g.stroke(); } }
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, SW, 20); txt(g, String(this.score).padStart(6, '0'), 6, 10, 15, '#fff', 'left'); if (this.streak > 5) txt(g, `x${Math.min(5, 1 + Math.floor(this.streak / 6))}`, 96, 10, 14, '#ffe14a'); for (let i = 0; i < this.wash; i++) { g.fillStyle = '#2ee6ff'; g.fillRect(132 + i * 11, 4, 7, 12); } hearts(g, this.lives);
  }
  demo() { let x = 0, best = 1e9; for (const o of this.things) if (o.k === 'car' && o.y > 40 && o.y < 200 && Math.abs(o.x - this.x) < 34) return { x: this.x > 160 === (o.x < 240 && this.x > o.x) ? 1 : this.x > o.x && this.x < 232 ? 1 : -1, y: 0, a: false }; for (const o of this.things) if (o.k === 'drift' && !o.hit && o.y < 180 && 180 - o.y < best) { best = 180 - o.y; x = Math.abs(o.x - this.x) < 5 ? 0 : Math.sign(o.x - this.x); } return { x, y: 0, a: this.splat > 0.4 }; }
}

// ---------- River Rat Run ----------
// The levee runs on for ever: jump the geese, bollards and gaps, duck under the anchors and gulls, grab the cheese curds.
export class Rat {
  constructor() { this.name = 'RIVER RAT RUN'; this.help = '<kbd>Space</kbd> jump (again in the air) &nbsp; <kbd>▼</kbd> duck'; this.reset(); }
  reset() { Object.assign(this, { t: 0, y: 0, vy: 0, jumps: 0, duck: false, d: 0, sp: 118, lives: 3, score: 0, curds: 0, over: false, obs: [], cur: [], next: 1.4, inv: 0, ev: [], pop: [], hole: false }); }
  step(dt, inp) {
    this.ev.length = 0; if (this.over) return; this.t += dt; this.sp = Math.min(290, 118 + this.t * 2.5); this.d += this.sp * dt; this.inv = Math.max(0, this.inv - dt); this.score = Math.floor(this.d / 8) + this.curds * 25;
    const over = this.obs.some((o) => o.k === 'gap' && 70 > o.x + 3 && 58 < o.x + o.w - 3);
    this.duck = inp.y > 0.4 && this.y <= 0 && !over; if (inp.y > 0.4 && this.y > 0) this.vy -= 900 * dt;
    if (inp.a && this.jumps < 2) { this.vy = this.jumps ? 215 : 250; this.jumps++; sfxOf(this, 'jump'); }
    this.vy -= (inp.held && this.vy > 0 ? 520 : 780) * dt; this.y += this.vy * dt; if (this.y <= 0 && !over && !this.hole) { this.y = 0; this.vy = 0; this.jumps = 0; } else if (this.y < 0) this.hole = true;
    if (this.y < -34) { this.hole = false; this.y = 60; this.vy = 60; this.jumps = 1; this.hurt('splash'); for (const o of this.obs) if (o.k === 'gap') o.x -= 90; }
    if ((this.next -= dt) <= 0) {
      const q = Math.random(), k = q < 0.3 ? 'goose' : q < 0.5 ? 'post' : q < 0.7 ? 'gap' : q < 0.87 ? 'gull' : 'anchor', w = { goose: 20, post: 13, gap: R(34, 34 + this.sp * 0.16), gull: 22, anchor: 18 }[k]; this.obs.push({ k, x: SW + 20, w, s: R(0, 6) });
      if (Math.random() < 0.7) for (let i = 0; i < 4; i++) this.cur.push({ x: SW + 14 + i * 15 + (k === 'gap' ? 0 : 60), y: k === 'gap' || Math.random() < 0.5 ? 44 + Math.sin(i / 3 * 3.14) * 22 : 12 }); this.next = R(0.75, 1.35) * (150 / this.sp + 0.35);
    }
    for (const o of this.obs) { o.x -= this.sp * dt * (o.k === 'gull' ? 1.25 : 1); if (this.inv || o.k === 'gap' || this.hole) continue; if (76 > o.x + 3 && 52 < o.x + o.w - 3) { const h = this.duck ? 13 : 25, lo = o.k === 'gull' ? 19 + Math.sin(this.t * 5 + o.s) * 3 : o.k === 'anchor' ? 17 : 0, hi = o.k === 'goose' ? 25 : o.k === 'post' ? 20 : o.k === 'gull' ? 34 : 200; if (this.y + h > lo && this.y < hi - 3) this.hurt('honk'); } }
    for (const c of this.cur) { c.x -= this.sp * dt; if (!c.got && Math.abs(c.x - 64) < 14 && Math.abs(c.y - this.y - 10) < 19) { c.got = true; this.curds++; this.pop.push({ x: 64, y: 180 - c.y, t: 0.5, s: '+25' }); sfxOf(this, 'pick'); } }
    this.obs = this.obs.filter((o) => o.x > -90); this.cur = this.cur.filter((c) => c.x > -10 && !c.got); for (const p of this.pop) { p.t -= dt; p.y -= 30 * dt; } this.pop = this.pop.filter((p) => p.t > 0);
  }
  hurt(s) { this.lives--; this.inv = 1.5; sfxOf(this, s); if (this.lives <= 0) { this.over = true; sfxOf(this, 'over'); } }
  draw(g) {
    const s = g.createLinearGradient(0, 0, 0, 150); s.addColorStop(0, '#3a1060'); s.addColorStop(0.6, '#e8553a'); s.addColorStop(1, '#ffc24a'); g.fillStyle = s; g.fillRect(0, 0, SW, 160); g.fillStyle = '#ffe88a'; g.beginPath(); g.arc(230, 104, 26, 0, 7); g.fill();
    g.fillStyle = '#6a2350'; for (let i = 0; i < 12; i++) { const x = ((i * 47 - this.d * 0.12) % 564 + 564) % 564 - 60, h = 24 + ((i * 29) % 40); g.fillRect(x, 142 - h, 30, h); if (i % 4 === 1) { g.fillRect(x + 11, 122 - h, 8, 22); } }
    g.fillStyle = '#1f5a7a'; g.fillRect(0, 140, SW, 34); g.fillStyle = '#ffb85a'; for (let i = 0; i < 18; i++) g.fillRect(((i * 53 - this.d * 0.3) % 380 + 380) % 380 - 30, 143 + ((i * 7) % 24), 16, 1.4);
    { const x = ((-this.d * 0.22) % 620 + 620) % 620 - 180; g.fillStyle = '#2a1a30'; g.fillRect(x, 142, 150, 10); g.fillStyle = '#4a2a48'; for (let i = 0; i < 4; i++) g.fillRect(x + 6 + i * 26, 135, 22, 8); g.fillStyle = '#f2eadb'; g.fillRect(x + 118, 122, 24, 20); g.fillStyle = '#2a1a30'; g.fillRect(x + 126, 114, 4, 9); }
    const G = 180, gaps = this.obs.filter((o) => o.k === 'gap'); g.fillStyle = '#4f9a3c'; g.fillRect(0, G, SW, 7); g.fillStyle = '#5a4636'; g.fillRect(0, G + 7, SW, 60); g.fillStyle = '#6e5846'; for (let i = -1; i < 12; i++) for (let j = 0; j < 4; j++) g.fillRect(i * 32 - (this.d % 32) + (j % 2) * 16, G + 10 + j * 13, 28, 10);
    for (const o of gaps) { g.fillStyle = '#174a68'; g.fillRect(o.x, G, o.w, 60); g.fillStyle = '#7fd0f0'; for (let i = 0; i < 4; i++) g.fillRect(o.x + ((i * 19 + this.t * 20) % Math.max(4, o.w - 10)), G + 30 + i * 7, 9, 1.6); }
    for (const c of this.cur) { const y = G - c.y - 6 + Math.sin(this.t * 6 + c.x * 0.05) * 1.5; g.fillStyle = '#ffd23f'; g.beginPath(); g.ellipse(c.x, y, 6, 4.4, 0.4, 0, 7); g.fill(); g.fillStyle = '#fff3b0'; g.fillRect(c.x - 3, y - 2.6, 3, 1.6); }
    for (const o of this.obs) { const x = o.x, m = x + o.w / 2;
      if (o.k === 'goose') { g.fillStyle = '#e8762a'; g.fillRect(m - 3, G - 5, 2, 5); g.fillRect(m + 3, G - 5, 2, 5); g.fillStyle = '#8a7458'; g.beginPath(); g.ellipse(m + 1, G - 10, 10, 6.5, -0.1, 0, 7); g.fill(); g.fillStyle = '#16140f'; g.fillRect(m - 8, G - 25, 4, 15); g.beginPath(); g.ellipse(m - 7, G - 25, 5, 3.4, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(m - 7, G - 25, 3, 3); g.fillStyle = '#16140f'; g.fillRect(m - 14, G - 25.4, 4, 2); }
      else if (o.k === 'post') { g.fillStyle = '#2a2a30'; g.fillRect(x + 2, G - 18, 9, 18); g.fillRect(x, G - 21, 13, 5); g.fillStyle = '#ffd23f'; g.fillRect(x + 2, G - 12, 9, 3); }
      else if (o.k === 'gull') { const y = G - 27 - Math.sin(this.t * 5 + o.s) * 3, w = Math.sin(this.t * 14) * 7; g.fillStyle = '#f4f4f6'; g.beginPath(); g.ellipse(m, y, 9, 4.4, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(m - 3, y); g.lineTo(m + 3, y - 10 - w); g.lineTo(m + 7, y); g.fill(); g.fillStyle = '#e8a02a'; g.fillRect(m - 13, y - 1, 5, 2.4); g.fillStyle = '#111'; g.fillRect(m - 7, y - 2, 2, 2); }
      else if (o.k === 'anchor') { g.strokeStyle = '#8a94a0'; g.lineWidth = 3; g.setLineDash([5, 3]); g.beginPath(); g.moveTo(m, 20); g.lineTo(m, G - 46); g.stroke(); g.setLineDash([]); g.strokeStyle = '#3a4048'; g.lineWidth = 5; g.beginPath(); g.moveTo(m, G - 48); g.lineTo(m, G - 22); g.moveTo(m + 11, G - 34); g.arc(m, G - 32, 11, 0, 3.14); g.stroke(); } }
    if (!(this.inv && Math.floor(this.t * 14) % 2)) { g.save(); g.translate(64, G - this.y - (this.duck ? 6 : 10)); g.scale(1, this.duck ? 0.62 : 1); const r = this.y > 0 ? 0 : Math.sin(this.t * 22); g.strokeStyle = '#e09aa4'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-11, 3); g.quadraticCurveTo(-23, 2 + r * 4, -27, -7); g.stroke(); g.fillStyle = '#5a504a'; for (const [a, k] of [[-7, r], [6, -r]]) g.fillRect(a + k * 4, 6, 4, 5); g.fillStyle = '#9a8e86'; g.beginPath(); g.ellipse(0, 1, 13, 8, -0.1, 0, 7); g.fill(); g.beginPath(); g.ellipse(13, -4, 8, 6, 0.2, 0, 7); g.fill(); g.beginPath(); g.arc(9, -11, 4.4, 0, 7); g.fill(); g.fillStyle = '#e09aa4'; g.beginPath(); g.arc(9, -11, 2.6, 0, 7); g.fill(); g.fillRect(20, -4, 3, 3); g.fillStyle = '#111'; g.fillRect(14, -7, 2.6, 2.6); g.fillStyle = '#d8202e'; g.fillRect(1, -8, 7, 6); g.beginPath(); g.moveTo(3, -8); g.lineTo(-13, -12 + r * 2); g.lineTo(-11, -5); g.lineTo(3, -4); g.fill(); g.restore(); }
    for (const p of this.pop) txt(g, p.s, p.x + 20, p.y, 13, '#fff');
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, SW, 20); txt(g, String(this.score).padStart(6, '0'), 6, 10, 15, '#fff', 'left'); g.fillStyle = '#ffd23f'; g.beginPath(); g.ellipse(122, 10, 6, 4.4, 0.4, 0, 7); g.fill(); txt(g, String(this.curds), 142, 10, 14, '#ffd23f'); hearts(g, this.lives);
  }
  demo() { let a = false, y = 0; for (const o of this.obs) { const d = o.x - 76; if (o.k === 'anchor' && d < 26 && o.x + o.w > 44) y = 1; else if (o.k === 'gull' && d < 30 && o.x + o.w > 44) y = 1; else if (o.k !== 'anchor' && o.k !== 'gull' && d > -8 && d < 14 + this.sp * 0.07 && this.y <= 0) a = true; else if (o.k === 'gap' && this.y > 0 && this.vy < -40 && this.y < 26 && this.jumps < 2 && o.x < 64 && o.x + o.w > 60) a = true; } return { x: 0, y, a, held: true }; }
}

// what runs on the cabinets' screens: each game playing itself, its title now and then
export function title(g, s, sub, t) { g.fillStyle = 'rgba(4,2,20,.62)'; g.fillRect(0, 70, SW, 96); txt(g, s, 160, 104, 36, '#ffe14a'); if (Math.sin(t * 5) > -0.3) txt(g, sub, 160, 142, 18, '#fff'); }
export function roodCard(g, t) { // James Roodhouse Town 5's own card (the game itself is src/story/screens.js)
  g.fillStyle = '#2f7a35'; g.fillRect(0, 0, SW, SH); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { g.fillStyle = ['#b86a4a', '#8a8f9a', '#c9a86a', '#6a7fa8'][(i + j * 3) % 4]; g.fillRect(18 + i * 84, 14 + j * 84, 48, 48); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(18 + i * 84, 50 + j * 84, 48, 12); } g.fillStyle = '#4a4c52'; for (let i = 0; i < 4; i++) g.fillRect(72 + i * 84 - 0, 0, 22, SH); for (let j = 0; j < 2; j++) g.fillRect(0, 68 + j * 84, SW, 22);
  g.fillStyle = '#ffd23f'; for (let i = 0; i < 12; i++) g.fillRect(((i * 32 + 6) % SW), 78, 14, 2); const x = (t * 90) % 400 - 40; for (const [dx, c] of [[0, '#ff7f00'], [-60, '#f4f4f8']]) { g.fillStyle = '#111'; g.fillRect(x + dx - 13, 71, 26, 16); g.fillStyle = c; g.fillRect(x + dx - 14, 73, 28, 12); g.fillStyle = '#182028'; g.fillRect(x + dx - 4, 74, 8, 10); if (dx) { g.fillStyle = Math.sin(t * 18) > 0 ? '#e02020' : '#2040e0'; g.fillRect(x + dx - 2, 75, 4, 8); } } for (let i = 0; i < 5; i++) txt(g, '$', 40 + i * 62, 160 + Math.sin(t * 3 + i) * 3, 18, '#7CFC00');
}
