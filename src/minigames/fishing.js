// Fishing on the Mississippi (Phase 10, ACT-21). Space casts (hold it for distance), the bobber sits on the water;
// when it goes under, Space sets the hook; then hold Space to reel against the fish: keep the line's tension in the
// band (too tight and the line snaps, slack too long and the fish throws the hook). A landed fish: S sells it at the
// bait shop's price, R lets it go (both go in your record book). Species and weights are the upper Mississippi's.
// opts: { spot: 'dam' | 'bank' | 'marina' | 'boat', night, done(fish) -> { pay, rec } } (src/activities/fishing.js pays).
import { canvas, el, sfx, clamp, rand, PD, BC } from './core.js';

// [name, lb min, lb max, $ a lb, weight by spot { dam, bank, marina, boat }, night x]
export const SPECIES = [
  ['Walleye', 1, 9, 12, { dam: 5, bank: 2, marina: 1, boat: 3 }, 1.4],
  ['Sauger', 0.75, 3.2, 11, { dam: 5, bank: 2, marina: 0.5, boat: 2 }, 1.2],
  ['Channel catfish', 1, 16, 5, { dam: 2, bank: 4, marina: 2, boat: 4 }, 1.8],
  ['Flathead catfish', 3, 42, 4, { dam: 1, bank: 1, marina: 0.3, boat: 2 }, 2],
  ['Bluegill', 0.2, 1.3, 15, { dam: 0.5, bank: 3, marina: 5, boat: 1 }, 0.5],
  ['Crappie', 0.3, 2.2, 14, { dam: 0.5, bank: 2, marina: 4, boat: 2 }, 0.8],
  ['Smallmouth bass', 0.8, 5.5, 10, { dam: 3, bank: 2, marina: 1, boat: 3 }, 0.7],
];
export function rollFish(spot, night, r = Math.random) {
  const w = SPECIES.map((s) => (s[4][spot] ?? 1) * (night ? s[5] : 1)), sum = w.reduce((a, b) => a + b, 0);
  let x = r() * sum, i = 0;
  while (i < w.length - 1 && (x -= w[i]) > 0) i++;
  const s = SPECIES[i], u = r();
  const lb = s[1] + (s[2] - s[1]) * u * u * u; // most fish are small, a trophy is rare
  return { name: s[0], lb: Math.round(lb * 16) / 16, price: s[3], power: clamp(0.35 + lb / (s[2] + 4), 0.35, 1.3) };
}
export const fmtLb = (lb) => { const p = Math.floor(lb), oz = Math.round((lb - p) * 16); return p ? `${p} lb${oz ? ` ${oz} oz` : ''}` : `${oz} oz`; };

