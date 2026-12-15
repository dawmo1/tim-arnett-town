// The listing map (Dain 2026-12-15: "show a map whenever you are purchasing businesses or property ... just like GTA 5").
// GTA V's Dynasty 8 / Maze Bank Foreclosures way: the whole Quad Cities in the dark map style with a blip for every
// listing (white = for sale, green = yours), the one you're looking at bigger, pulsing, with a black card over it
// (name, where, price). Drag to pan, wheel or +/- to zoom, hover a blip for its card, click one to pick it.
// Used by the phone's Dynasty Ate and Lien Street sites and beside the For Sale menus at doors (main.js / biz.js).
import { drawPickMap, BLIP_TYPES } from './ui.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const ZMIN = 0.012, ZMAX = 0.25; // (the map picture runs out of detail past 0.25 px a metre)
// opt: { items: [{ id, x, z, name, sub, price, owned, icon: 'house' | 'garage' | 'hangar' | 'biz' }], sel: id,
//        onPick(id), zoom (pixels per metre), fit: true = frame every item, still: true = no panning (a menu preview) }
// Returns { el, select(id, fly), destroy() }. It draws itself while it's on the page and stops once it's taken off.
export function listingMap(opt) {
  const el = document.createElement('div'); el.className = 'lmap' + (opt.still ? ' still' : '');
  const cv = document.createElement('canvas'), tip = document.createElement('div'); tip.className = 'lmapTip'; tip.hidden = true;
  const zoom = document.createElement('div'); zoom.className = 'lmapZoom';
  const zin = document.createElement('button'), zout = document.createElement('button');
  zin.type = zout.type = 'button'; zin.textContent = '+'; zout.textContent = '−'; zin.title = 'Zoom in'; zout.title = 'Zoom out';
  zoom.append(zin, zout);
  const legend = document.createElement('div'); legend.className = 'lmapKey';
  legend.innerHTML = '<span><i class="w"></i>For sale</span><span><i class="g"></i>Yours</span>';
  el.append(cv, tip, legend); if (!opt.still) el.append(zoom);
  const items = opt.items || [];
  let sel = items.find((i) => i.id === opt.sel) || null, hover = null;
  // the view: centre and scale, eased towards a target (a pick flies there, GTA style)
  const view = { x: 0, z: 0, s: opt.zoom || 0.06 }, to = { x: 0, z: 0, s: view.s };
  if (opt.fit && items.length > 1) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const i of items) { x0 = Math.min(x0, i.x); x1 = Math.max(x1, i.x); z0 = Math.min(z0, i.z); z1 = Math.max(z1, i.z); }
    view.x = to.x = (x0 + x1) / 2; view.z = to.z = (z0 + z1) / 2; view.fit = [x1 - x0, z1 - z0];
  } else if (sel || items[0]) { const c = sel || items[0]; view.x = to.x = c.x; view.z = to.z = c.z; }
  let P = null, W = 0, H = 0, raf = 0, t0 = performance.now(), dead = false;
  const iconOf = (i) => (i.icon === 'biz' ? BLIP_TYPES.biz.icon : i.icon === 'garage' ? BLIP_TYPES.propgarage.icon : i.icon === 'hangar' ? BLIP_TYPES.prophangar.icon : BLIP_TYPES.safehouse.icon);
  function blip(g, i, x, y, r, lit) {
    const own = i.owned;
    g.save(); g.translate(x, y);
    g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 4; g.shadowOffsetY = 1;
    g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = own ? '#2fa84f' : lit ? '#ffffff' : '#e9e9e9'; g.fill();
    g.shadowColor = 'transparent'; g.lineWidth = Math.max(1.5, r * 0.18); g.strokeStyle = own ? '#fff' : '#1b1b1b'; g.stroke();
    g.scale(r / 10, r / 10); g.fillStyle = g.strokeStyle = own ? '#fff' : '#1b1b1b'; iconOf(i)(g);
    g.restore();
  }
  function card(g, i, x, y) { // GTA V's black info box over the picked blip
    const name = i.name, sub = i.sub || '', price = i.owned ? 'OWNED' : money(i.price);
    g.font = '700 14px system-ui, sans-serif'; const wN = g.measureText(name).width;
    g.font = '400 11.5px system-ui, sans-serif'; const wS = g.measureText(sub).width;
    g.font = "400 18px 'Pricedown Bl', Pricedown, Impact, sans-serif"; const wP = g.measureText(price).width;
    const w = Math.min(W - 12, Math.max(wN, wS, wP) + 22), h = sub ? 62 : 46;
    let bx = Math.round(x - w / 2), by = Math.round(y - 26 - h);
    if (by < 6) by = Math.round(y + 24); bx = Math.max(6, Math.min(W - w - 6, bx));
    g.fillStyle = 'rgba(0,0,0,.82)'; g.fillRect(bx, by, w, h);
    g.fillStyle = i.owned ? '#2fa84f' : '#fff'; g.fillRect(bx, by, w, 3);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#fff'; g.font = '700 14px system-ui, sans-serif'; g.fillText(fit(g, name, w - 20), bx + 10, by + 21);
    if (sub) { g.fillStyle = 'rgba(255,255,255,.72)'; g.font = '400 11.5px system-ui, sans-serif'; g.fillText(fit(g, sub, w - 20), bx + 10, by + 37); }
    g.fillStyle = i.owned ? '#7be08f' : '#8fd16a'; g.font = "400 18px 'Pricedown Bl', Pricedown, Impact, sans-serif"; g.fillText(price, bx + 10, by + h - 8);
  }
  const fit = (g, s, w) => { if (g.measureText(s).width <= w) return s; while (s.length > 1 && g.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; };
  function draw(now) {
    raf = 0;
    if (dead || !el.isConnected) { if (!dead) raf = requestAnimationFrame(draw); return; } // (waits until it's on the page)
    const r = cv.getBoundingClientRect(); W = r.width; H = r.height;
    if (W && H) {
      if (view.fit) { const s = Math.min(W / (view.fit[0] + 600), H / (view.fit[1] + 600)); view.s = to.s = Math.max(ZMIN, Math.min(0.08, s)); view.fit = null; }
      const k = 1 - Math.exp(-(now - t0) / 1000 * 7); t0 = now;
      view.x += (to.x - view.x) * k; view.z += (to.z - view.z) * k; view.s *= Math.pow(to.s / view.s, k);
      P = drawPickMap(cv, view.x, view.z, view.s, { names: new Set(), hl: null });
      const g = cv.getContext('2d'), rr = Math.max(6, Math.min(11, 7 + view.s * 40));
      // far ones first, the picked one last (on top)
      for (const i of items) if (i !== sel && i !== hover) { const [x, y] = P(i.x, i.z); if (x > -20 && y > -20 && x < W + 20 && y < H + 20) blip(g, i, x, y, rr, false); }
      if (hover && hover !== sel) { const [x, y] = P(hover.x, hover.z); blip(g, hover, x, y, rr * 1.25, true); }
      if (sel) {
        const [x, y] = P(sel.x, sel.z), ph = ((now / 1000) % 1.4) / 1.4;
        g.beginPath(); g.arc(x, y, rr * 1.5 + ph * 22, 0, 7); g.strokeStyle = `rgba(255,255,255,${0.75 * (1 - ph)})`; g.lineWidth = 2.5; g.stroke();
        blip(g, sel, x, y, rr * 1.55, true);
        card(g, sel, x, y);
      }
      if (hover && hover !== sel) { const [x, y] = P(hover.x, hover.z); card(g, hover, x, y); }
    }
    raf = requestAnimationFrame(draw);
  }
  raf = requestAnimationFrame(draw);
  const nearest = (mx, my) => {
    if (!P) return null;
    let best = null, bd = 16 * 16;
    for (const i of items) { const [x, y] = P(i.x, i.z), d = (x - mx) ** 2 + (y - my) ** 2; if (d < bd) { bd = d; best = i; } }
    return best;
  };
  const local = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const zoomBy = (f, mx = W / 2, my = H / 2) => {
    const s = Math.max(ZMIN, Math.min(ZMAX, to.s * f));
    // keep the spot under the cursor where it is
    const wx = to.x + (mx - W / 2) / to.s, wz = to.z + (my - H / 2) / to.s;
    to.x = wx - (mx - W / 2) / s; to.z = wz - (my - H / 2) / s; to.s = s;
  };
  zin.onclick = () => zoomBy(1.6); zout.onclick = () => zoomBy(1 / 1.6);
  if (!opt.still) {
    let drag = null;
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const [mx, my] = local(e); zoomBy(Math.exp(-e.deltaY * 0.0022), mx, my); }, { passive: false });
    cv.addEventListener('pointerdown', (e) => { const [mx, my] = local(e); drag = { mx, my, x: to.x, z: to.z, moved: false, id: e.pointerId }; cv.setPointerCapture?.(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
      const [mx, my] = local(e);
      if (drag) {
        if (Math.hypot(mx - drag.mx, my - drag.my) > 4) drag.moved = true;
        if (drag.moved) { to.x = view.x = drag.x - (mx - drag.mx) / to.s; to.z = view.z = drag.z - (my - drag.my) / to.s; }
      }
      const h = drag?.moved ? null : nearest(mx, my);
      if (h !== hover) { hover = h; cv.style.cursor = h ? 'pointer' : drag?.moved ? 'grabbing' : 'grab'; }
    });
    const up = (e) => {
      if (!drag) return;
      const was = drag; drag = null;
      if (!was.moved) { const [mx, my] = local(e); const h = nearest(mx, my); if (h) { select(h.id, true); opt.onPick?.(h.id); } }
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { drag = null; });
    cv.addEventListener('pointerleave', () => { hover = null; });
  }
  function select(id, fly) {
    sel = items.find((i) => i.id === id) || null;
    if (sel && fly) { to.x = sel.x; to.z = sel.z; to.s = Math.max(to.s, 0.08); }
  }
  return { el, select, destroy() { dead = true; if (raf) cancelAnimationFrame(raf); } };
}
