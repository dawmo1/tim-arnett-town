// The phone's cast as a guide (review CRE-01 / CRE-09 / CRE-14 / CRE-18, 2026-12-21). No tutorial pop-ups (Dain): the
// game points new players at things the way GTA Online does, with texts from the characters already on the phone.
// - A first session online: the Mayor's welcome about 20 s in, then Rook about a minute in with the first goal of the
//   Goals site and the nearest starter job giver (an orange !; one is put down near you if there isn't one), with
//   reply buttons: GPS to the giver, or open the Goals site.
// - Tips: now and then a character points at something you haven't tried yet (the bank once you carry a lot, a
//   business, property, BargeX, the casino, crews, heists, Instasnap, mod shops), each with a reply that opens the app
//   or sets the GPS. Each is sent once, only while it's still true that you haven't done it.
// - Reactions to milestones (first car, first death, first stars, first big casino win, first heist), once each.
// Online only, never while wanted, in a fight, in a heist, dead or inside a mission cut-scene; at most one text every
// GAP seconds (reactions wait in a queue for a quiet moment). What was sent is kept in localStorage tat-guide
// ({ v, n: new to online 1/0, s: { id: time sent } }), so a reload never sends one twice. The random joke texts in
// phone.js carry on as filler.
// main.js gives: ready() (profile in, playing online), busy(), pos(), dead(), stars(), waypoint(x, z), feed(t),
// drivingStreetCar(). Minutes played below = this session's minutes with ready() true.
import { STORY } from './story/mode.js';
import { eco } from './economy.js';
import * as phone from './phone.js';
import * as web from './web/browser.js';
import * as ladder from './ladder.js';
import * as garage from './garage.js';
import * as property from './property.js';
import * as biz from './biz.js';
import * as crews from './crews.js';
import * as events from './events.js';
import { inv } from './market.js';
import * as modshop from './modshop.js';

const KEY = 'tat-guide', GAP = 240, FIRST_GAP = 35, TIP_AFTER = 300; // seconds
const CASINO = { x: 520, z: 486 }; // the Arnett Belle's gangway (main.js CASINO_SPOTS)
// (the Controls panel shows story-only rows only in story mode and online rows only online: style.css #help)
document.body.classList.toggle('storyMode', STORY);

let ctx = null, S = { v: 1, n: null, s: {} }, t = 0, lastAt = -1e9, since = 0, queue = [], prev = null, started = false;

const load = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && o.v === 1 && o.s) S = o; } catch { /* private mode */ } };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode */ } };
const sent = (id) => !!S.s[id];
const mark = (id) => { S.s[id] = Date.now(); save(); };
const safe = (f, d = false) => { try { return f(); } catch { return d; } };
const worth = () => eco.cash + Math.max(0, eco.bank);
const open = (id) => () => web.openWeb(id, null, 'phone');
const gps = (x, z, what) => () => { ctx.waypoint(x, z); ctx.feed?.(`GPS set: ${what}`); };

// the nearest starter job giver (events/starter.js); puts one down near you if none is about
function starterGiver(force) {
  const me = ctx.pos(), near = () => events.list().filter((e) => e.theme === 'starter')
    .sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0] || null;
  let g = near();
  if (!g && force) { safe(() => events.forceEvent(['stcourier', 'stdeliver', 'sttow'][Math.floor(Math.random() * 3)])); g = near(); }
  return g;
}
function toGiver() {
  const g = starterGiver(true);
  if (!g) { ctx.feed?.('No job about right now: look for an orange ! on the map'); return; }
  gps(g.x, g.z, g.name)();
}

