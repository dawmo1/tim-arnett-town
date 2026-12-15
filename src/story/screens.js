// Things shown on a TV in story mode (docs/story.md, Mission 2), drawn on a canvas in a TV frame over the game:
//  - tvFootage(): the local news helicopter shot of Tim's black pickup outrunning the cops and the Segway mall guards
//    (shown under a cut-scene, so its subtitles stay on top)
//  - roodhouse(secs): "James Roodhouse Town 5", a short playable knock-off of this game on Flynn's TV: WASD / arrows
//    drive, grab the cash bags, keep away from the cop; Esc quits early. Resolves when it's over.
// While the game is up, the game's own keys are held (capture listeners, like the cut-scenes).
// Both can draw on a TV in the world instead (screenMesh(): Tim's living-room TV, the one on Flynn's wall), with
// { world: true }: nothing over the game then but the keys hint (2026-12-13: the floating TV frame looked wrong).
import * as THREE from 'three';
let box = null, cv = null, g = null, raf = 0, keys = new Set(), playing = null, grab = false;
let wcv = null, wg = null, wtex = null, hint = null, world = false;
const texUp = () => { if (world && wtex) wtex.needsUpdate = true; };
// a flat TV: black bezel, the screen on its front (+z), w x h metres
export function screenMesh(w = 1.6, h = 0.9) {
  if (!wcv) {
    wcv = Object.assign(document.createElement('canvas'), { width: 640, height: 360 }); wg = wcv.getContext('2d');
    wg.fillStyle = '#05070a'; wg.fillRect(0, 0, 640, 360);
    wtex = new THREE.CanvasTexture(wcv); wtex.colorSpace = THREE.SRGBColorSpace;
  }
  const grp = new THREE.Group();
  const bez = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.05), new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.4 }));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: wtex, toneMapped: false }));
  scr.position.z = 0.027; grp.add(bez, scr);
  return grp;
}
// the texture the world screens show (a TV in a player's own place plays the game on it too: main.js playTvGame)
export function gameTex() { if (!wcv) screenMesh(); return wtex; }
function showHint(text) {
  if (!hint) { hint = Object.assign(document.createElement('div'), { id: 'storyTvHint' }); document.body.append(hint); }
  hint.textContent = text; hint.hidden = !text;
}

function dom(cls) {
  if (!box) {
    box = Object.assign(document.createElement('div'), { id: 'storyTv' });
    box.innerHTML = '<div class="tvBezel"><canvas width="640" height="360"></canvas><div class="tvBrand">ROOKCO</div></div><div class="tvHint"></div>';
    document.body.append(box); box.hidden = true;
  }
  cv = box.querySelector('canvas'); g = cv.getContext('2d');
  box.className = cls; box.hidden = false;
  box.querySelector('.tvHint').textContent = cls === 'game' ? 'WASD / arrows: drive  ·  Esc: quit' : ''; // (on the screen's frame, not under it)
}
let closed = 0;
export const closedAt = () => closed; // (story index.js ownsEsc)
function hide() {
  cancelAnimationFrame(raf); raf = 0;
  if ((box && !box.hidden) || grab) closed = performance.now();
  if (box) box.hidden = true;
  if (hint) hint.hidden = true;
  if (world && wg) { wg.setTransform(1, 0, 0, 1, 0, 0); wg.fillStyle = '#05070a'; wg.fillRect(0, 0, 640, 360); texUp(); } // (switched off)
  playing = null; keys.clear(); grab = false; world = false;
}

