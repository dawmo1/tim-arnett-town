// Furniture and decor (0.9.00, Dain's roadmap 2026-12-09): your apartments, houses, garages and hangars made your own,
// GTA Online style. Every owned place has a choice per category (walls, floor, lighting, the sofa, the bed, art, a rug,
// plants, the kitchen, and extras like an aquarium or a pool table; a garage's floor, walls, lights, neon signs,
// workbench, tool and tyre walls, a lounge corner and a car lift). Option 0 of each is the place's original look and is
// always yours. Buying an option buys it FOR THAT PLACE (like GTA's apartment styles): it goes in at once, and switching
// back to anything you've bought there is free. property.js build() reads the choices (pick()) every time it builds a
// room, so a change shows the next time the room is built; Customize inside your place (the door's menu) rebuilds it
// round you as you scroll, a preview.
// Sold at the walk-in furniture stores (interiors.js kind 'furniture', furnstore.js) and on the phone's Smashley
// HomeStore website (web/sites/smashley.js). Saved in the profile as `fur`: a list of "placeId:choices:owned" strings,
// one per place with anything changed (choices: one base-36 digit per category, in CATS order; owned: two base-36 digits
// per category, a bit per option). CATS is append-only: new categories go on the end, options too.

// ---------- the catalogue ----------
// parts: which rooms a category dresses ('home': apartments, lofts, houses, high-end; 'garage'; 'hangar').
// tiers: only for those home tiers (a pool table needs the room). o: options [name, price, look] (look: read by build()).
const T_BIG = ['mid', 'house', 'high', 'pent'];
export const CATS = [
  { k: 'wall', name: 'Walls', parts: ['home'], o: [
    ['Original'], ['Gallery White', 800, { wall: [0xf7f5f0, 'plaster', 2] }], ['Warm Greige', 1200, { wall: [0xd2c6b4, 'plaster', 2] }],
    ['Sage Green', 1500, { wall: [0xa3b394, 'plaster', 2] }], ['Dusty Blue', 1500, { wall: [0x8fa6bb, 'plaster', 2] }],
    ['Midnight Navy', 2200, { wall: [0x34425e, 'plaster', 2] }], ['Charcoal', 2200, { wall: [0x4a4a4e, 'plaster', 2] }],
    ['Exposed Brick', 4800, { wall: [0xffffff, 'brick', 1.2] }], ['Classic Wainscot', 3600, { wall: [0xf2efe8, 'wainscot', 1.2] }],
    ['Walnut Panelling', 6500, { wall: [0x9a6a44, 'wood', 1.6] }]] },
  { k: 'floor', name: 'Flooring', parts: ['home'], o: [
    ['Original'], ['Light Oak', 1500, { floor: ['oak', 0xffffff, 2.4, 0.5] }], ['Dark Walnut', 2800, { floor: ['walnut', 0xffffff, 2.4, 0.45] }],
    ['Weathered Grey Oak', 1800, { floor: ['greywood', 0xe8e2d8, 2.4, 0.6] }], ['Honey Pine', 1500, { floor: ['honey', 0xffffff, 2.4, 0.55] }],
    ['Carrara Marble', 7500, { floor: ['marble', 0xf4f2ee, 1.6, 0.3] }], ['Polished Concrete', 2500, { floor: ['concrete', 0xc9c2b8, 4, 0.4] }],
    ['Plush Carpet', 1200, { floor: ['carpet', 0xb8ab98, 2, 1] }], ['Diner Checker', 2200, { floor: ['checker', 0xffffff, 1.6, 0.35] }],
    ['Porcelain Tile', 3000, { floor: ['tile', 0xffffff, 2.4, 0.3] }]] },
  { k: 'light', name: 'Lighting mood', parts: ['home'], o: [
    ['Original'], ['Warm Glow', 1500, { light: [0xffd8a8, 1], cove: 0xffc890 }], ['Cool Daylight', 1500, { light: [0xeef4ff, 1.2], cove: 0xdde8ff }],
    ['Neon Nights', 4500, { light: [0xd8a0ff, 0.8], cove: 0xff3ad0, led: [0xff3ad0, 0x3ad0ff] }], ['Moody Low', 2000, { light: [0xffb878, 0.55], cove: 0xff9a50 }],
    ['Club Purple', 3800, { light: [0xb080ff, 0.75], cove: 0x7a4dff, led: [0x9a4dff, 0x4d7dff] }]] },
  { k: 'sofa', name: 'Sofa', parts: ['home', 'hangar'], o: [
    ['Original'], ['Cognac Leather', 5500, { col: 0x7a4526, leather: true }], ['Black Leather', 5200, { col: 0x1c1c1c, leather: true }],
    ['Slate Grey', 1400, { col: 0x5a6270 }], ['Emerald Velvet', 3200, { col: 0x1f5c45 }], ['Cream Boucle', 2600, { col: 0xe9e3d4 }],
    ['Blush Pink', 2400, { col: 0xd59c9a }], ['Navy Blue', 1800, { col: 0x26344e }], ['Mustard', 2000, { col: 0xc4962c }], ['Burnt Orange', 2000, { col: 0xb8562c }]] },
  { k: 'bed', name: 'Bed', parts: ['home'], o: [
    ['Original'], ['Hotel White', 3500, { frame: 0xd8d4cc, soft: true, lin: 0xf1efea }], ['Rustic Pine', 1800, { frame: 0xa77b4f, lin: 0x8a2e2e }],
    ['Midnight Velvet', 4800, { frame: 0x23304a, soft: true, lin: 0x1f2a44 }], ['Black Modern', 3200, { frame: 0x151515, lin: 0x3a3a3e }],
    ['Walnut & Olive', 2600, { frame: 0x4a3020, lin: 0x5a6b3a }], ['Blush Upholstered', 3800, { frame: 0xc99a98, soft: true, lin: 0xe8d6d2 }]] },
  { k: 'art', name: 'Art', parts: ['home'], o: [
    ['Original (mixed)'], ['River Sunset', 900, { art: 0 }], ['Bauhaus Shapes', 1200, { art: 1 }], ['Night Skyline', 1500, { art: 2 }],
    ['Line Study', 800, { art: 3 }], ['QC Pride Print', 600, { art: 4 }], ['Mississippi Landscape', 1100, { art: 5 }],
    ['Centennial Bridge at Night', 2500, { art: 6 }], ['Golden Cornfield', 1800, { art: 7 }], ['Bare walls', 0, { none: true }]] },
  { k: 'rug', name: 'Rug', parts: ['home', 'hangar'], o: [
    ['Original'], ['Persian Red', 1600, { rug: [0, 0x7a2e2e] }], ['Navy Medallion', 1600, { rug: [0, 0x2f4f7f] }], ['Boho Stripes', 900, { rug: [1, 0x8a6a3a] }],
    ['Soft Grey', 700, { rug: [2, 0x6f6f72] }], ['Teal Diamonds', 1100, { rug: [3, 0x2f6f6f] }], ['Blush Pile', 800, { rug: [2, 0xc98f8c] }], ['No rug', 0, { none: true }]] },
  { k: 'plants', name: 'Plants', parts: ['home'], o: [['Original'], ['No plants', 0, { none: true }], ['Green Corner', 600, { extra: 2 }], ['Urban Jungle', 1800, { extra: 6 }]] },
  { k: 'kitchen', name: 'Kitchen', parts: ['home'], o: [
    ['Original'], ['White Shaker & Marble', 6500, { body: 0xf4f1ea, top: 0xe9e6e0, marble: true }], ['Matte Black', 7500, { body: 0x1d1d1d, top: 0x2c2c2c }],
    ['Navy & Brass', 8500, { body: 0x2b3a55, top: 0xf2f2f2, marble: true }], ['Sage Shaker', 7000, { body: 0x8fa58a, top: 0xe8e4dc, marble: true }],
    ['Walnut & Slate', 8000, { body: 0x5a3b25, top: 0x2a2a2a }], ['Retro Red', 6000, { body: 0xb3261e, top: 0xf2f2f2 }]] },
  { k: 'aquarium', name: 'Aquarium', parts: ['home'], o: [['None'], ['Tropical Reef Tank', 8500, { fish: 'reef' }], ['Koi Tank', 9500, { fish: 'koi' }]] },
  { k: 'barcart', name: 'Bar cart', parts: ['home'], o: [['None'], ['Brass Bar Cart', 1800, { on: 1 }]] },
  { k: 'gaming', name: 'Gaming setup', parts: ['home'], o: [['None'], ['Battlestation', 4500, { on: 1 }]] },
  { k: 'bookcase', name: 'Bookcase', parts: ['home'], o: [['None'], ['Oak Bookcase', 1200, { col: 0x8a6440 }], ['Black Bookcase', 1400, { col: 0x1e1e1e }]] },
  { k: 'pool', name: 'Pool table', parts: ['home'], tiers: T_BIG, o: [['None'], ['Green Felt Pool Table', 9500, { felt: 0x1f6b35 }], ['Red Felt Pool Table', 9500, { felt: 0x8e1b2b }]] },
  { k: 'jukebox', name: 'Jukebox', parts: ['home'], tiers: T_BIG, o: [['None'], ['Diner Jukebox', 6000, { on: 1 }]] },
  { k: 'arcade', name: 'Arcade cabinet', parts: ['home'], o: [['None'], ['"Barge Blaster" Cabinet', 3500, { on: 1 }]] },
  { k: 'neon', name: 'Neon sign', parts: ['home'], o: [['None'], ['"Good Vibes" Pink', 1200, { text: 'Good Vibes', col: '#ff4fc8' }], ['"QC" Blue', 1200, { text: 'Q C', col: '#3fc8ff' }], ['"Big Muddy" Gold', 1500, { text: 'Big Muddy', col: '#ffcf3f' }]] },
  // garages (and the hangar, lightly: its floor, lights, the pilots' lounge sofa and rug)
  { k: 'gfloor', name: 'Garage floor', parts: ['garage', 'hangar'], o: [
    ['Original'], ['Race Red Epoxy', 3500, { floor: ['epoxy', 0xf08a80, 2.5, 0.4] }], ['Royal Blue Epoxy', 3500, { floor: ['epoxy', 0x8aa6f0, 2.5, 0.4] }],
    ['Midnight Flake', 4000, { floor: ['epoxy', 0x55576a, 2.5, 0.35] }], ['Sand Epoxy', 3000, { floor: ['epoxy', 0xe8dab8, 2.5, 0.45] }],
    ['Showroom Checker', 6500, { floor: ['checker', 0xffffff, 1.6, 0.3] }], ['Bare Concrete', 1000, { floor: ['concrete', 0xc0bcb4, 4, 0.8] }],
    ['Diamond Plate', 7500, { floor: ['diamond', 0xffffff, 1.2, 0.4] }], ['Rubber Tile', 2500, { floor: ['rubber', 0xffffff, 1, 0.9] }]] },
  { k: 'gwall', name: 'Garage walls', parts: ['garage'], o: [
    ['Original'], ['Arctic White & Blue', 2500, { wall: [0xf2f3f4, 'plaster', 2], slat: 0xffffff, stripe: 0x1f5fa8 }],
    ['Stealth Black & Yellow', 3500, { wall: [0x2c2d30, 'plaster', 2], slat: 0x606368, stripe: 0xf2c21b }],
    ['Brick & Black', 4500, { wall: [0xffffff, 'brick', 1.2], slat: 0x3a3a3c, stripe: 0x111111 }],
    ['Navy & Orange', 3000, { wall: [0x2a3550, 'plaster', 2], slat: 0x8a96a8, stripe: 0xf07a1e }],
    ['Racing Green & Cream', 3000, { wall: [0x23412f, 'plaster', 2], slat: 0xd8d0b8, stripe: 0xe9dfc4 }]] },
  { k: 'glight', name: 'Garage lighting', parts: ['garage', 'hangar'], o: [
    ['Original'], ['Warm Workshop', 2000, { strip: 0xffe2b0, light: [0xffd8a8, 0.9] }], ['Showroom White', 3500, { strip: 0xffffff, light: [0xffffff, 1.35] }],
    ['Neon Underglow', 6000, { strip: 0xc49aff, glow: [0xff2bd6, 0x18ffff], light: [0xc0a0ff, 0.75] }], ['Red Alert', 3000, { strip: 0xff6a5a, light: [0xff8070, 0.7] }]] },
  { k: 'gsign', name: 'Signs and neon', parts: ['garage'], o: [
    ['Original'], ['Bare walls', 0, { none: true }], ['Neon "Arnett Racing"', 2500, { text: 'Arnett Racing', col: '#ff3b3b' }],
    ['Neon "QC Kustoms"', 2500, { text: 'QC Kustoms', col: '#3fa8ff' }], ['Neon "Mississippi Muscle"', 2500, { text: 'Mississippi Muscle', col: '#ff4fc8' }]] },
  { k: 'bench', name: 'Workbench', parts: ['garage'], o: [
    ['Original'], ['Pro Red', 2500, { body: 0xb3261e }], ['Stealth Black', 3000, { body: 0x1c1c1e }], ['Snap Blue', 2500, { body: 0x1f5fa8 }], ['Vintage Wood', 2000, { body: 0x6b4a2f, wood: true }]] },
  { k: 'tools', name: 'Tool and tyre walls', parts: ['garage'], o: [['Original'], ['Tyre Rack', 3500, { tyres: true }], ['Tool Wall', 4000, { tools: true }], ['Tyre Rack & Tool Wall', 6500, { tyres: true, tools: true }]] },
  { k: 'lounge', name: 'Lounge corner', parts: ['garage'], o: [['None'], ['Lounge Corner', 8000, { kind: 'lounge' }], ['Bar Corner', 9500, { kind: 'bar' }]] },
  { k: 'lift', name: 'Car lift', parts: ['garage'], o: [['None'], ['Two-Post Lift', 12000, { on: 1 }]] },
];
export const catByKey = new Map(CATS.map((c, i) => [c.k, i]));
export const price = (ci, oi) => CATS[ci].o[oi][1] || 0;

