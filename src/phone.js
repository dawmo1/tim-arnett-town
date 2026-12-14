// GTA V-style phone. Up arrow raises it (bottom-right) while the game keeps running.
// Arrows move, Enter picks, Backspace / Esc go back (Down on the bottom row of the home screen puts it away). Mouse works too.
// Apps: Contacts (mechanic, taxi, 911, Arnett Auto, funny locals), Messages (people text you and react to what you do),
// Internet (parody Davenport sites). Other systems can send texts with phone.text(from, msg).
import { plain, unkeep } from './story/mode.js'; // (story mode's plain names: the avatar letters follow them)
import * as ui from './ui.js';
import * as fx from './fx.js';
import * as W from './world.js';
import { eco, spend } from './economy.js';
import { wanted } from './wanted.js';
import { drunk } from './drunk.js';
import { clockText } from './daynight.js';
import { dispatch } from './emergency.js';
import { fmtDist } from './util.js';
import * as web from './web/browser.js';
import { event as marketEvent } from './market.js';

let ctx, root, scr, head, body;
let open = false;
const stack = []; // [{ fn, sel }] screens; fn() => { title, color, rows } or { home: true }
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const later = (f, ms) => setTimeout(f, ms);
// garage.js (car customization agent) may not exist yet
let garageP = null;
const garage = () => (garageP ||= import('./garage.js').catch(() => null));
let propP = null;
const propMod = () => (propP ||= import('./property.js').catch(() => null));

// ---------- people ----------
const CHARS = {
  'Mayor Tim Arnett': { color: '#2f7de1', calls: [
    "This is Mayor Tim Arnett. Did you vote for me? Doesn't matter, I counted it anyway.",
    "Tim Arnett here. I'm cutting a ribbon right now, can't talk. These scissors are huge.",
    "You've reached the Mayor. If this is about the potholes, they're a historic landmark now.",
    "Davenport loves you. Davenport also has your license plate. Have a great day!",
    "I'm naming a bridge after myself. Which one? All of them.",
    "Hello, citizen! Remember: the Mississippi is free to look at. Swimming is a misdemeanor.",
  ], texts: [
    'Reminder: Tim Arnett Day is every day. Act accordingly.',
    "Big announcement tomorrow. It's me. I'm the announcement.",
    'Please stop parking on the levee. The river needs it.',
    'Just approved a statue of me holding a smaller statue of me.',
    "Town hall at 7. There'll be snacks. Snacks are also me.",
    'New city slogan: "Davenport: We Have A River." Thoughts?',
    "If you see a pothole, that's not a pothole. That's a Tim Arnett Commemorative Dip.",
    'Did you know Davenport has the best sunsets in the Quad Cities? I signed an order.',
    'Vote Tim. Or else. (Or else nothing, that was a joke. Mostly.)',
    "My approval rating is 104%. Nobody can explain it. I won't.",
    'The Skybridge lights are paid for by your parking tickets. You are welcome.',
    'I am not actually the mayor. Yet. Delete this text.',
  ] },
  'Uncle Dale': { color: '#8a6d3b', calls: [
    "Can't talk long. They're listening. The pigeons. Every one of them.",
    "The Quad Cities are actually FIVE cities. They don't want you knowing about the other one.",
    "The river flows south because Minnesota is pushing it. Think about it.",
    "Don't trust the corn. Corn has ears.",
    "Dale here. I put tinfoil on the truck. Now the radio only plays polka. Worth it.",
    "Ever notice nobody's ever seen Bettendorf and a UFO at the same time? Ever?",
  ], texts: [
    'Wake up. The Skybridge is a radio tower. For the birds.',
    "Why is it called Rock Island if it isn't an island. Oh wait. It is. Doesn't matter. Suspicious.",
    "The John Deere logo is a deer. Deer can't drive tractors. Who's driving them??",
    "Bought 400 cans of beans. Don't ask. You'll thank me.",
    "The barges aren't carrying coal. They're carrying MORE BARGES.",
    "Mayor Arnett has never been seen blinking. Look it up.",
    "If the cops pull you over, tell them you're a sovereign citizen of Moline. Works every time. (Hasn't worked yet.)",
    'Saw a helicopter. It saw me. We have an understanding now.',
    'Fluoride is why the Cubs never win. Pass it on.',
    'Daylight savings is a corn industry scam. Extra hour of sunlight = extra corn. Follow the corn.',
    "My mailman is the same guy as the weatherman. Different mustache. Same eyes.",
    "Don't eat at the casino buffet on Tuesdays. You know why.",
  ] },
  "Sal's Pre-Owned": { color: '#d6a82f', calls: [
    "Sal here. Got a Buick, one previous owner. He's not using it anymore. Don't ask why.",
    "No, the VIN numbers aren't scratched off. They're 'minimalist'.",
    "Sal's Pre-Owned, where every car has a story. Most of them end in court.",
    "You want a warranty? Sure. I warranty it's a car.",
    "I got a van that's never been in a crash. It's been in several fires, but never a crash.",
    "Cash only, no questions, no refunds, no eye contact.",
  ], texts: [
    'Got a minivan in today. Smells like crayons and regret. $900 OBO.',
    "Don't worry about where I get my cars. Worry about where YOU get a better deal. (Nowhere.)",
    'Flash sale: anything with a steering wheel, 20% off. Steering wheel sold separately.',
    "If anyone asks, you've never met me and that sedan was always blue.",
    'New on the lot: a Sports car with only one bullet hole. Character!',
    "Tow trucks are just cars that hug other cars. Got two. Cheap.",
    'Trade-ins welcome. Even ones that aren\'t technically yours.',
    'Monster truck for sale. Previous owner was a monster. Kidding. Mostly.',
    "The 'check engine' light is decorative. Like a Christmas light. Festive.",
    'Remember: a car is only stolen if they can prove it.',
  ] },
  Grandma: { color: '#c86ab0', calls: [
    "Hello sweetie! Are you eating? You sound thin.",
    "Is this the internet? I'm calling the internet.",
    "I made a casserole. It's for you. It's also a doorstop. Come get it.",
    "Your grandfather says hi. He's asleep, but he'd say hi.",
    "Don't forget to wear a coat. It's Iowa. It's always about to be cold.",
    "I saw a boy on the news who looked just like you! He was running from the police. Very handsome.",
  ], texts: [
    'Call your grandmother. This is your grandmother.',
    'I learned how to text!!! How do I stop the capitals',
    'Are you warm enough? Iowa is cold. Even in July. Especially in July.',
    'I put $5 in a birthday card for you. Your birthday was in March. Still counts.',
    "Bingo at St. Ambrose tonight. I'm going to win. I'm going to destroy them.",
    'Did you know they put the casino ON A BOAT? Your grandfather would have loved that.',
    'Eat a vegetable. Corn counts. Corn dogs do not.',
    "I'm so proud of you, whatever it is you do.",
    'Who is Siri and why does she keep interrupting me',
    'Remember to say please and thank you. Even to the police.',
  ] },
};
const NAMES = Object.keys(CHARS);
// contacts other modules add (biz.js: Rook, your business associate): { name, color, menu(push, note, render) }
const EXTRA = [];
export function addContact(c) { if (!EXTRA.some((x) => x.name === c.name)) EXTRA.push(c); }
const colorOf = (n) => CHARS[n]?.color || EXTRA.find((c) => c.name === n)?.color || { 'Quad City Cab': '#f5c400', Mechanic: '#e8833a', 'Arnett Auto': '#e5484d', Dispatch: '#2f7de1', 'Quad City Tattler': '#888' }[n] || '#7a7a7a';

