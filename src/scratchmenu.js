// Where scratch-off tickets (src/scratch.js) show up in the game: a row at a gas station's counter (main.js useStore) and
// the interaction menu's Scratch-offs section (I), there while you hold any. Online only.
import { addSection, close } from './imenu.js';
import { STORY } from './story/mode.js';
import { start } from './minigames/index.js';
import { count, held, byId, initScratch } from './scratch.js';

let C = null;
export function initScratchMenu(c) { C = c; initScratch(c); }
const play = (opts) => start('scratch', opts).then(() => C?.save?.()).catch(() => C?.flash?.('That could not be opened. Try again.'));
// the counter's row (every gas station, corner and liquor store, first in the list; not in story mode: Flynn is 17)
export const lottoItems = (store) => (STORY ? [] : [{ label: 'Scratch-off tickets', sub: count() ? `$5 to $500 · you're holding ${count()}` : '$5 to $500 · win up to $1,000,000', tag: '›', act: () => { C?.closeShop?.(); play({ counter: store.name, sub: `Quad Cities Lottery · ${store.name}` }); } }]);

if (!STORY) addSection({
  id: 'scratch', label: 'Scratch-offs', order: 17, show: () => !!C?.ready?.() && count() > 0,
  sub: () => { const n = count(); return `${n} ticket${n === 1 ? '' : 's'} to scratch: ${[...new Set(held().map((x) => byId[x.k].name))].slice(0, 2).join(', ')}`; },
  act: () => { close(); play({}); },
});
