// Dynasty Ate Real Estate: the phone browser's property site (GTA V's Dynasty 8, our own way). Listings of every place
// for sale round the Quad Cities (property.js, from the region modules), each with a drawn picture of the outside, filters
// and sorting, a map with its pin, Buy (bank first, then cash: api.spend), a GPS waypoint, and selling back what you own.
import { registerSite } from '../registry.js';
import * as P from '../../property.js';
import { listingMap } from '../../listmap.js';
import { roomShot } from '../../furnthumbs.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const FILTERS = [['all', 'All'], ['cheap', 'Apartments'], ['mid', 'Condos & lofts'], ['house', 'Houses'], ['high', 'High-end'], ['pent', 'Penthouses'], ['garage', 'Garages'], ['hangar', 'Hangars'], ['mine', 'Yours']];
const SORTS = [['price', 'Price: low to high'], ['-price', 'Price: high to low'], ['town', 'Town'], ['-slots', 'Most garage space']];
const state = { f: 'all', town: '', sort: 'price', open: null, msg: '', pin: null }; // (kept while the browser stays up)
// a listing as the map (listmap.js) shows it: GTA V's Dynasty 8 map, every place for sale a blip
const pinOf = (p) => ({ id: p.id, x: p.x, z: p.z, name: P.title(p), sub: `${p.unit ? p.unit + ' · ' : ''}${p.addr}, ${p.town}`, price: p.price, owned: P.isOwned(p.id), icon: P.isHangar(p) ? 'hangar' : p.tier === 'garage' ? 'garage' : 'house' });