// texts sent when something happens (sender, line)
const REACT = {
  wanted: [['Grandma', "Sweetie, why is there a police car behind you on Channel 6?"], ['Uncle Dale', 'COPS ARE LIZARDS. Head for the river. Lizards hate current.'], ['Mayor Tim Arnett', 'Please stop doing crimes in my town. It looks bad on the brochure.'], ["Sal's Pre-Owned", 'If you need a new car with a new color, real fast, you know where I am.']],
  kill: [['Uncle Dale', "Whoever that was, they were probably a government plant. Probably."], ['Grandma', "I heard something terrible happened downtown. Please stay inside, sweetie."], ['Mayor Tim Arnett', 'Murder is NOT on the list of approved city activities.']],
  robbery: [["Sal's Pre-Owned", 'Nice score. I can launder that for 40%. Car-wash joke. Mostly.'], ['Uncle Dale', 'Cash is the only currency they can\'t track. Except serial numbers. Burn the serial numbers.']],
  death: [['Grandma', 'The hospital called. They said you were "fine" and "billed". Call me.'], ['Mayor Tim Arnett', 'On behalf of the city: get well soon. On behalf of the hospital: please pay.'], ['Uncle Dale', "Death is just the government's way of saying you knew too much."]],
  crash: [["Sal's Pre-Owned", "Heard you totaled one. I got a guy. The guy is also me."], ['Uncle Dale', 'Cars are tracked by satellites anyway. Good riddance.'], ['Grandma', 'Were you in an accident?? Wear your seatbelt. And clean underwear.'], ['Mayor Tim Arnett', 'Whoever hit that light pole: that was a historic light pole.']],
  drunk: [['Grandma', 'Drink some water, sweetie. And eat some bread.'], ['Uncle Dale', "Beer is liquid bread. Bread is a cover-up. Keep drinking, it's research."]],
  cop: [['Uncle Dale', "Hurting cops?? Okay that's too far even for me. Mostly."], ['Mayor Tim Arnett', "The police union is going to make me buy them a new boat. Thanks a lot."]],
};

