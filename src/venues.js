// Bars and the Arnett Belle casino floor: what E does inside them, and each bar's regulars.
// The rooms themselves are built by interiors.js (it hands us R.spots and R.seats); main.js calls useVenue() on E
// inside a room and updateVenues() each frame after updateWalkers().
// Games run through src/minigames/index.js start(kind, { bet }); the minigame takes the bet and pays out.
import * as interior from './interiors.js';
import * as minigames from './minigames/index.js';
import { stores, eco, buyChips, cashChips, CHIPS_MAX } from './economy.js';
import * as fx from './fx.js';
import { drink } from './drunk.js';
import { addScripted, dropScripted, say } from './npc.js';
import { net } from './net.js';
import * as playact from './playact.js';
import * as drinks from './drinks.js';
import * as ui from './ui.js';

let hooks = { openShop() {} };
export function initVenues(h) { hooks = { ...hooks, ...h }; }

// ---------- games ----------
const BET = { pool: 0, darts: 0, slots: 10, blackjack: 50, roulette: 25, craps: 25, baccarat: 50, threecard: 25, videopoker: 5, keno: 10, races: 25 };
const CASINO_GAMES = new Set(['slots', 'blackjack', 'roulette', 'wheel', 'poker', 'craps', 'baccarat', 'threecard', 'videopoker', 'keno', 'races']);
// the poker tables: one shared table per casino and stake (src/poker.js), named after the casino
const slug = (n) => String(n || 'casino').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'casino';
let gaming = false;
async function play(kind, R, spot, me) {
  if (gaming) return;
  if ((kind === 'poker' || kind === 'pokerhi') && !spot.picked) { // either poker table: pick the stakes first (Dain, 2026-12-18: "poker is a minimum of 20k")
    if (!net.online) { ui.flashPrompt('Poker is played against other players: go online'); return; }
    const { TABLES } = await import('./poker.js');
    const row = (k, label) => { const t = TABLES[k]; return { label, sub: `Blinds ${fmt(t.sb)} / ${fmt(t.bb)} · buy in ${fmt(t.min)} to ${fmt(t.max)}` + (eco.chips < t.min ? ` · you have ${fmt(eco.chips)} in chips` : ''), tag: eco.chips >= t.min ? 'Sit down' : 'Watch', act: () => { hooks.closeShop?.(); play(k === 'low' ? 'poker' : 'pokerhi', R, { ...spot, picked: true }, me); } }; };
    hooks.openShop("Texas Hold'em", [row('low', 'Low stakes table'), row('high', 'High rollers table')], null, { sub: 'Pick a table' });
    return;
  }
  gaming = true;
  if (spot.h !== undefined && me) { hooks.face?.(spot.h); if (!playact.start(kind, spot, R, me)) { me.x = spot.x; me.z = spot.z; } } // sit down square to the table or the machine
  const sub = R.kind === 'casino' ? R.store.name + (kind === 'roulette' ? ' · European wheel' : kind === 'wheel' ? ' · One free spin a day' : '') : undefined; // which casino you're in
  let table = null;
  if (kind === 'poker' || kind === 'pokerhi') {
    const { TABLES } = await import('./poker.js'), k = kind === 'poker' ? 'low' : 'high';
    if (!net.online) { ui.flashPrompt('Poker is played against other players: go online'); gaming = false; playact.end(); return; }
    table = { id: (R.store.pid || slug(R.store.name)) + k, ...TABLES[k] }; kind = 'poker';
  }
  const chips = R.kind === 'casino' && CASINO_GAMES.has(kind); // (casino games are played with chips from the cage)
  try { await minigames.start(kind, { bet: BET[kind], sub: table ? R.store.name + ' · ' + table.name : spot.table || spot.board ? R.store.name : sub, chips, table: table || spot.table, board: spot.board, list: spot.list, ladder: spot.ladder, clear: spot.table && ((x, z) => inside(R, x, z, -0.45) && !(regulars.get(R.store) || []).some((w) => !w.dead && Math.hypot(w.x - x, w.z - z) < 0.55)) }); }
  catch (e) { console.warn('minigame', kind, e); ui.flashPrompt('Out of order'); }
  gaming = false; playact.end();
}