// ---------- what you have: per place, a choice and the options bought, per category ----------
const st = new Map(); // place id -> { s: [choice per category], o: [bitmask per category] }
const rec = (id) => { let r = st.get(id); if (!r) st.set(id, (r = { s: CATS.map(() => 0), o: CATS.map(() => 0) })); return r; };
export const choice = (id, ci) => st.get(id)?.s[ci] || 0;
export const choicesKey = (id) => (st.get(id)?.s || []).join(''); // (a place's look, for caching its pictures)
export const owns = (id, ci, oi) => oi === 0 || !price(ci, oi) || !!((st.get(id)?.o[ci] || 0) >> oi & 1);
let preview = null; // { id, ci, oi }: Customize showing an option before you buy it

// the room kind of a place's part: 'home', 'garage' or 'hangar'
export const roomKind = (p, part) => (part === 'garage' ? (p.tier === 'hangar' ? 'hangar' : 'garage') : 'home');
export const fits = (ci, p, part) => { const c = CATS[ci], k = roomKind(p, part); return c.parts.includes(k) && (k !== 'home' || !c.tiers || c.tiers.includes(p.tier)); };
// build()'s view of a place: { key: look } for every category whose choice isn't the original (preview included)
// over: { ci, oi } (a product photo for the shop: furnthumbs.js) shows that option in place of the choice
export function pick(p, part, guest = false, over = null) {
  const out = {};
  if (guest || !p) return out; // (a visitor sees the place as built: their game doesn't have the owner's choices)
  CATS.forEach((c, ci) => {
    if (!fits(ci, p, part)) return;
    const oi = over && over.ci === ci ? over.oi : preview && preview.id === p.id && preview.ci === ci ? preview.oi : choice(p.id, ci);
    if (oi > 0 && c.o[oi]) out[c.k] = { ...(c.o[oi][2] || {}), i: oi };
  });
  return out;
}

