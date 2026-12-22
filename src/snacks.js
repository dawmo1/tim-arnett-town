// What a gas station, corner store or liquor store sells over the counter (Dain, 2026-12-22: "don't sell ammo at the gas
// station, just sell random snacks"): six snacks picked for that store and that day, then drinks. You eat what you bought
// once you leave the counter (eat(kind) in main.js), and it heals a little.

// [name, line, price, health, how it's held]
const SNACKS = [
  ['Corn Nuts', 'Loud. Locally respected', 2, 6, 'bag'], ['Sour Cream Chips', 'Half a bag of air', 3, 8, 'chips'], ['Nacho Triangles', 'Orange fingers included', 3, 8, 'chips'],
  ['Gas Station Hot Dog', 'On the roller since Tuesday', 3, 18, 'hotdog'], ['Taquito', 'Also on the roller', 3, 14, 'hotdog'], ['Glazed Donut', 'Baked this morning, some morning', 2, 10, 'donut'],
  ['Maple Long John', 'The best one in the case', 3, 12, 'donut'], ['Beef Jerky', 'Chew for a mile', 7, 15, 'jerky'], ['Meat Stick', 'Meat, stick', 2, 9, 'jerky'],
  ['Peanut Bar', 'Mostly peanuts', 2, 9, 'candy'], ['Chocolate Bar', 'Melted once already', 2, 8, 'candy'], ['Caramel Corn', 'From an actual cornfield', 4, 9, 'bag'],
  ['Sunflower Seeds', 'Spit responsibly', 2, 5, 'bag'], ['Pork Rinds', 'Iowa on a plate', 3, 9, 'chips'], ['Breakfast Pizza Slice', 'It is always breakfast', 4, 20, 'candy'], ['Gummy Catfish', 'River themed', 3, 6, 'bag'],
];
let C = null, bought = null;
export function initSnacks(c) { C = c; } // { hp() , heal(n), eat(kind) }
// this store's six today: the same for every player
function today(name) {
  let s = Math.floor(Date.now() / 86400000) * 7919; for (const ch of String(name)) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const left = SNACKS.slice(), out = [];
  while (out.length < 6) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; out.push(left.splice(s % left.length, 1)[0]); }
  return out;
}
export const snackItems = (store) => [
  ...today(store?.name).map(([label, sub, price, hp, kind]) => ({ label, sub: `${sub} · +${hp} health`, price, buy: () => { C.heal(hp); bought = kind; } })),
  { label: 'Fountain soda', sub: '44 ounces · +6 health', price: 2, buy: () => { C.heal(6); bought = 'soda'; } },
  { label: 'Coffee', sub: 'Strong enough · +5 health', price: 2, buy: () => { C.heal(5); bought = 'coffee'; } },
  { label: 'Beer', sub: 'A cheap buzz', price: 6, buy: () => { bought = 'beer'; } },
  { label: 'Whiskey', sub: 'Hits hard', price: 20, buy: () => { bought = 'whiskey'; } },
];
// away from the counter: the last thing you bought goes to your mouth
export function leaveCounter() { const k = bought; bought = null; if (k) C?.eat?.(k, BOOZE[k] || 0); } // (the booze comes with the sips)
const BOOZE = { beer: 0.2, whiskey: 0.45 };
