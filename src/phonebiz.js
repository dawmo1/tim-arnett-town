// Phone businesses: hustles with no building that you start and run from the Business app (src/web/sites/rookco.js):
// a dropshipping store, a merch shop, a meme-coin rig, sneaker flips, an influencer channel, a ghost kitchen, phone
// repairs and car flips. Each one:
// - costs a start-up fee, then runs on its fuel (s, 0-100 %: stock, ad budget, buzz, power...) which drains while it
//   earns; refill it from the app (`refill`), or with its free / paid moves (`acts`, each with its own odds)
// - earnings build up in its account (k, in $25 units: up to $25,000) while you play, and at a quarter speed for up to
//   8 hours while you're away; collect them into the bank from the app
// - now and then something happens (`events`: a viral hit, a chargeback, a ban...), and some hand you a short job out
//   in town (`job`: events/biz.js 'bizcourier', with a waypoint, a blip and the mission line)
// - three upgrades (u bits): 1 = earns 50% more, 2 = the fuel lasts longer, 4 = fewer bad surprises
// Saved inside the profile's biz list (the same { i, s, k, u, t } entries as the buildings; i = the type id, ph_...).
import * as ECO from './economy.js';

export const K_UNIT = 25, K_MAX = 1000; // the account: k units of $25
const OFFLINE_RATE = 0.25, OFFLINE_MAX = 8 * 3600;
const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const roll = (L) => { let x = Math.random() * L.reduce((n, o) => n + o[0], 0); for (const o of L) if ((x -= o[0]) <= 0) return o[1]; return L[L.length - 1][1]; };