// ---------- the cashier cage: chips ----------
const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
const CHIP_BUYS = [100, 500, 1000, 5000, 10000, 50000, 100000, 500000, 1000000];
function cageItems() {
  const have = eco.chips, pay = Math.max(0, eco.bank) + eco.cash;
  const out = [{ label: 'Your chips', sub: have ? 'Spend them at any table or machine, cash them in here any time' : 'Buy chips to play the tables and machines', tag: fmt(have) }];
  for (const n of CHIP_BUYS) out.push({ label: `Buy ${fmt(n)} in chips`, sub: 'Bank card first, then cash', tag: fmt(n), ok: () => Math.max(0, eco.bank) + eco.cash >= n, act: () => { if (buyChips(n)) { fx.soundCash?.(); ui.flashPrompt(`+${fmt(n)} in chips`); } } });
  if (pay >= 100) out.push({ label: 'Buy chips with everything', sub: `Cash and bank: ${fmt(pay)}`, tag: fmt(Math.min(pay, CHIPS_MAX - have)), act: () => { if (buyChips(Math.min(pay, CHIPS_MAX - have))) fx.soundCash?.(); } });
  if (have) {
    out.push({ label: 'Cash in all chips', sub: 'Paid out in cash', tag: '+' + fmt(have), act: () => { const n = cashChips(eco.chips); if (n) { fx.soundCash?.(); ui.flashPrompt(`Cashed in ${fmt(n)}`); } } });
    out.push({ label: 'Cash in all chips to your bank', sub: 'Quad City Bank & Rust: safe if you die on the way home', tag: '+' + fmt(have), act: () => { const n = cashChips(eco.chips, true); if (n) { fx.soundCash?.(); ui.flashPrompt(`${fmt(n)} into your bank`); } } });
  }
  return out;
}

// ---------- drinks ----------
const DRINKS = [
  ['Beer', 'Domestic, on tap', 5, 0.15], ['Whiskey', 'Neat. The cheap stuff', 12, 0.35], ['Tequila shot', 'Salt, lime, regret', 7, 0.25],
  ['Cocktail', 'Something blue with an umbrella in it', 14, 0.2], ['Mississippi Mud Bomb', 'The house special. Nobody knows what is in it', 18, 0.5],
];
const HELD = { Beer: 'beer', Whiskey: 'whiskey', 'Tequila shot': 'shot', Cocktail: 'cocktail', 'Mississippi Mud Bomb': 'mud' }; // (people/item.js)
function drinkMenu(R, me) {
  const items = DRINKS.map(([label, sub, price, add]) => ({ label, sub, price, buy: () => { drinks.hold(HELD[label], { booze: add }); fx.play('clink', 0.35, { bus: 'ui' }); } }));
  const regs = regulars.get(R.store);
  if (R.store.food && me) items.push(...menuItems(R.store.food, me)); // a bar & grill's kitchen (a region store's food)
  if (regs) items.push({ label: 'A round for the bar', sub: 'Everyone loves you. For a minute', price: 40, ok: () => regs.some((w) => !w.dead), buy: () => { drinks.hold('beer', { booze: 0.15 }); for (const w of regs) { say(w, pick(CHEERS), 2.5); drinks.regular(w.ch, 'beer'); } } });
  return items;
}

// a bar served at its front door (the 1:1 towns' real bars, economy.js `counter` stores): the drinks, no regulars
export const barMenu = (store) => drinkMenu({ store });

