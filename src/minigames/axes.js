// Axe throwing at Brady Street Axe Co.: five throws each against a regular, rings 5 / 3 / 1, the two green clutch dots 7 on
// the last throw. Point at the target (your aim sways), hold to draw back and let go: the power sets how far the axe
// turns, and only one clean turn lands it blade first. The room and an axe's flight are in src/activities/axes.js.
import { sfx } from './core.js';
import { input, hud, wave, stage, hiss, tone } from './world.js';
import { Thrower, TG, REGULARS, hands } from '../activities/axes.js';
const money = (n) => `$${n.toLocaleString('en-US')}`;

const gauss = () => { let s = 0; for (let i = 0; i < 6; i++) s += Math.random(); return (s - 3) * 1.41; };
export default function axes(ctx) {
  const o = ctx.opts, fr = o.fr, R = o.R, reg = o.people.slice(0, 3), me = new Thrower(R.group, o.lanes[0]), foe = new Thrower(R.group, o.lanes[1]);
  let who = 0, st = 'pick', turn = 0, a = [], b = [], ph = 0, pw = 0, tm = 0, K = null, cut = 0, sway = 0, tp = null, sd = false, bet = 0, kf = 0, shake = 0;
  const H = hud(ctx, [['a', 'You'], ['b', REGULARS[0].n], ['t', 'Throw']]), names = ctx.body.querySelector('[data-k="b"]').previousSibling, card = document.createElement('table'); card.className = 'wg-card'; ctx.body.append(card);
  const cell = (l, i) => (l[i] === undefined ? '' : l[i]), sum = (l) => l.reduce((q, v) => q + v, 0), draw = () => { const n = Math.max(5, a.length, b.length), h = (nm, l, on) => `<tr class="${on ? 'on' : ''}"><th>${nm}</th>${Array.from({ length: n }, (_, i) => `<td>${cell(l, i)}</td>`).join('')}<td><b>${sum(l)}</b></td></tr>`; card.innerHTML = h('You', a, st !== 'foe') + h(REGULARS[who].n, b, st === 'foe'); names.textContent = REGULARS[who].n; };
  const idle = () => { st = 'pick'; ctx.busy = false; ctx.say(`${REGULARS[who].line} <small>Best score: ${o.best || 0}</small>`); ctx.keys('<kbd>◀</kbd><kbd>▶</kbd> pick who to play &nbsp; <kbd>Space</kbd> or click: start'); a = []; b = []; draw(); };
  const start = () => { if (ctx.bet && o.staked() + ctx.bet > o.stakeCap) { ctx.say(`Nobody will put more than ${money(Math.max(0, o.stakeCap - o.staked()))} against you today. Lower the bet or play for the root beer.`, 'bad'); return; } if (ctx.bet && !ctx.charge(ctx.bet)) return; bet = ctx.bet; ctx.stake(bet); ctx.lockBet(true); a = []; b = []; turn = 0; sd = false; K = reg[who]; K.hold = true; K.ch.g.position.set(o.lanes[1], 0, TG.z + TG.stand); K.ch.g.rotation.y = Math.PI; ctx.keys('Aim: mouse, arrows or stick &nbsp; hold <kbd>Space</kbd> or the button, let go in the white band'); ctx.say(''); H.big('5 throws', '', 900); mine(); };
  const mine = () => { st = 'aim'; me.st = 'none'; me.m.visible = false; draw(); if (turn === 4 || sd) H.big(sd ? 'SUDDEN DEATH' : 'Last throw: green dots pay 7', 'good', 1300); };
  const theirs = () => { st = 'foe'; tm = 0; kf = 0; foe.st = 'none'; tp = null; draw(); };
  const release = () => { K.hold = false; K.ch.g.position.set(K.home[0], 0, K.home[1]); K.ch.g.rotation.y = K.home[2]; };
  const finish = () => { const A = sum(a), B = sum(b), won = A > B, rec = o.done(A); st = 'done'; tm = 0; ctx.busy = false; release(); if (won) { if (bet) { ctx.pay(bet * 2, 'Axe throwing'); o.staked(bet); } let p = 0; if (A >= 17) p = o.pay.out(A >= 24 ? 150 : 60, 'House prize for a big score'); if (p) ctx.paid(p); ctx.result(true); sfx.jackpot(); H.big('YOU WIN', 'good', 2200); ctx.say(`<b>${A} to ${B}.</b> ${REGULARS[who].n} buys the root beer.${bet ? ` You win ${money(bet)}.` : ''}${p ? ` House prize: ${money(p)}.` : ''}${rec ? ' New best!' : ''}`, 'good'); } else { ctx.result(false); sfx.lose(); H.big(`${REGULARS[who].n} wins`, 'bad', 2200); ctx.say(`<b>${A} to ${B}.</b> ${bet ? `You're out ${money(bet)}.` : 'No money on it, at least.'}${rec ? ' Still your best score yet!' : ''}`, 'bad'); } o.best = Math.max(o.best || 0, A); ctx.lockBet(false); ctx.stake(0); bet = 0; ctx.keys('<kbd>Space</kbd> or click: another match'); draw(); };
  const after = () => { const n = sd ? 6 + turn : turn; if (a.length > b.length) return theirs(); turn++; if (a.length >= 5 && a.length === b.length) { if (sum(a) !== sum(b)) return finish(); sd = true; ctx.say('All square. One more throw each until somebody blinks.'); } mine(); return n; };
  const pick = (d) => { if (st !== 'pick') return; who = (who + d + 3) % 3; sfx.click(); idle(); };
  const I = input(ctx, { nudge: 0.75, onPress() { if (st === 'pick') start(); else if (st === 'done' && tm > 0.8) idle(); else if (st === 'aim') st = 'draw'; }, onRelease() { if (st === 'draw') { st = 'swing'; ph = 0.48; } } });
  const land = (r, l, T) => { if (!r) return; if (r.floor) { hiss(0.12, 0.1, 500, 150); return; } if (r.stick) { sfx.thud(); hiss(0.05, 0.25, 260, 90); shake = 1; l.push(r.pts); if (r.pts >= 5) sfx.win(); H.big(r.pts === 7 ? 'CLUTCH! 7' : r.pts ? `+${r.pts}` : 'Stuck, no ring', r.pts >= 5 ? 'good' : r.pts ? '' : 'bad', 1000); } else { hiss(0.09, 0.2, 700, 200); tone(1250, 0.35, 'triangle', 0.05); l.push(0); H.big('It bounced', 'bad', 900); if (T === me) ctx.say(r.long ? 'Too hard: the axe hadn\'t come all the way round.' : 'Too soft: it turned too far and hit handle first.'); } draw(); };
  const s = o.stand; idle();
  return {
    key(e) { if (st === 'pick' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { pick(e.code === 'ArrowLeft' ? -1 : 1); return true; } return I.key(e); }, keyup: I.keyup,
    frame(dt, t) {
      I.tick(dt); tm += dt; stage.stand(s.x, s.z, s.h, s.y); shake = Math.max(0, shake - dt * 5); const watch = st === 'foe' ? -0.95 : 0, close = st === 'fly' || (st === 'foe' && tp) ? 1 : 0; cut += (watch - cut) * Math.min(1, dt * 4);
      stage.camTo(fr.pt(cut + 0.52, 1.95 - close * 0.1, TG.z + TG.stand + 1.25 - close * 1.15), fr.pt(cut - 0.03, 1.38 + shake * 0.012, TG.z), dt, 5);
      // where you point, as a spot on the target; the arms sway, more the longer you hold it back
      const hold = st === 'draw' ? Math.min(1, I.t / 2.5) : 0; sway += dt; const w = 0.022 + hold * 0.05, ux = I.x * 0.72 + Math.sin(sway * 1.7) * w + Math.sin(sway * 3.1) * w * 0.4, uy = -I.y * 0.62 + Math.cos(sway * 1.35) * w;
      if (st === 'aim' || st === 'draw' || st === 'swing') { const v = R.group.position.clone(); v.x += o.lanes[0] + ux; v.y += TG.y + uy; v.z += TG.z; v.project(o.camera); H.aim(v.x, -v.y); } else H.aim(null);
      if (st === 'draw') pw = wave(I.t, 1.0); H.power(st === 'draw' ? pw : null, [0.51, 0.81]);
      let k = 0; if (st === 'draw') k = 0.48 * Math.min(1, I.t * 3); else if (st === 'swing' || st === 'fly' || st === 'wait') { ph += dt * 1.6; k = Math.min(1, ph); } stage.pose('axethrow', st === 'fly' || st === 'wait' ? (k >= 1 ? 0 : k) : k); me.k = k;
      if (st === 'aim' || st === 'draw' || st === 'swing') { const h = stage.hand(true); if (h) me.inHand([h[0] - R.x, h[1] - R.y, h[2] - R.z]); if (st === 'swing' && ph >= 0.66) { const p = me.m.position; me.throwIt([p.x, p.y - 0.1, p.z], ux + gauss() * 0.012, uy + gauss() * 0.014, pw); st = 'fly'; hiss(0.16, 0.08, 900, 300); } }
      const r = me.step(dt, a.length >= 4); if (r) { land(r, a, me); if (!r.floor) { st = 'wait'; tm = 0; } } if (st === 'wait' && tm > 1.15) { if (st !== 'done') ctx.say(''); after(); }
      if (st === 'foe') { const g = REGULARS[who]; if (tm < 0.9) kf = 0; else if (!tp) kf = Math.min(0.48, (tm - 0.9) * 0.8); if (tm > 1.75) kf = 0.48 + (tm - 1.75) * 1.6; if (kf < 0.66 && !tp) { foe.k = kf; foe.inHand(hands(K.ch)); } else if (!tp) { tp = 1; const last = b.length >= 4, [cu, cv] = last && Math.random() < 0.4 ? TG.clutch[Math.random() < 0.5 ? 0 : 1] : [0, 0], good = Math.random() < g.stick; const p = foe.m.position; foe.throwIt([p.x, p.y - 0.1, p.z], cu + gauss() * g.sp, cv + gauss() * g.sp, good ? 0.62 + Math.random() * 0.08 : Math.random() < 0.5 ? 0.25 : 0.99); hiss(0.16, 0.06, 900, 300); tm = 1.85; }
        const q = foe.step(dt, b.length >= 4); if (q) { land(q, b, foe); if (!q.floor) { tp = 2; tm = 2; } } if (tp === 2 && tm > 3.2) after(); }
      else if (foe.st !== 'none') foe.step(dt); if (st !== 'foe') kf = Math.min(1, kf + dt * 1.6); if (K?.hold) o.animate(K.ch, dt, kf > 0 && kf < 1 || st === 'foe' ? { act: { n: 'axethrow', k: kf >= 1 ? 0 : kf } } : { look: 0.4 });
      H.set('a', sum(a)); H.set('b', sum(b)); H.set('t', st === 'pick' ? '-' : `${Math.min(5, (st === 'foe' ? b.length : a.length) + 1)}/5`);
    },
    close(forced) { if (forced && bet) ctx.pay(bet, 'Axe throwing'); if (K?.hold) release(); stage.off('axethrow'); me.free(); foe.free(); },
  };
}