// ---------- the save (`fur`) ----------
const B36 = (n) => n.toString(36);
export function data(isOwned) {
  const out = [];
  for (const [id, r] of st) {
    if (!isOwned(id) || (!r.s.some(Boolean) && !r.o.some(Boolean))) continue;
    out.push(`${id}:${r.s.map(B36).join('')}:${r.o.map((b) => B36(b).padStart(2, '0')).join('')}`);
    if (out.length >= 40) break;
  }
  return out;
}
export function setData(d) {
  st.clear();
  const list = Array.isArray(d) ? d : d && typeof d === 'object' ? Object.values(d) : [];
  for (const s of list.slice(0, 40)) {
    const m = typeof s === 'string' && /^([a-z0-9_-]{1,24}):([0-9a-z]{0,40}):([0-9a-z]{0,80})$/.exec(s);
    if (!m) continue;
    const r = rec(m[1]);
    CATS.forEach((c, ci) => {
      const o = parseInt(m[3].substr(ci * 2, 2) || '0', 36) || 0, ch = parseInt(m[2][ci] || '0', 36) || 0;
      r.o[ci] = o & ((1 << c.o.length) - 1);
      r.s[ci] = ch < c.o.length && owns(m[1], ci, ch) ? ch : 0;
    });
  }
}
// a place sold: its things go with it
export function forget(id) { st.delete(id); }

