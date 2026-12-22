// The phone, GTA V-style in play but drawn like an iPhone (Dain, 2026-12-14): Up arrow raises it (bottom-right) while the
// game keeps running. Arrows move, Enter picks, Backspace / Esc go back (Down on the dock puts it away). Mouse works too.
// The home screen holds what only the phone does (Contacts, Messages, Alerts, Map, Taxi, Mechanic, 911, Passive) plus the
// Crew app and Instasnap; everything else that is a website (Bank, Business, Jobs, Goals, BargeX...) lives on the Internet
// and only gets an icon here if the player adds one from the browser's bar (src/web/pins.js; Dain 2026-12-22). Two rows of
// widgets on top: time, place and weather, then money and the next goal, each opening its site. Other systems can send texts with phone.text(from, msg).
// Story mode (Dain, 2026-12-14): no funny locals (no contacts, random texts or reaction texts); story characters still text.
import { STORY, plain, unkeep, skey } from './story/mode.js'; // (story mode's plain names: the avatar letters follow them)
import * as ui from './ui.js';
import * as fx from './fx.js';
import * as W from './world.js';
import { eco, spend } from './economy.js';
import { wanted } from './wanted.js';
import { drunk } from './drunk.js';
import { clockText as clock24, sky } from './daynight.js';
import { KIND as WX, temp } from './weathertext.js';
import { net } from './net.js';
import * as ladder from './ladder.js';
import * as pins from './web/pins.js';
import { siteIcon, siteBg } from './web/icons.js';
import { pending, pendingAll } from './web/pending.js';
// the phone tells 12-hour time (Dain, 2026-12-14): "10:14 PM" on texts and the news, "10:14" in the status bar and widget
const clockText = () => { const [h, m] = clock24().split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const clockShort = () => clockText().replace(/ [AP]M$/, '');
import { dispatch } from './emergency.js';
import { fmtDist } from './util.js';
import * as web from './web/browser.js';
import * as pmsg from './pmsg.js'; // player conversations kept in the browser (shared with the menu's Messages tab)
import * as notify from './notify.js'; // the notification centre (the Alerts app)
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
// Story mode keeps Flynn's texts (Dain, 2026-12-15: "there should be some sort of message history players can go through"):
// every thread is saved in localStorage tat-story-texts (so it rides the story save to the account too, net.js storyPush)
// and loaded when the phone starts. Each message keeps the real date (d) for the day labels in a thread.
const KEEP_N = STORY ? 150 : 40, TEXTS_KEY = skey('tat-texts');
function addMsg(th, m) {
  m.d = Date.now(); th.msgs.push(m); th.at = m.d;
  while (th.msgs.length > KEEP_N) th.msgs.shift();
  saveTexts();
  return m;
}
let saveT = 0;
function saveTexts() {
  if (!STORY) return;
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    const t = [...threads.entries()].filter(([, th]) => th.msgs.length && !th.player)
      .map(([from, th]) => [from, { u: th.unread, at: th.at, m: th.msgs.map((m) => ({ s: m.msg, h: m.time, d: m.d, ...(m.me ? { me: 1 } : {}), ...(m.fail ? { f: 1 } : {}) })) }]);
    try { localStorage.setItem(TEXTS_KEY, JSON.stringify({ v: 1, t })); } catch (e) { console.warn('texts', e); }
  }, 400);
}
function loadTexts() {
  if (!STORY) return;
  let o = null; try { o = JSON.parse(localStorage.getItem(TEXTS_KEY) || 'null'); } catch {}
  if (!o || o.v !== 1 || !Array.isArray(o.t)) return;
  for (const [from, r] of o.t) {
    if (typeof from !== 'string' || !r || !Array.isArray(r.m)) continue;
    threads.set(from, { msgs: r.m.map((m) => ({ msg: String(m.s), time: m.h || '', d: m.d || 0, me: !!m.me, fail: !!m.f, old: true })), unread: r.u | 0, at: r.at || 0 });
  }
}
export function text(from, msg, replies = null, fromPlayer = false) {
  // (a player's thread under the name the game itself texts from, e.g. someone calling themselves Loose Ends before
  // that site ever texted you: theirs moves aside to "Name (2)", the game's own texts never land in a player's thread)
  const cur = threads.get(from);
  if (cur && cur.player && !fromPlayer) { let k = from; for (let i = 2; threads.has(k); i++) k = `${from} (${i})`; threads.delete(from); cur.key = k; threads.set(k, cur); }
  if (!threads.has(from)) threads.set(from, { msgs: [], unread: 0 });
  const th = threads.get(from), last = th.msgs[th.msgs.length - 1];
  th.typing = false; clearTimeout(th.typT);
  if (replies) th.replies = replies;
  // the same text sent again after a reload (a story offer waiting on its answer): it's already in the saved thread
  if (last && last.old && !last.me && last.msg === String(msg)) { if (open) render(); return; }
  addMsg(th, { msg: String(msg), time: clockText() }); th.unread++;
  card(from, msg);
  notify.note('text', unkeep(plain(from)), unkeep(String(msg)), { from });
  if (open) render();
}
// a thread that's there without a card or a chime (story mode after a reload: Tim's thread for his drops)
export function quietThread(from, msg) {
  if (threads.has(from)) return;
  threads.set(from, { msgs: [], unread: 0, at: Date.now() });
  addMsg(threads.get(from), { msg: String(msg), time: clockText() });
}
// a reply that's always on offer in a thread when nothing else is (story mode: "Got a drop for me?" to Tim)
const quicks = new Map();
export function quick(from, fn) { quicks.set(from, fn); }
const quickFor = (from) => { try { return quicks.get(from)?.() || []; } catch { return []; } };
// a text from another player (src/dms.js): their thread can be answered with anything you type
export function playerText(uid, name, msg) {
  const th = playerThread(uid, name); text(th.key, msg, null, true); // (the card plays the chime)
  return th;
}
// the interaction menu's "Send a text" (src/imenu.js): the phone opens on that player's thread
export function textPlayer(uid, name) { const th = playerThread(uid, name); reopen(th.key); return th; }
// Threads are found by name, and a player's name is whatever they typed: a text under the name of one of the game's
// own contacts or sites ("Loose Ends", "Arnett Auto") used to turn that thread into a player's (its replies gone),
// and a second player with the same name took over the first one's thread, so your answers went to whoever texted
// last. A name that's taken by someone or something else gets a thread of its own: "Name (2)".
function playerThread(uid, name) {
  name = String(name || 'Player');
  let key = name;
  for (let i = 2; i < 50; i++) {
    const th = threads.get(key);
    if (th ? th.player && th.uid === uid : !CHARS[key] && !EXTRA.some((c) => c.name === key) && !CONTACTS().some((c) => c.name === key)) break;
    key = `${name} (${i})`;
  }
  if (!threads.has(key)) { // (a new thread starts from the kept history: src/pmsg.js)
    const old = STORY ? [] : pmsg.history(uid).map((h) => ({ msg: h.m, me: h.me, d: h.t, time: new Date(h.t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), old: true }));
    threads.set(key, { msgs: old, unread: 0, at: old.length ? old[old.length - 1].d : Date.now() });
  }
  const th = threads.get(key); th.uid = uid; th.player = true; th.key = key; return th;
}
let reactAt = -1e9;
function react(kind) {
  if (STORY) return; // (story mode: no joke texts from the locals, Dain 2026-12-14)
  const now = performance.now();
  if (now - reactAt < 180000 || Math.random() > 0.35) return; // (at most one every 3 min, about a third of the time)
  reactAt = now;
  const [from, msg] = pick(REACT[kind]);
  later(() => text(from, msg), 2500 + Math.random() * 5000);
}
// GTA-style notification card in the feed, with a ping
export function card(from, msg) { // (also friends.js: a friend request / accepted)
  if (!ui.el.feed) return;
  const li = document.createElement('li'); li.className = 'phCard';
  const av = document.createElement('span'); av.className = 'phAv'; av.style.background = colorOf(from); av.textContent = unkeep(plain(from))[0];
  const d = document.createElement('div'), b = document.createElement('b'), p = document.createElement('p');
  const nm = document.createElement('span'), now = document.createElement('small'); nm.textContent = from; now.textContent = 'now';
  b.append(nm, now); p.textContent = msg; d.append(b, p); li.append(av, d);
  ui.feedPush(li, () => { if (!fx.play('notify', 0.4, { bus: 'ui', exact: true })) beep([[1320, 0], [1760, 0.1]], 0.1); }); // one at a time, with the text-message chime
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
  push(callScreen, 0); ring();
  later(async () => {
    if (call !== c) return;
    c.text = (await answer()) || '...';
    if (call === c && open) render();
  }, 1400);
}
function callScreen() { return { call: true, title: call ? call.name : '', color: call ? colorOf(call.name) : '#333', text: call && call.text !== 'Calling...' ? call.text : '', rows: [{ label: 'Hang up', act: back, cls: 'hang' }] }; }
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
const TAXI_WAIT = 90000; // 90 s between rides (Dain, 2026-12-17; was 3 minutes)
let lastTaxi = -Infinity;
function taxi() {
  const p = ctx.player(), wp = ctx.waypoint();
  const left = TAXI_WAIT - (performance.now() - lastTaxi);
  if (left > 0) { const m = Math.ceil(left / 60000), sec = Math.ceil(left / 1000); return `Quad City Cab. All our cabs are out. Call back in ${sec > 60 ? m + ' minutes' : sec + ' seconds'}.`; }
  if (!wp) return 'Quad City Cab. Set a waypoint first, then call back.';
  if (p.inVeh) return 'Quad City Cab. Get out of your car first, then call back.';
  if (p.inRoom) return 'Quad City Cab. Go outside first, then call back.';
  if (wanted.stars > 0) return 'Quad City Cab. No rides while you are wanted.';
  if (ctx.inBase?.(wp.x, wp.z)) return "Quad City Cab. We don't drive onto the Arsenal. Pick somewhere off the island.";
  const d = Math.hypot(wp.x - p.x, wp.z - p.z);
  if (d < 60) return 'Quad City Cab. Your waypoint is too close for a ride.';
  const fare = Math.round(10 + (d / 1609) * 4);
  if (!spend(fare)) return `Quad City Cab. $${fare.toLocaleString('en-US')} for ${fmtDist(d)}, cash only. Not enough cash.`;
  fx.soundCash();
  lastTaxi = performance.now();
  thenClose(() => ctx.taxi(wp.x, wp.z), 1600);
  return `Quad City Cab. ${fmtDist(d)} to your waypoint: $${fare.toLocaleString('en-US')}. Your cab is here.`;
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
      text('Dispatch', `Paramedics patched you up.${bill ? ` Bill: $${bill.toLocaleString('en-US')}.` : ''}`);
    } else if (kind === 'cop') text('Dispatch', 'Police checked the area. Nothing to report.');
    else text('Dispatch', 'Fire crew checked the area. No fire found.');
  });
  if (!dispatch(kind, t)) return 'Dispatch: No units available.';
  busy[kind] = now;
  return { cop: 'Dispatch: Police are on the way.', amb: 'Dispatch: An ambulance is on the way.', fire: 'Dispatch: A fire truck is on the way.' }[kind];
}
const CONTACTS = () => [
  { name: 'Mechanic', answer: mechanic, sec: 'Services', sub: 'Brings your car to you', ic: 'wrench' },
  { name: 'Arnett Auto', menu: garageMenu, sec: 'Services', sub: 'Pick a car from your garage', ic: 'car' },
  { name: 'Quad City Cab', answer: taxi, sec: 'Services', sub: 'A ride to your waypoint', ic: 'taxi' },
  { name: '911 Emergency', menu: () => push(nineOneOne), sec: 'Services', sub: 'Police, ambulance, fire', ic: 'sos' },
  { name: 'Dynasty Ate', menu: agentMenu, sec: 'Business', sub: 'Your places: travel or GPS', ic: 'house' },
  ...EXTRA.map((c) => ({ name: c.name, menu: () => c.menu(push, note, render), sec: 'Business', sub: c.sub })),
  ...(STORY ? [] : NAMES.map((n) => ({ name: n, answer: () => pick(CHARS[n].calls), sec: 'People' }))), // (story mode: no joke locals, Dain 2026-12-14)
];
function contacts() {
  return { title: 'Contacts', color: '#3b8a4a', rows: CONTACTS().map((c) => ({ label: c.name, sub: c.sub, sec: c.sec, av: c.ic ? null : c.name, ic: c.ic ? [c.ic, ROWBG[c.ic]] : null, act: () => (c.menu ? c.menu() : dial(c.name, c.answer)) })) };
}
// Passive mode (Phase 4): players can't hurt you and you can't hurt them (src/passive.js does the work)
// the mission you're on (a card at the top of the home screen): where it is, and quitting it (two presses)
let quitAt = 0;
function missionApp() {
  const m = ctx.mission?.();
  if (!m) return { title: 'Mission', color: '#c9372c', rows: [{ label: 'No mission right now', sub: 'It\'s over.', wrap: true }] };
  const sure = quitAt > performance.now();
  return { title: m.title || 'Mission', color: '#c9372c', rows: [
    { label: m.line || 'On a mission', sec: 'Now', wrap: true },
    Number.isFinite(m.x) ? { label: 'Set GPS', sub: fmtDist(Math.hypot(m.x - ctx.player().x, m.z - ctx.player().z)) + ' away', ic: ['map', '#2f7de1'], act: () => { ctx.setWaypoint?.(m.x, m.z); close(); } } : null,
    m.why ? { label: 'Quit mission', sub: m.why, sec: 'Quit', wrap: true, dim: true }
      : { label: sure ? 'Press again to quit' : 'Quit mission', sub: m.warn || 'It ends here, with no fine.', sec: 'Quit', wrap: true, ic: ['stop', '#d70015'], act: () => { if (quitAt < performance.now()) { quitAt = performance.now() + 5000; render(); return; } quitAt = 0; m.quit(); close(); } },
  ].filter(Boolean) };
}
function passiveApp() {
  const P = ctx.passive;
  if (!P) return { title: 'Passive Mode', color: '#2a7fc9', rows: [{ label: 'Not available' }] };
  const on = P.isOn(), left = P.offIn(), why = on ? '' : P.blocked();
  return { title: 'Passive Mode', color: '#2a7fc9', rows: [
    { label: 'Passive mode', sub: on ? (left ? `Ending in ${left} s. Press again to keep it on` : 'On. Takes a few seconds to end') : why || 'Off', wrap: true, sw: on, act: () => { P.toggle(); render(); } },
    { label: 'What it does', sec: 'About', sub: 'Other players can\'t hurt you and you can\'t hurt them: guns, fists, fire, explosions or cars. The police and townspeople still can. Others see a dove on your name tag.', wrap: true },
    { label: 'When you can\'t', sec: 'About', sub: 'Not while wanted, in a fight, during a heist, with a contract on you, or for 30 s after you attack someone.', wrap: true },
  ] };
}
function nineOneOne() {
  const row = (label, kind, sub, ic) => ({ label, sub, ic: [ic, ROWBG[ic]], act: () => dial('Dispatch', () => emergency(kind)) });
  return { title: '911', color: '#d23c30', rows: [row('Police', 'cop', 'Send a patrol car here', 'badge'), row('Ambulance', 'amb', 'Patches you up for $50', 'sos'), row('Fire', 'fire', 'Send a fire truck here', 'flame')] };
}