// ---------- counters in the landmark halls (arena concessions, the mall food court, the airport, the dinner theatre) ----------
// [label, sub, price, health, booze]
const MENUS = {
  concessions: [['Hot dog', 'Ballpark style, extra mustard', 6, 25], ['Nachos', 'Cheese from a pump', 7, 20], ['Pretzel', 'The size of your head', 6, 20], ['Beer', 'Twelve dollars of foam. Well, eight', 8, 0, 0.15], ['Pop', 'Bottomless, allegedly', 4, 5]],
  pretzel: [['Pretzel', 'Buttered, salted, folded', 5, 20], ['Pretzel bites', 'With cheese dip', 6, 22], ['Lemonade', 'Hand-shaken', 4, 5]],
  chinese: [['Orange chicken', 'Two entrees and fried rice', 9, 45], ['Free sample', 'On a toothpick. Take two', 0, 3], ['Egg roll', '', 3, 10]],
  burgers: [["McDuffy's meal", 'Burger, fries and a pop', 9, 45], ['Fries', '', 3, 12], ['Shake', 'Vanilla', 4, 10]],
  pizza: [['Slice', 'Pepperoni, the size of a hubcap', 5, 25], ['Two slices and a pop', '', 9, 45], ['Garlic knots', '', 4, 12]],
  cookies: [['Giant cookie', 'Chocolate chip', 4, 15], ['Cookie cake slice', 'Says HAPPY BIRTH on it', 5, 18]],
  coffee: [['Coffee', 'Black, like the runway at night', 3, 5], ['Latte', 'Oat milk costs extra. It is included', 5, 8], ['Muffin', 'Blueberry', 4, 15]],
  airport: [['Turkey sandwich', 'Twelve dollars because airport', 12, 35], ['Bottled water', 'Seven dollars because airport', 7, 5], ['Beer', 'Pre-flight nerves', 9, 0, 0.15], ['Bloody Mary', "It's 5 o'clock somewhere", 11, 5, 0.25]],
  dinner: [['Dinner buffet', "Pork loin, chicken, the works. Bootleggers' choice", 35, 100], ['Dessert', 'Chocolate cake from the show menu', 8, 20], ['Cocktail', 'The show special', 10, 0, 0.2], ['Coffee', '', 3, 5]],
  snowbird: [['All you can regret', 'Prime rib, crab legs, three kinds of pie', 25, 100], ['One plate', 'Stacked like you mean it', 12, 45], ['Key lime pie', 'Shipped in from somewhere warm', 6, 20], ['Frozen margarita', 'It comes with an umbrella', 9, 0, 0.2], ['Iced tea', '', 3, 5]],
  cafe: [['Coffee', 'From the student-run cafe', 3, 5], ['Bagel', '', 3, 15], ['Energy drink', 'Finals week fuel', 4, 5]],
  grill: [['Cheeseburger basket', 'With fries and a pickle spear', 11, 45], ['Pork tenderloin', 'Twice the size of the bun, as the law requires', 10, 45], ['Wings', 'A dozen, hot', 12, 35], ['Cheese curds', 'Fried, squeaky', 7, 20]],
};
// what each of those is in the hand (a plate of food isn't carried about)
const HELDAS = [[/margarita/i, 'margarita'], [/bloody/i, 'bloody'], [/cocktail/i, 'cocktail'], [/beer/i, 'beer'], [/coffee|latte/i, 'coffee'], [/water/i, 'water'], [/lemonade|iced tea/i, 'juice'], [/energy/i, 'can'], [/^pop$|shake/i, 'soda'], [/hot dog|egg roll/i, 'hotdog'], [/pretzel bites|fries|nachos|knots|curds/i, 'bag'], [/pretzel|bagel|muffin|cookie$/i, 'donut'], [/slice$|sample/i, 'candy']];
const heldFor = (l) => HELDAS.find(([r]) => r.test(l))?.[1];
function menuItems(key, me) {
  return (MENUS[key] || MENUS.concessions).map(([label, sub, price, hp = 0, booze = 0]) => ({
    label, sub: sub + (hp >= 100 ? ' · full health' : hp ? ` · +${hp} health` : ''), price,
    ok: () => booze > 0 || hp === 0 || me.hp < 100,
    buy: () => { if (hp) me.hp = Math.min(100, me.hp + hp); const k = heldFor(label); if (k) drinks.hold(k, { booze }); else if (booze) drink(booze); },
  }));
}

// E inside a bar or the casino: the counter, a table or a machine. Returns true if something opened.
export function useVenue(me) {
  const R = interior.room;
  if (!R || !R.spots) return false;
  let best = null, bd = Infinity, taken = false;
  for (const s of R.spots) {
    const d = Math.hypot(s.x - me.x, s.z - me.z);
    if (d < s.r && s.busy) taken = true; // (a machine someone is already playing)
    else if (d < s.r && d < bd) { bd = d; best = s; }
  }
  if (!best && taken) { ui.flashPrompt('Someone is playing this one'); return true; }
  if (!best) return false;
  if (best.act === 'menu') hooks.openShop(best.title, menuItems(best.menu, me));
  else if (best.act === 'clothes') { if (hooks.openClothes) hooks.openClothes(best.title); else hooks.openShop(best.title, hooks.clothingItems ? hooks.clothingItems() : []); }
  else if (best.act === 'cage') { if (R.store.alarm || R.held) ui.flashPrompt('The cage is shut'); else hooks.openShop('Cashier', cageItems(), cageItems, { sub: 'Chips' }); }
  else if (best.act !== 'drinks') play(best.act, R, best, me);
  else if (R.kind === 'bar' && R.clerk?.dead) ui.flashPrompt('Nobody is serving');
  else if (R.kind === 'bar' && (R.store.alarmed || R.store.cooldown > 0)) ui.flashPrompt("The bartender won't serve you");
  else hooks.openShop(R.kind === 'casino' ? R.store.bar || (R.hall ? 'Lone Wolf Bar' : 'Belle Bar') : R.store.name, drinkMenu(R, me));
  return true;
}