// ---------- buying and choosing ----------
// ctx (main.js): { pay(n, why) -> bool (bank, then cash), saved(), flash(t), sound(k), rebuild(), room() -> the room you're in,
//   openShop(title, items, rebuild, opt), closeShop(), hideMe(on) }
let ctx = null;
export function initFurniture(c) { ctx = c; }
// choose option oi of category ci for place p: owned -> set; not -> pay(price) first. -> '' when done, else why not
export function choose(p, ci, oi, pay = ctx?.pay) {
  const c = CATS[ci]; if (!p || !c || !c.o[oi]) return 'No such item';
  if (choice(p.id, ci) === oi) return '';
  if (!owns(p.id, ci, oi)) {
    if (!pay || !pay(price(ci, oi), `${c.o[oi][0]}`.slice(0, 24))) return 'Not enough money';
    rec(p.id).o[ci] |= 1 << oi;
    ctx?.sound?.('cash');
  }
  rec(p.id).s[ci] = oi;
  ctx?.saved?.();
  return '';
}
export const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
// the tag in a menu row: what it costs, or that it's yours
export const tagOf = (id, ci, oi) => (choice(id, ci) === oi ? 'IN USE' : owns(id, ci, oi) ? 'OWNED' : money(price(ci, oi)));
export const cats = (p, part) => CATS.map((c, ci) => ci).filter((ci) => fits(ci, p, part));