// ---------- the news footage ----------
export function tvFootage(o = {}) {
  if (o.world && wcv) { world = true; cv = wcv; g = wg; } else { world = false; dom('news'); cv.width = 640; cv.height = 360; }
  const t0 = performance.now();
  const draw = () => {
    const t = (performance.now() - t0) / 1000, W = 640, H = 360;
    // the helicopter's view: a grid of streets sliding under it, tilted, with the camera shake of a long lens
    g.save();
    g.fillStyle = '#5d7a46'; g.fillRect(0, 0, W, H);
    g.translate(W / 2 + Math.sin(t * 1.7) * 6, H / 2 + Math.cos(t * 1.3) * 4); g.rotate(-0.35 + Math.sin(t * 0.4) * 0.03);
    const sy = (t * 140) % 160, sx = 0; // (the helicopter tracks the pickup straight down its street: a sideways drift used to slide the cars across the blocks, through houses)
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { // blocks: lawns, roofs, driveways
      const bx = i * 160 - sx, by = j * 160 + sy;
      g.fillStyle = (i * 7 + j * 3) % 3 ? '#6b8a4e' : '#58743f'; g.fillRect(bx + 22, by + 22, 116, 116);
      for (let k = 0; k < 4; k++) { g.fillStyle = ['#8d8a86', '#6f5a4b', '#a39b90', '#5b5f66'][(i + j + k + 12) % 4]; g.fillRect(bx + 30 + (k % 2) * 58, by + 30 + Math.floor(k / 2) * 58, 42, 38); }
    }
    g.fillStyle = '#3d3f43';
    for (let i = -6; i <= 6; i++) { g.fillRect(i * 160 - sx - 17, -1000, 34, 2000); g.fillRect(-1000, i * 160 + sy - 17, 2000, 34); }
    g.fillStyle = '#d9c25a'; for (let y = -1000; y < 1000; y += 30) g.fillRect(-sx - 1, y + (sy % 30), 2, 14); // the centre line of the road they're on
    // Tim's pickup, weaving
    const wob = Math.sin(t * 2.3) * 4; // (stays inside the 34 px road: car 14 wide)
    car(wob, -10, '#111', 14, 28, t);
    // two cruisers behind it, lights going, and three Segways well behind them
    car(Math.sin(t * 2.3 - 0.8) * 4, 46, '#f2f2f2', 13, 27, t, true);
    car(Math.sin(t * 2.3 - 1.4) * 4 + 2, 92, '#f2f2f2', 13, 27, t, true);
    for (let k = 0; k < 3; k++) { const y = 150 + k * 22 + Math.sin(t * 3 + k) * 4, x = -9 + k * 9; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 3.5, 0, 6.3); g.fill(); g.fillStyle = '#222'; g.fillRect(x - 4, y + 3, 8, 3); }
    g.restore();
    // the spotlight's falloff and scan lines
    const vg = g.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, 380); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(0,0,0,.12)'; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
    // the station's graphics
    g.fillStyle = '#c4161c'; g.fillRect(18, 16, 58, 24); g.fillStyle = '#fff'; g.font = 'bold 17px Arial'; g.fillText('LIVE', 27, 34);
    if (Math.floor(t * 2) % 2) { g.beginPath(); g.arc(88, 28, 5, 0, 6.3); g.fillStyle = '#ff3b3b'; g.fill(); }
    g.fillStyle = 'rgba(10,30,80,.85)'; g.fillRect(W - 128, 14, 112, 30); g.fillStyle = '#fff'; g.font = 'bold 18px Arial'; g.fillText('QUAD 7', W - 116, 35);
    g.fillStyle = '#ffcc00'; g.font = 'bold 11px Arial'; g.fillText('NEWS', W - 50, 35);
    g.fillStyle = 'rgba(160,0,0,.92)'; g.fillRect(0, H - 76, W, 30); g.fillStyle = '#fff'; g.font = 'bold 17px Arial'; g.fillText('BREAKING: STOLEN PICKUP LEADS POLICE, MALL SECURITY ON CHASE', 14, H - 55);
    g.fillStyle = 'rgba(10,20,50,.92)'; g.fillRect(0, H - 46, W, 26); g.fillStyle = '#ddd'; g.font = '14px Arial';
    const tick = 'SKY 7 OVER MOLINE  •  SUSPECT DESCRIBED AS A HEAVY-SET TEEN IN A TRAP TEAM SHIRT  •  SOUTHPARK MALL COLOGNE STORE "CLEANED OUT"  •  SEGWAY GUARDS "GAVE IT EVERYTHING"  •  ';
    g.fillText(tick + tick, 14 - ((t * 70) % g.measureText(tick).width), H - 28);
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, H - 20, W, 20); g.fillStyle = '#ccc'; g.font = '12px Arial'; g.fillText('SKY 7 HD   4:12 PM   41°', 14, H - 6);
    texUp();
    raf = requestAnimationFrame(draw);
  };
  function car(x, y, col, w, l, t, cop = false) {
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x - w / 2 + 3, y - l / 2 + 3, w, l);
    g.fillStyle = col; g.fillRect(x - w / 2, y - l / 2, w, l);
    g.fillStyle = cop ? '#111' : '#333'; g.fillRect(x - w / 2 + 2, y - l / 2 + 5, w - 4, 6);
    if (!cop) { g.fillStyle = '#2a2a2a'; g.fillRect(x - w / 2 + 2, y + 2, w - 4, l / 2 - 4); } // (the pickup's bed)
    else { const on = Math.floor(t * 8) % 2; g.fillStyle = on ? '#ff2020' : '#2050ff'; g.fillRect(x - w / 2 + 1, y - 2, w / 2 - 1, 3); g.fillStyle = on ? '#2050ff' : '#ff2020'; g.fillRect(x, y - 2, w / 2 - 1, 3); }
  }
  cancelAnimationFrame(raf); draw();
  return hide;
}