// ---------- news log (the Tattler's front page) ----------
export const news = [];
const HEAD = {
  kill: ['Body Found in {a}; Police "Pretty Sure" It Was Murder', 'Deadly Attack in {a} Ruins Everyone\'s Tuesday', '{a} Neighbors Report Killing, Also Loud Music'],
  gunfire: ['Shots Fired in {a}. Again.', 'Gunfire Startles {a}; Local Dog Unimpressed', 'Residents of {a} Now Recognize Gun Models By Sound'],
  assault: ['Local Punched in {a}, Demands Apology', 'Fistfight Breaks Out in {a} Over Nothing', 'Man in {a} Slapped So Hard He Saw Moline'],
  carjack: ['Driver Yanked From Car in {a}: "I Just Got It Detailed"', 'Carjacking in {a}; Victim Mostly Upset About Playlist', 'Car Stolen in {a} With Dog Still Inside (Dog Fine, Was Navigator)'],
  steal: ['Car Vanishes From {a} Curb; Owner Blames Uncle', 'Another Car Stolen in {a}. Locks, People.'],
  military: ['Army Hardware Missing From Arsenal; Last Seen Over {a}', 'Arsenal Guards "Only Looked Away for a Second"', 'Tank Seen Rolling Through {a}; Museum Says It Was Not On Loan'],
  breakin: ['Car Alarm in {a} Wails for 20 Minutes; Nobody Checks', 'Window Smashed in {a}: "They Didn\'t Even Take the Change"'],
  breakinQuiet: ['Window Smashed in {a}: "They Didn\'t Even Take the Change"', '{a} Resident Finds Glass Where Car Used to Be'],
  copcar: ['Police Cruiser Stolen From Outside Station in {a}; Chief "Furious, Also Impressed"', 'Squad Car Taken in {a}. Officers Now Carpooling.'],
  hitcop: ['Officer Assaulted in {a}; Donut Shop Holds Vigil', 'Police Under Attack in {a}, Request "Bigger Hats"'],
  robbery: ['Store Robbed at Gunpoint in {a}; Clerk Takes Rest of Day Off', 'Armed Robbery in {a}. Thief Also Took a Slushie.', 'Masked Bandit Hits {a} Shop, Leaves One-Star Review'],
  crash: ['Wreck in {a} Leaves Traffic Light Emotionally Shaken', 'Car Crash in {a}: Witnesses Say Driver Was "Going Like Heck"', 'Speeding Driver Rearranges {a} Street Furniture'],
  death: ['Local Resident Hospitalized in {a}, Billed Immediately', 'Person Collapses in {a}; Paramedics Charge Extra for Stairs'],
  drunk: ['Man Seen Arguing With Mailbox in {a}', 'Drunk Local in {a} Proposes to Parking Meter'],
  wanted: ['Police Chase Tears Through {a}; Footage Goes Viral', 'Wanted Suspect Last Seen in {a}, Described As "Fast"'],
};
export const FILLER = ['Mississippi River Reported "Still Wet"', 'Mayor Arnett Cuts Ribbon; Ribbon Files Complaint', 'Bix 7 Runners Still Unsure Why They Do It', 'Local Man Finds Parking Spot Downtown, Weeps', 'Quad Cities Agree on Nothing, Again', 'Corn Prices Up; Corn Unavailable for Comment', 'Skybridge Lights Change Color; Residents Change Opinions', 'River Bandits Mascot Denies Being an Actual Bandit'];
// main.js report() and update() below call this for crimes, robberies, deaths, crashes...
export function log(type, x, z) {
  const area = (x !== undefined && W.areaAt(x, z)[0]) || 'Davenport', last = news[0], now = performance.now();
  if (last && last.type === type && last.area === area && now - last.at < 30000) { last.n++; last.at = now; return; }
  news.unshift({ type, area, n: 1, at: now, time: clockText() });
  news.length = Math.min(news.length, 20);
  marketEvent(type); // the BargeX stock market reacts to what you do (src/market.js)
  const rk = type === 'hitcop' || type === 'killcop' ? 'cop' : type;
  if (REACT[rk]) react(rk);
}

// ---------- messages ----------
const threads = new Map(); // from -> { msgs: [{ msg, time, me? }], unread, replies? }
// replies (story mode): [{ label, act }] offered under the thread; picking one sends it and runs its act (Dain, 2026-12-14)
export function text(from, msg, replies = null) {
  if (!threads.has(from)) threads.set(from, { msgs: [], unread: 0 });
  const th = threads.get(from);
  th.msgs.push({ msg: String(msg), time: clockText() }); th.unread++; th.at = performance.now(); th.typing = false; clearTimeout(th.typT);
  if (replies) th.replies = replies;
  if (th.msgs.length > 40) th.msgs.shift();
  card(from, msg);
  if (open) render();
}
let reactAt = -1e9;
function react(kind) {
  const now = performance.now();
  if (now - reactAt < 180000 || Math.random() > 0.35) return; // (at most one every 3 min, about a third of the time)
  reactAt = now;
  const [from, msg] = pick(REACT[kind]);
  later(() => text(from, msg), 2500 + Math.random() * 5000);
}
// GTA-style notification card in the feed, with a ping
function card(from, msg) {
  if (!ui.el.feed) return;
  const li = document.createElement('li'); li.className = 'phCard';
  const av = document.createElement('span'); av.className = 'phAv'; av.style.background = colorOf(from); av.textContent = unkeep(plain(from))[0];
  const d = document.createElement('div'), b = document.createElement('b'), p = document.createElement('p');
  b.textContent = from; p.textContent = msg; d.append(b, p); li.append(av, d);
  ui.el.feed.prepend(li);
  later(() => li.remove(), 8000);
  if (!fx.play('notify', 0.4, { bus: 'ui', exact: true })) beep([[1320, 0], [1760, 0.1]], 0.1); // the text-message chime
}
function beep(notes, vol, len = 0.22) {
  const { ac, out } = fx.audio();
  if (!ac || !out) return;
  for (const [f, d] of notes) {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + d;
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.05);
  }
}
const ring = () => { if (!fx.play('ringtone', 0.3, { bus: 'ui', exact: true })) beep([[440, 0], [480, 0], [440, 0.5], [480, 0.5]], 0.05, 0.4); };

// ---------- calls ----------
let call = null;
function dial(name, answer) {
  const c = (call = { name, text: 'Calling...' });
  push(callScreen, 1); ring();
  later(async () => {
    if (call !== c) return;
    c.text = (await answer()) || '...';
    if (call === c && open) render();
  }, 1400);
}
function callScreen() { return { title: call ? call.name : '', color: call ? colorOf(call.name) : '#333', rows: [{ label: call ? call.text : '', big: true }, { label: 'Hang up', act: back, cls: 'hang' }] }; }
// hang up, put the phone away, then act (so overlays like the mechanic's menu aren't covered)
const thenClose = (f, ms = 1100) => later(() => { close(); if (!ctx.player().dead) f(); }, ms);