// act: { id, label, sub, cost, cd (seconds), out: [[weight, (b, T) => message]] }
// event: [weight, bad, (b, T) => text]   job: { label, sub, pick (a pick-up first?), car (a car to deliver), pay, lines }
export const PTYPES = {
  ph_drop: {
    name: 'Drop Ship Happens', kind: 'Dropshipping store', icon: '📦', color: '#ff7a1a', cost: 6000, rate: 1100, life: 45,
    blurb: "Sell junk you've never touched to people you'll never meet. The warehouse is someone else's problem.",
    fuel: 'Stock listed', refill: { label: 'Order stock from overseas', sub: 'Fills your listings (ships in 6-8 weeks, sells today)', cost: 900 },
    acts: [
      { id: 'trend', label: 'Pick a trending product', sub: 'Gamble on what the algorithm wants this week', cost: 400, cd: 120, out: [
        [3, (b) => { addK(b, 1400); return 'Self-stirring mugs are SELLING. +$1,400 in orders'; }],
        [3, (b) => { addS(b, 30); return 'Glow-in-the-dark dog socks: steady sellers. Stock up 30%'; }],
        [2, () => 'Nobody wanted the bluetooth toothpick. Nothing happened'],
        [1, (b) => { addK(b, -600); return 'The "magnetic weight-loss rings" got reported. -$600 in refunds'; }],
      ] },
      { id: 'ads', label: 'Run a TikTak ad blitz', sub: 'Pay influencers to pretend they use it', cost: 1500, cd: 240, out: [
        [3, (b) => { addK(b, 3200); return 'The ad went off. +$3,200 in orders'; }],
        [2, (b) => { addK(b, 1300); return 'Decent ad. +$1,300'; }],
        [1, () => 'The influencer posted the ad upside down. Nothing'],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 2500); return 'A celebrity got photographed with your LED toilet light. Orders through the roof (+$2,500)'; }],
      [2, true, (b) => { addK(b, -900); return 'Chargeback wave. Turns out "ships in 3 days" was legally binding (-$900)'; }],
      [2, true, (b) => { b.s *= 0.4; return 'Bad supplier: half the stock was just photos of the stock. Listings down'; }],
      [1, true, (b) => { b.s = 0; return 'The store got suspended for "vibes". Restock to reopen'; }],
    ],
    ups: [['Express shipping', 'Customers stop asking where it is: +50% sales'], ['Bulk contracts', 'Stock sells slower, lasts longer'], ['Fraud lawyer', 'Fewer chargebacks and bans']],
    job: { label: 'Pick up a pallet of returns', sub: 'Collect them and flip them at the pawn counter', pick: true, pay: 1800, what: 'pallet of returns',
      lines: ['Pick up the *returns* at *{pick}*', 'Take the *returns* to the buyer on *{drop}*'] },
    contact: 'Drop Ship Happens',
  },
  ph_merch: {
    name: 'Shirt Happens', kind: 'Print-on-demand merch', icon: '👕', color: '#e04f9b', cost: 4500, rate: 800, life: 50,
    blurb: 'Your jokes on shirts, mugs and phone cases. Somebody else prints them; you take the credit.',
    fuel: 'Designs in the shop', refill: { label: 'Upload a fresh batch of designs', sub: 'Stolen from yourself, mostly', cost: 600 },
    acts: [
      { id: 'meme', label: 'Print a meme while it is hot', sub: 'Free, and fast. Memes die quick', cost: 0, cd: 150, out: [
        [3, (b) => { addK(b, 900); return '"I SURVIVED THE CENTENNIAL BRIDGE" shirts sold out. +$900'; }],
        [2, (b) => { addS(b, 25); return 'Mildly funny. Designs up 25%'; }],
        [1, () => 'The meme was already dead. Your shirt is now a time capsule'],
      ] },
      { id: 'collab', label: 'Collab with a local celebrity', sub: 'Mayor Tim Arnett signed nothing (we asked)', cost: 2000, cd: 300, out: [
        [2, (b) => { addK(b, 4200); return 'The "Arnett 2028" hoodies are everywhere. +$4,200'; }],
        [2, (b) => { addK(b, 1800); return 'Solid collab. +$1,800'; }],
        [1, (b) => { addK(b, -500); return 'The celebrity was a guy who looks like a celebrity. Refunds: -$500'; }],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 1800); return 'A streamer wore your shirt live. +$1,800 in orders'; }],
      [2, true, (b) => { b.s *= 0.5; return 'Copyright strike: a cartoon mouse wants a word. Half your designs are gone'; }],
      [1, true, (b) => { addK(b, -700); return 'The printer misspelled DAVENPORT on 400 shirts. -$700'; }],
    ],
    ups: [['Premium blanks', 'Shirts that survive a wash: +50% sales'], ['Design intern', 'Your shop stays stocked longer'], ['IP lawyer', 'Fewer strikes and refunds']],
    contact: 'Shirt Happens',
  },
  ph_coin: {
    name: '$TIMCOIN Rig', kind: 'Meme-coin mining', icon: '🪙', color: '#f2b705', cost: 15000, rate: 2000, life: 40,
    blurb: 'A basement full of graphics cards mining a coin with a dog in a hard hat on it. To the moon, probably.',
    fuel: 'Rig power', refill: { label: 'Pay the power bill', sub: 'The power company would like a word', cost: 2200 },
    acts: [
      { id: 'pump', label: 'Shill it in the group chat', sub: 'Free. Rocket emojis only', cost: 0, cd: 180, out: [
        [2, (b) => { addK(b, 1600); return '🚀🚀🚀 Price up. +$1,600 on paper. On paper!'; }],
        [2, () => 'Your uncle Dale bought one coin. Market unmoved'],
        [1, (b) => { addK(b, -800); return 'Someone said "rug pull" and the price fell off a cliff. -$800'; }],
      ] },
      { id: 'cards', label: 'Buy used graphics cards', sub: 'Overclock the rig (fills the power, one big hit)', cost: 5000, cd: 360, out: [
        [3, (b) => { addS(b, 100); addK(b, 6500); return 'The cards still work! Rig maxed out, +$6,500 mined'; }],
        [1, (b) => { addS(b, 60); return 'Half of them were melted. The rest work. Rig up 60%'; }],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 4000); return 'A billionaire tweeted a dog. $TIMCOIN up 400%. +$4,000'; }],
      [2, true, (b) => { addK(b, -2000); return 'Exchange "paused withdrawals". Forever. -$2,000'; }],
      [1, true, (b) => { b.s = 0; return 'The rig set the basement on fire. Fire department says hi. Power it back up'; }],
    ],
    ups: [['Better cards', '+50% mined'], ['Solar panels on the roof', 'The power lasts longer'], ['Cold wallet', 'Hackers and crashes hurt less often']],
    contact: '$TIMCOIN Rig',
  },
  ph_kicks: {
    name: 'Sole Flip', kind: 'Sneaker reselling', icon: '👟', color: '#2fbf71', cost: 9000, rate: 1400, life: 45,
    blurb: 'Camp the drops with a bot army, resell to teenagers at triple the price. Capitalism, baby.',
    fuel: 'Pairs in stock', refill: { label: 'Bot the next drop', sub: '200 browser tabs and a prayer', cost: 1400 },
    acts: [
      { id: 'raffle', label: 'Enter the Air Tims raffle', sub: 'A long shot at a grail pair', cost: 300, cd: 120, out: [
        [1, (b) => { addK(b, 5000); return 'YOU WON THE RAFFLE. Flipped them in an hour. +$5,000'; }],
        [3, () => 'Took an L. Better luck next drop'],
        [2, (b) => { addS(b, 20); return 'Got a few general-release pairs. Stock up 20%'; }],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 2200); return 'A rapper wore your exact colourway. Everything sold. +$2,200'; }],
      [2, true, (b) => { b.s *= 0.5; return 'Half a shipment turned out to be "Nikey". Into the bin'; }],
      [1, true, (b) => { addK(b, -1000); return 'A buyer swears the box was empty. The app sided with him. -$1,000'; }],
    ],
    ups: [['Bot army', 'Cop more pairs: +50% sales'], ['Storage unit', 'Stock lasts longer'], ['Legit-check guy', 'Fewer fakes and scams']],
    job: { label: 'Deliver a rare pair to a buyer', sub: "Cash on delivery. Don't crease them", pick: false, pay: 2600, what: 'rare pair',
      lines: ['', 'Hand the *sneakers* to the buyer on *{drop}*'] },
    contact: 'Sole Flip',
  },
  ph_influ: {
    name: 'Clout Chasers', kind: 'Influencer channel', icon: '📱', color: '#9b59ff', cost: 3000, rate: 900, life: 35,
    blurb: 'Point a phone at yourself and yell. Brands pay you to hold their energy drink.',
    fuel: 'Buzz', refill: { label: 'Buy followers', sub: 'Real accounts. Real bots. Real engagement', cost: 1200 },
    acts: [
      { id: 'prank', label: 'Post a prank video', sub: 'Free. Risky', cost: 0, cd: 120, out: [
        [3, (b) => { addS(b, 45); addK(b, 700); return 'Pranked a guy at the Skybridge. 2M views. Buzz way up, +$700'; }],
        [2, (b) => { addS(b, 15); return 'Mid prank. A few likes'; }],
        [1, (b) => { b.s = Math.max(0, b.s - 40); return 'The prank target was a cop. Comments are not kind. Buzz down'; }],
      ] },
      { id: 'mukbang', label: 'Mukbang ten loose-meat sandwiches', sub: 'Free. Safe content', cost: 0, cd: 120, out: [
        [4, (b) => { addS(b, 25); return 'Wholesome. Buzz up 25%'; }],
        [1, (b) => { addS(b, 35); addK(b, 600); return 'The diner reposted it. +$600 sponsor money'; }],
      ] },
      { id: 'apology', label: 'Film a crying apology video', sub: 'For something. Anything', cost: 0, cd: 300, out: [
        [2, (b) => { addS(b, 60); return 'The apology did better than anything you ever posted. Buzz way up'; }],
        [1, (b) => { addS(b, -20); return 'People can tell the tears are eye drops. Buzz down'; }],
      ] },
      { id: 'sponsor', label: 'Take a sketchy sponsor deal', sub: 'Raid: Shadow Mobile Legends of Gambling', cost: 0, cd: 360, out: [
        [3, (b) => { addK(b, 2500); return 'Read the ad, cashed the check. +$2,500'; }],
        [1, (b) => { addK(b, 2500); b.s = Math.max(0, b.s - 30); return 'Paid out +$2,500, but your fans hate it. Buzz down'; }],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 2000); addS(b, 30); return 'You went viral for a video you forgot you posted. +$2,000'; }],
      [2, true, (b) => { b.s = 0; return 'Your account got banned for "inauthentic behaviour". It was, to be fair. Appeal by posting again'; }],
      [1, true, (b) => { addK(b, -800); return 'A brand wants its money back. You held the can upside down. -$800'; }],
    ],
    ups: [['Ring light', 'You look 30% less tired: +50% ad money'], ['Editor', 'Buzz lasts longer'], ['PR manager', 'Fewer bans and scandals']],
    contact: 'Clout Chasers',
  },
  ph_ghost: {
    name: "Tim's Totally Real Kitchen", kind: 'Ghost kitchen', icon: '🍔', color: '#e8453c', cost: 12000, rate: 1700, life: 45,
    blurb: 'Nine restaurants on DoorDosh, one microwave in a garage. Every order is a "signature dish".',
    fuel: 'Ingredients', refill: { label: 'Restock frozen stuff', sub: 'Bulk freezer bags from the wholesale club', cost: 1600 },
    acts: [
      { id: 'brand', label: 'Launch a new fake restaurant', sub: "Same food, new name: 'Bayou Burger Bros'", cost: 800, cd: 240, out: [
        [3, (b) => { addK(b, 2400); return 'New brand, new customers, same nuggets. +$2,400'; }],
        [1, () => 'Somebody noticed the address. Quiet week'],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 2600); return 'A game at the arena ended late. Everyone wanted wings. +$2,600'; }],
      [2, true, (b) => { addK(b, -1200); return 'Health inspector found the "kitchen". It is a garage. Fine: -$1,200'; }],
      [1, true, (b) => { b.s *= 0.3; return 'The freezer died overnight. Most of the stock is gone'; }],
    ],
    ups: [['Second microwave', 'Double the output, roughly: +50%'], ['Chest freezer', 'Ingredients last longer'], ['A friend at the health department', 'Fewer inspections and disasters']],
    job: { label: 'Deliver a big catering order', sub: 'The driver quit. You are the driver now', pick: true, pay: 2000, what: 'catering order',
      lines: ['Pick up the *order* at *{pick}*', 'Deliver the *catering order* to *{drop}*'] },
    contact: "Tim's Totally Real Kitchen",
  },
  ph_fix: {
    name: 'Cracked Screen Co.', kind: 'Phone repair side hustle', icon: '🔧', color: '#1e88e5', cost: 5000, rate: 950, life: 50,
    blurb: 'Fix phones from your kitchen table with a hair dryer and a YouTube video. Warranty: vibes.',
    fuel: 'Parts', refill: { label: 'Buy a box of screens online', sub: 'Probably compatible', cost: 700 },
    acts: [
      { id: 'flyers', label: 'Staple flyers to every pole', sub: 'Free, slightly illegal', cost: 0, cd: 150, out: [
        [3, (b) => { addK(b, 800); return 'Calls coming in. +$800 of repairs'; }],
        [1, () => "Rain. The flyers are pulp. Nobody called"],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 1500); return 'A school dropped 30 tablets on the same day. +$1,500'; }],
      [2, true, (b) => { addK(b, -600); return 'You put a screen in upside down. The customer has a lawyer cousin. -$600'; }],
      [1, true, (b) => { b.s *= 0.4; return 'The box of screens was for a different phone. Most of the parts are useless'; }],
    ],
    ups: [['Proper tools', 'Faster repairs: +50%'], ['Parts supplier', 'Parts last longer'], ['Liability waiver', 'Fewer refunds']],
    job: { label: 'Pick up a bag of broken phones', sub: 'A cell shop is dumping its repairs on you', pick: true, pay: 1500, what: 'bag of phones',
      lines: ['Pick up the *broken phones* at *{pick}*', 'Drop the *fixed phones* back on *{drop}*'] },
    contact: 'Cracked Screen Co.',
  },
  ph_cars: {
    name: 'Lemon Lot Flips', kind: 'Online car flipping', icon: '🚗', color: '#5a7d9a', cost: 20000, rate: 2300, life: 50,
    blurb: 'Buy beaters off the classifieds, wash them, call them "mint", sell them double. Sal taught you everything.',
    fuel: 'Cars listed', refill: { label: 'Buy cheap listings', sub: '"Runs good. Some smoke."', cost: 2500 },
    acts: [
      { id: 'detail', label: 'Detail and re-list a beater', sub: 'Armor All on everything, including the engine', cost: 500, cd: 150, out: [
        [3, (b) => { addK(b, 1500); return 'Sold as "garage kept". The garage was a field. +$1,500'; }],
        [1, (b) => { addK(b, -400); return 'Buyer checked the oil. There was no oil. -$400'; }],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 3500); return 'A collector paid stupid money for a rusty Bronco. +$3,500'; }],
      [2, true, (b) => { addK(b, -1500); return 'A car you sold had a lien. The bank wants it back. -$1,500'; }],
      [1, true, (b) => { b.s *= 0.5; return 'Hail storm. Half the lot is now golf balls'; }],
    ],
    ups: [['Pro photos', 'Every car looks hot: +50%'], ['Bigger lot', 'More cars listed for longer'], ['Title guy', 'Fewer liens and lemons']],
    job: { label: 'Deliver a flipped car to its buyer', sub: 'Drive it over, collect the cash', car: true, pay: 3200, what: 'car',
      lines: ['Get in the *flipped car*', 'Deliver the *car* to the buyer on *{drop}*'] },
    contact: 'Lemon Lot Flips',
  },
};
export const ids = Object.keys(PTYPES);
export const isPhone = (id) => typeof id === 'string' && id.startsWith('ph_');

