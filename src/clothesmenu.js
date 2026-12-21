// The clothing shop by category (review UIX-07, 2026-12-21): the counter used to be one flat list of ~140 rows
// ("Top: T-shirt" ... "Mask: Tim Arnett"), so reaching hats or masks with the keys meant scrolling past every top.
// Now the counter opens on one row per category (Tops, Bottoms, Shoes, Hats, Glasses, Hair, Facial hair, Masks,
// Tattoos); a category with more than one big part (a style list and a colour list) opens a second small menu
// (Style / Colour); the rows inside drop the "Top:" prefix. A Back row (and Backspace) goes up a level.
// main.js clothingItems() tags each row with `slot` (the look index it changes); this works on any filtered list (the
// wardrobe at home leaves out the barber and tattoos: categories with nothing in them aren't shown).
// openShop(title, items, rebuild, opt) is main.js's shop list; opt.back = what Backspace does.

const CATS = [
  { name: 'Tops', subs: [[6, 'Style'], [7, 'Colour'], [8, 'Second colour']] },
  { name: 'Bottoms', subs: [[9, 'Style'], [10, 'Colour']] },
  { name: 'Shoes', subs: [[11, 'Style'], [12, 'Colour']] },
  { name: 'Hats', subs: [[13, 'Style'], [14, 'Colour']] },
  { name: 'Glasses', subs: [[15, '']] },
  { name: 'Hair', subs: [[4, 'Style'], [5, 'Dye']] },
  { name: 'Facial hair', subs: [[16, '']] },
  { name: 'Masks', subs: [[18, '']] },
  { name: 'Tattoos', subs: [[17, '']] },
];
const MERGE = 12; // a category this small shows everything in one list (Shoes: 3 styles + 5 colours)
const strip = (l) => String(l).replace(/^[^:]+:\s*/, '');

// src: () => items (rebuilt after each purchase so the list stays current)
export function clothesMenu(openShop, title, src, opt = {}) {
  const inSlots = (slots) => src().filter((it) => slots.includes(it.slot));
  const other = () => src().filter((it) => !CATS.some((c) => c.subs.some(([s]) => s === it.slot)));
  const top = () => {
    const rows = [];
    for (const c of CATS) {
      const n = inSlots(c.subs.map(([s]) => s)).length;
      if (n) rows.push({ label: c.name, sub: `${n} ${n === 1 ? 'item' : 'items'}`, tag: '›', act: () => cat(c) });
    }
    const rest = other(); // (anything without a slot: shown as it is)
    openShop(title, [...rows, ...rest], null, { ...opt, sub: opt.sub || 'Pick a category' });
  };
  const back = (to, label) => ({ label: 'Back', sub: label, tag: '‹', act: to });
  function cat(c) {
    const subs = c.subs.filter(([s]) => inSlots([s]).length);
    const all = subs.map(([s]) => s);
    if (subs.length <= 1 || inSlots(all).length <= MERGE) { // one list: the colour rows say so
      const rows = () => [...inSlots(all).map((it) => ({ ...it, label: (subs.find(([s]) => s === it.slot)?.[1] || 'Style') !== 'Style' && subs.length > 1 ? `${subs.find(([s]) => s === it.slot)[1]}: ${strip(it.label)}` : strip(it.label) })), back(top, 'Categories')];
      openShop(title, rows(), rows, { ...opt, sub: c.name, back: top });
      return;
    }
    const pick = () => openShop(title, [...subs.map(([s, nm]) => ({ label: nm, sub: `${inSlots([s]).length} items`, tag: '›', act: () => part(c, s, nm, pick) })), back(top, 'Categories')], null, { ...opt, sub: c.name, back: top });
    pick();
  }
  function part(c, s, nm, up) {
    const rows = () => [...inSlots([s]).map((it) => ({ ...it, label: strip(it.label) })), back(up, c.name)];
    openShop(title, rows(), rows, { ...opt, sub: `${c.name} · ${nm}`, back: up });
  }
  top();
}