// ---------- James Roodhouse Town 5 ----------
const BLOCK = 60, MAP = 12; // a 12 x 12 grid of blocks, 60 px each, streets between them
// the mock game's cop on the street grid: street centre lines run at i * BLOCK + 8 (i = 0..MAP)
function copStep(c, s, step) {
  const line = (p) => Math.round((p - 8) / BLOCK), at = (i) => i * BLOCK + 8;
  const ix = line(c.x), iy = line(c.y), nx = at(ix), ny = at(iy);
  const key = ix + ',' + iy;
  if (Math.abs(c.x - nx) <= step + 0.5 && Math.abs(c.y - ny) <= step + 0.5 && c.node !== key) { // a corner: pick the way
    c.x = nx; c.y = ny; c.node = key;
    const tx = s.x - c.x, ty = s.y - c.y, ways = [];
    const hx = [Math.sign(tx) || 1, 0], hy = [0, Math.sign(ty) || 1];
    if (Math.abs(tx) >= Math.abs(ty)) ways.push(hx, hy); else ways.push(hy, hx);
    ways.push([-ways[1][0], -ways[1][1]], [-ways[0][0], -ways[0][1]]);
    const ok = ([dx, dy]) => ix + dx >= 0 && ix + dx <= MAP && iy + dy >= 0 && iy + dy <= MAP && !(dx === -c.dx && dy === -c.dy && (Math.abs(tx) > 20 || Math.abs(ty) > 20));
    const w = ways.find(ok) || ways[0]; c.dx = w[0]; c.dy = w[1];
  }
  // on the same street as you and close: straight at you along it
  if (c.dy === 0 && Math.abs(s.y - c.y) < 10 && Math.sign(s.x - c.x) !== c.dx && Math.abs(s.x - c.x) < BLOCK) c.dx = -c.dx;
  if (c.dx === 0 && Math.abs(s.x - c.x) < 10 && Math.sign(s.y - c.y) !== c.dy && Math.abs(s.y - c.y) < BLOCK) c.dy = -c.dy;
  c.x += c.dx * step; c.y += c.dy * step;
  if (c.dx === 0) c.x = nx; if (c.dy === 0) c.y = ny; // (keeps to the lane)
}
export function roodhouse(secs = 60, o = {}) {
  if (o.world && wcv) { world = true; cv = wcv; g = wg; showHint('WASD / arrows: drive   ·   Esc: quit'); }
  else { world = false; dom('game'); cv.width = 480; cv.height = 270; }
  grab = true;
  return new Promise((resolve) => {
    const s = { t: 0, x: BLOCK * 5 + 8, y: BLOCK * 5 + 30, h: 0, v: 0, cash: 0, bags: [], cop: { x: BLOCK * 8 + 8, y: BLOCK * 8 + 8, dx: 0, dy: 0, node: '' }, wanted: 0, msg: 'JAMES ROODHOUSE TOWN 5', msgT: 3.2, last: performance.now(), acc: 0, over: false };
    const road = (p) => { const m = ((p % BLOCK) + BLOCK) % BLOCK; return m < 16; };
    const onRoad = (x, y) => (road(x) || road(y)) && x > 0 && y > 0 && x < BLOCK * MAP && y < BLOCK * MAP;
    const bag = () => { const i = 1 + Math.floor(Math.random() * (MAP - 2)), j = 1 + Math.floor(Math.random() * (MAP - 2)); return Math.random() < 0.5 ? { x: i * BLOCK + 8, y: j * BLOCK + 20 + Math.random() * 30 } : { x: i * BLOCK + 20 + Math.random() * 30, y: j * BLOCK + 8 }; };
    for (let i = 0; i < 6; i++) s.bags.push(bag());
    const glitch = Array.from({ length: 9 }, () => ({ x: Math.random() * BLOCK * MAP, y: Math.random() * BLOCK * MAP }));
    playing = () => { s.over = true; };
    const done = () => { if (s.over === 'done') return; s.over = 'done'; hide(); resolve(s.cash); };
    const frame = () => {
      const now = performance.now(), dt = Math.min(0.1, (now - s.last) / 1000); s.last = now; s.t += dt; s.acc += dt;
      if (s.over || s.t > secs) { done(); return; }
      const k = (a, b) => keys.has(a) || keys.has(b);
      if (s.msgT > 0) s.msgT -= dt;
      else {
        // tank controls, badly tuned on purpose
        if (k('KeyA', 'ArrowLeft')) s.h -= dt * 3.2;
        if (k('KeyD', 'ArrowRight')) s.h += dt * 3.2;
        s.v += ((k('KeyW', 'ArrowUp') ? 150 : 0) - (k('KeyS', 'ArrowDown') ? 90 : 0) - s.v * 1.4) * dt;
        const nx = s.x + Math.sin(s.h) * s.v * dt, ny = s.y - Math.cos(s.h) * s.v * dt;
        if (onRoad(nx, ny)) { s.x = nx; s.y = ny; } else { if (Math.abs(s.v) > 25) o.react?.('wall'); s.v *= -0.4; s.msg = 'CAR HIT WALL'; s.msgT = 0; }
        o.steer?.((k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0));
        for (const b of s.bags) if (Math.hypot(b.x - s.x, b.y - s.y) < 12) { o.react?.('cash'); s.cash += 500; Object.assign(b, bag()); s.wanted = Math.min(5, s.wanted + 1); }
        // the cop: keeps to the streets (Dain, 2026-12-14: driving through the buildings looked weird), turning at each
        // corner toward you, the longer way first
        const c = s.cop, d = Math.hypot(s.x - c.x, s.y - c.y), cs = 34 + s.wanted * 14;
        if (s.wanted > 0 && d > 1) copStep(c, s, cs * dt);
        if (s.wanted > 0 && d < 10) { o.react?.('fail'); s.msg = 'MISION FAILD'; s.msgT = 1.6; s.cash = Math.max(0, s.cash - 1000); s.wanted = 0; s.x = BLOCK * 3 + 8; s.y = BLOCK * 3 + 8; s.v = 0; Object.assign(c, { x: BLOCK * 9 + 8, y: BLOCK * 9 + 8, dx: 0, dy: 0, node: '' }); }
      }
      // drawn at 12 frames a second: it's a bad port
      if (s.acc >= 1 / 12) { s.acc = 0; draw(); }
      raf = requestAnimationFrame(frame);
    };
    const draw = () => {
      g.setTransform(world ? 4 / 3 : 1, 0, 0, world ? 4 / 3 : 1, 0, 0); // (the world screen is 640 x 360)
      const W = 480, H = 270, ox = Math.round(s.x - W / 2), oy = Math.round(s.y - H / 2);
      g.fillStyle = '#3c8f3c'; g.fillRect(0, 0, W, H);
      g.save(); g.translate(-ox, -oy);
      g.fillStyle = '#555'; for (let i = 0; i <= MAP; i++) { g.fillRect(i * BLOCK, 0, 16, BLOCK * MAP + 16); g.fillRect(0, i * BLOCK, BLOCK * MAP + 16, 16); }
      for (let i = 0; i < MAP; i++) for (let j = 0; j < MAP; j++) { g.fillStyle = ['#b0a090', '#8090a8', '#a07a6a', '#9aa070'][(i * 3 + j) % 4]; g.fillRect(i * BLOCK + 22, j * BLOCK + 22, BLOCK - 28, BLOCK - 28); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(i * BLOCK + 22, j * BLOCK + BLOCK - 10, BLOCK - 28, 4); }
      for (const q of glitch) { g.fillStyle = '#ff00ff'; g.fillRect(q.x, q.y, 14, 14); g.fillStyle = '#000'; g.fillRect(q.x, q.y, 7, 7); g.fillRect(q.x + 7, q.y + 7, 7, 7); } // missing textures
      g.font = 'bold 12px monospace';
      for (const b of s.bags) { g.fillStyle = '#2e7d32'; g.fillRect(b.x - 5, b.y - 5, 10, 10); g.fillStyle = '#ffeb3b'; g.fillText('$', b.x - 3, b.y + 4); }
      g.save(); g.translate(s.x, s.y); g.rotate(s.h); g.fillStyle = '#ff7f00'; g.fillRect(-5, -9, 10, 18); g.fillStyle = '#222'; g.fillRect(-4, -6, 8, 4); g.restore();
      if (s.wanted > 0) { const c = s.cop, on = Math.floor(s.t * 6) % 2; g.save(); g.translate(c.x, c.y); if (c.dx) g.rotate(Math.PI / 2); g.fillStyle = '#eee'; g.fillRect(-5, -9, 10, 18); g.fillStyle = on ? '#f00' : '#00f'; g.fillRect(-5, -2, 10, 3); g.restore(); }
      g.restore();
      // the HUD, every bit of it slightly off
      g.fillStyle = '#000'; g.fillRect(W - 112, 6, 106, 20); g.fillStyle = '#7CFC00'; g.font = 'bold 14px monospace'; g.fillText(`MONIES $${s.cash}`, W - 108, 21);
      g.fillStyle = '#fff'; g.font = '16px serif'; g.fillText('★'.repeat(s.wanted) + '☆'.repeat(5 - s.wanted), W - 100, 44);
      g.fillStyle = '#000'; g.fillRect(6, H - 66, 60, 60); g.fillStyle = '#3c8f3c'; g.fillRect(9, H - 63, 54, 54); g.fillStyle = '#fff'; g.fillRect(34, H - 38, 4, 4); // a minimap that shows nothing
      g.fillStyle = '#fff'; g.font = '10px monospace'; g.fillText(`${Math.max(0, Math.ceil(secs - s.t))}`, 72, H - 10);
      if (s.msgT > 0 || s.msg === 'CAR HIT WALL') {
        g.font = 'bold 26px Impact, sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#000';
        const m = s.msgT > 0 ? s.msg : '';
        if (m) { g.strokeText(m, W / 2, 110); g.fillStyle = m === 'MISION FAILD' ? '#d32f2f' : '#ffd700'; g.fillText(m, W / 2, 110); }
        if (m === 'JAMES ROODHOUSE TOWN 5') { g.font = '12px monospace'; g.fillStyle = '#fff'; g.fillText('© ROODHOUSE GAMES 2026  ·  PRESS ANY BUTON', W / 2, 134); }
        g.textAlign = 'left';
        if (s.msg === 'CAR HIT WALL') s.msg = '';
      }
      g.setTransform(1, 0, 0, 1, 0, 0); texUp();
    };
    cancelAnimationFrame(raf); frame();
  });
}

// hold the game's keys while a screen is up; the mock game reads its own
function onKey(e) {
  if (!grab && (!box || box.hidden)) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (e.type === 'keydown') { keys.add(e.code); if (e.code === 'Escape' && playing) playing(); }
  else if (e.type === 'keyup') keys.delete(e.code);
}
for (const t of ['keydown', 'keyup', 'mousedown', 'mouseup', 'click', 'wheel', 'contextmenu']) window.addEventListener(t, onKey, { capture: true, passive: false });
export const showing = () => grab || (!!box && !box.hidden);
export { hide };