const W = 640, H = 380;
export default function fishing(ctx) {
  const o = ctx.opts, [cv, g] = canvas(W, H, 'mg-fish');
  const side = el('div', 'mg-side mg-chalk', '<div class="mg-chalk-turn"></div><div class="mg-fishlog"></div>');
  ctx.body.append(cv, side);
  const logEl = side.querySelector('.mg-fishlog'), infoEl = side.querySelector('.mg-chalk-turn');
  ctx.keys('<kbd>Space</kbd> Cast / hook / reel (hold) <kbd>S</kbd> Sell <kbd>R</kbd> Let it go <kbd>Esc</kbd> Leave');
  let phase = 'idle', charge = 0, cast = 0, bob = { x: 0, y: 0 }, waitT = 0, nib = 0, biteT = 0, fish = null, line = 0, tension = 0.3, slack = 0, held = false, t = 0, msgT = 0, splash = [];
  const session = [];
  const say = (s, tone = '', ms = 0) => ctx.say(s, tone, ms);
  say(`Hold <kbd>Space</kbd> to cast${o.spot === 'boat' ? ' from the boat' : ''}.`);
  showLog();

  function showLog() {
    logEl.innerHTML = session.length ? session.slice(-6).reverse().map((f) => `<div class="mg-chalk-row"><span>${f.name}</span><b>${fmtLb(f.lb)}</b></div>`).join('') : '<div class="mg-chalk-row"><span>No fish yet</span></div>';
    infoEl.innerHTML = `<span>${o.where || 'Mississippi River'}</span>`;
  }
  function startWait() { phase = 'wait'; waitT = rand(3, 11) * (o.night ? 0.8 : 1); nib = 0; say('Wait for a bite…'); }
  function hooked() { fish = rollFish(o.spot || 'bank', !!o.night); phase = 'reel'; line = 18 + cast * 30; tension = 0.35; slack = 0; sfx.thud(); say('<b>Fish on!</b> Hold <kbd>Space</kbd> to reel. Ease off if the line gets too tight.'); }
  function landed() {
    phase = 'landed'; sfx.win();
    say(`<b>${fish.name}</b>, ${fmtLb(fish.lb)}. <kbd>S</kbd> sell it (about $${Math.round(fish.lb * fish.price)}) or <kbd>R</kbd> let it go.`);
  }
  function lost(why) { phase = 'idle'; fish = null; sfx.lose(); say(`${why} Hold <kbd>Space</kbd> to cast again.`, 'bad'); }
  function finish(sell) {
    if (phase !== 'landed') return;
    const r = o.done ? o.done({ ...fish, sell }) : { pay: 0 }; ctx.paid(r.pay);
    session.push(fish); showLog();
    const recTxt = r.rec ? ' <b>New personal record!</b>' : '';
    if (sell) say(r.pay > 0 ? `Sold the ${fish.name.toLowerCase()} for <b>$${r.pay}</b>.${recTxt}` : `The bait shop is full up for today: no money for the ${fish.name.toLowerCase()}.${recTxt}`, r.pay > 0 ? 'good' : '');
    else say(`You let the ${fish.name.toLowerCase()} go.${recTxt}`);
    if (r.pay > 0) sfx.coin();
    fish = null; phase = 'idle';
  }
  const key = (e) => {
    if (e.code === 'Space') {
      held = true;
      if (phase === 'idle') { phase = 'charge'; charge = 0; }
      else if (phase === 'bite') hooked();
      else if (phase === 'wait') { phase = 'idle'; say('Too early: you pulled it out. Cast again.', 'bad', 2000); }
      return true;
    }
    if (e.code === 'KeyS') { finish(true); return true; }
    if (e.code === 'KeyR') { finish(false); return true; }
    return false;
  };
  const keyup = (e) => {
    if (e.code !== 'Space') return;
    held = false;
    if (phase === 'charge') { cast = clamp(charge, 0.15, 1); phase = 'fly'; t = 0; sfx.card(); }
  };
  cv.addEventListener('mousedown', () => key({ code: 'Space' }));
  cv.addEventListener('mouseup', () => keyup({ code: 'Space' }));

  function frame(dt, now) {
    t += dt; msgT += dt;
    if (phase === 'charge') charge = Math.min(1, charge + dt * 0.8);
    if (phase === 'fly' && t > 0.7) { bob.x = W * (0.5 + (Math.random() - 0.5) * 0.2); bob.y = H * (0.62 - cast * 0.28); splash.push({ x: bob.x, y: bob.y, t: 0 }); sfx.thud(); startWait(); }
    if (phase === 'wait') {
      waitT -= dt;
      if (Math.random() < dt * 0.6) nib = 0.25; // a nibble: the bobber twitches
      if (waitT <= 0) { phase = 'bite'; biteT = 0.95; sfx.tick(); say('<b>Bite!</b> Press <kbd>Space</kbd>!'); }
    }
    if (phase === 'bite' && (biteT -= dt) <= 0) lost('It stole the bait.');
    if (phase === 'reel') {
      const f = fish.power, surge = 0.5 + 0.5 * Math.sin(now * (1.3 + f) + Math.sin(now * 0.7) * 2);
      const pull = f * (0.25 + 0.75 * surge); // the fish runs in waves
      tension += ((held ? 0.55 + pull * 0.55 : pull * 0.35 - 0.25) - tension) * Math.min(1, dt * 2.2);
      if (held) line -= dt * (5.5 - f * 2.5) * (tension < 0.9 ? 1 : 0.4);
      else line += dt * pull * 2.2;
      line = Math.min(line, 60);
      if (tension > 1) return lost('<b>Snap!</b> The line broke.');
      if (tension < 0.12) { slack += dt; if (slack > 2.2) return lost('Too much slack: it threw the hook.'); } else slack = 0;
      if (line <= 0) landed();
    }
    draw(now);
  }
  function draw(now) {
    // sky, the far Iowa / Illinois bluffs, the river
    const night = !!o.night, sk = g.createLinearGradient(0, 0, 0, H * 0.38);
    sk.addColorStop(0, night ? '#0b1530' : '#7fb6e6'); sk.addColorStop(1, night ? '#243a5c' : '#dcebf5');
    g.fillStyle = sk; g.fillRect(0, 0, W, H * 0.38);
    g.fillStyle = night ? '#1b2a1e' : '#4f6f3a'; g.beginPath(); g.moveTo(0, H * 0.38);
    for (let x = 0; x <= W; x += 32) g.lineTo(x, H * 0.38 - 18 - 10 * Math.sin(x * 0.013) - 6 * Math.sin(x * 0.041));
    g.lineTo(W, H * 0.38); g.fill();
    const wa = g.createLinearGradient(0, H * 0.38, 0, H); wa.addColorStop(0, night ? '#14304a' : '#5b7f8c'); wa.addColorStop(1, night ? '#081624' : '#33525e');
    g.fillStyle = wa; g.fillRect(0, H * 0.38, W, H * 0.62);
    g.strokeStyle = night ? 'rgba(160,190,230,.12)' : 'rgba(255,255,255,.18)'; g.lineWidth = 1.5;
    for (let i = 0; i < 26; i++) { const y = H * 0.4 + ((i * 37 + now * 8) % (H * 0.6)), x = (i * 97 + now * 14) % W; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30 + (y - H * 0.4) * 0.15, y); g.stroke(); }
    // the near bank / boat gunwale and the rod
    g.fillStyle = o.spot === 'boat' ? '#8f9aa3' : '#3f2f22'; g.fillRect(0, H - 34, W, 34);
    const tipX = W * 0.5 + 60, tipY = H * 0.55 - (phase === 'charge' ? charge * 40 : 0) + (phase === 'reel' ? tension * 30 : 0);
    g.strokeStyle = '#2b2b2b'; g.lineWidth = 4; g.beginPath(); g.moveTo(W * 0.5 + 150, H); g.lineTo(tipX, tipY); g.stroke();
    if (phase === 'wait' || phase === 'bite' || phase === 'reel' || phase === 'landed') {
      const under = phase === 'bite' ? 8 : phase === 'reel' ? 6 : nib > 0 ? 3 : 0;
      nib = Math.max(0, nib - 0.016);
      const bx = phase === 'reel' ? W * 0.5 + Math.sin(now * 2.1) * 80 * (line / 60) : bob.x, by = phase === 'reel' ? H - 40 - (line / 60) * (H * 0.45) : bob.y + Math.sin(now * 2) * 1.5 + under;
      g.strokeStyle = 'rgba(240,240,240,.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(tipX, tipY); g.quadraticCurveTo((tipX + bx) / 2, Math.max(tipY, by) + (phase === 'reel' ? (1 - tension) * 40 : 30), bx, by); g.stroke();
      if (phase !== 'reel' && phase !== 'landed') { g.fillStyle = '#e53935'; g.beginPath(); g.arc(bx, by - 3, 5, Math.PI, 0); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(bx, by - 3, 5, 0, Math.PI); g.fill(); }
      else if (phase === 'reel') { g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(bx, by, 14 + 6 * Math.sin(now * 9), 4, 0, 0, 7); g.fill(); }
    }
    for (let i = splash.length - 1; i >= 0; i--) { const s = splash[i]; s.t += 0.016; g.strokeStyle = `rgba(255,255,255,${1 - s.t})`; g.beginPath(); g.ellipse(s.x, s.y, 6 + s.t * 30, 2 + s.t * 8, 0, 0, 7); g.stroke(); if (s.t > 1) splash.splice(i, 1); }
    // meters
    if (phase === 'charge') bar(20, H - 70, 200, 14, charge, '#ffd23f', 'CAST');
    if (phase === 'reel') {
      bar(20, 20, 220, 16, tension, tension > 0.85 ? '#e53935' : tension < 0.15 ? '#90a4ae' : '#4caf50', 'LINE TENSION');
      g.fillStyle = 'rgba(229,57,53,.35)'; g.fillRect(20 + 220 * 0.85, 20, 220 * 0.15, 16);
      g.fillStyle = '#fff'; g.font = `600 15px ${BC}`; g.textAlign = 'left'; g.fillText(`${Math.max(0, Math.round(line * 3.28))} ft of line out`, 20, 58);
    }
    if (phase === 'landed' && fish) {
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(W / 2 - 170, 60, 340, 96);
      g.fillStyle = '#ffd23f'; g.font = `32px ${PD}`; g.textAlign = 'center'; g.fillText(fish.name, W / 2, 100);
      g.fillStyle = '#fff'; g.font = `600 22px ${BC}`; g.fillText(fmtLb(fish.lb), W / 2, 134);
    }
  }
  function bar(x, y, w, h, v, col, label) {
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x - 2, y - 2, w + 4, h + 4); g.fillStyle = col; g.fillRect(x, y, w * clamp(v, 0, 1), h);
    g.fillStyle = '#fff'; g.font = `600 12px ${BC}`; g.textAlign = 'left'; g.fillText(label, x + 4, y + h - 3);
  }
  return { key, keyup, frame, close() {} };
}