let hooks = { text() {}, feed() {}, announce() {}, sound() {}, job: () => 'Not now', room: () => true };
export function initPhoneBiz(h) { hooks = { ...hooks, ...h }; }
const owned = new Map(); // id -> { i, s, k, u, t }
let dirty = false;
export const takeDirty = () => { const d = dirty; dirty = false; return d; };
export const count = () => owned.size;
export const isOwned = (id) => owned.has(id);
export const get = (id) => owned.get(id);
export const ownedIds = () => ids.filter((id) => owned.has(id));
function addK(b, dollars) { b.k = Math.max(0, Math.min(K_MAX, b.k + dollars / K_UNIT)); }
function addS(b, pct) { b.s = Math.max(0, Math.min(100, b.s + pct)); }
export const mul = (b) => (b.u & 1 ? 1.5 : 1);
const drain = (T, b) => (100 / (T.life * 60)) * (b.u & 2 ? 0.6 : 1); // % a second
export const hourly = (T, b) => Math.round(T.rate * (b ? mul(b) : 1));
export const waiting = (b) => Math.floor(b.k * K_UNIT);
export const upCost = (T, bit) => Math.round(T.cost * (bit === 1 ? 0.8 : bit === 2 ? 0.5 : 0.4) / 50) * 50;
export const refillCost = (T, b) => Math.max(50, Math.round((T.refill.cost * (100 - b.s)) / 100 / 10) * 10);