// seeded random per listing: the same place always gets the same picture
function rng(id) { let s = 7; for (const ch of id) s = (s * 31 + ch.charCodeAt(0)) >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const pickOf = (R, a) => a[Math.floor(R() * a.length)];
// The outside of a listing, drawn on a canvas: an apartment block, a loft warehouse, a house on its lot, a riverfront
// home or a tower, or a row of garage doors. w x h in CSS pixels.
function thumb(p, w, h) {
  const c = document.createElement('canvas'), dpr = Math.min(2, devicePixelRatio || 1);
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px';
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const R = rng(p.id), dusk = R() < 0.25;
  const sky = g.createLinearGradient(0, 0, 0, h);
  if (dusk) { sky.addColorStop(0, '#2b3b6e'); sky.addColorStop(0.6, '#e98a5b'); sky.addColorStop(1, '#f6c27a'); } else { sky.addColorStop(0, '#4f8fd0'); sky.addColorStop(1, '#cfe6f5'); }
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(255,255,255,.55)'; const x = R() * w, y = R() * h * 0.3; g.beginPath(); g.ellipse(x, y, 26 + R() * 20, 7, 0, 0, 7); g.fill(); }
  const ground = h * 0.8, lit = dusk ? '#ffd27a' : null;
  const river = (p.tier === 'high' || p.tier === 'pent') && /river|kone|putnam||quarry|valley|high point|steep/i.test(p.addr + (p.name || '') + p.id);
  if (river) { g.fillStyle = dusk ? '#3a4f7a' : '#5f8db0'; g.fillRect(0, ground - 6, w, h - ground + 6); g.fillStyle = '#4b6f3a'; g.fillRect(0, ground - 14, w, 8); }
  else { g.fillStyle = '#5c8a45'; g.fillRect(0, ground, w, h - ground); g.fillStyle = '#5d5d60'; g.fillRect(0, h - 12, w, 12); g.fillStyle = '#c9c4b6'; g.fillRect(0, h - 16, w, 4); }
  const win = (x, y, ww, hh, on) => { g.fillStyle = on && lit ? lit : dusk ? '#283452' : 'rgba(170,205,230,.95)'; g.fillRect(x, y, ww, hh); };
  const tree = (x) => { g.fillStyle = '#5a3d27'; g.fillRect(x - 2, ground - 22, 4, 22); g.fillStyle = pickOf(R, ['#3d6b33', '#4a7d3a', '#2f5d2a']); g.beginPath(); g.arc(x, ground - 30, 14, 0, 7); g.fill(); };
  if (p.tier === 'pent') { // a tower against the sky, the top floor all glass and lit gold, a crown on the roof
    const fl = Math.min(16, Math.max(8, p.floors || 10)), bw = w * 0.34, fh = Math.min(14, (ground - 30) / (fl + 1)), bh = (fl + 1) * fh + 6, x0 = (w - bw) / 2;
    g.fillStyle = pickOf(R, ['#c9c2b4', '#b9b2a6', '#d6d0c4']); g.fillRect(x0, ground - bh, bw, bh);
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x0 + bw - 6, ground - bh, 6, bh);
    const cols = Math.max(4, Math.floor(bw / 9));
    for (let f = 1; f <= fl; f++) for (let k = 0; k < cols; k++) win(x0 + 4 + k * ((bw - 8) / cols), ground - bh + 6 + f * fh, (bw - 8) / cols - 3, fh - 4, R() < 0.4);
    g.fillStyle = dusk ? '#ffcf6a' : '#e9d9a6'; g.fillRect(x0 + 3, ground - bh + 4, bw - 6, fh - 2); // the penthouse floor
    g.fillStyle = '#c8a24a'; g.fillRect(x0 - 4, ground - bh - 4, bw + 8, 5); g.fillRect(x0 + bw * 0.3, ground - bh - 14, bw * 0.4, 10); // the crown
    g.fillStyle = '#3a2a22'; g.fillRect(w / 2 - 7, ground - 16, 14, 16);
    g.fillStyle = '#1b1b1b'; g.font = `900 ${Math.round(h * 0.07)}px Arial`; g.textAlign = 'left'; g.fillStyle = '#c8a24a'; g.fillText('PENTHOUSE', 10, h * 0.12);
  } else if (p.tier === 'cheap' || p.tier === 'mid' || (p.tier === 'high' && p.floors > 3)) {
    const fl = Math.min(14, Math.max(2, p.floors || 4)), bw = w * (p.tier === 'high' ? 0.38 : 0.62), fh = Math.min(16, (ground - 18) / fl), bh = fl * fh + 6, x0 = (w - bw) / 2;
    const col = p.tier === 'high' ? pickOf(R, ['#cfd6dc', '#b9c2c9', '#e2e4e2']) : p.tier === 'mid' ? pickOf(R, ['#8e4a32', '#9b5a3c', '#7c4430', '#a8a198']) : pickOf(R, ['#b9ab93', '#c9b9a0', '#9d8f7c', '#d1c7b5']);
    g.fillStyle = col; g.fillRect(x0, ground - bh, bw, bh);
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x0, ground - bh, bw, 4); g.fillRect(x0 + bw - 6, ground - bh, 6, bh);
    const cols = Math.max(3, Math.floor(bw / (p.tier === 'high' ? 10 : 14)));
    for (let f = 0; f < fl; f++) for (let k = 0; k < cols; k++) win(x0 + 5 + k * ((bw - 10) / cols), ground - bh + 8 + f * fh, (bw - 10) / cols - (p.tier === 'high' ? 1 : 5), fh - 5, R() < 0.5);
    g.fillStyle = '#3a2a22'; g.fillRect(w / 2 - 6, ground - 14, 12, 14); // the front door
    if (p.tier === 'mid') { g.fillStyle = '#2b2622'; g.fillRect(x0 - 4, ground - bh - 6, bw + 8, 6); }
    tree(x0 - 14); tree(x0 + bw + 14);
  } else if (p.tier === 'garage') {
    const bw = w * 0.7, bh = h * 0.34, x0 = (w - bw) / 2;
    g.fillStyle = pickOf(R, ['#a7a39a', '#8f8a80', '#b49a7a']); g.fillRect(x0, ground - bh, bw, bh);
    g.fillStyle = '#5a5a5a'; g.fillRect(x0 - 3, ground - bh - 5, bw + 6, 5);
    const n = Math.min(4, Math.max(2, Math.ceil(p.slots / 2))), dw = (bw - 10) / n;
    for (let k = 0; k < n; k++) { const x = x0 + 5 + k * dw; g.fillStyle = '#d8d6d0'; g.fillRect(x + 3, ground - bh * 0.72, dw - 6, bh * 0.72); g.fillStyle = 'rgba(0,0,0,.18)'; for (let y = ground - bh * 0.72 + 4; y < ground; y += 5) g.fillRect(x + 3, y, dw - 6, 1); }
    g.fillStyle = '#f2c21b'; g.fillRect(x0 + 6, ground - bh + 4, 26, 7);
  } else if (p.tier === 'hangar') { // an airport hangar: a long low-arched shed with its doors open on a small plane, tarmac in front
    g.fillStyle = '#7d8084'; g.fillRect(0, ground, w, h - ground); g.fillStyle = '#f2c21b'; g.fillRect(0, ground + (h - ground) * 0.45, w, 2);
    const bw = w * 0.78, bh = h * 0.42, x0 = (w - bw) / 2;
    g.fillStyle = pickOf(R, ['#c9ccce', '#b7bcc0', '#d6d2c8']); g.beginPath(); g.moveTo(x0, ground); g.lineTo(x0, ground - bh * 0.75); g.quadraticCurveTo(w / 2, ground - bh * 1.15, x0 + bw, ground - bh * 0.75); g.lineTo(x0 + bw, ground); g.fill();
    g.fillStyle = 'rgba(0,0,0,.12)'; for (let x = x0 + 6; x < x0 + bw; x += 6) g.fillRect(x, ground - bh * 0.75, 1, bh * 0.75);
    g.fillStyle = '#2a2d31'; g.fillRect(x0 + bw * 0.12, ground - bh * 0.62, bw * 0.76, bh * 0.62); // the open doors
    g.fillStyle = '#f4f4f4'; g.fillRect(w / 2 - bw * 0.3, ground - bh * 0.3, bw * 0.6, 4); g.fillRect(w / 2 - 6, ground - bh * 0.42, 12, bh * 0.36); g.fillRect(w / 2 - 14, ground - bh * 0.5, 28, 3); // a plane nose-on
    g.fillStyle = '#1d4e89'; g.font = `700 ${Math.round(h * 0.07)}px Arial`; g.textAlign = 'center'; g.fillText(`HANGAR ${1 + Math.floor(R() * 9)}`, w / 2, ground - bh * 0.68);
  } else { // a house (high-end: wider, a second storey, big glass)
    const big = p.tier === 'high', bw = w * (big ? 0.66 : 0.46), bh = h * (big ? 0.3 : 0.24), x0 = (w - bw) / 2 - (big ? 0 : 14);
    const siding = big ? pickOf(R, ['#e8e4dc', '#d9d2c4', '#3c3f44']) : pickOf(R, ['#e6dccb', '#c9d6df', '#d7c8a8', '#b84a3a', '#f0ede6', '#8fa38a']);
    g.fillStyle = siding; g.fillRect(x0, ground - bh, bw, bh);
    g.fillStyle = big ? '#2a2a2a' : pickOf(R, ['#4a3a32', '#3c4148', '#6b3a2e']);
    if (big) { g.fillRect(x0 - 6, ground - bh - 5, bw + 12, 6); g.fillStyle = siding; g.fillRect(x0 + bw * 0.35, ground - bh * 1.8, bw * 0.6, bh * 0.8); g.fillStyle = '#2a2a2a'; g.fillRect(x0 + bw * 0.33, ground - bh * 1.8 - 5, bw * 0.64, 5); for (let k = 0; k < 4; k++) win(x0 + bw * 0.38 + k * bw * 0.14, ground - bh * 1.7, bw * 0.12, bh * 0.6, true); }
    else { g.beginPath(); g.moveTo(x0 - 6, ground - bh); g.lineTo(x0 + bw / 2, ground - bh - h * 0.17); g.lineTo(x0 + bw + 6, ground - bh); g.fill(); }
    for (let k = 0; k < (big ? 5 : 2); k++) win(x0 + 8 + k * (big ? bw / 5.2 : bw * 0.42), ground - bh * 0.7, big ? bw / 6 : bw * 0.22, bh * 0.38, R() < 0.6);
    g.fillStyle = '#5b3a26'; g.fillRect(x0 + bw * (big ? 0.06 : 0.42), ground - bh * 0.55, 10, bh * 0.55);
    // the garage beside it
    const gx = x0 + bw + (big ? -bw * 0.02 : 2), gw = big ? 0 : w * 0.18;
    if (gw) { g.fillStyle = siding; g.fillRect(gx, ground - bh * 0.75, gw, bh * 0.75); g.fillStyle = '#e8e6e0'; g.fillRect(gx + 4, ground - bh * 0.6, gw - 8, bh * 0.6); g.fillStyle = 'rgba(0,0,0,.15)'; for (let y = ground - bh * 0.6 + 3; y < ground; y += 4) g.fillRect(gx + 4, y, gw - 8, 1); }
    tree(Math.max(14, x0 - 20)); if (big || R() < 0.6) tree(Math.min(w - 14, x0 + bw + gw + 22));
    g.fillStyle = '#b9b4a8'; g.fillRect(gx + 4, ground, Math.max(16, gw - 8), h - 16 - ground); // the driveway
  }
  return c;
}
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const slotText = (p) => (P.isHangar(p) ? `${p.slots} aircraft` : `${p.slots} car${p.slots === 1 ? '' : 's'}`);
function badge(p) { const b = el('span', 'dynTier dyn-' + p.tier, P.TIERS[p.tier].label); return b; }

