// The pause map's filter row and blip names under the mouse (review UIX-IDEA-3).
// - A row of chips along the map's top-left: All, Players, Crew, My stuff, Shops, Jobs. A chip shows only that group
//   (the legend's per-type switches still work on top); pressing the lit chip again shows everything. What's switched
//   off is kept in this browser (ui.js tat-map-off), the chip in tat-map-chip.
// - Hovering a blip with a name (players, crew, places) shows a small tag: the name, how far it is, and "click: waypoint"
//   (a click on the map sets the waypoint there, as before). Players' names also stay up from mid zoom (ui.js).
import * as ui from './ui.js';
import { BLIP_TYPES } from './ui.js';
import { fmtDist } from './util.js';

export const GROUPS = [
  { id: 'all', label: 'All', types: null },
  { id: 'players', label: 'Players', types: ['player', 'crew', 'rival', 'bounty'] },
  { id: 'crew', label: 'Crew', types: ['crew', 'rival', 'cbiz', 'cbizr', 'cbizsale'] },
  { id: 'mine', label: 'My stuff', types: ['safehouse', 'propgarage', 'prophangar', 'car', 'biz', 'cbiz', 'mveh'] },
  { id: 'shops', label: 'Shops', types: ['rob', 'guns', 'clothes', 'furniture', 'garage', 'casino', 'bar', 'ebike', 'dealer', 'bizsale', 'cbizsale'] },
  { id: 'jobs', label: 'Jobs', types: ['event', 'mveh', 'mdrop', 'cargo', 'bounty', 'career'] },
  { id: 'fun', label: 'Activities', types: ['fish', 'golf', 'bowl', 'poolhall', 'bat', 'drivein', 'pull', 'trap', 'jump', 'arcade', 'minigolf', 'axe', 'hoops', 'barber', 'tattoo'] },
];
const ALWAYS = ['waypoint']; // (a chip never hides your waypoint)
let chip = 'all';
try { chip = localStorage.getItem('tat-map-chip') || 'all'; } catch { /* private window */ }
if (!GROUPS.some((g) => g.id === chip)) chip = 'all';

const map = document.getElementById('bigmap'), sec = map?.closest('[data-panel]');
let row = null, tip = null;
function pick(id) {
  chip = id === chip && id !== 'all' ? 'all' : id;
  try { localStorage.setItem('tat-map-chip', chip); } catch { /* private window */ }
  const g = GROUPS.find((x) => x.id === chip);
  ui.setMapOff(g.types ? Object.keys(BLIP_TYPES).filter((t) => !g.types.includes(t) && !ALWAYS.includes(t)) : []);
  show();
}
function show() {
  if (!row) return;
  for (const b of row.children) { const on = b.dataset.g === chip; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
}
if (sec) {
  row = document.createElement('div'); row.id = 'mapChips'; row.setAttribute('role', 'toolbar'); row.setAttribute('aria-label', 'Show on the map');
  for (const g of GROUPS) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.g = g.id; b.textContent = g.label;
    b.addEventListener('click', (e) => { e.stopPropagation(); pick(g.id); b.blur(); });
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    row.append(b);
  }
  sec.append(row); show();
  // a legend switch flipped by hand: the chip no longer says what's shown, unless everything's back on
  ui.onMapOff(() => { const off = ui.mapOff(); if (chip !== 'all' || off.size) { chip = off.size ? '' : 'all'; show(); } });
  tip = document.createElement('div'); tip.id = 'mapTip'; tip.hidden = true; sec.append(tip);
  map.addEventListener('mousemove', (ev) => {
    const p = ui.mapPick(ev);
    if (!p) { tip.hidden = true; map.style.cursor = ''; return; }
    tip.replaceChildren();
    const n = document.createElement('b'); n.textContent = p.b.name;
    const T = BLIP_TYPES[p.b.type], k = document.createElement('small');
    k.textContent = [p.b.type === 'player' ? 'Player' : T?.name || '', p.dist ? fmtDist(p.dist) + ' away' : '', 'click: waypoint'].filter(Boolean).join(' · ');
    if (p.b.tint) n.style.color = p.b.tint;
    tip.append(n, k);
    tip.hidden = false; map.style.cursor = 'pointer';
    // beside the blip, flipped to its left (and kept inside the map) when it would run off the edge
    const w = tip.offsetWidth, h = tip.offsetHeight, W = sec.clientWidth, H = sec.clientHeight;
    let x = p.x + 14; if (x + w > W - 4) x = Math.max(4, p.x - 14 - w);
    const y = Math.min(Math.max(4, p.y - 12), Math.max(4, H - h - 4));
    tip.style.left = `${Math.round(x)}px`; tip.style.top = `${Math.round(y)}px`;
  });
  map.addEventListener('mouseleave', () => { tip.hidden = true; map.style.cursor = ''; });
}
export const current = () => chip;