// ---------- the notification centre (src/notify.js) ----------
// newest first, a dot on what came in since you last looked; tapping one goes where it's about (its text thread, the
// site it came from, the map); "Clear all" empties it
function alertsApp() {
  const seen = notify.seen(); notify.markRead();
  push(() => alertsList(seen));
}
function alertsList(seen) {
  const L = notify.all();
  if (!L.length) return { title: 'Alerts', color: '#1c1c1e', rows: [], none: ['bell', 'Nothing yet', STORY ? 'Texts and payouts land here' : 'Texts, payouts, crew news, stock alerts, contracts and tows land here'] };
  const kind = (n) => (n.k === 'text' ? ['chat', '#0a6cff'] : ALERT[n.go] || ALERT[n.k] || ['bell', '#8e8e93']);
  return { title: 'Alerts', color: '#1c1c1e', rows: [
    { label: 'Clear all', cls: 'newMsg', noChev: true, act: () => { notify.clear(); stack[stack.length - 1].sel = 0; render(); } },
    ...L.map((n) => ({ label: n.title, sub: n.sub || undefined, sec: n.t > seen ? 'New' : 'Earlier', ic: kind(n), right: notify.ago(n.t).replace(' ago', ''), wrap: true, cls: 'alrt', act: jumpOf(n) })),
  ] };
}
const ALERT = { bank: ['cash', '#1fae4b'], stocks: ['chart', '#0f7a4a'], crews: ['crew', '#b71c1c'], looseends: ['target', '#c62828'], map: ['map', '#2f7de1'], jobs: ['jobs', '#1d5fae'], friends: ['friends', '#2f8f55'], instasnap: ['snap', '#c13584'], money: ['cash', '#1fae4b'] };
function jumpOf(n) {
  if (n.go === 'thread') return threads.has(n.from) ? () => openThread(n.from) : null;
  if (n.go === 'map') return ctx.openMap ? () => ctx.openMap() : null;
  if (n.go && !STORY) return () => web.openWeb(n.go, n.arg || null, 'phone');
  if (n.go === 'bank') return () => web.openWeb('bank', null, 'phone');
  return null;
}

