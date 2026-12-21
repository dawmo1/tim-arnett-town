// The main menu's start picker (Play): a GTA V-style map of the Quad Cities with the towns you can start in, plus
// Last location (when your save has one) and Random. Up / down walk the list, left / right hop to the next town west
// or east on the map, Enter or a click (a tap) starts there, Esc goes back. main.js does the actual spawning.
// ctx: { root, draw(canvas, cx, cz, s, opt) (ui.drawPickMap), towns: [{ name, x, z, sub }], last(): { x, z, sub } | null,
//        homes(): [{ id: 'prop:<id>' | 'gar:<id>', name, sub, x, z, tag? }] (the places you own, property.js: you wake up
//        inside; gar: in one of your garages or hangars, by your vehicles; tag: the row's small label, default 'yours'),
//        people(): [{ id: 'p:<uid>', name, sub, x, z, tag }] (friends and crewmates playing now: start next to them,
//        src/meetup.js), sound(name), hover(id) (the choice the cursor rests on: start downloading its streets), pick(id),
//        back() }. A town may carry line (what's there, review CRE-13) and star (a new player's suggested first pick).
// Choice ids: 'last', 'random', 'prop:<id>', 'gar:<id>', 'p:<uid>' or a town name.
export function createStartMap(ctx) {
  const R = ctx.root, list = R.querySelector('.smList'), wrap = R.querySelector('.smMap'), cv = wrap.querySelector('canvas');
  const pins = wrap.querySelector('.smPins'), infoName = R.querySelector('.smInfo b'), infoSub = R.querySelector('.smInfo span');
  const M = { active: false, busy: false, i: 0, items: [], P: null };
  let hoverT = 0;
  const towns = ctx.towns;
  function build() {
    const last = ctx.last();
    M.items = [
      ...(last ? [{ id: 'last', name: 'Last location', sub: last.sub || 'Where you left off', x: last.x, z: last.z }] : []),
      ...(ctx.people ? ctx.people() : []).map((p) => ({ ...p, person: true })),
      ...(ctx.homes ? ctx.homes() : []).map((h) => ({ ...h, home: true })),
      { id: 'random', name: 'Random', sub: 'A street somewhere in one of the towns' },
      ...towns.map((t) => ({ id: t.name, name: t.name, sub: t.line ? `${t.sub} · ${t.line}` : t.sub, x: t.x, z: t.z, town: true, star: t.star?.() })),
    ];
    list.replaceChildren(); pins.replaceChildren();
    M.items.forEach((it, k) => {
      const b = document.createElement('button'); b.type = 'button'; b.role = 'option'; b.className = 'smRow' + (it.town ? '' : ' smExtra');
      const n = document.createElement('b'); n.textContent = it.name; b.append(n);
      if (!it.town || it.star) { const s = document.createElement('small'); s.textContent = it.star ? 'start here' : it.id === 'last' ? 'saved' : it.person ? it.tag || 'join' : it.home ? it.tag || 'yours' : 'any town'; b.append(s); }
      b.addEventListener('mouseenter', () => { if (matchMedia('(hover: hover)').matches) select(k); });
      b.addEventListener('focus', () => select(k));
      b.addEventListener('click', () => go(k));
      it.row = b; list.append(b);
      if (it.x === undefined) return;
      const p = document.createElement('button'); p.type = 'button'; p.tabIndex = -1; p.className = 'smPin' + (it.id === 'last' ? ' smLast' : it.person ? ' smPerson' : it.home ? ' smHome' : '');
      p.setAttribute('aria-label', it.name);
      p.addEventListener('mouseenter', () => select(k));
      p.addEventListener('click', () => go(k));
      it.pin = p; pins.append(p);
    });
  }
  // fit every pin (towns and your last spot) in the map, with room for the names
  function view() {
    const r = wrap.getBoundingClientRect(), pts = M.items.filter((it) => it.x !== undefined);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    const padX = Math.min(110, r.width * 0.14), padTop = 46, padBot = 30;
    const s = Math.min((r.width - 2 * padX) / Math.max(1, x1 - x0), (r.height - padTop - padBot) / Math.max(1, z1 - z0));
    return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 + (padTop - padBot) / 2 / s * -1, s: Math.max(0.002, s) };
  }
  function draw() {
    if (!M.active) return;
    const v = view(), it = M.items[M.i];
    M.P = ctx.draw(cv, v.cx, v.cz, v.s, { names: new Set(towns.map((t) => t.name)), hl: it && it.town ? it.id : null, all: it && it.id === 'random', last: M.items.find((x) => x.id === 'last') });
    for (const p of M.items) if (p.pin) { const [x, y] = M.P(p.x, p.z); p.pin.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; }
  }
  function mark(k) {
    M.i = k;
    M.items.forEach((it, j) => { it.row.classList.toggle('on', j === k); it.row.setAttribute('aria-selected', String(j === k)); if (it.pin) it.pin.classList.toggle('on', j === k); });
    const it = M.items[k];
    infoName.textContent = it.name; infoSub.textContent = it.sub || '';
    R.classList.toggle('anyTown', it.id === 'random');
    clearTimeout(hoverT); hoverT = setTimeout(() => { if (M.active && !M.busy && M.i === k) ctx.hover(it.id); }, 600);
  }
  function select(k, scroll = false) {
    if (M.busy || !M.items[k]) return;
    const changed = k !== M.i;
    mark(k);
    if (scroll) M.items[k].row.scrollIntoView({ block: 'nearest' });
    if (changed) { ctx.sound('click'); draw(); }
  }
  function go(k) {
    if (M.busy || !M.items[k]) return;
    if (k !== M.i) select(k);
    M.busy = true; R.classList.add('busy');
    infoSub.textContent = 'Loading…';
    ctx.sound('confirm'); ctx.pick(M.items[k].id);
  }
  // left / right: the nearest town that way on the map (from Last location or Random: the westmost / eastmost)
  function hop(dir) {
    const cur = M.items[M.i];
    let best = -1, bd = Infinity;
    M.items.forEach((it, k) => {
      if (!it.town || k === M.i) return;
      if (cur.x === undefined) { const d = -dir * it.x; if (d < bd) { bd = d; best = k; } return; }
      const dx = (it.x - cur.x) * dir; if (dx <= 0) return;
      const d = dx + 2.5 * Math.abs(it.z - cur.z); if (d < bd) { bd = d; best = k; }
    });
    if (best >= 0) focusRow(best);
  }
  const focusRow = (k) => { M.items[k].row.focus({ preventScroll: true }); select(k, true); };
  addEventListener('keydown', (e) => {
    if (!M.active || e.target.tagName === 'INPUT' || e.code === 'Backquote') return;
    if (M.busy) { if (e.key !== 'Tab') e.preventDefault(); return; }
    const n = M.items.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); focusRow((M.i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); hop(e.key === 'ArrowRight' ? 1 : -1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) go(M.i); }
    else if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); M.close(true); }
  });
  R.querySelector('.smBack').addEventListener('click', () => M.close(true));
  new ResizeObserver(() => draw()).observe(wrap);
  // open on your last spot if you have one, else Random (or on `sel`: a new player's suggested town, a ?join person)
  M.open = (sel) => {
    build(); M.active = true; M.busy = false; R.classList.remove('busy'); R.hidden = false;
    const k0 = Math.max(0, sel ? M.items.findIndex((it) => it.id === sel) : 0);
    mark(k0); list.scrollTop = 0;
    M.items[k0].row.focus({ preventScroll: true }); if (k0) M.items[k0].row.scrollIntoView({ block: 'nearest' });
    draw(); requestAnimationFrame(draw); // (again once the panel has its size)
  };
  M.close = (back = false) => {
    if (!M.active) return;
    clearTimeout(hoverT);
    M.active = false; M.busy = false; R.hidden = true; R.classList.remove('busy');
    if (back) { ctx.sound('back'); ctx.back(); }
  };
  // a pick that couldn't start (kicked, say): let them choose again
  M.unbusy = () => { M.busy = false; R.classList.remove('busy'); mark(M.i); };
  M.note = (t) => { infoSub.textContent = t; }; // (why it couldn't: under the highlighted choice)
  return M;
}
