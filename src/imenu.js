// The interaction menu (review UIX-IDEA-2, like GTA V's): a quick list down the left of the screen that doesn't pause
// the game. I opens it (M is the map here), on foot or in a vehicle; ↑ ↓ move, Enter or → picks, Backspace or ← goes
// back, Esc or I closes it; the mouse points and clicks (the mouse pointer is let go while it's up, a click on the game
// closes it). WASD still walk / drive. Not while typing in chat, on the phone, in a shop or dead.
// Top level: Inventory, Wardrobe, Vehicle, Passive mode, Crew, Quick GPS, Players, Blocked players, plus whatever other
// modules add with addSection() (a co-op job's options, a friends list...).
// main.js hands it a context (initImenu) with the game functions each entry calls; nothing here keeps state of its own
// beyond the open menu.
import * as blocks from './blocks.js';
import { fmtDist } from './util.js';

let ctx = null, el = null, stack = [], openFlag = false;
const extra = [];
// another module's section: { id, label, sub?() , order (default 50; built-ins are 10-90), show?() -> bool,
// items() -> [{ label, sub?, right?, act?() (return 'keep' to stay open), items?() (a submenu), dim? }] or act() }
export function addSection(s) { const i = extra.findIndex((x) => x.id === s.id); if (i >= 0) extra[i] = s; else extra.push(s); }
export function initImenu(c) { ctx = c; }
export const isOpen = () => openFlag;

const REPORT_WHY = ['Cheating or hacking', 'Harassment', 'Hate speech', 'Offensive name', 'Griefing', 'Something else'];
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const dist = (d) => fmtDist(d);

function sections() {
  const c = ctx, me = c.me(), online = c.online(), out = [];
  out.push({ order: 10, label: 'Inventory', sub: () => `Armour ${Math.round(me.armor || 0)}%`, items: inventory });
  if (!me.veh) out.push({ order: 20, label: 'Wardrobe', sub: () => 'Mask, hat, glasses', items: wardrobe });
  out.push({ order: 30, label: 'Vehicle', sub: () => (me.veh ? (me.seat ? 'Passenger' : 'Driving') : 'Your car'), items: vehicle });
  if (online && c.passive) out.push({ order: 40, label: 'Passive mode', right: () => (c.passive.isOn() ? 'ON' : 'OFF'), items: passive });
  if (online && c.crew) out.push({ order: 50, label: 'Crew', sub: () => c.crew.name() || 'Not in a crew', items: crew });
  out.push({ order: 60, label: 'Quick GPS', sub: () => 'Places you own, the waypoint', items: gps });
  if (online) out.push({ order: 70, label: 'Players', sub: () => { const n = c.players().length; return n ? `${n} online` : 'Nobody else online'; }, items: players });
  if (online && blocks.all().length) out.push({ order: 80, label: 'Blocked players', right: () => String(blocks.all().length), items: blocked });
  for (const s of extra) { try { if (!s.show || s.show()) out.push({ order: 50, ...s }); } catch (e) { console.warn('imenu section', s.id, e); } }
  return out.sort((a, b) => a.order - b.order).map((s) => ({ label: s.label, sub: s.sub ? safe(s.sub) : '', right: s.right ? safe(s.right) : '', items: s.items, act: s.act }));
}
const safe = (f) => { try { return typeof f === 'function' ? f() : f; } catch { return ''; } };

