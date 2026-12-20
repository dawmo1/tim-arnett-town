// Passive mode (Phase 4, review CMB-09 / CMB-IDEA-2): online, a player can switch it on in the phone's Passive app.
// While it's on, nothing they do hurts another player and nothing another player does hurts them: guns, melee, the
// taser, fire, blasts and running people over (main.js: the receiver's hitOk and damageMe drop it, and the shooter's
// game doesn't send it). The police and townspeople still hurt them. Others see it on the name tag (a dove, in blue) and
// it rides in the player state as s[17] bit 512. Session only: nothing saved, no rules change.
// It can't be switched on while wanted, in a fight (the combat-log timer), during a heist, with a contract on you (and a
// contract placed while it's on doesn't run its survive clock: bounty.js hiding), dead, or within ATTACK_GAP of
// hurting another player; switching it off takes OFF_DELAY (no flicking it off to get the first shot in). A heist that
// starts while it's on switches it off at once.
export const ATTACK_GAP = 30000, OFF_DELAY = 6000, ON_GAP = 10000;
let ctx = null, on = false, offAt = 0, attackAt = -1e9, changedAt = -1e9, tag = null;
const now = () => performance.now();

export function initPassive(c) { ctx = c; }
export const isOn = () => on;
export const offIn = () => (on && offAt ? Math.max(0, Math.ceil((offAt - now()) / 1000)) : 0);
// we hurt (or tried to hurt) another player just now
export function attacked() { if (!on) attackAt = now(); }
// why it can't be switched on right now ('' = it can)
export function blocked() {
  if (!ctx || !ctx.online()) return 'Passive mode is online only';
  if (ctx.dead()) return 'Not while you are dead';
  if (ctx.stars() > 0) return 'Lose the police first';
  if (ctx.inCombat()) return 'You are in a fight';
  if (ctx.heist()) return 'Not during a heist';
  if (ctx.contract()) return 'Not with a contract on you';
  const a = Math.ceil((ATTACK_GAP - (now() - attackAt)) / 1000);
  if (a > 0) return `You attacked someone: wait ${a} s`;
  const g = Math.ceil((ON_GAP - (now() - changedAt)) / 1000);
  if (g > 0) return `Wait ${g} s`;
  return '';
}
export function toggle() {
  if (on) {
    if (offAt) { offAt = 0; ctx.feed('Passive mode stays on'); show(); return true; } // (pressed again: changed your mind)
    offAt = now() + OFF_DELAY; ctx.feed(`Passive mode ends in ${OFF_DELAY / 1000} s`); show(); return true;
  }
  const why = blocked();
  if (why) { ctx.feed(why); return false; }
  on = true; offAt = 0; changedAt = now();
  ctx.announce('PASSIVE MODE', 'Players can\'t hurt you, and you can\'t hurt them');
  show();
  return true;
}
// switch off at once (a heist began, the session ended)
export function stop(why) {
  if (!on) return;
  on = false; offAt = 0; changedAt = now();
  if (why) ctx.feed(`Passive mode off: ${why}`);
  show();
}
export function tick() {
  if (!on) return;
  if (!ctx.online()) { stop(''); return; }
  if (ctx.heist()) { stop('heist'); return; }
  if (offAt && now() >= offAt) { on = false; offAt = 0; changedAt = now(); ctx.feed('Passive mode is off'); }
  show();
}
// the badge under the cash
function show() {
  if (!tag) {
    const tr = document.getElementById('topright');
    if (!tr) return;
    tag = document.createElement('div'); tag.id = 'passiveTag'; tag.hidden = true;
    const cb = document.getElementById('combatBox');
    if (cb && cb.parentNode === tr) tr.insertBefore(tag, cb); else tr.append(tag);
  }
  tag.hidden = !on;
  if (on) tag.textContent = offAt ? `PASSIVE · ends in ${offIn()}` : 'PASSIVE';
}