// a free seat (booth seat or bar stool) within reach of the player in the room they're in, or null
export function seatNear(me) {
  const R = interior.room;
  if (!R?.seats) return null;
  const regs = regulars.get(R.store) || [];
  let best = null, bd = 1.3;
  for (const s of R.seats) {
    if (s.pose !== 'sit' && s.pose !== 'coffee') continue; // ('chat' spots are for standing about)
    const d = Math.hypot(s.x - me.x, s.z - me.z);
    if (d < bd && !regs.some((w) => !w.dead && Math.hypot(w.x - s.x, w.z - s.z) < 0.6)) { bd = d; best = s; }
  }
  return best;
}

// ---------- regulars ----------
// 3-6 townspeople per bar, from npc.js (so bumping, insulting (H) or hitting them starts a fight like on the street).
// Friends share a group, and npc.js pulls a whole group into a fight; brawlers nearby may join too.
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const LINES = ["Another round!", 'This jukebox only has one song', "I'm not drunk, you're drunk", 'Hawks are going all the way this year', 'What are YOU looking at?',
  'My ex lives in Bettendorf. Figures.', 'Nice shirt. Did your mom pick it?', 'I could beat you at darts blindfolded', 'Barkeep! BARKEEP!', 'I used to be somebody, man',
  'The river took my boat. And my wife.', "You smell like Rock Island", 'Who invited this guy?', 'Last call is a social construct', 'I know Tim Arnett personally'];
const CHEERS = ['Cheers!', 'Legend!', 'To Davenport!', 'You alright!', 'Bottoms up!'];
const regulars = new Map(); // bar store -> [walker]
const MAX_BARS = 2; // regulars live in at most this many bars at once (the nearest)
function fill(R) {
  const seats = R.seats.slice().sort(() => Math.random() - 0.5).slice(0, 3 + Math.floor(Math.random() * 4));
  const out = [];
  let grp = null;
  for (const st of seats) {
    if (!grp || Math.random() < 0.45) grp = { members: [], props: [], x: st.x, z: st.z }; // drinking buddies
    const w = addScripted('bar', st.x, st.z, st.h);
    w.mode = 'fixed'; w.fixed = { x: st.x, z: st.z, h: st.h, pose: st.pose, lines: LINES };
    w.grp = grp; grp.members.push(w);
    w.floorY = R.y; // npc.js stands them on the bar floor instead of the ground under it
    w.drunk = Math.random() < 0.55; w.ph = Math.random() * 6;
    if (w.drunk && w.temper === 'normal' && Math.random() < 0.4) w.temper = 'brawler'; // liquid courage
    if (st.pose !== 'chat' || Math.random() < 0.6) drinks.regular(w.ch);
    out.push(w);
  }
  return out;
}
const inside = (R, x, z, m = 0.5) => { const dx = x - R.x, dz = z - R.z; return Math.abs(dx * R.cs - dz * R.sn) < R.w / 2 + m && Math.abs(dx * R.sn + dz * R.cs) < R.d / 2 + m; };
let t = 0;
// Per frame, after updateWalkers: fill bars you walk up to, empty the ones you leave, make the drunk ones sway.
export function updateVenues(dt, me) {
  t += dt;
  const px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z;
  for (const s of stores) {
    if (s.kind !== 'bar') continue;
    const regs = regulars.get(s), d = Math.hypot(s.cx - px, s.cz - pz);
    if (!regs && s.room && d < 25 && regulars.size >= MAX_BARS) { // bars door to door (Geneseo's N State St): the one you walk up to gets the regulars
      let far = null, fd = d;
      for (const o of regulars.keys()) { const od = Math.hypot(o.cx - px, o.cz - pz); if (od > fd && o.room !== interior.room) { fd = od; far = o; } }
      if (far) { for (const w of regulars.get(far)) dropScripted(w); regulars.delete(far); }
    }
    if (!regs && s.room && d < 45 && regulars.size < MAX_BARS) regulars.set(s, fill(s.room));
    else if (regs && (d > 90 || !s.room)) { for (const w of regs) dropScripted(w); regulars.delete(s); }
  }
  for (const [s, regs] of regulars) for (const w of regs) {
    if (w.floorY !== undefined && !inside(s.room, w.x, w.z)) delete w.floorY; // ran out the door
    if (w.drunk && !w.dead && w.mode === 'fixed' && w.ch.g.visible && !w.ch.rag) w.ch.g.rotation.z = Math.sin(t * 1.3 + w.ph) * 0.06 + Math.sin(t * 3.1 + w.ph) * 0.02;
  }
  updateCrowds(me, px, pz);
  if (interior.room?.kind === 'casino') interior.animateCasino(interior.room, dt);
}