function inventory() {
  const me = ctx.me(), w = ctx.weapon();
  return [
    { label: 'Armour', right: `${Math.round(me.armor || 0)}%`, sub: me.armor > 0 ? 'Body armour on' : 'None: buy it at a gun store' },
    { label: 'Health', right: `${Math.max(0, Math.round(me.hp))}%` },
    w ? { label: w.name, right: w.ammo, sub: 'Weapon in hand' } : null,
    { label: 'Stash', sub: 'What you carry: the weapon wheel\'s Stash card', act: () => { close(); ctx.openStash(); } },
    { label: 'Cash', right: money(ctx.cash()) },
  ].filter(Boolean);
}
function wardrobe() {
  const list = ctx.wardrobe();
  if (!list.some((w) => w.have)) return [{ label: 'Nothing to take off', sub: 'Buy a mask, hat or glasses at a clothing store', dim: true }];
  return list.filter((w) => w.have).map((w) => ({ label: w.label, right: w.on ? 'ON' : 'OFF', sub: w.on ? 'Take it off' : 'Put it back on', act: () => { ctx.wear(w.id); return 'keep'; } }));
}
function vehicle() {
  const me = ctx.me(), out = [], car = ctx.liveCar(), blip = ctx.carBlip();
  if (me.veh && me.seat) out.push({ label: 'Get out', act: () => { close(); ctx.getOut(); } });
  if (me.veh && !me.seat) {
    const ps = ctx.passengers();
    for (const p of ps) out.push({ label: `Kick ${p.name} out`, sub: 'Out of your vehicle', act: () => { ctx.kick(p.uid, p.name); return 'keep'; } });
    if (!ps.length) out.push({ label: 'No passengers', dim: true });
  }
  if (car && !car.exploded) out.push({ label: car.ownLock ? 'Unlock your car' : 'Lock your car', right: car.ownLock ? 'LOCKED' : 'OPEN', sub: car.ownLock ? 'Other players have to break a window to get in' : 'Anyone can open the doors', act: () => { ctx.toggleLock(car); return 'keep'; } });
  if (blip && !(me.veh && me.veh === car)) out.push({ label: 'Find my car', sub: `${blip.name || 'Your car'} · ${dist(ctx.distTo(blip.x, blip.z))}`, act: () => { ctx.waypoint(blip.x, blip.z); ctx.flash('Waypoint set: your car'); close(); } });
  out.push({ label: 'Call the mechanic', sub: 'Bring one of your cars', act: () => { close(); ctx.callMechanic(); } });
  return out;
}
function passive() {
  const P = ctx.passive, on = P.isOn(), left = P.offIn(), why = on ? '' : P.blocked();
  return [{ label: on ? (left ? `Ending in ${left} s` : 'Switch passive mode off') : 'Switch passive mode on', right: on ? 'ON' : 'OFF', sub: on ? (left ? 'Pick again to keep it on' : 'Takes a few seconds') : why || 'Other players can\'t hurt you, and you can\'t hurt them', dim: !on && !!why, act: () => { P.toggle(); return 'keep'; } }];
}
function crew() {
  const C = ctx.crew, inCrew = !!C.name();
  return [
    { label: 'Open the Crew app', sub: inCrew ? 'Members, turf, wars, business' : 'Found a crew or join one', act: () => { close(); ctx.openWeb('crews'); } },
    inCrew ? { label: 'Chat to', right: C.chatCrew() ? 'CREW' : 'EVERYONE', sub: 'Where T sends your lines', act: () => { C.setChatCrew(!C.chatCrew()); return 'keep'; } } : null,
    inCrew ? { label: 'Crewmates online', right: String(C.mates().length), items: () => C.mates().length ? C.mates().map((m) => ({ label: m.name, sub: dist(m.dist), act: () => { ctx.waypoint(m.x, m.z); ctx.flash(`Waypoint set: ${m.name}`); close(); } })) : [{ label: 'Nobody else from your crew is on', dim: true }] } : null,
  ].filter(Boolean);
}
function gps() {
  const out = ctx.places().map((p) => ({ label: p.name, sub: `${p.kind} · ${dist(ctx.distTo(p.x, p.z))}`, act: () => { ctx.waypoint(p.x, p.z); ctx.flash(`Waypoint set: ${p.name}`); close(); } }));
  if (!out.length) out.push({ label: 'You don\'t own anywhere yet', sub: 'Homes on Dynasty Ate, businesses on Lien Street', dim: true });
  if (ctx.hasWaypoint()) out.unshift({ label: 'Clear the waypoint', act: () => { ctx.clearWaypoint(); ctx.flash('Waypoint cleared'); return 'keep'; } });
  return out;
}
function players() {
  const ps = ctx.players();
  if (!ps.length) return [{ label: 'Nobody else is online', dim: true }];
  return ps.map((p) => ({ label: p.name, sub: [p.tag ? `[${p.tag}]` : '', p.dist != null ? dist(p.dist) : 'Far away', blocks.has(p.uid) ? 'blocked' : ''].filter(Boolean).join(' · '), items: () => playerMenu(p) }));
}
function playerMenu(p) {
  const b = blocks.has(p.uid);
  return [
    p.x != null ? { label: 'Set a waypoint to them', act: () => { ctx.waypoint(p.x, p.z); ctx.flash(`Waypoint set: ${p.name}`); close(); } } : null,
    !b ? { label: 'Send a text', act: () => { close(); ctx.text(p.uid, p.name); } } : null,
    { label: b ? 'Unblock' : 'Block', sub: b ? 'Show their posts, texts and chat again' : 'Hide their Instasnap posts, comments, texts and chat from you', act: () => { if (b) { blocks.unblock(p.uid); ctx.flash(`${p.name} is unblocked`); } else { blocks.block(p.uid, p.name); ctx.flash(`${p.name} is blocked`); } return 'keep'; } },
    { label: 'Report', sub: 'Tell the admins', items: () => REPORT_WHY.map((r) => ({ label: r, act: async () => { const ok = await ctx.report(p.uid, p.name, r); ctx.flash(ok === true ? `Reported ${p.name}. Thanks.` : ok === false ? "Couldn't send the report (try again in a moment)" : 'Reports need you online'); close(); } })) },
  ].filter(Boolean);
}
function blocked() {
  const l = blocks.all();
  if (!l.length) return [{ label: 'Nobody', dim: true }];
  return l.map((b) => ({ label: b.n, sub: 'Blocked', right: 'UNBLOCK', act: () => { blocks.unblock(b.uid); ctx.flash(`${b.n} is unblocked`); return 'keep'; } }));
}

