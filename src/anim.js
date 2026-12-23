// The player's interactive animations: short timed actions (getting in and out of cars, doors, buying at a counter,
// sitting, minigames, the phone) that pose the body through people/pose.js (st.act), may hold the player still while
// they play, and reach other players through two slots of the player state: s[21] = action code (negative when the
// pose is mirrored: the passenger side) and s[22] = progress 0..1. main.js starts them and feeds the result into
// animateCharacter; remote players are posed from the same two numbers (remoteAct).
import { setProp } from './character.js';
import { PLAY_CODES } from './people/play.js';
import { GEST_CODES, GEST_LATER, isGest, gestOf, atWheel } from './people/gest.js';

// codes are sent over the network: only ever append
const LIST = ['', 'carOpen', 'carIn', 'carShut', 'carOut', 'shutStand', 'door', 'give', 'take', 'eat', 'pool', 'darts', 'table', 'slots', 'sit', 'stool',
  'phone', 'call', 'getUpFront', 'getUpBack', 'fillBag',
  // combat (src/combat.js): melee moves, then hurt reactions; posed over walking, not as a held action
  'jab', 'cross', 'hook', 'upper', 'kick', 'stomp', 'slashR', 'slashL', 'stab', 'swingR', 'swingL', 'smash',
  'hurtHead', 'hurtGut', 'hurtSide', 'hurtBack', 'hurtLeg'];
const COMBAT = new Set(LIST.slice(LIST.indexOf('jab')));
export const isCombat = (n) => COMBAT.has(n);
LIST.push('carTry', 'carSmash', 'carReach', 'hotwire', 'carHandsUp'); // vehicle mechanics (carjack.js), after the combat codes
// body states posed over walking, not held actions: cover (src/cover.js: sign = the side the cover is on, k = how far
// popped out) and swimming (src/swim.js: k = the camera pitch underwater, mapped 0..1)
const STATES = ['coverLow', 'coverHigh', 'coverBlindLow', 'coverBlindHigh', 'swimTread', 'swimBreast', 'swimCrawl', 'swimUnder', 'swimDive'];
LIST.push(...STATES);
LIST.push('game');
LIST.push('carTake'); // story: Flynn takes something through the driver's window (seated) // holding a game controller (story mode: Flynn playing James Roodhouse Town 5; ch.game = { lean, react, rt })
// Phase 10 (2026-12-21): a ragdoll's launch (ragdoll.js fallPack: 16 directions; S = with a stagger first, C = hit by a
// car), vehicle entries by type, the melee dodge / counter / takedown (posed as held actions: people/pose.js actPose)
for (const p of ['fall', 'fallS', 'fallC']) for (let i = 0; i < 16; i++) LIST.push(p + i);
LIST.push('carInLow', 'carInHigh', 'carOutHigh', 'bikeOn', 'boatIn', 'dodgeL', 'dodgeR', 'dodgeB', 'counter', 'takedown', 'takenDown');
LIST.push('bowl', 'dartThrow', 'cueAim', 'cueStand', 'batUp', 'batSwing'); // the sports played in the room (minigames/stage.js)
// the arcade, mini golf and axe throwing (src/activities/stage.js drives k by hand: pose())
LIST.push('putt', 'skee', 'hoop', 'axethrow', 'mallet', 'joystick', 'claw');
LIST.push('carYank', 'yanked'); // pulling a driver out, and being pulled out (src/jack.js); old games show neither
LIST.push(...PLAY_CODES); // at a game, a bar or a table (people/play.js)
LIST.push('hold', 'holdSip'); // something to eat or drink in the hand (src/drinks.js: k = what it is + how much is left)
LIST.push(...GEST_CODES); // small hand jobs over standing or walking (people/gest.js)
LIST.push('swingSit'); // on a yard swing, holding the chains (yard.js)
LIST.push(...GEST_LATER);
const STATE = new Set(STATES);
export const isState = (n) => STATE.has(n);
const CODE = new Map(LIST.map((n, i) => [n, i]));
export const codeOf = (n) => CODE.get(n) || 0;
// props held during an action (character.js PROP_AT)
const PROPS = { give: 'cash', eat: 'hotdog', pool: 'cue', darts: 'dart', table: 'cards', phone: 'phone', call: 'phone', game: 'pad', cueAim: 'cue', cueStand: 'cue', dartThrow: 'dart', putt: 'putter', mallet: 'mallet' };