// ---------- messages app ----------
function messages() {
  const list = [...threads.entries()].filter(([, th]) => th.msgs.length).sort((a, b) => b[1].at - a[1].at);
  // online: text another player (Dain, 2026-12-14: "message players and send them a personal text like GTA 5")
  const fresh = !STORY && ctx.players ? [{ label: 'New message', cls: 'newMsg', ic: ['pen', '#0a84ff'], act: () => push(pickPlayer) }] : [];
  if (!list.length) return { title: 'Messages', color: '#1c1c1e', rows: fresh, none: ['chat', 'No messages yet', 'Texts you get show up here'] };
  return { title: 'Messages', color: '#1c1c1e', rows: [...fresh, ...list.map(([from, th]) => { const last = th.msgs[th.msgs.length - 1];
    return { label: from, av: from, sec: fresh.length ? 'Recent' : undefined, sub: th.typing ? 'typing…' : (last.me ? 'You: ' : '') + last.msg, dot: th.unread > 0, right: (dayLabel(last.d) === 'Today' ? last.time : dayLabel(last.d).replace(/^\w+, /, '')), cls: 'thr' + (th.unread ? ' unread' : ''), act: () => openThread(from) }; })] };
}
// everyone online (but you), by name
function pickPlayer() {
  const ps = (ctx.players?.() || []).sort((a, b) => a.name.localeCompare(b.name));
  if (!ps.length) return { title: 'New message', color: '#1c1c1e', rows: [], none: ['friends', 'Nobody else is online', 'Everyone who is online shows up here'] };
  return { title: 'New message', color: '#1c1c1e', rows: ps.map((p) => ({ label: p.name, av: p.name, sub: p.where || 'Online', act: () => { stack.pop(); openThread(playerThread(p.uid, p.name).key); } })) };
}
// a conversation (Dain, 2026-12-14: "make the text message thing way better"): bubbles, the time, a typing bubble while
// they answer, Delivered under yours, and the replies you can send as buttons at the bottom
function openThread(from) {
  const th = threads.get(from); th.unread = 0; saveTexts();
  if (th.player && th.uid) pmsg.read(th.uid); // (read here = read in the menu)
  const reply = (r) => {
    th.replies = null; addMsg(th, { msg: r.label, time: clockText(), me: true });
    fx.soundUi?.('click');
    try { r.act?.(); } catch (e) { console.warn('reply', e); }
    render();
  };
  push(() => { th.unread = 0; return { chat: true, title: from, color: colorOf(from), th, rows: th.player ? [] : (th.replies || quickFor(from)).map((r) => ({ label: r.label, act: () => reply(r) })) }; }, 0);
}
// someone is answering: the typing bubble until their text arrives (or `ms` runs out)
export function typing(from, ms = 3000) {
  if (!threads.has(from)) return;
  const th = threads.get(from); th.typing = true; clearTimeout(th.typT); th.typT = setTimeout(() => { th.typing = false; if (open) render(); }, ms);
  if (open) render();
}
// story set pieces (Mission 5): a text you send, open on the screen (fail: it shows Not Delivered); shut() puts the phone away
export function showSent(to, msg, fail = false, sending = false) {
  if (!threads.has(to)) threads.set(to, { msgs: [], unread: 0 });
  const th = threads.get(to), m = addMsg(threads.get(to), { msg: String(msg), time: clockText(), me: true, fail, sending }); th.replies = null;
  if (!open) { open = true; root.classList.add('on'); }
  stack.length = 0; call = null; stack.push(homeScreen()); openThread(to);
  return m; // (change m.fail / m.sending, then refresh())
}
// a text Flynn sends without the phone coming up (story: "done. all of it" to Tim)
export function sent(to, msg) {
  if (!threads.has(to)) threads.set(to, { msgs: [], unread: 0 });
  const th = threads.get(to); th.replies = null; addMsg(th, { msg: String(msg), time: clockText(), me: true });
  if (open) render();
}
export function reopen(to) { if (!threads.has(to)) return; if (!open) { open = true; root.classList.add('on'); } stack.length = 0; call = null; stack.push(homeScreen()); openThread(to); }
// is that player's thread on the screen right now (a text arriving there is read at once)
export function viewing(uid) { if (!open) return false; const t = stack[stack.length - 1]; try { const v = t?.fn?.(); return !!(v?.chat && v.th?.uid === uid); } catch { return false; } }
export function refresh() { saveTexts(); if (open) render(); }
export function shut() { if (open) close(); }
export const repliesFor = (from) => (threads.get(from)?.replies || quickFor(from)).map((r) => r.label); // (debug / testing)
export function replyTo(from, i) { const th = threads.get(from), r = (th?.replies || quickFor(from))[i]; if (!r) return false; th.replies = null; addMsg(th, { msg: r.label, time: clockText(), me: true }); r.act?.(); return true; } // (debug / testing)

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
// iPhone-style home screen (Dain, 2026-12-14: "match that iphone aesthetic"): a grid of rounded-square icons with labels and
// a dock of four. The icons are our own simple glyphs on gradients. APPS is the grid (the player's own site icons come
// after it), DOCK the bottom row.
const svg = (inner, vb = '0 0 24 24') => `<svg viewBox="${vb}" aria-hidden="true">${inner}</svg>`;
const ICON = {
  snap: svg('<path fill="#fff" d="M8.6 5h6.800l1.500 2.300h2.800a1.800 1.800 0 0 1 1.800 1.800v8.600a1.800 1.800 0 0 1-1.800 1.800H4.300a1.800 1.800 0 0 1-1.800-1.800V9.100a1.800 1.800 0 0 1 1.800-1.800h2.800z"/><circle cx="12" cy="13.200" r="4" fill="rgba(0,0,0,.4)"/><circle cx="12" cy="13.200" r="2.300" fill="#fff"/>'),
  phone: svg('<path fill="#fff" d="M7 3.6c.8-.4 1.7 0 2 .8l1.2 3c.3.7 0 1.5-.6 1.9l-1.3.9c1 2.2 2.6 3.8 4.8 4.8l.9-1.3c.4-.6 1.2-.9 1.9-.6l3 1.2c.8.3 1.2 1.2.8 2l-.9 2c-.5 1-1.6 1.6-2.7 1.3C10.6 18.3 5.7 13.4 4.5 7.9c-.3-1.1.3-2.2 1.3-2.7z"/>'),
  chat: svg('<path fill="rgba(255,255,255,.55)" d="M15.5 8.5c3.3 0 6 2.1 6 4.8 0 1.4-.8 2.7-2 3.5l.6 2.2-2.6-1.3c-.6.2-1.3.3-2 .3-3.3 0-6-2.1-6-4.7s2.7-4.8 6-4.8z"/><path fill="#fff" d="M9.5 3.5c3.9 0 7 2.5 7 5.6s-3.1 5.6-7 5.6c-.8 0-1.6-.1-2.3-.3L3.8 16l.9-3.1C3.3 11.9 2.5 10.6 2.5 9.1c0-3.1 3.1-5.6 7-5.6z"/>'),
  globe: svg('<g fill="none" stroke="#fff" stroke-width="1.7"><circle cx="12" cy="12" r="8.6"/><ellipse cx="12" cy="12" rx="3.7" ry="8.6"/><path d="M3.4 12h17.2M5.2 7.4h13.6M5.2 16.6h13.6"/></g>'),
  cash: svg('<text x="12" y="17.6" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="17" fill="#fff">$</text>'),
  taxi: svg('<rect x="9.2" y="4" width="5.6" height="2.6" rx=".8" fill="#1d1d1f"/><path fill="#1d1d1f" d="M6.6 8.4c.3-.8 1-1.4 1.9-1.4h7c.9 0 1.6.6 1.9 1.4l1.4 3.6c1 .3 1.7 1.2 1.7 2.3V17c0 .6-.4 1-1 1h-1v1.2c0 .6-.4 1-1 1h-.8c-.6 0-1-.4-1-1V18H8.3v1.2c0 .6-.4 1-1 1h-.8c-.6 0-1-.4-1-1V18h-1c-.6 0-1-.4-1-1v-2.7c0-1.1.7-2 1.7-2.3z"/><path fill="#ffd60a" d="M8 11.6 9 9c.1-.3.4-.5.7-.5h4.6c.3 0 .6.2.7.5l1 2.6z"/><circle cx="7.2" cy="14.6" r="1.2" fill="#ffd60a"/><circle cx="16.8" cy="14.6" r="1.2" fill="#ffd60a"/>'),
  sos: svg('<rect x="9.6" y="4" width="4.8" height="16" rx="1.2" fill="#fff"/><rect x="4" y="9.6" width="16" height="4.8" rx="1.2" fill="#fff"/>'),
  crew: svg('<path fill="#fff" d="M12 2.8 19.5 5.6v5.6c0 4.6-3.1 8.3-7.5 10-4.4-1.7-7.5-5.4-7.5-10V5.6z"/><path fill="#b71c1c" d="M8.4 8.2 12 15.6l3.6-7.4h-2.1L12 11.6l-1.5-3.4z"/>'),
  dove: svg('<path fill="#fff" d="M3 13.6c2.6.2 4.6-.6 6-2.4 1.2-1.6 1.6-3.6 1.4-6 2.4 1.4 3.8 3.4 4.2 6 .8-1.8 2.2-3 4.2-3.4.6-.1 1.2.2 1.4.8l.4 1.2 1.8.6-1.8.8c-.4 2.8-2.2 4.8-5 5.8-1.8.6-3.8.6-5.8.2L6 19.6l.8-3.6C5 15.6 3.8 14.8 3 13.6z"/>'),
  friends: svg('<circle cx="9" cy="8.4" r="3.4" fill="#fff"/><path fill="#fff" d="M2.6 19.2c.4-3.6 3-5.8 6.4-5.8s6 2.2 6.4 5.8z"/><circle cx="16.6" cy="9.2" r="2.7" fill="rgba(255,255,255,.75)"/><path fill="rgba(255,255,255,.75)" d="M16.4 13.4c2.8 0 4.7 1.9 5 5h-4.6c-.2-1.9-1-3.5-2.3-4.6.6-.3 1.2-.4 1.9-.4z"/>'),
  jobs: svg('<circle cx="8.6" cy="8" r="3" fill="#fff"/><circle cx="15.6" cy="8.6" r="2.6" fill="rgba(255,255,255,.75)"/><path fill="#fff" d="M3 19c0-3.3 2.5-5.6 5.6-5.6s5.6 2.3 5.6 5.6z"/><path fill="rgba(255,255,255,.75)" d="M14.6 19c0-1.9-.7-3.6-1.9-4.7.9-.5 1.9-.8 2.9-.8 2.8 0 5 2.1 5 5.5z"/>'),
  chart: svg('<path fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3.5 17.5 9 11.6l3.6 3.4 7.6-8.6"/><path fill="#fff" d="M15.4 5.6h5.4V11z"/><path fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1.4" d="M3.5 20.5h17"/>'),
  map: svg('<path fill="rgba(255,255,255,.55)" d="M3 6.2 8.6 4l6.8 2.4L21 4.2v13.6L15.4 20l-6.8-2.4L3 19.8z"/><path fill="#fff" d="M8.6 4v13.6L3 19.8V6.2zM21 4.2v13.6L15.4 20V6.4z"/><path fill="#e5484d" d="M12 7.2a3 3 0 0 1 3 3c0 2.2-3 5.4-3 5.4s-3-3.2-3-5.4a3 3 0 0 1 3-3z"/><circle cx="12" cy="10.2" r="1.1" fill="#fff"/>'),
  stop: svg('<path fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" d="m6.500 6.500 11 11m0-11-11 11"/>'),
  bell: svg('<path fill="#fff" d="M12 3.2c3.3 0 5.6 2.5 5.6 5.8v3.6l1.7 3c.3.6-.1 1.3-.8 1.3H5.5c-.7 0-1.1-.7-.8-1.3l1.7-3V9c0-3.3 2.3-5.8 5.6-5.8z"/><path fill="#fff" d="M9.6 18.6h4.8a2.4 2.4 0 0 1-4.8 0z"/>'),
  car: svg('<path fill="#fff" d="M6.4 6.9c.3-.9 1.1-1.5 2.1-1.5h7c1 0 1.8.6 2.1 1.5l1.3 3.8c1.1.3 1.9 1.3 1.9 2.4v3.6c0 .6-.4 1-1 1h-.9v1.1c0 .7-.5 1.2-1.2 1.2h-.9c-.7 0-1.2-.5-1.2-1.2v-1.1H8.4v1.1c0 .7-.5 1.2-1.2 1.2h-.9c-.7 0-1.2-.5-1.2-1.2v-1.1h-.9c-.6 0-1-.4-1-1v-3.6c0-1.1.8-2.1 1.9-2.4z"/><path fill="rgba(0,0,0,.45)" d="m7.6 10.5 1-3c.1-.3.4-.5.7-.5h5.4c.3 0 .6.2.7.5l1 3z"/><circle cx="7" cy="13.8" r="1.2" fill="rgba(0,0,0,.4)"/><circle cx="17" cy="13.8" r="1.2" fill="rgba(0,0,0,.4)"/>'),
  house: svg('<path fill="#fff" d="M12 3.4 21 11h-2.4v8.2c0 .6-.4 1-1 1h-3.8v-5.4h-3.6v5.4H6.4c-.6 0-1-.4-1-1V11H3z"/>'),
  badge: svg('<path fill="#fff" d="m12 2.6 2.2 2 3-.3.6 2.9 2.6 1.5-1.2 2.8 1.2 2.7-2.6 1.6-.6 2.9-3-.3-2.2 2-2.2-2-3 .3-.6-2.9-2.6-1.6 1.2-2.7-1.2-2.8 2.6-1.5.6-2.9 3 .3z"/><path fill="rgba(0,0,0,.4)" d="m12 7.6 1.3 2.6 2.9.4-2.1 2 .5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2 2.9-.4z"/>'),
  flame: svg('<path fill="#fff" d="M12.6 2.6c.5 3.2-1.3 4.6-2.8 6.3-1 1.1-1.3 2-1.2 3-1-.5-1.5-1.5-1.5-2.7-1.7 1.6-2.5 3.5-2.5 5.4 0 4 3.3 6.8 7.4 6.800s7.4-2.8 7.4-6.900c0-5-4.1-6.3-6.8-11.900z"/><path fill="rgba(0,0,0,.3)" d="M12.2 12.6c.3 1.7-2.4 2.5-2.4 4.7 0 1.4 1 2.3 2.3 2.3s2.3-.9 2.3-2.300c0-1.8-1.6-2.5-2.2-4.700z"/>'),
  target: svg('<g fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="6.6"/><path d="M12 2.8v4M12 17.2v4M2.8 12h4M17.2 12h4"/></g><circle cx="12" cy="12" r="1.6" fill="#fff"/>'),
  pen: svg('<path fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M12.5 5H6.7A1.9 1.9 0 0 0 4.8 6.9v10.4a1.9 1.9 0 0 0 1.9 1.9h10.4a1.9 1.9 0 0 0 1.9-1.9v-5.8"/><path fill="#fff" d="M17.6 3.7a1.5 1.5 0 0 1 2.1 0l.6.6a1.5 1.5 0 0 1 0 2.1l-7.3 7.3-3.3.6.6-3.300z"/>'),
  wrench: svg('<g fill="none" stroke="#fff" stroke-linecap="round"><path stroke-width="3.4" d="M12.4 11.6 5.6 18.4"/><path stroke-width="3" d="M19 8.6A4.1 4.1 0 1 1 15.4 5"/></g>'),
};
const APPS = [
  ...(STORY ? [] : [{ name: 'Crew', icon: 'crew', bg: 'linear-gradient(160deg, #f0524e, #7d1212)', badge: () => pending('crews'), act: () => web.openWeb('crews', null, 'phone') }, // crews, turf and wars (src/web/sites/crews.js; online only)
    { name: 'Instasnap', svg: siteIcon({ id: 'instasnap' }), bg: siteBg({ id: 'instasnap' }), act: () => web.openWeb('instasnap', null, 'phone') }]), // the photo feed and camera (src/web/sites/instasnap.js, src/snap.js; online only; Dain 2026-12-22: it stays here)
  { name: 'Alerts', icon: 'bell', bg: 'linear-gradient(160deg, #ff7a6b, #d6283a)', badge: () => notify.unread(), act: alertsApp }, // the notification centre (src/notify.js)
  { name: 'Taxi', icon: 'taxi', bg: 'linear-gradient(160deg, #ffe45c, #f5b800)', act: () => dial('Quad City Cab', taxi) },
  { name: 'Mechanic', icon: 'wrench', bg: 'linear-gradient(160deg, #ffad5c, #e8661c)', act: () => dial('Mechanic', mechanic) },
  { name: '911', icon: 'sos', bg: 'linear-gradient(160deg, #ff6b61, #d70015)', fn: nineOneOne },
  ...(STORY ? [] : [{ name: 'Passive', icon: 'dove', bg: 'linear-gradient(160deg, #8fd3ff, #2a7fc9)', fn: passiveApp }]), // passive mode (src/passive.js; online only)
];
const DOCK = [
  { name: 'Contacts', icon: 'phone', bg: 'linear-gradient(160deg, #6ce38a, #1fae4b)', fn: contacts },
  { name: 'Messages', icon: 'chat', bg: 'linear-gradient(160deg, #6ac4ff, #0a6cff)', badge: () => [...threads.values()].reduce((n, t) => n + t.unread, 0), fn: messages },
  { name: 'Internet', icon: 'globe', bg: 'linear-gradient(160deg, #3fd0c9, #136fa8)', badge: pendingAll, act: internet },
  { name: 'Map', icon: 'map', bg: 'linear-gradient(160deg, #7ad0ff, #2f7de1)', act: () => { close(); ctx.map?.(); } }, // the big map (main.js openPause('map'))
];
const ROWBG = { wrench: '#e8661c', car: '#d6433f', taxi: '#f5b800', sos: '#e0261c', house: '#1d6b4a', badge: '#2f5fb8', flame: '#e8661c' }; // (a row's icon tile)
const COLS = 4;
const homeScreen = () => ({ fn: () => ({ home: true }), sel: 0, key: 'Contacts' }); // (where the phone opens: the dock's first app)
// everything you can pick on the home screen, with where it stands: row, col (a widget's is its middle)
function homeItems() {
  const go = (id) => () => web.openWeb(id, null, 'phone'), L = [{ key: 'w:now', row: 0, col: 1.5, act: go('weather') }];
  if (ctx.mission?.()) L.push({ key: 'w:mission', row: 0.5, col: 1.5, fn: missionApp });
  if (STORY) L.push({ key: 'w:cash', row: 1, col: 1.5, act: go('bank') });
  else L.push({ key: 'w:cash', row: 1, col: 0.5, act: go('bank') }, { key: 'w:goal', row: 1, col: 2.5, act: go(ladder.next() ? 'goals' : 'jobs') });
  const grid = [...APPS, ...pins.pins().map((p) => ({ name: p.n, svg: siteIcon({ id: p.id, name: p.n }), bg: siteBg({ id: p.id, color: p.c }), pin: p.id, badge: () => pending(p.id), act: go(p.id) }))];
  grid.forEach((a, i) => L.push({ ...a, key: a.pin ? 'p:' + a.pin : a.name, row: 2 + Math.floor(i / COLS), col: i % COLS, app: true }));
  const last = 3 + Math.floor((grid.length - 1) / COLS);
  DOCK.forEach((a, i) => L.push({ ...a, key: a.name, row: last, col: i, app: true, dock: true }));
  return L;
}
const CHEV = '<svg viewBox="0 0 8 14" width="7" height="12" aria-hidden="true"><path d="M1.5 1.5 6.5 7l-5 5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const BACK = '<svg viewBox="0 0 12 20" width="11" height="18" aria-hidden="true"><path d="M10 2 2 10l8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SEND = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M7 12V2M2.5 6.5 7 2l4.5 4.5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const STATUS = '<svg viewBox="0 0 18 12" width="16" height="11"><rect x="0" y="8" width="3" height="4" rx=".8"/><rect x="5" y="5.5" width="3" height="6.5" rx=".8"/><rect x="10" y="3" width="3" height="9" rx=".8"/><rect x="15" y="0" width="3" height="12" rx=".8" opacity=".35"/></svg>'
  + '<svg viewBox="0 0 16 12" width="15" height="11"><path d="M8 11.5 5.6 9a3.4 3.4 0 0 1 4.8 0zM3.5 6.9a6.4 6.4 0 0 1 9 0l-1.4 1.4a4.4 4.4 0 0 0-6.2 0zM1.2 4.6a9.6 9.6 0 0 1 13.6 0l-1.4 1.4a7.6 7.6 0 0 0-10.8 0z"/></svg>'
  + '<svg viewBox="0 0 27 13" width="24" height="12"><rect x=".5" y=".5" width="22" height="12" rx="3.6" fill="none" stroke="currentColor" opacity=".4"/><rect x="2.2" y="2.2" width="15" height="8.6" rx="2"/><path d="M24.2 4.4v4.2c.9-.3 1.6-1.1 1.6-2.1s-.7-1.8-1.6-2.1z" opacity=".45"/></svg>';