// ---------- save (inside biz.js's list) ----------
export function data(t = Date.now()) { return [...owned.values()].map((b) => ({ i: b.i, s: Math.round(b.s * 10) / 10, k: Math.round(b.k * 10) / 10, u: b.u | 0, t })); }
const paidTo = new Map();
export function setData(list) {
  owned.clear();
  let made = 0;
  for (const e of list) {
    const T = e && PTYPES[e.i]; if (!T) continue;
    const b = { i: e.i, s: Math.max(0, Math.min(100, +e.s || 0)), k: Math.max(0, Math.min(K_MAX, +e.k || 0)), u: (+e.u || 0) & 7, t: +e.t || Date.now() };
    owned.set(e.i, b);
    const from = Math.max(b.t, paidTo.get(e.i) || 0), secs = Math.max(0, Math.min(OFFLINE_MAX, (Date.now() - from) / 1000));
    paidTo.set(e.i, Date.now());
    if (secs < 60) continue;
    const k0 = b.k; run(b, T, secs * OFFLINE_RATE); made += (b.k - k0) * K_UNIT;
  }
  if (made >= 25) setTimeout(() => hooks.feed(`Your phone businesses made ${fmt(made)} while you were away. Collect it in the Business app`), 5000);
}

// ---------- running ----------
function run(b, T, secs) {
  if (b.s <= 0) return;
  const t = Math.min(secs, b.s / drain(T, b)); // (runs until the fuel is out)
  b.s = Math.max(0, b.s - t * drain(T, b));
  addK(b, (T.rate * mul(b) * t) / 3600);
}
let eventT = 200, saveT = 30;
export function update(dt) {
  if (!owned.size) return;
  for (const b of owned.values()) {
    const T = PTYPES[b.i];
    run(b, T, dt);
    if (b.s <= 0 && !b.outSaid) { b.outSaid = true; hooks.text(T.contact, `${T.fuel} ran out. ${T.name} isn't making anything. Open the Business app to sort it out.`); }
    if (b.s > 5) b.outSaid = false;
    if (b.k >= K_MAX && !b.fullSaid) { b.fullSaid = true; hooks.text(T.contact, `The ${T.name} account is full (${fmt(K_MAX * K_UNIT)}). Collect it in the Business app or it stops filling.`); }
    if (b.k < K_MAX * 0.9) b.fullSaid = false;
  }
  if ((saveT -= dt) <= 0) { saveT = 60; dirty = true; } // (the account fills slowly: a save now and then is enough)
  // now and then, something happens to one of them
  if ((eventT -= dt) <= 0) {
    eventT = 240 + Math.random() * 300;
    const live = [...owned.values()].filter((b) => b.s > 0);
    if (!live.length) return;
    const b = pick(live), T = PTYPES[b.i];
    const opts = T.events.map(([w, bad, fn]) => [bad && b.u & 4 ? w * 0.35 : w, fn]);
    const msg = roll(opts)(b, T); dirty = true;
    hooks.text(T.contact, msg);
  }
}