function mechanic() { thenClose(() => ctx.mechanic()); return 'Mechanic. Which car do you want dropped off?'; }
// bring a garage car (slot i, or the last one out) to the nearest street
async function arnettAuto(i) {
  const g = await garage();
  if (g && g.deliver) {
    const cars = g.cars(), c = cars[i ?? cars.findIndex((x) => x.selected)];
    if (!c) return 'No personal vehicle yet. Buy one online or get a tracker fitted at Arnett Auto';
    if (c.dead) return `Your ${c.name} was destroyed. File a claim at mostlymutual.com first`;
    if (c.kind !== 'road' || c.hangar) { g.deliver(c.i); return g.waitNote(c.i); } // (aircraft, boats, the tank: they wait somewhere; garage.js says where)
    if (g.blips().length && c.selected) return `Your ${c.name} is already out. It's on your map.`;
    if (ctx.player().inHall) return 'We deliver to the street. Go outside and call back.'; // (deep in a mall or terminal; from a shop or the casino it comes to the street by the door)
    thenClose(() => g.deliver(c.i)); return `Arnett Auto. Your ${c.name} is on the way. Follow the GPS.`;
  }
  return 'Arnett Auto: garage not available.';
}
// Arnett Auto: with more than one car in the garage, pick which one first
async function garageMenu() {
  const g = await garage();
  if (!g || g.cars().length < 2) { dial('Arnett Auto', arnettAuto); return; }
  push(() => ({ title: 'Arnett Auto', color: colorOf('Arnett Auto'), rows: g.cars().map((c) => ({ label: c.name, sub: c.place, act: () => dial('Arnett Auto', () => arnettAuto(c.i)) })) }));
}
// your Dynasty Ate agent: your places (a GPS waypoint to each), or the pitch when you don't have one
async function agentMenu() {
  const P = await propMod(); if (!P) return;
  await P.ready();
  const mine = P.owned();
  if (!mine.length) { dial('Dynasty Ate', () => 'Dynasty Ate. You don\'t own a property yet. Listings are at dynastyate.com.'); return; }
  // each place: go there now (fast travel: you're inside), or a GPS waypoint to its door (Dain 2026-12-10)
  const place = (p) => {
    const rows = [];
    if (P.hasHome(p)) rows.push({ label: `Go to ${P.homeWord(p)}`, sub: 'Fast travel: you arrive inside', act: () => { close(); ctx.travel?.(p, 'home'); } });
    if (P.hasGarage(p)) rows.push({ label: P.isHangar(p) ? 'Go to hangar' : 'Go to garage', sub: 'Fast travel: you arrive inside', act: () => { close(); ctx.travel?.(p, 'garage'); } });
    rows.push({ label: 'GPS to the door', sub: `${p.addr}, ${p.town}`, act: () => { P.gps(p); ui.flashPrompt(`Waypoint: ${P.title(p)}`); back(); } });
    push(() => ({ title: P.title(p), color: colorOf('Dynasty Ate'), rows }));
  };
  push(() => ({ title: 'Dynasty Ate', color: colorOf('Dynasty Ate'), rows: mine.map((p) => ({ label: P.title(p), sub: `${P.TIERS[p.tier].label} · ${p.town}`, act: () => place(p) })) }));
}
const TAXI_WAIT = 180000; // 3 minutes between rides (Dain, 2026-12-13)
let lastTaxi = -Infinity;
function taxi() {
  const p = ctx.player(), wp = ctx.waypoint();
  const left = TAXI_WAIT - (performance.now() - lastTaxi);
  if (left > 0) { const m = Math.ceil(left / 60000), sec = Math.ceil(left / 1000); return `Quad City Cab. All our cabs are out. Call back in ${sec > 60 ? m + ' minutes' : sec + ' seconds'}.`; }
  if (!wp) return 'Quad City Cab. Set a waypoint first, then call back.';
  if (p.inVeh) return 'Quad City Cab. Get out of your car first, then call back.';
  if (p.inRoom) return 'Quad City Cab. Go outside first, then call back.';
  if (wanted.stars > 0) return 'Quad City Cab. No rides while you are wanted.';
  const d = Math.hypot(wp.x - p.x, wp.z - p.z);
  if (d < 60) return 'Quad City Cab. Your waypoint is too close for a ride.';
  const fare = Math.round(10 + (d / 1609) * 4);
  if (!spend(fare)) return `Quad City Cab. $${fare} for ${fmtDist(d)}, cash only. Not enough cash.`;
  fx.soundCash();
  lastTaxi = performance.now();
  thenClose(() => ctx.taxi(wp.x, wp.z), 1600);
  return `Quad City Cab. ${fmtDist(d)} to your waypoint: $${fare}. Your cab is here.`;
}
// 911: a real unit drives to you. Calling for no reason just gets a lecture.
const busy = {};
function emergency(kind) {
  const now = performance.now();
  if (busy[kind] && now - busy[kind] < 60000) return 'Dispatch: A unit is already on the way.';
  if (kind === 'cop' && wanted.stars > 0) return 'Dispatch: You are wanted. Police are already after you.';
  const here = (done) => ({ get x() { return ctx.player().x; }, get z() { return ctx.player().z; }, h: 0, dead: true, burnAt: 1, call: done });
  const t = here(() => {
    busy[kind] = 0;
    if (kind === 'amb') {
      const p = ctx.player();
      if (p.dead) return;
      ctx.heal();
      const bill = Math.min(eco.cash, 50); eco.cash -= bill;
      text('Dispatch', `Paramedics patched you up.${bill ? ` Bill: $${bill}.` : ''}`);
    } else if (kind === 'cop') text('Dispatch', 'Police checked the area. Nothing to report.');
    else text('Dispatch', 'Fire crew checked the area. No fire found.');
  });
  if (!dispatch(kind, t)) return 'Dispatch: No units available.';
  busy[kind] = now;
  return { cop: 'Dispatch: Police are on the way.', amb: 'Dispatch: An ambulance is on the way.', fire: 'Dispatch: A fire truck is on the way.' }[kind];
}
const CONTACTS = () => [
  { name: 'Arnett Auto', menu: garageMenu },
  { name: 'Mechanic', answer: mechanic },
  { name: 'Dynasty Ate', menu: agentMenu },
  { name: 'Quad City Cab', answer: taxi },
  { name: '911 Emergency', menu: () => push(nineOneOne) },
  ...EXTRA.map((c) => ({ name: c.name, menu: () => c.menu(push, note, render) })),
  ...NAMES.map((n) => ({ name: n, answer: () => pick(CHARS[n].calls) })),
];
function contacts() {
  return { title: 'Contacts', color: '#3b8a4a', rows: CONTACTS().map((c) => ({ label: c.name, av: c.name, act: () => (c.menu ? c.menu() : dial(c.name, c.answer)) })) };
}
function nineOneOne() {
  const row = (label, kind) => ({ label, act: () => dial('Dispatch', () => emergency(kind)) });
  return { title: '911', color: '#d23c30', rows: [row('Police', 'cop'), row('Ambulance', 'amb'), row('Fire', 'fire')] };
}