// first session (new to online only)
const FIRST = [
  { id: 'welcome', at: 20, from: 'Mayor Tim Arnett', msg: "This is Mayor Tim Arnett. Welcome to the Quad Cities! Everything you can see is mine. Please don't touch it. If you must touch it, pay for it.",
    replies: [{ label: 'Thanks, Mayor', reply: "You're welcome. That'll be $5. Kidding. Mostly." }, { label: 'Who are you again?', reply: "Wow. It's on the bridges. It's on the water tower. It's on your money, give it a year." }] },
  { id: 'first', at: 60, from: 'Rook', msg: () => { const g = ladder.next(); return `Rook here, I handle business in this town. You look broke. No offense. Somebody near you is hiring right now, cash on the spot.${g ? ` Your first goal: ${g.text.toLowerCase()}. The Goals site on your phone's Internet pays a bonus for each one.` : ''}`; },
    replies: [{ label: 'Send me the spot', act: toGiver, reply: "Pin's on your GPS. Orange ! means somebody needs a hand. Walk up, press E, get paid." },
      { label: 'Show me the goals', act: open('goals'), reply: "That's the Goals site. It's on your phone's Internet. Do them in order, I pay a bonus on every one." }] },
];

// tips: things you haven't tried yet (each once, only while still untried)
const TIPS = [
  { id: 'bank', from: 'Grandma', when: () => eco.cash >= 3000, msg: "Sweetie, you're carrying all that cash around? If you get hurt the hospital takes a fifth of it. Put it in the bank like a normal person.",
    replies: [{ label: 'Open the bank', act: open('bank'), reply: 'Good. Now eat something.' }, { label: "I'll be fine", reply: "That's what your grandfather said about the casserole." }] },
  { id: 'biz', from: 'Rook', when: () => worth() >= 4000 && safe(() => biz.ownedCount() === 0), msg: 'Money sitting still is money losing. A food cart or a corner racket starts at $3,500 and pays while you do other things. Look up Business on the phone, under Internet, then Hustles.',
    replies: [{ label: 'Open the Business site', act: open('rookco'), reply: 'Pick one, then check in now and then. It runs on supplies.' }, { label: 'Not now', reply: "Your call. I'll be here, getting richer." }] },
  { id: 'prop', from: 'Rook', when: () => worth() >= 25000 && safe(() => property.owned().length === 0), msg: "You're sleeping where, exactly? Get a place. Walk up to any For Sale sign, or browse Dynasty Ate. A garage keeps your cars safe too.",
    replies: [{ label: 'Browse property', act: open('dynasty'), reply: "Location, location, don't buy next to the rendering plant." }, { label: 'Later', reply: 'Later is when prices go up.' }] },
  { id: 'stocks', from: 'Uncle Dale', when: () => worth() >= 12000 && !Object.keys(inv.h || {}).length, msg: "Listen. BargeX. The stock market. They SAY it's random. It's not random. It's barges. Buy low, sell high, trust no corn.",
    replies: [{ label: 'Open BargeX', act: open('stocks'), reply: "Watch the news tab. The news is how they tell you without telling you." }, { label: 'Dale, no', reply: 'Fine. Stay poor. Stay SAFE. Same thing.' }] },
  { id: 'casino', from: 'Mayor Tim Arnett', when: () => eco.chips <= 0 && worth() >= 1500 && (since / 60) >= 8, msg: 'The Arnett Belle is the finest riverboat casino on this stretch of river, says me, the owner of the river. Buy chips at the cage. One free spin of the Lucky Wheel a day.',
    replies: [{ label: 'GPS to the Belle', act: gps(CASINO.x, CASINO.z, 'The Arnett Belle'), reply: 'Tell them the Mayor sent you. They will charge you anyway.' }, { label: 'I hate gambling', reply: "Smart. That's what I tell the voters." }] },
  { id: 'crew', from: 'Rook', when: () => (since / 60) >= 20 && safe(() => !crews.myId()), msg: "Solo's fine, but crews hold turf, run the big businesses and do the heists. Found one in the Crew app, or get someone to invite you.",
    replies: [{ label: 'Open the Crew app', act: open('crews'), reply: 'Crews pay $60 a minute per zone. Bring friends with guns.' }, { label: 'I work alone', reply: 'Lone wolves eat less. Your loss.' }] },
  { id: 'heist', from: 'Rook', when: () => safe(() => !!crews.myId()) && !ladder.isDone('heist'), msg: "Now you've got a crew. The Davenport Bank vault and The Lucky Arnett aren't going to rob themselves. Crew app, Heists: setups first, then the big one.",
    replies: [{ label: 'Open the Crew app', act: open('crews'), reply: 'Two to four of you. Quiet pays more. Loud is more fun.' }, { label: 'Too risky', reply: "Risk is just profit that hasn't happened yet." }] },
  { id: 'snap', from: 'Grandma', when: () => (since / 60) >= 12, msg: 'Your cousin showed me Instasnap. Send me a picture! A nice one. In front of the river. Not in front of a police car.',
    replies: [{ label: 'Open Instasnap', act: open('instasnap'), reply: 'Smile with your teeth! Not like that.' }, { label: "I'm busy, Grandma", reply: "Busy. Your grandfather was busy once. In 1974." }] },
  { id: 'modshop', from: "Sal's Pre-Owned", when: () => ctx.drivingStreetCar() && safe(() => garage.cars().length === 0), msg: "Nice ride. Not yours though, is it? Take it to a mod shop (blue wrench) and register it, then it's yours. Legally. Ish.",
    replies: [{ label: 'Nearest mod shop', act: () => { const p = ctx.pos(), s = safe(() => modshop.nearest(p.x, p.z), null); if (s) gps(s.x + s.nx * 6, s.z + s.nz * 6, s.name)(); }, reply: "Pull up facing the door. They don't ask questions. I don't either." }, { label: 'I just borrowed it', reply: "Sure. That's what I tell the judge too." }] },
];

// milestone reactions (once each; queued until a quiet moment)
const REACT = {
  car: { from: "Sal's Pre-Owned", msg: "Heard you got yourself some wheels. Congratulations. If it ever gets wrecked, the insurance site is Mostly Mutual. If it ever gets 'wrecked', call me." },
  death: { from: 'Grandma', msg: "The hospital called. You're fine, they said, and billed. They also said you dropped some cash where you fell. Banks don't drop money, sweetie." },
  stars: { from: 'Mayor Tim Arnett', msg: "I saw that police chase. Davenport saw it. Next time, a mod shop respray while they can't see you makes the stars go away. You didn't hear it from me." },
  casino: { from: 'Uncle Dale', msg: "Big win at the casino? That's how they get you. First they let you win. Cash out at the cage while you're ahead. I'm serious this time." },
  heist: { from: 'Mayor Tim Arnett', msg: "A vault in MY town got emptied today. I'm shocked. Appalled. Also, unrelated, I'm accepting campaign donations." },
};

export function initGuide(c) {
  if (STORY) return;
  ctx = c; load();
  setInterval(tick, 2000);
}

function snapshot() {
  return { cars: safe(() => garage.cars().length, 0), dead: !!ctx.dead(), stars: ctx.stars() | 0, chips: eco.chips, worth: worth(), heist: ladder.isDone('heist') };
}

function sendNow(from, msg, replies) {
  msg = typeof msg === 'function' ? msg() : msg;
  const rs = replies ? replies.map((r) => ({ label: r.label, act: () => { safe(() => r.act?.()); if (r.reply) { phone.typing(from, 1800); setTimeout(() => phone.text(from, r.reply), 1800); } } })) : null;
  phone.text(from, msg, rs);
  lastAt = since;
}

function tick() {
  if (!ctx || STORY || !ctx.ready()) { prev = null; return; }
  since += 2;
  const now = snapshot();
  if (!started) { // the first look this session: decide whether you're new to online, and don't react to what's already true
    started = true;
    if (S.n === null) {
      S.n = ladder.doneCount() === 0 && now.cars === 0 && now.worth < 5000 && safe(() => property.owned().length === 0, true) ? 1 : 0;
      if (!S.n) for (const f of FIRST) S.s[f.id] = S.s[f.id] || 1; // (not new: no first-session texts)
      save();
    }
    if (now.cars > 0 && !sent('r_car')) mark('r_car');
    if (now.heist && !sent('r_heist')) mark('r_heist');
  }
  if (prev) { // milestones
    const q = (k) => { if (!sent('r_' + k) && !queue.includes(k)) { queue.push(k); mark('r_' + k); } };
    if (now.cars > 0 && prev.cars === 0) q('car');
    if (now.dead && !prev.dead) q('death');
    if (now.stars > 0 && prev.stars === 0) q('stars');
    if (now.chips - prev.chips >= 10000 && now.worth > prev.worth - 1000) q('casino'); // (chips up by $10k+ without buying them)
    if (now.heist && !prev.heist) q('heist');
  }
  prev = now;
  if (ctx.busy() || now.dead || now.stars > 0) return; // never in a fight, a heist, wanted or dead: it waits
  // first session
  for (const f of FIRST) {
    if (sent(f.id)) continue;
    if (since < f.at || since - lastAt < FIRST_GAP) return;
    mark(f.id); sendNow(f.from, f.msg, f.replies); return;
  }
  if (since - lastAt < (queue.length ? 60 : GAP)) return;
  if (queue.length) { const k = queue.shift(), r = REACT[k]; sendNow(r.from, r.msg); return; }
  if (since < TIP_AFTER) return;
  const tip = TIPS.find((x) => !sent(x.id) && safe(x.when));
  if (tip) { mark(tip.id); sendNow(tip.from, tip.msg, tip.replies); }
}

// (debug / testing) what's been sent and what's waiting
export const debugState = () => ({ S, since, queue: [...queue], lastAt });