const WALL = 'radial-gradient(120% 60% at 15% 0%, #ff8a5c 0%, rgba(255,138,92,0) 60%), radial-gradient(110% 70% at 100% 45%, #b14fd8 0%, rgba(177,79,216,0) 62%), radial-gradient(130% 70% at 0% 100%, #1f6bff 0%, rgba(31,107,255,0) 65%), linear-gradient(170deg, #3a2a8c 0%, #1b1f5e 55%, #0b1236 100%)';
const money = (n) => '$' + Math.floor(n || 0).toLocaleString('en-US');

// ---------- DOM ----------
// iOS look: a thin black bezel with a titanium edge, the island, the status bar, large titles, inset grouped lists, dark mode
const PH_H = 'min(560px, 74vh)';
const CSS = `
#phone { --ios: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro', system-ui, 'Figtree', 'Segoe UI', Roboto, sans-serif; --blue: #0a84ff; --sep: rgba(84,84,88,.6); --cell: #1c1c1e; --lab2: rgba(235,235,245,.6); --lab3: rgba(235,235,245,.3);
  position: absolute; right: max(24px, 4vw); bottom: 18px; width: max(226px, calc(${PH_H} * .5)); height: ${PH_H}; padding: 6px; box-sizing: border-box; background: #050505; border-radius: 42px; box-shadow: 0 0 0 1.5px #5b5d62, 0 0 0 3px #222326, 0 0 0 3.5px #77797e, 0 22px 50px rgba(0,0,0,.6); pointer-events: auto; transform: translateY(calc(100% + 34px)); transition: transform .3s cubic-bezier(.2,.8,.25,1), visibility 0s .3s; font: 400 15px/1.25 var(--ios); letter-spacing: -.1px; text-shadow: none; color: #fff; visibility: hidden; -webkit-font-smoothing: antialiased; }
#phone.on { transform: none; visibility: visible; transition: transform .3s cubic-bezier(.2,.8,.25,1); }
#phone::before, #phone::after { content: ''; position: absolute; width: 3px; border-radius: 2px; background: #45474b; }
#phone::before { left: -5px; top: 22%; height: 9%; box-shadow: 0 calc(${PH_H} * .12) 0 #45474b; }
#phone::after { right: -5px; top: 27%; height: 14%; }
@media (prefers-reduced-motion: reduce) { #phone { transition: none; } }
#phone button { font-family: var(--ios); letter-spacing: inherit; }
#phone .scr { position: relative; height: 100%; border-radius: 36px; overflow: hidden; display: grid; grid-template-rows: auto auto 1fr; background: #000; }
#phone .scr.home { background: ${WALL}; }
#phone .bar { position: relative; z-index: 3; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; height: 34px; padding: 0 18px 0 22px; font: 600 13.5px/1 var(--ios); letter-spacing: -.2px; }
#phone .bar .t { justify-self: center; font-variant-numeric: tabular-nums; }
#phone .bar .isl { width: 64px; height: 20px; border-radius: 12px; background: #000; margin-top: 2px; }
#phone .bar .ind { justify-self: center; display: flex; gap: 4px; align-items: center; fill: currentColor; color: #fff; }
#phone .hd { min-width: 0; }
#phone .hd.nav { padding: 2px 14px 6px; }
#phone .phBk { display: inline-flex; align-items: center; gap: 4px; max-width: 100%; margin-left: -6px; padding: 4px 6px 2px; color: var(--blue); font-size: 15px; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#phone .phBk svg { flex: none; }
#phone .lt { margin: 4px 0 0; font: 700 26px/1.12 var(--ios); letter-spacing: .2px; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
#phone .bd { overflow-y: auto; scrollbar-width: none; padding: 4px 12px 26px; min-height: 0; }
#phone .bd::-webkit-scrollbar { display: none; }
#phone .grp { background: var(--cell); border-radius: 13px; overflow: hidden; }
#phone .sec { margin: 16px 0 6px 12px; font: 600 12.5px/1.2 var(--ios); color: var(--lab2); }
#phone .bd > .sec:first-child { margin-top: 4px; }
#phone .row { position: relative; display: flex; align-items: center; gap: 11px; width: 100%; min-height: 46px; text-align: left; border: 0; padding: 7px 12px; background: none; color: #fff; font: 400 15px/1.22 var(--ios); cursor: pointer; }
#phone .row + .row::before { content: ''; position: absolute; top: 0; left: 12px; right: 0; border-top: .5px solid var(--sep); }
#phone .row.hasAv + .row.hasAv::before { left: 53px; }
#phone .row > span:not(.av):not(.ric):not(.sw) { flex: 1; min-width: 0; }
#phone .ric { flex: none; display: grid; place-items: center; width: 30px; height: 30px; border-radius: 8px; background-image: linear-gradient(180deg, rgba(255,255,255,.2), rgba(0,0,0,.12)); }
#phone .ric svg { width: 21px; height: 21px; }
#phone .row .dot { position: absolute; left: 3px; top: 50%; width: 8px; height: 8px; margin-top: -4px; border-radius: 50%; background: var(--blue); }
#phone .row.thr .dot { top: 28px; }
#phone .sw { flex: none; position: relative; width: 46px; height: 28px; border-radius: 14px; background: #39393d; transition: background .2s; }
#phone .sw::after { content: ''; position: absolute; left: 2px; top: 2px; width: 24px; height: 24px; border-radius: 50%; background: #fff; box-shadow: 0 2px 5px rgba(0,0,0,.35); transition: transform .2s cubic-bezier(.2,.8,.25,1); }
#phone .sw.on { background: #30d158; } #phone .sw.on::after { transform: translateX(18px); }
#phone .none { display: grid; justify-items: center; gap: 6px; padding: 18% 18px 0; text-align: center; }
#phone .none i { display: grid; place-items: center; width: 60px; height: 60px; border-radius: 50%; background: #1c1c1e; }
#phone .none i svg { width: 32px; height: 32px; opacity: .55; }
#phone .none b { margin-top: 6px; font: 600 17px/1.2 var(--ios); } #phone .none small { color: var(--lab2); font-size: 13.5px; line-height: 1.35; }
#phone .row b { display: block; font-weight: 400; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#phone .row.wrap b { white-space: normal; }
#phone .row small { display: block; margin-top: 1px; color: var(--lab2); font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#phone .row.wrap small { white-space: normal; }
#phone .row.big b { font: 600 18px/1.25 var(--ios); white-space: normal; text-align: center; padding: 10px 0; }
#phone .row em { flex: none; font-style: normal; color: #30d158; font-variant-numeric: tabular-nums; font-size: 14px; }
#phone .row .chev { flex: none; display: grid; color: var(--lab3); margin-right: -2px; }
#phone .row.dim, #phone .row.dim small { color: var(--lab3); }
#phone .row.dim em { color: rgba(48,209,88,.45); }
#phone .row.hang b { color: #ff453a; text-align: center; }
#phone .row:hover { background: #2c2c2e; }
#phone .row.sel { background: rgba(10,132,255,.38); box-shadow: inset 3px 0 0 var(--blue); }
#phone .row.sel::before, #phone .row.sel + .row::before { border-color: transparent; }
#phone .row.sel small, #phone .row.sel .chev { color: rgba(255,255,255,.75); }
#phone .av, .phCard .phAv { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; font: 600 14px/1 var(--ios, system-ui); color: #fff; flex: none; background-image: linear-gradient(180deg, rgba(255,255,255,.28), rgba(0,0,0,.18)) !important; background-blend-mode: normal; }
#phone .row.thr { min-height: 58px; align-items: flex-start; padding-top: 9px; }
#phone .row.thr .av { width: 38px; height: 38px; font-size: 16px; }
#phone .row.thr.hasAv + .row.thr.hasAv::before { left: 60px; }
#phone .row.thr b { font-weight: 600; }
#phone .row.thr small { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; font-size: 13px; }
#phone .row.thr em { position: absolute; top: 9px; right: 29px; color: var(--lab2); font-size: 12.5px; margin-top: 1px; } #phone .row.thr .chev { position: absolute; top: 9px; right: 10px; } #phone .row.thr b { padding-right: 84px; }
#phone .row.thr.unread em { color: var(--blue); }
#phone .row.thr.unread small { color: rgba(255,255,255,.85); }
#phone .row.alrt { align-items: flex-start; }
#phone .row.alrt b { font-weight: 600; font-size: 14px; }
#phone .row.alrt em { color: var(--lab2); font-size: 12px; margin-top: 2px; }
#phone .row.alrt .chev { margin-top: 3px; }
#phone .row.thr .chev { margin-top: 3px; }
/* the home screen */
#phone .bd.home { display: flex; flex-direction: column; padding: 6px 14px 22px; overflow: hidden; }
#phone .wds { flex: none; display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }
#phone .wdg { position: relative; display: grid; align-content: center; gap: 2px; min-width: 0; padding: 10px 12px; border: 0; border-radius: 19px; color: #fff; text-align: left; cursor: pointer; background: rgba(24,24,38,.36); -webkit-backdrop-filter: blur(18px) saturate(1.4); backdrop-filter: blur(18px) saturate(1.4); box-shadow: inset 0 0 0 .5px rgba(255,255,255,.2); transition: box-shadow .12s, background .12s; }
#phone .wdg:hover { background: rgba(24,24,38,.5); }
#phone .wdg.sel { box-shadow: 0 0 0 2.5px #fff; background: rgba(24,24,38,.55); }
#phone .wdg.wide { grid-column: 1 / -1; }
#phone .wdg.now { grid-template-columns: minmax(0, 1fr) auto; padding: 12px 15px 13px; }
#phone .wdg .w-tm { font: 300 44px/1 var(--ios); letter-spacing: -1.2px; font-variant-numeric: tabular-nums; }
#phone .wdg .w-pl { grid-column: 1; font: 600 12.5px/1.2 var(--ios); color: rgba(255,255,255,.88); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#phone .wdg .w-wx { grid-column: 2; grid-row: 1 / 3; display: grid; justify-items: end; align-content: center; gap: 3px; }
#phone .wdg .w-wx .w-deg { font: 400 25px/1 var(--ios); font-variant-numeric: tabular-nums; white-space: nowrap; }
#phone .wdg .w-wx small, #phone .wdg .w-kk { font: 600 11.5px/1.2 var(--ios); color: rgba(255,255,255,.72); white-space: nowrap; }
#phone .wdg.sm { min-height: 66px; }
#phone .wdg.mis { grid-template-columns: minmax(0, 1fr) auto; align-items: center; min-height: 0; padding: 9px 10px 9px 13px; background: rgba(176,30,26,.72); }
#phone .wdg.mis .w-mt { display: grid; gap: 1px; min-width: 0; } #phone .wdg.mis .w-mt b { font: 600 14px/1.2 var(--ios); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#phone .wdg.mis .w-mq { padding: 6px 12px; border-radius: 14px; background: rgba(255,255,255,.92); color: #a3170f; font: 700 12.5px/1 var(--ios); }
#phone .wdg .w-ch { font: 700 18px/1.15 var(--ios); letter-spacing: -.3px; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#phone .wdg .w-gl { font: 600 12.5px/1.2 var(--ios); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
#phone .wdg .w-lo { font: 500 11.5px/1.2 var(--ios); color: rgba(255,255,255,.72); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
#phone .wdg .w-lo b { color: #fff; font-weight: 600; } #phone .wdg .w-lo.up { color: #7cf29a; }
#phone .apps { display: grid; grid-template-columns: repeat(${COLS}, 1fr); gap: 13px 4px; margin-top: 12px; padding: 6px 2px 10px; flex: 1 1 auto; min-height: 0; overflow-y: auto; align-content: start; scrollbar-width: none; -webkit-mask-image: linear-gradient(180deg, transparent 0, #000 6px, #000 calc(100% - 14px), transparent 100%); mask-image: linear-gradient(180deg, transparent 0, #000 6px, #000 calc(100% - 14px), transparent 100%); }
#phone .apps::-webkit-scrollbar { display: none; }
#phone .dock { flex: none; display: grid; grid-template-columns: repeat(${COLS}, 1fr); gap: 4px; margin-top: 8px; padding: 9px 8px; border-radius: 26px; background: rgba(255,255,255,.16); -webkit-backdrop-filter: blur(22px) saturate(1.5); backdrop-filter: blur(22px) saturate(1.5); }
#phone .app { position: relative; display: grid; justify-items: center; gap: 5px; min-width: 0; padding: 0; border: 0; background: none; color: #fff; cursor: pointer; }
#phone .app .ico { position: relative; display: grid; place-items: center; width: min(50px, 100%); aspect-ratio: 1; border-radius: 24%; box-shadow: inset 0 0 0 .5px rgba(255,255,255,.18), 0 2px 6px rgba(0,0,0,.25); transition: transform .12s, box-shadow .12s; }
#phone .app .ico svg { width: 64%; height: 64%; }
#phone .app small { max-width: calc(100% + 10px); font: 500 11px/1.2 var(--ios); letter-spacing: -.1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-shadow: 0 1px 3px rgba(0,0,0,.45); }
#phone .dock .app small { display: none; }
#phone .app .badge { position: absolute; top: -5px; right: -6px; min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box; border-radius: 9px; background: #ff3b30; font: 600 11.5px/18px var(--ios); text-align: center; font-style: normal; }
#phone .app:hover .ico { transform: scale(1.05); }
#phone .app.sel .ico { transform: scale(1.08); box-shadow: 0 0 0 2px rgba(0,0,0,.35), 0 0 0 4.5px #fff, 0 4px 12px rgba(0,0,0,.4); }
#phone .app.sel small { font-weight: 700; }
#phone .dock .app.sel small { display: block; position: absolute; bottom: calc(100% + 12px); left: 50%; transform: translateX(-50%); max-width: none; padding: 4px 9px; border-radius: 9px; background: rgba(28,28,30,.92); text-shadow: none; font-size: 11.5px; }
/* the home indicator */
#phone .hi { position: absolute; z-index: 3; left: 25%; bottom: 0; width: 50%; height: 19px; padding: 0; border: 0; background: none; cursor: pointer; }
#phone .hi::after { content: ''; position: absolute; left: 14%; right: 14%; bottom: 7px; height: 4.5px; border-radius: 3px; background: rgba(255,255,255,.75); transition: background .12s; }
#phone .hi:hover::after { background: #fff; }
/* going into a screen, back out of one, and home */
#phone .inF { animation: phIn .24s cubic-bezier(.2,.8,.25,1) both; } #phone .inB { animation: phOut .24s cubic-bezier(.2,.8,.25,1) both; }
#phone .inA { animation: phApp .26s cubic-bezier(.2,.8,.25,1) both; } #phone .inH { animation: phHome .26s cubic-bezier(.2,.8,.25,1) both; }
@keyframes phIn { from { opacity: 0; transform: translateX(34px); } } @keyframes phOut { from { opacity: 0; transform: translateX(-26px); } }
@keyframes phApp { from { opacity: 0; transform: scale(.55); } } @keyframes phHome { from { opacity: .2; transform: scale(1.07); } }
/* a call */
#phone .bd.call { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 18px 16px 30px; background: radial-gradient(120% 70% at 50% 0%, var(--tint, #333) 0%, rgba(0,0,0,0) 70%), #111; }
#phone .callAv { width: 74px; height: 74px; border-radius: 50%; display: grid; place-items: center; font: 500 32px/1 var(--ios); background-image: linear-gradient(180deg, rgba(255,255,255,.3), rgba(0,0,0,.2)); margin-top: 6px; }
#phone .callNm { margin-top: 12px; font: 400 23px/1.15 var(--ios); overflow-wrap: anywhere; }
#phone .callSt { margin-top: 3px; font-size: 13px; color: var(--lab2); }
#phone .callTx { margin-top: 14px; padding: 10px 12px; border-radius: 14px; background: rgba(255,255,255,.1); font-size: 14px; line-height: 1.3; overflow-wrap: anywhere; animation: phBub .22s ease-out both; }
#phone .callEnd { margin-top: auto; display: grid; justify-items: center; gap: 6px; border: 0; background: none; color: #fff; font-size: 12.5px; cursor: pointer; padding-top: 14px; }
#phone .callEnd i { display: grid; place-items: center; width: 58px; height: 58px; border-radius: 50%; background: #ff3b30; }
#phone .callEnd i svg { width: 28px; height: 28px; transform: rotate(135deg); }
#phone .callEnd.sel i { box-shadow: 0 0 0 3px #111, 0 0 0 5.5px #fff; }
/* Messages: a conversation */
#phone .chatHd { position: relative; z-index: 2; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: 0 10px 6px; background: rgba(22,22,24,.94); border-bottom: .5px solid var(--sep); }
#phone .chatHd .phBk { justify-self: start; font-size: 14px; }
#phone .chatHd .who { display: grid; justify-items: center; gap: 2px; min-width: 0; max-width: 130px; }
#phone .chatHd .who .av { width: 34px; height: 34px; font-size: 15px; }
#phone .chatHd .nm { display: flex; align-items: center; gap: 2px; max-width: 100%; font: 500 11px/1.2 var(--ios); color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#phone .chatHd .nm svg { flex: none; width: 5px; height: 9px; color: var(--lab3); }
#phone .bd.chat { background: #000; display: flex; flex-direction: column; gap: 2px; padding: 6px 12px 24px; font: 400 14px/1.28 var(--ios); }
#phone .ts { align-self: center; margin: 8px 0 4px; font-size: 10.5px; font-weight: 500; color: var(--lab2); }
#phone .ts b { font-weight: 600; }
#phone .bub { position: relative; z-index: 0; max-width: 78%; padding: 6px 11px 7px; border-radius: 17px; white-space: pre-wrap; overflow-wrap: anywhere; }
#phone .bub.fresh { animation: phBub .22s ease-out both; }
#phone .bub.them { align-self: flex-start; background: #262628; color: #fff; --bg: #262628; }
#phone .bub.me { align-self: flex-end; background: var(--blue); color: #fff; --bg: var(--blue); }
#phone .bub.tail { margin-bottom: 5px; }
#phone .bub.tail::before, #phone .bub.tail::after { content: ''; position: absolute; bottom: 0; height: 17px; z-index: -1; }
#phone .bub.them.tail::before { left: -7px; width: 20px; background: var(--bg); border-bottom-right-radius: 16px 14px; }
#phone .bub.them.tail::after { left: -10px; width: 10px; background: #000; border-bottom-right-radius: 10px; }
#phone .bub.me.tail::before { right: -7px; width: 20px; background: var(--bg); border-bottom-left-radius: 16px 14px; }
#phone .bub.me.tail::after { right: -10px; width: 10px; background: #000; border-bottom-left-radius: 10px; }
#phone .dlv { align-self: flex-end; margin: -2px 2px 2px; font-size: 10.5px; font-weight: 500; color: var(--lab2); }
#phone .bub.typ { display: flex; gap: 4px; padding: 10px 12px; }
#phone .bub.typ i { width: 7px; height: 7px; border-radius: 50%; background: rgba(255,255,255,.55); animation: phDot 1.2s infinite ease-in-out; }
#phone .bub.typ i:nth-child(2) { animation-delay: .15s; } #phone .bub.typ i:nth-child(3) { animation-delay: .3s; }
#phone .foot { margin-top: auto; padding-top: 12px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
#phone .foot > small { display: block; margin-bottom: 0; font-size: 10.5px; font-weight: 600; color: var(--lab2); text-transform: uppercase; letter-spacing: .5px; padding-left: 4px; }
#phone .opt { border: 0; border-radius: 17px; background: #1c1c1e; box-shadow: inset 0 0 0 1px rgba(10,132,255,.55); color: #4aa3ff; font: 500 13.5px/1.25 var(--ios); padding: 8px 12px; text-align: left; cursor: pointer; }
#phone .opt:hover { background: #2c2c2e; }
#phone .opt.sel { background: var(--blue); color: #fff; box-shadow: 0 0 0 2px #000, 0 0 0 3.5px rgba(255,255,255,.85); }
#phone .inp { display: flex; align-items: center; gap: 8px; margin-top: 4px; }
#phone .inp .pl { flex: none; width: 26px; height: 26px; border-radius: 50%; background: #2c2c2e; display: grid; place-items: center; color: var(--lab2); font-size: 18px; line-height: 1; }
#phone .cmp { flex: 1; min-width: 0; max-width: 100%; display: flex; align-items: center; gap: 6px; height: 30px; box-sizing: border-box; padding: 0 3px 0 12px; border-radius: 15px; border: 1px solid #3a3a3c; }
#phone .cmp input { flex: 1; min-width: 0; width: 0; background: none; border: 0; outline: 0; color: #fff; font: inherit; font-size: 13px; padding: 0; }
#phone .cmp input::placeholder { color: var(--lab3); }
#phone .cmp .snd { flex: none; width: 24px; height: 24px; border-radius: 50%; border: 0; padding: 0; background: #0a84ff; display: grid; place-items: center; cursor: pointer; }
#phone .cmp .snd svg { width: 14px; height: 14px; }
#phone .dlv.fail { color: #ff453a; }
#phone .row.newMsg b { color: #0a84ff; }
#phone .inp .bx { flex: 1; min-width: 0; height: 28px; box-sizing: border-box; padding: 0 12px; border-radius: 14px; border: 1px solid #3a3a3c; color: var(--lab3); font-size: 13px; line-height: 26px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@keyframes phBub { from { opacity: 0; transform: translateY(6px) scale(.97); } }
@keyframes phDot { 0%, 60%, 100% { opacity: .35; transform: none; } 30% { opacity: 1; transform: translateY(-2px); } }
@media (prefers-reduced-motion: reduce) { #phone .bub, #phone .bub.typ i, #phone .callTx, #phone .inF, #phone .inB, #phone .inA, #phone .inH { animation: none; } }
/* a short note from an app: an iOS-style banner near the bottom of the screen */
#phone .note { position: absolute; z-index: 4; left: 10px; right: 10px; bottom: 20px; padding: 9px 12px; border-radius: 14px; font-size: 13px; font-weight: 500; background: rgba(44,44,46,.94); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); color: #fff; box-shadow: 0 6px 18px rgba(0,0,0,.45); animation: phBub .2s ease-out both; }
#phone .note[hidden] { display: none; }
/* small windows and phone-width screens */
@media (max-height: 700px) { #phone .lt { font-size: 23px; } #phone .wdg { padding: 7px 10px; border-radius: 16px; } #phone .wdg.now { padding: 8px 12px 9px; } #phone .wdg .w-tm { font-size: 30px; } #phone .wdg .w-wx .w-deg { font-size: 20px; } #phone .bar .isl { width: 50px; } #phone .wdg.sm { min-height: 54px; } #phone .wds { gap: 7px; } #phone .apps { margin-top: 6px; gap: 9px 4px; } #phone .row { min-height: 40px; padding: 6px 11px; } }
@media (max-width: 520px) { #phone { right: 12px; } }
/* the text alert in the feed: an iOS-style notification banner */
#feed li.phCard { display: grid; grid-template-columns: auto 1fr; gap: 10px; align-items: start; padding: 9px 12px; border-radius: 16px; background: rgba(30,30,32,.86); -webkit-backdrop-filter: blur(16px) saturate(1.4); backdrop-filter: blur(16px) saturate(1.4); box-shadow: inset 0 0 0 .5px rgba(255,255,255,.12); font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, 'Figtree', sans-serif; }
#feed li.phCard::after { display: none; }
.phCard .phAv { width: 34px; height: 34px; font-size: 15px; font-family: inherit; }
.phCard b { display: flex; justify-content: space-between; gap: 8px; font-weight: 600; font-size: 14px; }
.phCard b small { flex: none; font-weight: 400; font-size: 12px; color: rgba(235,235,245,.6); }
.phCard p { margin: 1px 0 0; font-size: 14px; line-height: 1.3; color: rgba(255,255,255,.88); }
`;