// ---------- messages app ----------
function messages() {
  const list = [...threads.entries()].sort((a, b) => b[1].at - a[1].at);
  if (!list.length) return { title: 'Messages', color: '#1c1c1e', rows: [{ label: 'No messages yet', sub: 'Texts you get show up here' }] };
  return { title: 'Messages', color: '#1c1c1e', rows: list.map(([from, th]) => { const last = th.msgs[th.msgs.length - 1];
    return { label: from, av: from, sub: th.typing ? 'typing…' : (last.me ? 'You: ' : '') + last.msg, right: th.unread ? '●' : last.time, cls: 'thr' + (th.unread ? ' unread' : ''), act: () => openThread(from) }; }) };
}
// a conversation (Dain, 2026-12-14: "make the text message thing way better"): bubbles, the time, a typing bubble while
// they answer, Delivered under yours, and the replies you can send as buttons at the bottom
function openThread(from) {
  const th = threads.get(from); th.unread = 0;
  const reply = (r) => {
    th.msgs.push({ msg: r.label, time: clockText(), me: true }); th.replies = null; th.at = performance.now();
    if (th.msgs.length > 40) th.msgs.shift();
    fx.soundUi?.('click');
    try { r.act?.(); } catch (e) { console.warn('reply', e); }
    render();
  };
  push(() => { th.unread = 0; return { chat: true, title: from, color: colorOf(from), th, rows: (th.replies || []).map((r) => ({ label: r.label, act: () => reply(r) })) }; }, 0);
}
// someone is answering: the typing bubble until their text arrives (or `ms` runs out)
export function typing(from, ms = 3000) {
  if (!threads.has(from)) return;
  const th = threads.get(from); th.typing = true; clearTimeout(th.typT); th.typT = setTimeout(() => { th.typing = false; if (open) render(); }, ms);
  if (open) render();
}
export const unreadFrom = (from) => threads.get(from)?.unread || 0;
export const repliesFor = (from) => (threads.get(from)?.replies || []).map((r) => r.label); // (debug / testing)
export function replyTo(from, i) { const th = threads.get(from), r = th?.replies?.[i]; if (!r) return false; th.msgs.push({ msg: r.label, time: clockText(), me: true }); th.replies = null; r.act?.(); return true; } // (debug / testing)

// ---------- internet ----------
// The Internet app opens the full-screen browser (src/web/browser.js; its sites are src/web/sites/*.js). LEGACY: any old
// phone-row sites still to show as browser tiles (none now).
const LEGACY = [
];
function internet() { web.openWeb('home', null, 'phone'); }
// a Tattler headline for a news entry (the same one each time for the same entry)
export const headline = (e) => pick2(HEAD[e.type] || HEAD.assault, e).replace('{a}', e.area);
function pick2(a, e) { return a[(e.time.charCodeAt(4) + e.area.length) % a.length]; }

// ---------- home ----------
const APPS = [
  { name: 'Contacts', icon: '☎', fn: contacts },
  { name: 'Messages', icon: '✉', fn: messages },
  { name: 'Internet', icon: '◎', act: internet },
  { name: 'Business', icon: '💼', act: () => web.openWeb('rookco', null, 'phone') }, // run your businesses (src/web/sites/rookco.js)
  { name: 'Taxi', icon: '🚕', act: () => dial('Quad City Cab', taxi) },
  { name: '911', icon: '✚', fn: nineOneOne },
  { name: 'Mechanic', icon: '🔧', act: () => dial('Mechanic', mechanic) },
  { name: 'Cash Tapp', icon: '💸', act: () => web.openWeb('cashtapp', null, 'phone') }, // send / request money (src/web/sites/cashtapp.js)
];
const COLS = 3;