let cur = null; // { n, t, dur, loop, side, lock, onDone, next }
const queue = [];
// play(name, seconds, { side, loop, lock, onDone }) replaces whatever is playing; then(...) queues after it
export function play(n, dur, o = {}) {
  queue.length = 0;
  cur = { n, t: 0, dur, side: o.side || 1, loop: !!o.loop, lock: o.lock !== false, onDone: o.onDone, prop: o.prop };
  return api;
}
const api = { then(n, dur, o = {}) { queue.push({ n, t: 0, dur, side: o.side || 1, loop: !!o.loop, lock: o.lock !== false, onDone: o.onDone, prop: o.prop }); return api; } };
// an action whose progress a minigame sets itself (a swing held back, a throw let go): pose(name, 0..1) every frame, stop(name) after
export function pose(n, k = 0, prop) {
  if (cur?.n !== n || !cur.fixed) { queue.length = 0; cur = { n, t: 0, dur: 1, side: 1, loop: false, lock: true, fixed: true }; }
  cur.t = k; cur.prop = prop;
}
export function stop(n) { if (!n || cur?.n === n) { cur = null; queue.length = 0; } }
// A small hand job (people/gest.js: 'press', 'pick', 'draw', ...): laid over walking, never holds you still, and never
// cuts into an action that does. hold(name) every frame keeps a looping one going ('' = none; it only stops its own).
export function gest(n, o) { const g = gestOf('g_' + n); if (!g || (cur && cur.lock)) return false; play('g_' + n, o?.dur || g.d, { lock: false, loop: !!g.loop }); return true; }
let held = '';
export function hold(n) {
  if (n) { if (held === n && playing('g_' + n)) return; if (cur && (cur.lock || (isGest(cur.n) && !cur.loop))) return; if (gest(n)) held = n; }
  else if (held) { stop('g_' + held); held = ''; }
}
let wish = '', wishT = -1e9;
export function want(n) { wish = n; wishT = performance.now(); } // a street event or a job asks for one while it lasts (call it every frame)
export const wanted = () => (performance.now() - wishT < 200 ? wish : '');
export { isGest, atWheel };
export const playing = (n) => !!cur && (!n || cur.n === n);
// true while an action holds the player in place
export const busy = () => !!cur && cur.lock;
export const name = () => cur?.n || '';

let last = null; // the pose state from the last update
// advance; returns { n, k, side } for st.act, or null
export function update(dt) {
  if (!cur) { last = null; return null; }
  if (cur.fixed) { last = { n: cur.n, k: cur.t, side: 1, prop: cur.prop }; return last; }
  cur.t += dt;
  let k = cur.t / cur.dur;
  if (k >= 1) {
    if (cur.loop) { cur.t %= cur.dur; k = cur.t / cur.dur; }
    else {
      const done = cur;
      cur = queue.shift() || null;
      done.onDone?.();
      last = { n: done.n, k: 1, side: done.side, prop: done.prop };
      return last;
    }
  }
  last = { n: cur.n, k, side: cur.side, prop: cur.prop };
  return last;
}
export const current = () => last;
// a remote player's two numbers back to an st.act (phone poses use their own flags)
export function remoteAct(code, k) {
  const n = LIST[Math.abs(code | 0)];
  if (!n) return null;
  return { n, k: +k || 0, side: code < 0 ? -1 : 1 };
}
// st fields for an action: phone poses stack on walking, the rest take over the body
export function poseFields(a) {
  if (!a || COMBAT.has(a.n)) return {};
  if (STATE.has(a.n)) {
    if (a.n.startsWith('cover')) return { coverPose: { high: a.n.endsWith('High'), wall: a.side, peek: a.k, blind: a.n.includes('Blind') ? 1 : 0 } };
    return { swim: { style: a.n.slice(4).toLowerCase(), pitch: (a.k - 0.5) * 180 } };
  }
  if (isGest(a.n)) return { over: a };
  if (a.n === 'phone') return { text: true };
  if (a.n === 'call') return { phone: true };
  return a.ik ? { act: a, ik: a.ik } : { act: a };
}
// show the prop that goes with the action (and hide the others)
export function holdProps(ch, a) {
  const want = a ? a.prop || PROPS[a.n] || gestOf(a.n)?.prop || null : null;
  if (ch.animProp === want) return;
  if (ch.animProp) setProp(ch, ch.animProp, false);
  ch.animProp = want;
  if (want) setProp(ch, want, true);
}