// ---------- the panel ----------
function build() {
  el = document.createElement('div'); el.id = 'imenu'; el.hidden = true; el.setAttribute('role', 'menu'); el.setAttribute('aria-label', 'Interaction menu');
  el.addEventListener('mousedown', (e) => e.stopPropagation()); // (no shooting through it)
  document.body.append(el);
}
export function open() {
  if (!ctx) return false;
  if (!el) build();
  stack = [{ title: ctx.name() || 'Interaction', fn: sections, sel: 0 }];
  openFlag = true; el.hidden = false; document.body.classList.add('imOn');
  const mm = document.getElementById('minimap')?.getBoundingClientRect(); el.style.setProperty('--imLow', mm?.height ? `${Math.round(innerHeight - mm.top)}px` : '24px'); // (never over the minimap)
  document.exitPointerLock?.();
  ctx.sound?.('open');
  render();
  return true;
}
export function close(relock = true) {
  if (!openFlag) return;
  openFlag = false; if (el) el.hidden = true; document.body.classList.remove('imOn');
  stack = []; clearTimeout(renderT); lastSig = '';
  if (relock) ctx.relock?.();
}
export function toggle() { if (openFlag) close(); else open(); }
const top = () => stack[stack.length - 1];
function rows() { const t = top(); let r = []; try { r = (t.fn() || []).filter(Boolean); } catch (e) { console.warn('imenu', e); } t.rows = r; t.sel = Math.max(0, Math.min(t.sel, r.length - 1)); return r; }
let renderT = 0, lastSig = '';
function render(timed = false) {
  if (!openFlag || !el) return;
  const t = top(), r = rows();
  clearTimeout(renderT); renderT = setTimeout(() => render(true), 500); // (live values: armour, the passive countdown, distances)
  const sig = stack.length + '|' + t.sel + '|' + r.map((it) => `${it.label}~${it.sub || ''}~${it.right || ''}~${it.dim ? 1 : 0}`).join('|');
  if (timed && sig === lastSig) return; // (nothing changed: no rebuild under the mouse)
  lastSig = sig;
  el.replaceChildren();
  const hd = document.createElement('div'); hd.className = 'imHead';
  const b = document.createElement('b'); b.textContent = t.title; hd.append(b);
  { const s = document.createElement('small'), a = document.createElement('span'), c = document.createElement('span'); a.textContent = stack.length > 1 ? stack.slice(0, -1).map((x) => x.title).join(' › ') : 'Interaction menu'; c.className = 'imN'; c.textContent = r.length > 1 ? `${t.sel + 1} / ${r.length}` : ''; s.append(a, c); hd.append(s); }
  el.append(hd);
  const ul = document.createElement('div'); ul.className = 'imList';
  r.forEach((it, i) => {
    const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'imRow' + (i === t.sel ? ' sel' : '') + (it.dim ? ' dim' : '') + (it.items ? ' more' : '');
    bt.setAttribute('role', 'menuitem');
    const l = document.createElement('span'); l.className = 'imL'; l.textContent = it.label;
    if (it.sub) { const s = document.createElement('small'); s.textContent = it.sub; l.append(s); }
    bt.append(l);
    if (it.right || it.items) { const rt = document.createElement('em'); rt.textContent = it.right || '›'; bt.append(rt); }
    bt.addEventListener('mouseenter', () => { if (t.sel !== i) { t.sel = i; mark(); } });
    bt.addEventListener('click', (e) => { e.stopPropagation(); t.sel = i; pick(); });
    ul.append(bt);
  });
  el.append(ul);
  const ft = document.createElement('div'); ft.className = 'imKeys';
  ft.innerHTML = '<span><kbd>↑</kbd><kbd>↓</kbd> Move</span><span><kbd>Enter</kbd> Pick</span><span><kbd>⌫</kbd> Back</span><span><kbd>I</kbd> Close</span>';
  el.append(ft);
  ul.children[t.sel]?.scrollIntoView({ block: 'nearest' });
}
function mark() { const ul = el.querySelector('.imList'); if (!ul) return; [...ul.children].forEach((c, i) => c.classList.toggle('sel', i === top().sel)); ul.children[top().sel]?.scrollIntoView({ block: 'nearest' }); const c = el.querySelector('.imN'); if (c && ul.children.length > 1) c.textContent = `${top().sel + 1} / ${ul.children.length}`; }
async function pick() {
  const t = top(), it = t.rows?.[t.sel];
  if (!it || it.dim && !it.act && !it.items) return;
  ctx.sound?.('click');
  if (it.items) { stack.push({ title: it.label, fn: it.items, sel: 0 }); render(); return; }
  if (it.act) {
    let r; try { r = await it.act(); } catch (e) { console.warn('imenu act', e); }
    if (openFlag && r === 'keep') render();
  }
}
function back() { if (stack.length > 1) { stack.pop(); ctx.sound?.('back'); render(); } else close(); }
// main.js keydown, while it's open: true = the key was ours
export function key(e) {
  if (!openFlag) return false;
  const t = top(), n = t.rows?.length || 0;
  if (e.key === 'ArrowDown') { e.preventDefault(); if (n) { t.sel = (t.sel + 1) % n; mark(); } return true; }
  if (e.key === 'ArrowUp') { e.preventDefault(); if (n) { t.sel = (t.sel - 1 + n) % n; mark(); } return true; }
  if (e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); if (!e.repeat) pick(); return true; }
  if (e.key === 'Backspace' || e.key === 'ArrowLeft') { e.preventDefault(); if (!e.repeat) back(); return true; }
  if (e.key === 'Escape' || e.code === 'KeyI') { e.preventDefault(); if (!e.repeat) close(); return true; }
  return false; // (WASD and the rest: the game's)
}