// ---------- DOM ----------
const CSS = `
#phone { position: absolute; right: max(24px, 4vw); bottom: 18px; width: 250px; height: min(470px, 66vh); padding: 12px 9px 14px; box-sizing: border-box; background: #0d0d0e; border-radius: 30px; box-shadow: 0 0 0 2px #2a2a2c, 0 18px 40px rgba(0,0,0,.6); pointer-events: auto; transform: translateY(calc(100% + 30px)); transition: transform .3s cubic-bezier(.2,.8,.25,1), visibility 0s .3s; font: 500 16px/1.2 var(--hud); text-shadow: none; color: #fff; visibility: hidden; }
#phone.on { transform: none; visibility: visible; transition: transform .3s cubic-bezier(.2,.8,.25,1); }
@media (prefers-reduced-motion: reduce) { #phone { transition: none; } }
#phone .scr { position: relative; height: 100%; border-radius: 20px; overflow: hidden; display: grid; grid-template-rows: auto auto 1fr auto; background: #222 center / cover; }
#phone .bar { display: flex; justify-content: space-between; align-items: center; padding: 5px 12px; font-size: 13px; background: rgba(0,0,0,.55); letter-spacing: .5px; }
#phone .bar i { font-style: normal; opacity: .85; }
#phone .hd { padding: 7px 12px 6px; font: 22px/1 var(--display); letter-spacing: .5px; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#phone .bd { overflow-y: auto; scrollbar-width: none; display: grid; align-content: start; gap: 2px; padding: 2px 0; }
#phone .bd::-webkit-scrollbar { display: none; }
#phone .row { display: grid; grid-template-columns: auto 1fr auto; gap: 8px; align-items: center; width: 100%; text-align: left; border: 0; padding: 7px 11px; background: rgba(0,0,0,.65); color: #fff; font: inherit; cursor: pointer; }
#phone .row > span { min-width: 0; }
#phone .row b { display: block; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#phone .row.wrap b { white-space: normal; font-weight: 500; }
#phone .row small { display: block; color: rgba(255,255,255,.62); font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#phone .row.wrap small { white-space: normal; }
#phone .row.big b { font: 26px/1.1 var(--display); white-space: normal; text-align: center; padding: 14px 0; }
#phone .row em { font-style: normal; font-weight: 600; color: #72c472; font-variant-numeric: tabular-nums; }
#phone .row.dim { color: rgba(255,255,255,.45); }
#phone .row.dim em { color: rgba(114,196,114,.5); }
#phone .row.hang em, #phone .row.hang b { color: #ff6b5e; }
#phone .row.sel { background: #fff; color: #000; }
#phone .row.sel small { color: rgba(0,0,0,.6); }
#phone .row.sel em { color: #1f7a2a; }
#phone .row.sel.hang b { color: #b3261e; }
#phone .av, .phCard .phAv { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; font-weight: 600; font-size: 15px; color: #fff; flex: none; }
#phone .home { display: grid; grid-template-columns: repeat(${COLS}, 1fr); gap: 8px; padding: 10px; align-content: end; }
#phone .app { display: grid; justify-items: center; gap: 4px; padding: 10px 2px 7px; border: 0; border-radius: 12px; background: rgba(0,0,0,.6); color: #fff; font: 500 13px/1 var(--hud); cursor: pointer; }
#phone .app span { font-size: 26px; line-height: 1; }
#phone .app.sel { background: #fff; color: #000; }
#phone .clock { text-align: center; padding: 22px 0 0; font: 600 54px/1 var(--hud); text-shadow: 0 2px 8px rgba(0,0,0,.6); }
#phone .chatHd { display: grid; grid-template-columns: auto auto 1fr; align-items: center; gap: 8px; padding: 7px 10px; font: 600 16px/1.1 var(--hud); letter-spacing: 0; border-bottom: 1px solid rgba(255,255,255,.08); }
#phone .chatHd .bk { display: grid; place-items: center; color: #0a84ff; cursor: pointer; padding: 2px 2px 2px 0; background: none; }
#phone .chatHd .nm { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#phone .bd.chat { background: #000; display: flex; flex-direction: column; gap: 2px; padding: 6px 8px 8px; font: 500 14px/1.28 var(--hud); }
#phone .ts { align-self: center; margin: 8px 0 4px; font-size: 11px; color: rgba(235,235,245,.55); }
#phone .bub { position: relative; max-width: 78%; padding: 6px 10px; border-radius: 16px; white-space: pre-wrap; overflow-wrap: anywhere; animation: phBub .22s ease-out both; }
#phone .bub.them { align-self: flex-start; background: #3a3a3c; color: #fff; }
#phone .bub.me { align-self: flex-end; background: #0a84ff; color: #fff; }
#phone .bub.them.tail { border-bottom-left-radius: 5px; margin-bottom: 4px; }
#phone .bub.me.tail { border-bottom-right-radius: 5px; margin-bottom: 4px; }
#phone .dlv { align-self: flex-end; margin: -2px 2px 2px; font-size: 10px; color: rgba(235,235,245,.5); }
#phone .bub.typ { display: flex; gap: 4px; padding: 10px 12px; }
#phone .bub.typ i { width: 7px; height: 7px; border-radius: 50%; background: rgba(255,255,255,.55); animation: phDot 1.2s infinite ease-in-out; }
#phone .bub.typ i:nth-child(2) { animation-delay: .15s; } #phone .bub.typ i:nth-child(3) { animation-delay: .3s; }
#phone .rep { margin-top: auto; padding-top: 10px; display: grid; gap: 6px; }
#phone .rep small { font-size: 11px; color: rgba(235,235,245,.55); text-transform: uppercase; letter-spacing: .6px; padding-left: 4px; }
#phone .opt { border: 1.5px solid #0a84ff; border-radius: 16px; background: transparent; color: #4aa3ff; font: 600 13.5px/1.25 var(--hud); padding: 7px 11px; text-align: left; cursor: pointer; }
#phone .opt.sel { background: #0a84ff; color: #fff; }
#phone .row.thr em { color: rgba(235,235,245,.55); font-weight: 500; font-size: 12px; }
#phone .row.thr.unread em { color: #0a84ff; font-size: 14px; }
#phone .row.thr.unread b { font-weight: 700; }
#phone .row.thr.sel em { color: rgba(0,0,0,.55); }
@keyframes phBub { from { opacity: 0; transform: translateY(6px) scale(.97); } }
@keyframes phDot { 0%, 60%, 100% { opacity: .35; transform: none; } 30% { opacity: 1; transform: translateY(-2px); } }
@media (prefers-reduced-motion: reduce) { #phone .bub, #phone .bub.typ i { animation: none; } }
#phone .note { padding: 6px 11px; font-size: 13px; background: rgba(0,0,0,.8); color: #ffd23f; }
#feed li.phCard { display: grid; grid-template-columns: auto 1fr; gap: 9px; align-items: start; padding-right: 12px; }
#feed li.phCard::after { display: none; }
.phCard b { display: block; font-weight: 600; }
.phCard p { margin: 1px 0 0; font-size: 15px; color: rgba(255,255,255,.85); }
`;