export function initPhone(c) {
  ctx = c;
  loadTexts(); // (story mode: Flynn's saved threads)
  garage().then((g) => g?.setTexter?.(text)); // (Mostly Mutual texts you when a personal car is destroyed)
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  root = document.createElement('div'); root.id = 'phone'; root.setAttribute('aria-label', 'Phone');
  root.innerHTML = `<div class="scr"><div class="bar"><span class="t"></span><span class="isl"></span><span class="ind">${STATUS}</span></div><div class="hd"></div><div class="bd"></div><div class="note" hidden></div><button class="hi" tabindex="-1" aria-label="Home"></button></div>`;
  scr = root.querySelector('.scr'); head = root.querySelector('.hd'); body = root.querySelector('.bd');
  // (the wallpaper, WALL: a plain one like a stock iPhone background, not the loading pictures: soft colour waves; Dain 2026-12-14)
  const hud = document.getElementById('hud'), shop = document.getElementById('shop');
  if (shop && shop.parentNode === hud) hud.insertBefore(root, shop); else (hud || document.body).append(root); // under the pause menu
  root.querySelector('.hi').addEventListener('click', () => { if (stack.length > 1) { call = null; stack.length = 1; anim = 'H'; render(); } else close(); }); // (the home bar: home, then away)
  root.addEventListener('mousedown', (e) => e.preventDefault()); // keep keyboard focus on the game
  web.initBrowser(ctx, {
    text,
    legacy: () => LEGACY.map((l) => ({ ...l, open: () => { web.close(); if (!open) openPhone(); push(l.fn); } })),
    closed: () => { if (open) render(); },
  });
}
// the browser straight on a site (an ATM opens the bank: closing it goes back to the game, not the phone)
export const openWeb = (id, arg, where = 'atm') => web.openWeb(id, arg, where);