// ---------- doing things (the Business app calls these; payFn: how to pay; null = done, else a message) ----------
const pay = (n, why) => ECO.payFromBank(n, why);
export function start(id, payFn = pay) {
  const T = PTYPES[id];
  if (!T) return 'No such business';
  if (owned.has(id)) return 'You already run it';
  if (!hooks.room()) return 'You run 16 businesses already. Close one down first';
  if (!payFn(T.cost, T.name)) return 'Not enough money';
  owned.set(id, { i: id, s: 60, k: 0, u: 0, t: Date.now() }); paidTo.set(id, Date.now()); dirty = true;
  hooks.sound('cash'); hooks.announce('BUSINESS LAUNCHED', T.name);
  hooks.text(T.contact, `${T.name} is live. ${T.fuel} at 60%. Keep it topped up and collect the money from the Business app.`);
  return null;
}
export function close(id) { if (!owned.delete(id)) return 'Not yours'; dirty = true; return null; }
export function refill(id, payFn = pay) {
  const b = owned.get(id), T = PTYPES[id];
  if (!b) return 'Not yours';
  if (b.s >= 99) return `${T.fuel} is already full`;
  if (!payFn(refillCost(T, b), T.name)) return 'Not enough money';
  b.s = 100; dirty = true; hooks.sound('cash');
  return null;
}
const cool = new Map(); // `${id}:${act}` -> performance.now() when it's ready again
export const coolLeft = (id, act) => Math.max(0, ((cool.get(`${id}:${act}`) || 0) - performance.now()) / 1000);
// a move from the app: returns { err } or { msg } (what happened)
export function act(id, actId, payFn = pay) {
  const b = owned.get(id), T = PTYPES[id], A = T && T.acts.find((a) => a.id === actId);
  if (!b || !A) return { err: 'Not yours' };
  if (coolLeft(id, actId) > 0) return { err: `Wait ${Math.ceil(coolLeft(id, actId))} s` };
  if (A.cost && !payFn(A.cost, T.name)) return { err: 'Not enough money' };
  cool.set(`${id}:${actId}`, performance.now() + A.cd * 1000);
  const msg = roll(A.out)(b, T); dirty = true;
  hooks.sound(A.cost ? 'cash' : 'click');
  return { msg };
}
export function collect(id) {
  const b = owned.get(id); if (!b) return 'Not yours';
  const n = waiting(b); if (n < 1) return 'Nothing to collect yet';
  b.k -= n / K_UNIT; dirty = true;
  ECO.addBank(n, `${PTYPES[id].name} payout`); hooks.sound('cash');
  return null;
}
export function upgrade(id, bit, payFn = pay) {
  const b = owned.get(id), T = PTYPES[id];
  if (!b) return 'Not yours';
  if (b.u & bit) return 'Already done';
  if (!payFn(upCost(T, bit), T.name)) return 'Not enough money';
  b.u |= bit; dirty = true; hooks.sound('cash');
  return null;
}
const jobCool = new Map();
export const jobLeft = (id) => Math.max(0, ((jobCool.get(id) || 0) - performance.now()) / 1000);
// the in-town job: biz.js runs it (one job at a time); paid into the bank on delivery
export function job(id) {
  const b = owned.get(id), T = PTYPES[id];
  if (!b || !T.job) return 'Not yours';
  if (jobLeft(id) > 0) return `No new job for ${Math.ceil(jobLeft(id) / 60)} min`;
  const pay = Math.round(T.job.pay * mul(b));
  const e = hooks.job({ name: T.name, title: T.job.label, what: T.job.what, pick: T.job.pick, car: T.job.car, lines: T.job.lines, pay,
    done: (ok) => {
      if (ok) { ECO.addBank(pay, T.job.label); hooks.announce('JOB DONE', `${T.name} · ${fmt(pay)} to your bank`, '#7cf29a'); hooks.sound('cash'); addS(b, 15); dirty = true; }
    } });
  if (!e) jobCool.set(id, performance.now() + 300000);
  return e;
}