// ---------- the menus (GTA V style shop lists: the store counter, and Customize inside your place) ----------
const partName = (p, part) => (part === 'garage' ? (p.tier === 'hangar' ? 'Hangar' : 'Garage') : 'Home');
// Customize in the room you're standing in: scrolling over an option rebuilds the room with it (the preview); leaving the
// list without buying puts it back. The camera looks over the room from a corner while the menu is up.
let live = null; // { p, part } while Customize is open in your place
export function openCustomize(p, part) {
  if (!ctx) return;
  live = { p, part }; ctx.hideMe?.(true);
  catMenu(p, part, true);
}
function endLive() {
  if (!live) return;
  live = null; ctx.hideMe?.(false);
  if (preview) { preview = null; ctx.rebuild?.(); }
}
let peekT = 0;
function peek(p, ci, oi) {
  if (!live) return;
  const want = oi === choice(p.id, ci) ? null : { id: p.id, ci, oi };
  if (JSON.stringify(want) === JSON.stringify(preview)) return;
  preview = want;
  clearTimeout(peekT); peekT = setTimeout(() => ctx.rebuild?.(), 120); // (scrolling fast through a list builds once)
}
function catMenu(p, part, inRoom) {
  const rows = cats(p, part).map((ci) => ({ label: CATS[ci].name, sub: CATS[ci].o[choice(p.id, ci)][0], tag: '›', act: () => optMenu(p, part, ci, inRoom) }));
  if (!inRoom) rows.unshift({ label: '‹ Back', sub: 'Your other places', tag: '', act: () => storeMenu(storeName) });
  ctx.openShop(inRoom ? 'Customize' : storeName, rows, null, { sub: `${partName(p, part)} · ${p.name ? p.name + (p.unit ? ', ' + p.unit : '') : p.addr}`, close: inRoom ? 'Done' : 'Leave', onClose: inRoom ? endLive : null });
}
function optMenu(p, part, ci, inRoom) {
  const c = CATS[ci];
  if (inRoom && preview && preview.ci !== ci) { preview = null; ctx.rebuild?.(); }
  const rows = [{ label: '‹ Back', sub: 'All categories', tag: '', act: () => { if (inRoom && preview) { preview = null; ctx.rebuild?.(); } catMenu(p, part, inRoom); }, peek: () => peek(p, ci, choice(p.id, ci)) }];
  c.o.forEach((o, oi) => rows.push({
    label: o[0], sub: oi === 0 ? (ci >= catByKey.get('aquarium') && ci <= catByKey.get('neon') || c.k === 'lounge' || c.k === 'lift' ? 'Nothing here' : 'The look it came with') : owns(p.id, ci, oi) ? 'Yours: free to switch' : 'Paid by card (bank first, then cash)',
    tag: tagOf(p.id, ci, oi),
    peek: () => peek(p, ci, oi),
    act: () => {
      const why = choose(p, ci, oi);
      if (why) { ctx.flash?.(why); ctx.sound?.('error'); return; }
      preview = null;
      if (inRoom) ctx.rebuild?.(); else ctx.flash?.(`${o[0]} · ${partName(p, part).toLowerCase()} done`);
      optMenu(p, part, ci, inRoom);
    },
  }));
  ctx.openShop(c.name, rows, null, { sub: `${partName(p, part)} · ${inRoom ? 'scroll to preview' : p.name || p.addr}`, close: inRoom ? 'Done' : 'Leave', onClose: inRoom ? endLive : null });
}
// the furniture store's counter: pick one of your places (and its home or garage), then shop as in Customize (no preview)
let storeName = 'Furniture';
let places = () => []; // () -> your places (property.owned), set by main.js
export function setPlaces(fn) { places = fn; }
// every room you can fit out: [{ p, part }] (a home's own garage counts as its own room)
export const spots = () => places().flatMap((p) => ['home', 'garage'].filter((part) => (part === 'home' ? p.tier !== 'garage' && p.tier !== 'hangar' : p.slots > 0 || p.tier === 'garage' || p.tier === 'hangar')).map((part) => ({ p, part })));
export const roomName = (p, part) => partName(p, part);
export function storeMenu(name) {
  if (!ctx) return;
  storeName = name || storeName;
  const rows = [];
  for (const { p, part } of spots()) {
    rows.push({ label: `${p.name || p.addr}${p.unit ? ', ' + p.unit : ''}`, sub: `${partName(p, part)} · ${p.town}`, tag: '›', act: () => catMenu(p, part, false) });
  }
  if (!rows.length) rows.push({ label: "You don't own a place yet", sub: 'Find one on the Dynasty Ate website, then come back to fit it out', tag: '' });
  ctx.openShop(storeName, rows, null, { sub: 'Delivered and fitted today · pick a place', close: 'Leave' });
}
export const customizing = () => !!live;
// something bought for p from outside the room (the website): if you're standing in it, show it at once
export function refresh(p) { const R = ctx?.room?.(); if (R?.own && !R.guest && R.prop?.id === p.id && !live) ctx.rebuild?.(); }