let anim = ''; // how the next screen comes in: F deeper, B back, A an app from its icon, H home ('' = just redrawn)
function push(fn, sel = 0) { anim = stack.length === 1 ? 'A' : 'F'; stack.push({ fn, sel }); render(); }
function back() {
  if (stack.length && stack[stack.length - 1].fn === callScreen) call = null;
  stack.pop();
  if (!stack.length) close(); else { anim = stack.length === 1 ? 'H' : 'B'; render(); }
}
function openPhone() {
  open = true; stack.length = 0; call = null; stack.push(homeScreen());
  root.classList.add('on'); render(); fx.soundClick();
}
function close() { open = false; call = null; root.classList.remove('on'); }
let noteT = 0;
function note(t) { const n = root.querySelector('.note'); n.textContent = t; n.hidden = false; clearTimeout(noteT); noteT = setTimeout(() => { n.hidden = true; }, 2200); }

function render() {
  if (!open || !stack.length) return;
  const top = stack[stack.length - 1], s = top.fn(), how = anim, at = drawn === top && !how ? body.scrollTop : 0; anim = '';
  const o = how === 'A' ? body.querySelector('.app.sel .ico, .wdg.sel') : null, from = o && [o.getBoundingClientRect(), body.getBoundingClientRect()];
  drawn = top; top.els = [];
  body.innerHTML = ''; body.style.transformOrigin = from ? `${from[0].left + from[0].width / 2 - from[1].left}px ${from[0].top + from[0].height / 2 - from[1].top}px` : '';
  draw(top, s, at);
  if (how) { void body.offsetWidth; body.classList.add('in' + how); if (how === 'F' || how === 'B') head.classList.add('in' + how); }
}
let drawn = null; // the screen that's up (redrawn in place it keeps its scroll)
function draw(top, s, at) {
  root.querySelector('.t').textContent = clockShort();
  scr.classList.toggle('home', !!s.home);
  head.style.background = '';
  if (s.home) { renderHome(top); return; }
  top.title = s.title;
  if (s.chat) { renderChat(top, s); return; }
  if (s.call) { renderCall(top, s); return; }
  // an app screen: the back button (named after the screen it goes back to), the large title, an inset grouped list
  head.className = 'hd nav'; head.innerHTML = '';
  const prev = stack.length > 2 ? stack[stack.length - 2].title : '';
  const bk = document.createElement('span'); bk.className = 'phBk'; bk.innerHTML = BACK;
  const bl = document.createElement('span'); bl.textContent = prev || 'Home'; bk.append(bl);
  bk.addEventListener('click', () => back());
  const lt = document.createElement('h1'); lt.className = 'lt'; lt.textContent = s.title;
  head.append(bk, lt);
  body.className = 'bd';
  top.rows = s.rows;
  top.sel = Math.max(0, Math.min(top.sel, s.rows.length - 1));
  let grp = null, sec = null;
  s.rows.forEach((r, i) => {
    if (!grp || (r.sec ?? null) !== sec) { // (rows with the same `sec` make one list under that heading)
      sec = r.sec ?? null;
      if (sec) { const t = document.createElement('div'); t.className = 'sec'; t.textContent = sec; body.append(t); } else if (grp) grp.style.marginBottom = '10px';
      grp = document.createElement('div'); grp.className = 'grp'; body.append(grp);
    }
    const b = document.createElement('button');
    b.className = 'row' + (r.av || r.ic ? ' hasAv' : '') + (r.wrap ? ' wrap' : '') + (r.big ? ' big' : '') + (r.dim ? ' dim' : '') + (r.cls ? ' ' + r.cls : '') + (i === top.sel ? ' sel' : '');
    if (r.av) { const a = document.createElement('span'); a.className = 'av'; a.style.background = colorOf(r.av); a.textContent = unkeep(plain(r.av))[0]; b.append(a); }
    if (r.ic) { const a = document.createElement('span'); a.className = 'ric'; a.style.backgroundColor = r.ic[1]; a.innerHTML = ICON[r.ic[0]]; b.append(a); }
    if (r.dot) { const d = document.createElement('i'); d.className = 'dot'; b.append(d); }
    const t = document.createElement('span'), l = document.createElement('b'); l.textContent = r.label; t.append(l);
    if (r.sub) { const sm = document.createElement('small'); sm.textContent = r.sub; t.append(sm); }
    b.append(t);
    if (r.right) { const em = document.createElement('em'); em.textContent = r.right; b.append(em); }
    if (r.sw !== undefined) { const w = document.createElement('span'); w.className = 'sw' + (r.sw ? ' on' : ''); b.append(w); }
    else if (r.act && !r.noChev && !(r.cls || '').includes('hang')) { const c = document.createElement('i'); c.className = 'chev'; c.innerHTML = CHEV; b.append(c); }
    b.addEventListener('click', () => { top.sel = i; choose(); });
    grp.append(b); top.els.push(b);
  });
  if (s.none) { // an empty list says so in the middle of the page
    const d = document.createElement('div'); d.className = 'none'; d.innerHTML = `<i>${ICON[s.none[0]]}</i><b></b><small></small>`;
    d.querySelector('b').textContent = s.none[1]; d.querySelector('small').textContent = s.none[2]; body.append(d);
  }
  body.scrollTop = at; show(top);
}
// the picked row in view (the first one: all the way up, with its heading)
function show(top) { const el = top.els[top.sel]; if (!el) return; if (!top.sel) body.scrollTop = 0; else el.scrollIntoView({ block: 'nearest' }); }
function renderHome(top) {
  head.innerHTML = ''; head.className = 'hd';
  body.className = 'bd home';
  const L = top.items = homeItems();
  top.sel = L.findIndex((a) => a.key === top.key); if (top.sel < 0) { top.key = 'Contacts'; top.sel = L.findIndex((a) => a.key === top.key); }
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const wds = el('div', 'wds'), grid = el('div', 'apps'), dock = el('div', 'dock');
  L.forEach((a, i) => {
    const b = el('button', (a.app ? 'app' : 'wdg' + (a.key === 'w:now' ? ' now wide' : ' sm' + (a.col === 1.5 ? ' wide' : ''))) + (i === top.sel ? ' sel' : ''));
    b.addEventListener('click', () => { pickHome(top, i); choose(); });
    top.els.push(b);
    if (!a.app) { WIDGET[a.key](b, el); wds.append(b); return; }
    b.setAttribute('aria-label', a.name);
    const ic = el('span', 'ico'); ic.style.background = a.bg; ic.innerHTML = a.svg || ICON[a.icon];
    const n = a.badge ? +a.badge() || 0 : 0; if (n) ic.append(el('i', 'badge', n > 99 ? '99+' : n));
    b.append(ic, el('small', '', a.name));
    (a.dock ? dock : grid).append(b);
  });
  body.append(wds, grid, dock);
  tickHome(); homeSeen(top);
}
const WIDGET = {
  'w:mission': (b, el) => { const m = ctx.mission() || {}; b.setAttribute('aria-label', 'Your mission'); b.classList.add('mis'); const t = el('span', 'w-mt'); t.append(el('span', 'w-kk', 'On a mission'), el('b', '', m.title || 'Mission')); b.append(t, el('span', 'w-mq', m.why ? 'Open' : 'Quit')); },
  'w:now': (b, el) => { b.setAttribute('aria-label', 'Weather'); const wx = el('span', 'w-wx'); wx.append(el('b', 'w-deg'), el('small', 'w-cond')); b.append(el('b', 'w-tm'), wx, el('span', 'w-pl')); },
  'w:cash': (b, el) => { b.setAttribute('aria-label', 'Bank'); const lo = el('span', 'w-lo'); lo.append('Bank ', el('b', 'w-bk')); b.append(el('span', 'w-kk', 'Cash'), el('span', 'w-ch'), lo); },
  'w:goal': (b, el) => {
    const g = ladder.next(); b.setAttribute('aria-label', g ? 'Next goal' : 'Daily jobs');
    b.append(el('span', 'w-kk', g ? 'Next goal' : 'Today'), el('span', 'w-gl', g ? g.text : 'Dailies and races'), el('span', 'w-lo' + (g ? ' up' : ''), g ? `+$${g.reward.toLocaleString('en-US')}` : 'On the Jobs site'));
  },
};
// the figures on the widgets (once a second while the home screen is up)
function tickHome() {
  const put = (sel, v) => { const n = body.querySelector(sel); if (n && n.textContent !== v) n.textContent = v; };
  const p = ctx.player(), w = WX[sky.weather] ? sky.weather : 'clear', night = sky.hour >= 20.5 || sky.hour < 6;
  put('.wdg .w-tm', clockShort()); put('.wdg .w-pl', (p && W.areaAt(p.x, p.z)[0]) || 'Quad Cities');
  put('.wdg .w-deg', `${w === 'clear' && night ? '🌙' : WX[w][0]} ${temp(net.now(), sky.hour, w)}°`); put('.wdg .w-cond', WX[w][1]);
  put('.wdg .w-ch', money(eco.cash)); put('.wdg .w-bk', Math.abs(eco.bank) >= 1e6 ? `$${(Math.floor(eco.bank / 1e4) / 100).toFixed(2)}M` : money(eco.bank));
}
function pickHome(top, i) { top.els[top.sel]?.classList.remove('sel'); top.sel = i; top.key = top.items[i].key; top.els[i].classList.add('sel'); homeSeen(top); }
// (the grid scrolls on its own, the widgets and the dock stay put)
function homeSeen(top) { const a = top.items[top.sel]; if (a?.app && !a.dock) top.els[top.sel].scrollIntoView({ block: 'nearest' }); }
// a call: who, the status, what they said, the red end button (Enter hangs up)
function renderCall(top, s) {
  head.innerHTML = ''; head.className = 'hd';
  body.className = 'bd call'; body.style.setProperty('--tint', s.color);
  top.rows = s.rows; top.sel = 0;
  const av = document.createElement('div'); av.className = 'callAv'; av.style.background = s.color; av.textContent = unkeep(plain(s.title))[0] || '?';
  const nm = document.createElement('div'); nm.className = 'callNm'; nm.textContent = s.title;
  const st = document.createElement('div'); st.className = 'callSt'; st.textContent = s.text ? 'mobile' : 'calling…';
  body.append(av, nm, st);
  if (s.text) { const tx = document.createElement('div'); tx.className = 'callTx'; tx.textContent = s.text; body.append(tx); }
  const end = document.createElement('button'); end.className = 'callEnd sel';
  end.innerHTML = `<i>${ICON.phone}</i>End`;
  end.addEventListener('click', () => { top.sel = 0; choose(); });
  body.append(end);
}
// a thread's day labels go by the real date the text came (Today, Yesterday, a weekday this week, then the date)
function dayLabel(d) {
  if (!d) return 'Today';
  const a = new Date(d), n = new Date(), mid = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((mid(n) - mid(a)) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return a.toLocaleDateString('en-US', { weekday: 'long' });
  return a.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}
function renderChat(top, s) {
  const th = s.th;
  head.innerHTML = ''; head.className = 'hd chatHd';
  const back_ = document.createElement('span'); back_.className = 'phBk'; back_.innerHTML = BACK; back_.addEventListener('click', () => back());
  const unread = [...threads.values()].reduce((n, t) => n + t.unread, 0);
  if (unread) { const u = document.createElement('span'); u.textContent = unread; back_.append(u); }
  const who = document.createElement('span'); who.className = 'who';
  const av = document.createElement('span'); av.className = 'av'; av.style.background = s.color; av.textContent = unkeep(plain(s.title))[0];
  const nm = document.createElement('span'); nm.className = 'nm'; const nmt = document.createElement('span'); nmt.textContent = s.title; nm.append(nmt); nm.insertAdjacentHTML('beforeend', CHEV);
  who.append(av, nm);
  head.append(back_, who, document.createElement('span'));
  body.className = 'bd chat';
  let lastTime = '', lastDay = ''; const fresh = th.shown === undefined ? th.msgs.length : th.shown; th.shown = th.msgs.length; // (only a text that just came pops in)
  th.msgs.forEach((m, i) => {
    const day = dayLabel(m.d);
    if (m.time !== lastTime || day !== lastDay) { const t = document.createElement('div'); t.className = 'ts'; t.textContent = `${day} ${m.time}`.trim(); body.append(t); lastTime = m.time; lastDay = day; }
    const next = th.msgs[i + 1], b = document.createElement('div');
    b.className = 'bub ' + (m.me ? 'me' : 'them') + (!next || !!next.me !== !!m.me || next.time !== m.time ? ' tail' : '') + (i >= fresh ? ' fresh' : '');
    b.textContent = m.msg; body.append(b);
  });
  const lastMe = th.msgs.length && th.msgs[th.msgs.length - 1].me;
  if (lastMe && !th.typing) { const lm = th.msgs[th.msgs.length - 1], d = document.createElement('div'); d.className = 'dlv' + (lm.fail ? ' fail' : ''); d.textContent = lm.fail ? 'Not Delivered' : lm.sending ? 'Sending…' : 'Delivered'; body.append(d); }
  if (th.typing) { const t = document.createElement('div'); t.className = 'bub them tail typ'; t.innerHTML = '<i></i><i></i><i></i>'; body.append(t); }
  top.rows = s.rows; top.sel = Math.max(0, Math.min(top.sel, s.rows.length - 1));
  // the bottom: the replies you can send (arrow keys + Enter, or click), then the message box
  const foot = document.createElement('div'); foot.className = 'foot';
  if (s.rows.length) {
    const lab = document.createElement('small'); lab.textContent = 'Reply'; foot.append(lab);
    s.rows.forEach((r, i) => {
      const b = document.createElement('button'); b.className = 'opt' + (i === top.sel ? ' sel' : ''); b.textContent = r.label;
      b.addEventListener('click', () => { top.sel = i; choose(); }); foot.append(b); top.els.push(b);
    });
  }
  const inp = document.createElement('div'); inp.className = 'inp';
  if (th.player) inp.append(composer(th));
  else {
    inp.innerHTML = '<span class="pl">+</span><span class="bx"></span>';
    inp.querySelector('.bx').textContent = s.rows.length ? s.rows[top.sel].label : 'Text Message';
  }
  foot.append(inp);
  body.append(foot);
  body.scrollTop = body.scrollHeight;
}
// a player's thread: a real text box (Enter sends, Esc backs out; the game doesn't see the keys while you type)
function composer(th) {
  const wrap = document.createElement('div'); wrap.className = 'cmp';
  const box = document.createElement('input'); box.type = 'text'; box.maxLength = 200; box.placeholder = 'Text Message'; box.value = th.draft || '';
  box.setAttribute('aria-label', 'Text message');
  const go = document.createElement('button'); go.className = 'snd'; go.setAttribute('aria-label', 'Send'); go.innerHTML = SEND;
  const send = async () => {
    const m = box.value.trim(); if (!m) return;
    const rec = { msg: m, time: clockText(), me: true, sending: true };
    addMsg(th, rec); th.draft = '';
    render();
    const r = await ctx.sendDm(th.uid, m);
    rec.sending = false;
    if (r === 'slow') { th.msgs.splice(th.msgs.indexOf(rec), 1); th.draft = m; note('Slow down'); }
    else if (r !== 'ok') { rec.fail = true; note(r === 'off' ? 'You are offline' : 'Text not sent'); }
    else { fx.soundUi?.('click'); pmsg.add(th.uid, th.key.replace(/ \(\d+\)$/, ''), m, true); }
    if (open) render();
  };
  box.addEventListener('input', () => { th.draft = box.value; });
  box.addEventListener('keydown', (e) => {
    e.stopPropagation(); // (keys go to the text, not to the phone's menu or the game)
    if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); send(); }
    else if (e.key === 'Escape') { e.preventDefault(); if (sameEsc()) return; escAt = performance.now(); box.blur(); back(); }
  });
  box.addEventListener('keyup', (e) => e.stopPropagation());
  box.addEventListener('mousedown', (e) => e.stopPropagation()); // (the phone keeps focus on the game; this one may take it)
  go.addEventListener('click', send);
  wrap.append(box, go);
  setTimeout(() => { if (box.isConnected) { box.focus({ preventScroll: true }); box.setSelectionRange(box.value.length, box.value.length); } }, 0);
  return wrap;
}
function choose() {
  const top = stack[stack.length - 1];
  if (top.items) { const a = top.items[top.sel]; if (a.fn) push(a.fn); else a.act(); return; }
  const r = top.rows && top.rows[top.sel];
  if (r && r.act) r.act();
}
function move(d) { // up / down a list
  const top = stack[stack.length - 1], n = (top.rows || []).length, was = top.sel, i = Math.max(0, Math.min(n - 1, was + d));
  if (!top.els?.length) { body.scrollBy({ top: d * 60 }); return; }
  if (i === was) { if (top.els[i]?.classList.contains('opt')) body.scrollBy({ top: d * 80 }); return; } // (past the replies: read back through the texts)
  top.els[was]?.classList.remove('sel'); top.sel = i; top.els[i]?.classList.add('sel');
  const bx = body.querySelector('.inp .bx'); if (bx) bx.textContent = top.rows[i].label; else show(top);
}
// the home screen: the nearest thing that way. false = nothing below the dock
function moveHome(dx, dy) {
  const top = stack[0], L = top.items, a = L[top.sel];
  if (dx) { const i = top.sel + dx; if (L[i]) pickHome(top, i); return true; }
  const rows = L.map((b) => b.row).filter((r) => (dy > 0 ? r > a.row : r < a.row)); if (!rows.length) return dy < 0;
  const row = dy > 0 ? Math.min(...rows) : Math.max(...rows);
  let best = -1; L.forEach((b, i) => { if (b.row === row && (best < 0 || Math.abs(b.col - a.col) < Math.abs(L[best].col - a.col))) best = i; });
  pickHome(top, best); return true;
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
    case 'ArrowUp': if (home) moveHome(0, -1); else move(-1); return true;
    case 'ArrowDown': if (!home) move(1); else if (!moveHome(0, 1) && !e.repeat) close(); return true; // (down past the dock puts it away)
    case 'ArrowLeft': if (home) moveHome(-1, 0); return true;
    case 'ArrowRight': if (home) moveHome(1, 0); return true;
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
  if (!busy && !STORY) textT -= dt; // (story mode: no random joke texts; story characters text through events/kit.js)
  if (textT <= 0) { textT = 420 + Math.random() * 420; const n = pick(NAMES); text(n, pick(CHARS[n].texts)); } // (a text every 7-14 min: Dain 2026-12-10, was 2-5)
  if (open && (clockT -= dt) <= 0) { clockT = 1; root.querySelector('.t').textContent = clockShort(); if (stack.length === 1) tickHome(); }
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