function listView(root, api) {
  const items = P.list.filter((p) => P.listed(p) && (state.f === 'all' || (state.f === 'mine' ? P.isOwned(p.id) : p.tier === state.f)) && (!state.town || p.town === state.town));
  const k = state.sort.replace('-', ''), dir = state.sort.startsWith('-') ? -1 : 1;
  items.sort((a, b) => (k === 'town' ? a.town.localeCompare(b.town) || a.price - b.price : (a[k] - b[k]) * dir || a.price - b.price));
  const bar = el('div', 'dynBar');
  for (const [id, name] of FILTERS) { const b = el('button', 'dynChip' + (state.f === id ? ' on' : ''), name); b.type = 'button'; b.onclick = () => { state.f = id; api.rerender(); }; bar.append(b); }
  const town = el('select', 'dynSel'); town.append(new Option('All towns', ''));
  for (const t of [...new Set(P.list.map((p) => p.town))].sort()) town.append(new Option(t, t));
  town.value = state.town; town.onchange = () => { state.town = town.value; api.rerender(); };
  const sort = el('select', 'dynSel'); for (const [id, name] of SORTS) sort.append(new Option(name, id));
  sort.value = state.sort; sort.onchange = () => { state.sort = sort.value; api.rerender(); };
  bar.append(town, sort); root.append(bar);
  { // the penthouses up top, as something to aim for (Phase 5, 2026-12-20)
    const top = P.list.filter((q) => q.tier === 'pent' && P.listed(q)).sort((a, b) => b.price - a.price);
    if (top.length && state.f !== 'mine') {
      const strip = el('div', 'dynFeat'); strip.append(el('b', 'dynFeatH', 'Featured: the penthouses'));
      for (const q of top) { const b = el('button', 'dynFeatC' + (P.isOwned(q.id) ? ' owned' : '')); b.type = 'button'; b.append(el('span', '', `${P.title(q)} · ${q.town}`), el('strong', '', P.isOwned(q.id) ? 'OWNED' : money(q.price))); b.onclick = () => { state.open = q.id; state.pin = q.id; state.msg = ''; api.rerender(); }; strip.append(b); }
      root.append(strip);
    }
  }
  const sel = items.some((p) => p.id === state.pin) ? state.pin : null;
  const map = listingMap({ items: items.map(pinOf), sel, fit: !sel, zoom: 0.07, onPick: (id) => {
    if (state.pin === id) { state.open = id; state.msg = ''; api.rerender(); return; } // (picked twice: open it)
    state.pin = id; for (const c of grid.children) c.classList?.toggle('pin', c.dataset.id === id);
    grid.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } });
  const mapBox = el('div', 'dynMapBig'); mapBox.append(map.el, el('div', 'dynMapNote', 'Click a blip to see it, click again to open the listing'));
  root.append(mapBox);
  const grid = el('div', 'dynGrid');
  if (!items.length) grid.append(el('p', 'dynEmpty', state.f === 'mine' ? "You don't own any property yet." : 'Nothing matches. Try another town.'));
  for (const p of items) {
    const card = el('button', 'dynCard' + (P.isOwned(p.id) ? ' owned' : '') + (p.id === sel ? ' pin' : '')); card.type = 'button'; card.dataset.id = p.id;
    card.onmouseenter = () => { state.pin = p.id; map.select(p.id, true); for (const c of grid.children) c.classList?.toggle('pin', c === card); }; // (the map follows the card you're on)
    card.append(thumb(p, 260, 150));
    const info = el('div', 'dynInfo');
    info.append(el('b', '', P.title(p)), el('small', '', `${p.unit ? p.unit + ' · ' : ''}${p.name ? p.addr + ', ' : ''}${p.town}`));
    const row = el('div', 'dynRow'); row.append(badge(p), el('span', 'dynSlots', slotText(p)), el('span', 'dynPrice', P.isOwned(p.id) ? 'OWNED' : money(p.price)));
    info.append(row); card.append(info);
    card.onclick = () => { state.open = p.id; state.pin = p.id; state.msg = ''; api.rerender(); };
    grid.append(card);
  }
  root.append(grid);
}
function detailView(root, api, p) {
  const back = el('button', 'dynBack', '‹ All listings'); back.type = 'button'; back.onclick = () => { state.open = null; state.msg = ''; api.rerender(); };
  root.append(back);
  const top = el('div', 'dynDetail');
  const pic = el('div', 'dynPic'); pic.append(thumb(p, 520, 300)); top.append(pic);
  { // a look inside: pictures of the very rooms you'd walk into (furnthumbs.js), as they're taken
    const row = el('div', 'dynIn'), want = P.hasHome(p) ? [['home', 0], ['home', 1], ...(P.hasGarage(p) ? [['garage', 0]] : [])] : [['garage', 0], ['garage', 1]];
    for (const [part, v] of want) { const b = el('div', 'dynInP'), im = el('img'); im.alt = part === 'home' ? 'Inside' : P.isHangar(p) ? 'The hangar' : 'The garage'; const show = (u) => { if (!u) { b.remove(); return; } im.src = u; b.classList.add('on'); }; b.append(im); b.title = im.alt; row.append(b); const u = roomShot(p, part, v, show); if (u) show(u); }
    pic.append(row);
  }
  const side = el('div', 'dynSide');
  side.append(el('h2', '', P.title(p)), el('div', 'dynAddr', `${p.unit ? p.unit + ', ' : ''}${p.name ? p.addr + ', ' : ''}${p.town}`));
  const row = el('div', 'dynRow'); row.append(badge(p), el('span', 'dynSlots', P.isHangar(p) ? `Hangar: ${slotText(p)}` : `Garage: ${slotText(p)}`)); side.append(row);
  side.append(el('p', 'dynBlurb', P.TIERS[p.tier].blurb));
  const feats = el('ul', 'dynFeats');
  for (const f of P.isHangar(p) ? [`Room for ${slotText(p)}`, 'Land or taxi up to the apron spot in front of it to store a plane, helicopter, jet, tank or military truck you own', 'Roll them out from inside or from the phone', 'Spawn inside from the Play map', 'Big Muddy Defense Surplus delivers fighter jets, transport helicopters and military trucks here'] : p.tier === 'garage' ? [`${p.slots} parking bays`, 'Store any street car you drive in (no cop cars)', 'Raises how many cars you can own'] : p.tier === 'pent' ? ['The top floor: 92 x 66 ft of open plan under 14 ft ceilings, glass from floor to ceiling', 'Crystal chandeliers, a long bar, a grand piano and a marble plunge pool', 'A bedroom suite behind a walnut screen, and room for every furniture extra', `A private garage for ${p.slots} cars`, 'Spawn here from the Play map. No fees, ever: yours for good'] : ['Spawn here from the Play map', 'Sleep to heal up and save', 'Wardrobe: change your outfit for free', `Its own garage for ${p.slots} cars`]) feats.append(el('li', '', f));
  side.append(feats);
  const own = P.isOwned(p.id);
  side.append(el('div', 'dynBig', own ? 'You own this' : money(p.price)));
  const acts = el('div', 'dynActs');
  if (!own) {
    const buy = el('button', 'dynBuy', `Buy for ${money(p.price)}`); buy.type = 'button';
    const have = (api.cash?.() ?? 0) + (api.bank?.() ?? 0); // (the bank first, then cash)
    buy.onclick = () => {
      const pay = (n) => (api.spend ? api.spend(n, `bought ${P.title(p)}`) : false);
      if (P.buy(p, pay)) { state.msg = `${P.title(p)} is yours. It's marked on your map.`; api.note?.('Property purchased'); api.text?.('Dynasty Ate', `Purchase complete: ${P.fullName(p)}. It's marked on your map.`); }
      else state.msg = `You can't afford it yet. You have ${money(have)}.`;
      api.rerender();
    };
    acts.append(buy);
  } else {
    const sell = el('button', 'dynSell', `Sell for ${money(P.sellPrice(p))}`); sell.type = 'button';
    let sure = false;
    sell.onclick = () => {
      if (!sure) { sure = true; sell.textContent = `Confirm: sell for ${money(P.sellPrice(p))}`; return; }
      if (P.sell(p, (n, why) => (api.addBank ? api.addBank(n, why) : api.addCash?.(n, why)))) { state.msg = `Sold. ${money(P.sellPrice(p))} paid into your ${api.addBank ? 'bank account' : 'pocket'}.`; } else state.msg = "You can't sell the place you're standing in.";
      api.rerender();
    };
    acts.append(sell);
  }
  const gps = el('button', 'dynGps', 'Set GPS waypoint'); gps.type = 'button';
  gps.onclick = () => { P.gps(p); state.msg = 'Waypoint set. Follow the GPS on your map.'; api.note?.('Waypoint set'); api.rerender(); };
  acts.append(gps); side.append(acts);
  if (state.msg) side.append(el('div', 'dynMsg', state.msg));
  top.append(side); root.append(top);
  // where it is: GTA V's map with this place's blip picked and the other listings round it (click one to open it)
  const map = listingMap({ items: P.list.filter(P.listed).map(pinOf), sel: p.id, zoom: 0.11, onPick: (id) => { if (id !== p.id) { state.open = id; state.pin = id; state.msg = ''; api.rerender(); } } });
  const mapWrap = el('div', 'dynMap'); mapWrap.append(map.el); root.append(mapWrap);
}
registerSite({
  id: 'dynasty', adult: 'buy property', name: 'Dynasty Ate Real Estate', url: 'www.dynastyate.com', color: '#1d6b4a', icon: '🏠', group: 'Property',
  render(root, api) {
    const page = el('div', 'dyn');
    const head = el('header', 'dynHead');
    const logo = el('div', 'dynLogo'); logo.append(el('b', '', 'DYNASTY ATE'), el('span', '', 'REAL ESTATE · QUAD CITIES'));
    const mine = P.owned().length;
    head.append(logo, el('div', 'dynMine', mine ? `You own ${mine} propert${mine === 1 ? 'y' : 'ies'}` : 'Find your first place'));
    page.append(head);
    const body = el('main', 'dynBody'); page.append(body); root.append(page);
    if (!P.list.length) { body.append(el('p', 'dynEmpty', 'Loading listings…')); P.ready().then(() => { if (page.isConnected) api.rerender(); }); return; }
    if (api.arg && !state.open && P.byId.has(api.arg)) state.open = api.arg; // (a For Sale sign or a contact can open a listing)
    const p = state.open && P.byId.get(state.open);
    if (p) detailView(body, api, p); else listView(body, api);
  },
});