export function initPhone(c) {
  ctx = c;
  garage().then((g) => g?.setTexter?.(text)); // (Mostly Mutual texts you when a personal car is destroyed)
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  root = document.createElement('div'); root.id = 'phone'; root.setAttribute('aria-label', 'Phone');
  root.innerHTML = '<div class="scr"><div class="bar"><i>▂▄▆█ DAV</i><i class="t"></i><i>▮▮▮▯</i></div><div class="hd"></div><div class="bd"></div><div class="note" hidden></div></div>';
  scr = root.querySelector('.scr'); head = root.querySelector('.hd'); body = root.querySelector('.bd');
  // a plain phone wallpaper (Dain, 2026-12-14: like a stock iPhone background, not the loading pictures): soft colour waves
  scr.style.backgroundImage = 'radial-gradient(120% 60% at 15% 0%, #ff8a5c 0%, rgba(255,138,92,0) 60%), radial-gradient(110% 70% at 100% 45%, #b14fd8 0%, rgba(177,79,216,0) 62%), radial-gradient(130% 70% at 0% 100%, #1f6bff 0%, rgba(31,107,255,0) 65%), linear-gradient(170deg, #3a2a8c 0%, #1b1f5e 55%, #0b1236 100%)';
  const hud = document.getElementById('hud'), shop = document.getElementById('shop');
  if (shop && shop.parentNode === hud) hud.insertBefore(root, shop); else (hud || document.body).append(root); // under the pause menu
  root.addEventListener('mousedown', (e) => e.preventDefault()); // keep keyboard focus on the game
  web.initBrowser(ctx, {
    text,
    legacy: () => LEGACY.map((l) => ({ ...l, open: () => { web.close(); if (!open) openPhone(); push(l.fn); } })),
    closed: () => { if (open) render(); },
  });
}
// the browser straight on a site (an ATM opens the bank: closing it goes back to the game, not the phone)
export const openWeb = (id, arg, where = 'atm') => web.openWeb(id, arg, where);

function push(fn, sel = 0) { stack.push({ fn, sel }); render(); }
function back() {
  if (stack.length && stack[stack.length - 1].fn === callScreen) call = null;
  stack.pop();
  if (!stack.length) close(); else render();
}
function openPhone() {
  open = true; stack.length = 0; call = null; stack.push({ fn: () => ({ home: true }), sel: 0 });
  root.classList.add('on'); render(); fx.soundClick();
}
function close() { open = false; call = null; root.classList.remove('on'); }
let noteT = 0;
function note(t) { const n = root.querySelector('.note'); n.textContent = t; n.hidden = false; clearTimeout(noteT); noteT = setTimeout(() => { n.hidden = true; }, 2200); }

function render() {
  if (!open) return;
  const top = stack[stack.length - 1], s = top.fn();
  body.innerHTML = '';
  root.querySelector('.t').textContent = clockText();
  if (s.home) {
    head.innerHTML = ''; head.style.background = 'none'; head.className = 'hd';
    const clk = document.createElement('div'); clk.className = 'clock'; clk.textContent = clockText(); head.append(clk);
    body.className = 'bd home';
    top.sel = Math.min(top.sel, APPS.length - 1);
    APPS.forEach((a, i) => {
      const b = document.createElement('button'); b.className = 'app' + (i === top.sel ? ' sel' : '');
      const unread = a.name === 'Messages' ? [...threads.values()].reduce((n, t) => n + t.unread, 0) : 0;
      b.innerHTML = `<span>${a.icon}</span>${a.name}${unread ? ` (${unread})` : ''}`;
      b.addEventListener('click', () => { top.sel = i; choose(); });
      body.append(b);
    });
    return;
  }
  if (s.chat) { renderChat(top, s); return; }
  body.className = 'bd'; head.className = 'hd';
  head.textContent = s.title; head.style.background = s.color;
  top.rows = s.rows;
  top.sel = Math.max(0, Math.min(top.sel, s.rows.length - 1));
  s.rows.forEach((r, i) => {
    const b = document.createElement('button');
    b.className = 'row' + (r.wrap ? ' wrap' : '') + (r.big ? ' big' : '') + (r.dim ? ' dim' : '') + (r.cls ? ' ' + r.cls : '') + (i === top.sel ? ' sel' : '');
    if (r.av) { const a = document.createElement('span'); a.className = 'av'; a.style.background = colorOf(r.av); a.textContent = unkeep(plain(r.av))[0]; b.append(a); } else b.append(document.createElement('i'));
    const t = document.createElement('span'), l = document.createElement('b'); l.textContent = r.label; t.append(l);
    if (r.sub) { const sm = document.createElement('small'); sm.textContent = r.sub; t.append(sm); }
    const em = document.createElement('em'); em.textContent = r.right || '';
    b.append(t, em);
    b.addEventListener('click', () => { top.sel = i; choose(); });
    body.append(b);
  });
  body.children[top.sel]?.scrollIntoView({ block: 'nearest' });
}
function renderChat(top, s) {
  const th = s.th;
  head.innerHTML = ''; head.style.background = 'rgba(28,28,30,.94)'; head.className = 'hd chatHd';
  const back_ = document.createElement('span'); back_.className = 'bk'; back_.innerHTML = '<svg viewBox="0 0 12 20" width="11" height="18"><path d="M10 2 2 10l8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'; back_.addEventListener('click', () => back());
  const av = document.createElement('span'); av.className = 'av'; av.style.background = s.color; av.textContent = unkeep(plain(s.title))[0];
  const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = s.title;
  head.append(back_, av, nm);
  body.className = 'bd chat';
  let lastTime = '';
  th.msgs.forEach((m, i) => {
    if (m.time !== lastTime) { const t = document.createElement('div'); t.className = 'ts'; t.textContent = m.time; body.append(t); lastTime = m.time; }
    const next = th.msgs[i + 1], b = document.createElement('div');
    b.className = 'bub ' + (m.me ? 'me' : 'them') + (!next || !!next.me !== !!m.me || next.time !== m.time ? ' tail' : '');
    b.textContent = m.msg; body.append(b);
  });
  const lastMe = th.msgs.length && th.msgs[th.msgs.length - 1].me;
  if (lastMe && !th.typing) { const d = document.createElement('div'); d.className = 'dlv'; d.textContent = 'Delivered'; body.append(d); }
  if (th.typing) { const t = document.createElement('div'); t.className = 'bub them tail typ'; t.innerHTML = '<i></i><i></i><i></i>'; body.append(t); }
  top.rows = s.rows; top.sel = Math.max(0, Math.min(top.sel, s.rows.length - 1));
  if (s.rows.length) {
    const box = document.createElement('div'); box.className = 'rep';
    const lab = document.createElement('small'); lab.textContent = 'Reply'; box.append(lab);
    s.rows.forEach((r, i) => {
      const b = document.createElement('button'); b.className = 'opt' + (i === top.sel ? ' sel' : ''); b.textContent = r.label;
      b.addEventListener('click', () => { top.sel = i; choose(); }); box.append(b);
    });
    body.append(box);
  }
  body.scrollTop = body.scrollHeight;
}
function choose() {
  const top = stack[stack.length - 1];
  if (top.fn().home) { const a = APPS[top.sel]; if (a.fn) push(a.fn); else a.act(); return; }
  const r = top.rows && top.rows[top.sel];
  if (r && r.act) r.act();
  else render();
}
function move(d) {
  const top = stack[stack.length - 1], n = top.fn().home ? APPS.length : (top.rows || []).length;
  top.sel = Math.max(0, Math.min(n - 1, top.sel + d));
  render();
}

