// Phone businesses: hustles with no building that you start and run from the Business site (src/web/sites/rookco.js):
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
  // the starter tier (review ECO-08, Dain 2026-12-20): cheap, modest, and a first step towards a building business. The
  // money is in the moves and the job; sold on, half the start-up comes back towards something bigger.
  ph_cart: {
    name: 'Loose Meat Wagon', kind: 'Food cart', icon: '🌭', color: '#e0782b', cost: 3500, rate: 700, life: 60, starter: true,
    blurb: 'Starter business: a loose-meat sandwich cart on a busy corner. Cheap to run; sell it later for half back towards a building.',
    fuel: 'Buns and beef', refill: { label: 'Restock the cart', sub: 'Fills your buns and beef', cost: 350 },
    acts: [
      { id: 'lunch', label: 'Work the lunch rush', sub: 'Free', cost: 0, cd: 150, out: [
        [3, (b) => { addK(b, 450); return 'Office crowd cleaned you out: +$450'; }],
        [2, (b) => { addS(b, 20); return 'A slow lunch, but the stock lasted: buns up 20%'; }],
        [1, () => 'Rain kept everyone inside. No sales'],
      ] },
      { id: 'game', label: 'Park outside the ballpark', sub: 'A gamble on the crowd', cost: 250, cd: 300, out: [
        [3, (b) => { addK(b, 1100); return 'Extra innings and a hungry crowd: +$1,100'; }],
        [2, (b) => { addK(b, 400); return 'A decent night: +$400'; }],
        [1, (b) => { addK(b, -150); return 'Moved on by stadium security: -$150 in spoiled stock'; }],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 800); return 'A food blogger called it "the best loose meat in the Quad Cities": +$800'; }],
      [2, true, (b) => { addK(b, -300); return 'Health inspector fine for the cooler: -$300'; }],
      [1, true, (b) => { b.s *= 0.5; return 'The generator quit mid-shift: half the stock spoiled'; }],
    ],
    ups: [['Second grill', '+50% sales'], ['Bigger cooler', 'Stock lasts longer'], ['Permit guy', 'Fewer fines and losses']],
    job: { label: 'Cater a block party', sub: 'Pick up the order and deliver it', pick: true, pay: 800, what: 'catering trays',
      lines: ['Pick up the *catering trays* at *{pick}*', 'Deliver the *trays* to the block party on *{drop}*'] },
    contact: 'Loose Meat Wagon',
  },
  ph_racket: {
    name: 'Corner Protection', kind: 'Protection racket', icon: '🛡️', color: '#8a6d3b', cost: 4500, rate: 900, life: 50, starter: true,
    blurb: 'Starter business: a few shops on one block pay you to keep trouble away. Sell it later for half back towards a building.',
    fuel: 'Shops paying', refill: { label: 'Walk the block', sub: 'Remind everyone who looks after it', cost: 450 },
    acts: [
      { id: 'lean', label: 'Lean on a new shop', sub: 'Free. Might not go well', cost: 0, cd: 180, out: [
        [3, (b) => { addS(b, 30); addK(b, 300); return 'The laundromat signed up: +$300 and more shops paying'; }],
        [2, (b) => { addS(b, 10); return 'They will think about it: a little more coming in'; }],
        [1, (b) => { addK(b, -250); return 'They called a cousin who is a lawyer: -$250 to make it go away'; }],
      ] },
      { id: 'party', label: 'Throw a block party', sub: 'Goodwill on the block', cost: 600, cd: 360, out: [
        [3, (b) => { addS(b, 60); return 'The block loves you: shops paying way up'; }],
        [1, (b) => { addS(b, 20); return 'Nobody came but the dogs: shops paying up a bit'; }],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 900); return 'A shop owner paid a month ahead: +$900'; }],
      [2, true, (b) => { addK(b, -500); return 'A rival crew roughed up the block: -$500 in repairs'; }],
      [1, true, (b) => { b.s *= 0.4; return 'A cop has been parked on the corner all week: most shops stopped paying'; }],
    ],
    ups: [['Muscle', '+50% collected'], ['Regulars', 'Shops pay longer'], ['Friendly sergeant', 'Fewer bad weeks']],
    job: { label: 'Collect from a slow payer', sub: 'Pick up the envelope and bring it to the drop', pick: true, pay: 1000, what: 'envelope',
      lines: ['Collect the *envelope* at *{pick}*', 'Bring the *envelope* to the drop on *{drop}*'] },
    contact: 'Corner Protection',
  },
  ph_drop: {
    name: 'Drop Ship Happens', kind: 'Dropshipping store', icon: '📦', color: '#ff7a1a', cost: 6000, rate: 1100, life: 45,
    blurb: 'Online store: you list products and a supplier ships them. You never touch the stock.',
    fuel: 'Stock listed', refill: { label: 'Order stock', sub: 'Fills your listings', cost: 900 },
    acts: [
      { id: 'trend', label: 'Pick a trending product', sub: 'Chance of big sales or refunds', cost: 400, cd: 120, out: [
        [3, (b) => { addK(b, 1400); return 'The product sold well: +$1,400 in orders'; }],
        [3, (b) => { addS(b, 30); return 'Steady sales: stock up 30%'; }],
        [2, () => 'The product did not sell. No change'],
        [1, (b) => { addK(b, -600); return 'The product was reported: -$600 in refunds'; }],
      ] },
      { id: 'ads', label: 'Run an ad campaign on TikTak', sub: 'Paid ads for more orders', cost: 1500, cd: 240, out: [
        [3, (b) => { addK(b, 3200); return 'The ads worked: +$3,200 in orders'; }],
        [2, (b) => { addK(b, 1300); return 'The ads did fine: +$1,300'; }],
        [1, () => 'The ads did nothing'],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 2500); return 'A celebrity posted one of your products: +$2,500 in orders'; }],
      [2, true, (b) => { addK(b, -900); return 'Late shipments brought chargebacks: -$900'; }],
      [2, true, (b) => { b.s *= 0.4; return 'A supplier fell through: listings down'; }],
      [1, true, (b) => { b.s = 0; return 'The store was suspended. Restock to reopen'; }],
    ],
    ups: [['Express shipping', '+50% sales'], ['Bulk contracts', 'Stock lasts longer'], ['Fraud lawyer', 'Fewer chargebacks and bans']],
    job: { label: 'Pick up a pallet of returns', sub: 'Collect it and deliver it to a buyer', pick: true, pay: 1800, what: 'pallet of returns',
      lines: ['Pick up the *returns* at *{pick}*', 'Take the *returns* to the buyer on *{drop}*'] },
    contact: 'Drop Ship Happens',
  },
  ph_merch: {
    name: 'Shirt Happens', kind: 'Print-on-demand merch', icon: '👕', color: '#e04f9b', cost: 4500, rate: 800, life: 50,
    blurb: 'Merch store: your designs on shirts, mugs and phone cases. A partner prints them; you take the credit.',
    fuel: 'Designs in the shop', refill: { label: 'Upload new designs', sub: 'Fills the shop', cost: 600 },
    acts: [
      { id: 'meme', label: 'Print a trending design', sub: 'Free', cost: 0, cd: 150, out: [
        [3, (b) => { addK(b, 900); return '"I SURVIVED THE CENTENNIAL BRIDGE" shirts sold out: +$900'; }],
        [2, (b) => { addS(b, 25); return 'Some sales: designs up 25%'; }],
        [1, () => 'The trend had passed. No sales'],
      ] },
      { id: 'collab', label: 'Collab with a local celebrity', sub: 'Chance of big sales or refunds', cost: 2000, cd: 300, out: [
        [2, (b) => { addK(b, 4200); return 'The "Arnett 2028" hoodies sold well: +$4,200'; }],
        [2, (b) => { addK(b, 1800); return 'The collab sold: +$1,800'; }],
        [1, (b) => { addK(b, -500); return 'The collab flopped: -$500 in refunds'; }],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 1800); return 'A streamer wore your shirt live: +$1,800 in orders'; }],
      [2, true, (b) => { b.s *= 0.5; return 'Copyright strike: half your designs were taken down'; }],
      [1, true, (b) => { addK(b, -700); return 'A misprinted batch had to be refunded: -$700'; }],
    ],
    ups: [['Premium blanks', '+50% sales'], ['Design intern', 'Designs last longer'], ['IP lawyer', 'Fewer strikes and refunds']],
    contact: 'Shirt Happens',
  },
  ph_coin: {
    name: '$TIMCOIN Rig', kind: 'Meme-coin mining', icon: '🪙', color: '#f2b705', cost: 15000, rate: 2000, life: 40,
    blurb: 'Crypto mining rig: graphics cards mining $TIMCOIN around the clock. So is the power bill.',
    fuel: 'Rig power', refill: { label: 'Pay the power bill', sub: 'Fills the rig power', cost: 2200 },
    acts: [
      { id: 'pump', label: 'Promote the coin online', sub: 'Free', cost: 0, cd: 180, out: [
        [2, (b) => { addK(b, 1600); return 'The price went up: +$1,600'; }],
        [2, () => 'The price did not move'],
        [1, (b) => { addK(b, -800); return 'The price dropped: -$800'; }],
      ] },
      { id: 'cards', label: 'Buy used graphics cards', sub: 'Fills the power and mines a large amount', cost: 5000, cd: 360, out: [
        [3, (b) => { addS(b, 100); addK(b, 6500); return 'The cards work: rig at full power, +$6,500 mined'; }],
        [1, (b) => { addS(b, 60); return 'Some of the cards were dead: rig up 60%'; }],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 4000); return '$TIMCOIN price spiked: +$4,000'; }],
      [2, true, (b) => { addK(b, -2000); return 'An exchange froze withdrawals: -$2,000'; }],
      [1, true, (b) => { b.s = 0; return 'The rig caught fire and shut down. Pay the power bill to restart it'; }],
    ],
    ups: [['Better cards', '+50% mined'], ['Solar panels', 'Power lasts longer'], ['Cold wallet', 'Fewer hacks and crashes']],
    contact: '$TIMCOIN Rig',
  },
  ph_kicks: {
    name: 'Sole Flip', kind: 'Sneaker reselling', icon: '👟', color: '#2fbf71', cost: 9000, rate: 1400, life: 45,
    blurb: 'Sneaker resale: buy limited releases before anyone else can and sell them at triple retail.',
    fuel: 'Pairs in stock', refill: { label: 'Buy the next release', sub: 'Fills your stock', cost: 1400 },
    acts: [
      { id: 'raffle', label: 'Enter the Air Tims raffle', sub: 'Small chance of a rare pair', cost: 300, cd: 120, out: [
        [1, (b) => { addK(b, 5000); return 'Won the raffle and sold the pair: +$5,000'; }],
        [3, () => 'Lost the raffle'],
        [2, (b) => { addS(b, 20); return 'Got some regular pairs: stock up 20%'; }],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 2200); return 'A rapper wore a pair you stock: everything sold, +$2,200'; }],
      [2, true, (b) => { b.s *= 0.5; return 'Half a shipment was fake: stock down by half'; }],
      [1, true, (b) => { addK(b, -1000); return 'A buyer claimed a refund: -$1,000'; }],
    ],
    ups: [['Bot army', '+50% sales'], ['Storage unit', 'Stock lasts longer'], ['Legit-check guy', 'Fewer fakes and scams']],
    job: { label: 'Deliver a rare pair to a buyer', sub: 'Paid on delivery', pick: false, pay: 2600, what: 'rare pair',
      lines: ['', 'Hand the *sneakers* to the buyer on *{drop}*'] },
    contact: 'Sole Flip',
  },
  ph_influ: {
    name: 'Clout Chasers', kind: 'Influencer channel', icon: '📱', color: '#9b59ff', cost: 3000, rate: 900, life: 35,
    blurb: 'Video channel: post content, grow followers, get paid to hold an energy drink.',
    fuel: 'Buzz', refill: { label: 'Buy followers', sub: 'Fills your buzz', cost: 1200 },
    acts: [
      { id: 'prank', label: 'Post a prank video', sub: 'Free. Can backfire', cost: 0, cd: 120, out: [
        [3, (b) => { addS(b, 45); addK(b, 700); return 'The prank at the Skybridge went viral: buzz way up, +$700'; }],
        [2, (b) => { addS(b, 15); return 'A few views: buzz up 15%'; }],
        [1, (b) => { b.s = Math.max(0, b.s - 40); return 'The prank went badly: buzz down'; }],
      ] },
      { id: 'mukbang', label: 'Film a loose-meat sandwich mukbang', sub: 'Free. Low risk', cost: 0, cd: 120, out: [
        [4, (b) => { addS(b, 25); return 'Buzz up 25%'; }],
        [1, (b) => { addS(b, 35); addK(b, 600); return 'The diner shared it: +$600 sponsor money'; }],
      ] },
      { id: 'apology', label: 'Post an apology video', sub: 'Free', cost: 0, cd: 300, out: [
        [2, (b) => { addS(b, 60); return 'The apology did well: buzz way up'; }],
        [1, (b) => { addS(b, -20); return 'Viewers did not buy it: buzz down'; }],
      ] },
      { id: 'sponsor', label: 'Take a sponsor deal', sub: 'Free. Pays, but fans may not like it', cost: 0, cd: 360, out: [
        [3, (b) => { addK(b, 2500); return 'Sponsor paid: +$2,500'; }],
        [1, (b) => { addK(b, 2500); b.s = Math.max(0, b.s - 30); return 'Sponsor paid +$2,500, but buzz went down'; }],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 2000); addS(b, 30); return 'An old video went viral: +$2,000'; }],
      [2, true, (b) => { b.s = 0; return 'Your account was banned. Buy followers to start again'; }],
      [1, true, (b) => { addK(b, -800); return 'A brand asked for its money back: -$800'; }],
    ],
    ups: [['Ring light', '+50% ad money'], ['Editor', 'Buzz lasts longer'], ['PR manager', 'Fewer bans and scandals']],
    contact: 'Clout Chasers',
  },
  ph_ghost: {
    name: "Tim's Totally Real Kitchen", kind: 'Ghost kitchen', icon: '🍔', color: '#e8453c', cost: 12000, rate: 1700, life: 45,
    blurb: 'Delivery-only kitchen: several restaurant brands on DoorDosh, all cooked in the same kitchen.',
    fuel: 'Ingredients', refill: { label: 'Restock ingredients', sub: 'Fills your ingredients', cost: 1600 },
    acts: [
      { id: 'brand', label: 'Launch a new restaurant brand', sub: 'Same kitchen, new menu listing', cost: 800, cd: 240, out: [
        [3, (b) => { addK(b, 2400); return 'The new brand brought new customers: +$2,400'; }],
        [1, () => 'The new brand did not take off'],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 2600); return 'A late game at the arena brought a rush of orders: +$2,600'; }],
      [2, true, (b) => { addK(b, -1200); return 'Health inspection fine: -$1,200'; }],
      [1, true, (b) => { b.s *= 0.3; return 'The freezer failed overnight: most of the stock was lost'; }],
    ],
    ups: [['Second microwave', '+50% sales'], ['Chest freezer', 'Ingredients last longer'], ['Health department contact', 'Fewer inspections and losses']],
    job: { label: 'Deliver a big catering order', sub: 'Pick it up and deliver it', pick: true, pay: 2000, what: 'catering order',
      lines: ['Pick up the *order* at *{pick}*', 'Deliver the *catering order* to *{drop}*'] },
    contact: "Tim's Totally Real Kitchen",
  },
  ph_fix: {
    name: 'Cracked Screen Co.', kind: 'Phone repair side hustle', icon: '🔧', color: '#1e88e5', cost: 5000, rate: 950, life: 50,
    blurb: 'Phone repair from home: screens, batteries and charge ports, fixed at your kitchen table.',
    fuel: 'Parts', refill: { label: 'Buy replacement screens', sub: 'Fills your parts', cost: 700 },
    acts: [
      { id: 'flyers', label: 'Put up flyers', sub: 'Free', cost: 0, cd: 150, out: [
        [3, (b) => { addK(b, 800); return 'New customers called: +$800 in repairs'; }],
        [1, () => 'Nobody called'],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 1500); return 'A school sent in 30 tablets: +$1,500'; }],
      [2, true, (b) => { addK(b, -600); return 'A botched repair was refunded: -$600'; }],
      [1, true, (b) => { b.s *= 0.4; return 'A box of parts was for the wrong phone: parts down'; }],
    ],
    ups: [['Proper tools', '+50% repairs'], ['Parts supplier', 'Parts last longer'], ['Liability waiver', 'Fewer refunds']],
    job: { label: 'Pick up a bag of broken phones', sub: 'Collect them from a cell shop and deliver them', pick: true, pay: 1500, what: 'bag of phones',
      lines: ['Pick up the *broken phones* at *{pick}*', 'Drop the *fixed phones* back on *{drop}*'] },
    contact: 'Cracked Screen Co.',
  },
  ph_cars: {
    name: 'Lemon Lot Flips', kind: 'Online car flipping', icon: '🚗', color: '#5a7d9a', cost: 20000, rate: 2300, life: 50,
    blurb: 'Car flipping: buy cheap used cars online, clean them up and list them as "well kept".',
    fuel: 'Cars listed', refill: { label: 'Buy cheap listings', sub: 'Fills your lot', cost: 2500 },
    acts: [
      { id: 'detail', label: 'Detail and re-list a car', sub: 'Chance of a better sale', cost: 500, cd: 150, out: [
        [3, (b) => { addK(b, 1500); return 'The car sold: +$1,500'; }],
        [1, (b) => { addK(b, -400); return 'The buyer found a problem and got money back: -$400'; }],
      ] },
    ],
    events: [
      [2, false, (b) => { addK(b, 3500); return 'A collector paid well for an old Bronco: +$3,500'; }],
      [2, true, (b) => { addK(b, -1500); return 'A car you sold had a lien on it: -$1,500'; }],
      [1, true, (b) => { b.s *= 0.5; return 'Hail damaged half the lot: listings down by half'; }],
    ],
    ups: [['Pro photos', '+50% sales'], ['Bigger lot', 'Listings last longer'], ['Title guy', 'Fewer liens and lemons']],
    job: { label: 'Deliver a sold car to its buyer', sub: 'Drive it over and collect the cash', car: true, pay: 3200, what: 'car',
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
  if (made >= 25) setTimeout(() => hooks.feed(`Your phone businesses made ${fmt(made)} while you were away. Collect it on the Business site`), 5000);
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
    if (b.s <= 0 && !b.outSaid) { b.outSaid = true; hooks.text(T.contact, `${T.fuel} ran out. ${T.name} has stopped earning. Refill it on the Business site.`); }
    if (b.s > 5) b.outSaid = false;
    if (b.k >= K_MAX && !b.fullSaid) { b.fullSaid = true; hooks.text(T.contact, `The ${T.name} account is full (${fmt(K_MAX * K_UNIT)}). Collect it on the Business site to keep it filling.`); }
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

// ---------- doing things (the Business site calls these; payFn: how to pay; null = done, else a message) ----------
const pay = (n, why) => ECO.payFromBank(n, why);
export function start(id, payFn = pay) {
  const T = PTYPES[id];
  if (!T) return 'No such business';
  if (owned.has(id)) return 'You already run it';
  if (!hooks.room()) return 'You run 16 businesses already. Sell one first';
  if (!payFn(T.cost, T.name)) return 'Not enough money';
  owned.set(id, { i: id, s: 60, k: 0, u: 0, t: Date.now() }); paidTo.set(id, Date.now()); dirty = true;
  hooks.sound('cash'); hooks.announce('BUSINESS LAUNCHED', T.name);
  hooks.text(T.contact, `${T.name} is open. ${T.fuel} at 60%. Refill it and collect earnings on the Business site.`);
  return null;
}
export function close(id) { if (!owned.delete(id)) return 'Not yours'; dirty = true; return null; }
// selling a hustle on: its account in full plus half of what it and its upgrades cost
export function saleValue(id) {
  const b = owned.get(id), T = PTYPES[id];
  if (!b || !T) return 0;
  let ups = 0; T.ups.forEach((_, i) => { if (b.u & (1 << i)) ups += upCost(T, 1 << i); });
  return waiting(b) + Math.round((T.cost + ups) * 0.5);
}
export function sell(id) {
  const T = PTYPES[id];
  if (!owned.has(id)) return 'Not yours';
  const n = saleValue(id);
  owned.delete(id); paidTo.delete(id); dirty = true;
  if (n > 0) ECO.addBank(n, `Sold ${T.name}`);
  hooks.sound('cash'); hooks.announce('BUSINESS SOLD', `${T.name} · ${fmt(n)} to your bank`, '#7cf29a');
  return null;
}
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
