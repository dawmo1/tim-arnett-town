// Barber shops and tattoo parlours (Phase 10, ACT-24): on the real shops' spots; the shop inside is a room under its door (interiors.js, fitsalon.js) (economy.js FIXED,
// kinds 'barber' and 'tattoo'; independent shops keep their names, the chain is a parody). The barber cuts hair, trims
// beards and dyes; the parlour inks one of the designs painted in people/paint.js (TATTOOS: the look's slot 17 holds the
// design, so it rides the look array everyone already syncs, no new field). The ink is on the arms: it shows where the outfit leaves skin
// bare. Flynn is 17 in story mode: the parlour turns him away.
import { TATTOOS } from '../people/paint.js';
import { HAIRS, BEARDS } from '../people/looks.js';
import { STORY } from '../story/mode.js';

export const SHOPS = [
  [-617, -4086, 'Village Barber & Styling Shop', 'barber'], [1691, 2823, "Steve's Barbershop", 'barber'], [1957, 3363, "Ray'z Barber Shop", 'barber'],
  [-3328, -1720, 'Decades Barber Shop', 'barber'], [4639, -1793, 'Grate Clips', 'barber'], [35139, 7578, "Tim's Barber Shop", 'barber'],
  [825, -5180, 'Tooth & Nail Tattoo', 'tattoo'], [-368, 96, 'Darkside Art Co.', 'tattoo'],
];
const HAIR_N = { short: 'Short', crew: 'Crew cut', buzz: 'Buzz cut', curly: 'Curly', afro: 'Afro', mohawk: 'Mohawk', long: 'Long', bob: 'Bob', shoulder: 'Shoulder length', pony: 'Ponytail', bun: 'Bun', dreads: 'Dreadlocks', balding: 'Bald patch', sidepart: 'Side part', slick: 'Slicked back', fade: 'Skin fade', pixie: 'Pixie cut', wavy: 'Long waves', braids: 'Braids', manbun: 'Man bun', flattop: 'Flat top', spiky: 'Spiky', cornrows: 'Cornrows', pompadour: 'Pompadour', mullet: 'Mullet' };
const BEARD_N = { full: 'Full beard', goatee: 'Goatee', mustache: 'Mustache', chinstrap: 'Chin strap', boxed: 'Short beard' };
const DYES = [['Black', 0], ['Dark brown', 1], ['Brown', 3], ['Auburn', 4], ['Blonde', 6], ['Grey', 7], ['Pink', 10], ['Blue', 11]];
const TAT_PRICE = [0, 120, 150, 400, 180, 220, 350, 260, 300, 240];
const TAT_SUB = ['', 'Shoulder to wrist', 'Upper arm and forearm', 'Upper arms', 'Upper arm and forearm', 'Round both arms', 'Upper arms', 'Upper arm and forearm', 'Winds all the way down', 'Upper arm and forearm'];

// the counter's menu rows (main.js useStore opens them with openShop / clothesMenu): { label, sub, price, slot, buy }
// look() gives a copy of the current look array, set(l) applies one (main.js setLook)
export function items(kind, look, set) {
  const out = [], put = (label, price, k, v, sub) => out.push({ label, sub, price, slot: k, ok: () => look()[k] !== v, buy: () => { const l = look(); l[k] = v; set(l); } });
  if (kind === 'barber') {
    for (const [n, label] of Object.entries(HAIR_N)) { const i = HAIRS.indexOf(n); if (i >= 0) put(`Haircut: ${label}`, 25, 4, i); }
    put('Haircut: Shave it all off', 15, 4, 0);
    for (const [n, c] of DYES) put(`Hair colour: ${n}`, 15, 5, c);
    for (const [n, label] of Object.entries(BEARD_N)) { const i = BEARDS.indexOf(n); if (i >= 0) put(`Beard: ${label}`, 15, 16, i); }
    put('Beard: Clean shave', 10, 16, 0);
  } else {
    if (STORY) return [{ label: 'You have to be 18 for a tattoo', price: 0, ok: () => false, buy: () => {} }];
    for (let i = 1; i < TATTOOS.length; i++) put(`Tattoo: ${TATTOOS[i]}`, TAT_PRICE[i] || 200, 17, i, `Both arms · ${TAT_SUB[i].toLowerCase()} · shows with bare arms`);
    put('Laser tattoo removal', 60, 17, 0);
  }
  return out;
}