// ---------- the showcase camera while Customize is open: high in a corner by the door, looking across the room ----------
export function showcase(camera) {
  if (!live) return false;
  const R = ctx.room?.();
  if (!R?.own || !R.half) return false;
  const [hx, hz] = R.half, top = R.y + Math.max(1.8, (R.ceil || 3) - 0.35);
  let sx = R.exit.x < R.x ? -1 : 1, sz = R.exit.z < R.z ? -1 : 1; // the door's corner
  if (live.p?.tier === 'hangar') { // a hangar: up by the big doors on the left, looking over the floor at the office and the pilots' lounge under it
    camera.position.set(R.x - (hx - 3), R.y + 6.5, R.z - sz * (hz - 3));
    camera.lookAt(R.x + hx * 0.45, R.y + 1, R.z + sz * hz * 0.45);
    camera.rotateY(0.32);
    ctx.hideMe?.(true);
    return true;
  }
  if (live.part === 'garage') sx = -sx; // (the far end: the lift stands by a garage's door)
  const cx = R.x + sx * (hx - 0.6), cz = R.z + sz * (hz - 0.6);
  camera.position.set(cx, top, cz);
  camera.lookAt(R.x - sx * hx * 0.25, R.y + 0.4, R.z - sz * hz * 0.25);
  camera.rotateY(0.32); // (the room sits right of the menu)
  ctx.hideMe?.(true); // (you step out of the shot: something else may have shown you again this frame)
  return true;
}