// main.js keydown hook: returns true when the phone used the key (so it doesn't drive or walk)
// Esc with the mouse captured: the browser frees the pointer (and may or may not send the keydown).
// key() and unlocked() both see that one Esc; whichever comes first backs the phone, the other just swallows it.
let escAt = -1e9;
const sameEsc = () => performance.now() - escAt < 300;
export function key(e) {
  if (e.key === 'Escape' && sameEsc()) return true;
  if (!open) {
    if (e.key !== 'ArrowUp' || e.repeat || ctx.player().dead || ctx.busy()) return false;
    openPhone(); return true;
  }
  const home = stack.length === 1;
  switch (e.key) {
    case 'ArrowUp': move(home ? -COLS : -1); return true;
    case 'ArrowDown':
      if (home && stack[0].sel + COLS >= APPS.length) { if (!e.repeat) close(); return true; }
      move(home ? COLS : 1); return true;
    case 'ArrowLeft': if (home) move(-1); return true;
    case 'ArrowRight': if (home) move(1); return true;
    case 'Enter': if (!e.repeat) choose(); return true;
    case 'Backspace': case 'Escape': if (e.key === 'Escape') escAt = performance.now(); if (!e.repeat) back(); return true;
  }
  return false;
}
export const isOpen = () => open || web.isOpen(); // (the browser counts: no weapon wheel, shooting... while it's up)
export const inCall = () => open && !!call; // (the player holds the phone to their ear: src/anim.js)
// main.js pointerlockchange: true = the phone took this unlock, don't open the pause menu
export function unlocked() {
  if (web.isOpen()) return true; // the browser freed the mouse itself
  if (sameEsc()) return true;
  if (!open) return false;
  escAt = performance.now(); back(); return true;
}

// per-frame from main.js: random texts over time and reactions to what you do
let textT = 240 + Math.random() * 240, clockT = 0, last = null;
export function update(dt) {
  const p = ctx.player(), busy = ctx.busy(); // pause menu, shop, minigame or loading screen up
  if (!busy) textT -= dt;
  if (textT <= 0) { textT = 420 + Math.random() * 420; const n = pick(NAMES); text(n, pick(CHARS[n].texts)); } // (a text every 7-14 min: Dain 2026-12-10, was 2-5)
  if (open && (clockT -= dt) <= 0) { clockT = 1; root.querySelector('.t').textContent = clockText(); }
  if (open && (p.dead || busy)) close();
  if (web.isOpen()) { if (p.dead || busy) web.close(); else web.tick(); }
  const now = { stars: wanted.stars, robbed: eco.robbed, copCars: eco.copCars, dead: p.dead, drunk: drunk.lvl > 0.75, speed: p.inVeh ? p.speed : 0 };
  if (last) {
    if (now.stars > 0 && last.stars === 0) log('wanted', p.x, p.z);
    if (now.robbed > last.robbed) log('robbery', p.x, p.z);
    if (now.copCars > last.copCars) marketEvent('copcar'); // (Bluelight Fleet sells the replacements)
    if (now.dead && !last.dead) log('death', p.x, p.z);
    if (now.drunk && !last.drunk) log('drunk', p.x, p.z);
    if (last.speed - now.speed > 12 && p.inVeh) log('crash', p.x, p.z); // lost 12 m/s in one frame: hit something hard
  }
  last = now;
}