// ---------- the people in the landmark halls (fans, shoppers, travellers, diners, students) ----------
// Each hall's crowd ([x, z, heading, pose, up, role]) is filled while you're near the hall and emptied when you leave.
// pose 'walk' paces back and forth along the heading; up stands them on a raised floor (the arena's seats).
const crowds = new Map(); // hall room -> [walker]
const CROWD_LINES = {
  fan: ['LET\'S GO STORM!', 'Ref, you\'re blind!', 'Down in front!', 'Is that the Zamboni?', 'Twelve bucks for a beer...', 'DEE-FENSE!', 'I can see myself on the big screen!'],
  shopper: ['Is this on sale?', 'Meet you at the food court', 'I just need one thing', 'This mall used to be packed', 'Where did the arcade go?', 'Do they still have the fountain?'],
  traveller: ['My flight is delayed. Again.', 'Is this gate 7?', 'Allegedly Air. Allegedly on time.', 'Did you pack the chargers?', 'I just need a coffee', 'Boarding group C... of course'],
  diner: ['The pork loin is to die for', 'I love this show', 'Our waiter sings!', 'Best seats in the house', 'Save room for dessert'],
  student: ['Did you do the reading?', 'Go Vikings!', 'Class in the dome room', 'I have a midterm tomorrow', 'Who wants coffee?'],
  office: ['Meeting in five', 'Nothing runs like a Deere', 'Did you see the new combine?', 'Badge in, please', 'Lunch?'],
  visitor: ['Look at the old tractor!', 'Take my picture by it', 'My grandpa had one of these', 'Is the gift shop open?', 'Read the plaque'],
};
const LINE_FOR = { fan: 'fan', shopper: 'shopper', traveller: 'traveller', diner: 'diner', student: 'student', office: 'office', visitor: 'visitor', vendor: 'visitor' };
const ROLE_OF = { fan: 'walk', traveller: 'walk', diner: 'walk', visitor: 'walk' };
function fillCrowd(R) {
  const out = [], list = R.crowd.length > 32 ? R.crowd.slice().map((p) => [p, Math.random() - (R.airport && p[5] === 'office' ? 2 : 0)]).sort((a, b) => a[1] - b[1]).map((q) => q[0]).slice(0, R.airport ? 40 : 32) : R.crowd; // a busy day, not a riot
  for (const [x, z, h, pose, up = 0, role = 'walk'] of list) {
    const w = addScripted(ROLE_OF[role] || role, x, z, h);
    const lines = CROWD_LINES[LINE_FOR[role]] || null;
    w.mode = 'fixed'; w.fixed = { x, z, h, pose: pose === 'walk' ? 'stand' : pose, lines: lines && Math.random() < 0.5 ? lines : null };
    if (pose === 'walk') w.mow = { x, z, ax: Math.sin(h), az: Math.cos(h), t: Math.random() * 25 }; // the lawn-mower pacing, without the mower
    w.floorY = R.y + up; w.up = up; w.hall = R;
    out.push(w);
  }
  return out;
}
function updateCrowds(me, px, pz) {
  for (const [R, ws] of crowds) {
    const far = !interior.halls.has(R) || Math.hypot(R.x - px, R.z - pz) > (R.w + R.d) / 2 + 120;
    if (far) { for (const w of ws) dropScripted(w); crowds.delete(R); continue; }
    for (const w of ws) if (w.floorY !== undefined && (w.mode !== 'fixed' || !inside(R, w.x, w.z))) { if (w.up && inside(R, w.x, w.z)) { w.floorY = R.y; w.up = 0; } else if (!inside(R, w.x, w.z)) delete w.floorY; } // got up and ran
  }
  for (const R of interior.halls) {
    if (!R.crowd || crowds.has(R) || crowds.size >= 3) continue;
    if (Math.hypot(R.x - px, R.z - pz) < (R.w + R.d) / 2 + 50) crowds.set(R, fillCrowd(R));
  }
}
