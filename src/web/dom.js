// Small helpers the phone browser's websites share (any site may use them; none has to).
// h('div.card#top', { onclick, style: {...}, html: '<b>..</b>' }, child, 'text', [more]) -> element
export function h(sel, attrs, ...kids) {
  const m = /^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i.exec(sel) || [];
  const n = m[1] === 'svg' ? document.createElementNS('http://www.w3.org/2000/svg', 'svg') : document.createElement(m[1] || 'div');
  for (const p of (m[2] || '').match(/[.#][\w-]+/g) || []) { if (p[0] === '.') n.classList.add(p.slice(1)); else n.id = p.slice(1); }
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) n.style.setProperty(sk, sv); else n.style[sk] = sv; }
    else if (k === 'html') n.innerHTML = v;
    else if (k === 'cls') n.classList.add(...String(v).split(/\s+/).filter(Boolean));
    else n.setAttribute(k, v === true ? '' : v);
  }
  const add = (c) => { if (c === null || c === undefined || c === false) return; if (Array.isArray(c)) c.forEach(add); else n.append(c instanceof Node ? c : String(c)); };
  kids.forEach(add);
  return n;
}
export const money = (n, cents = false) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', cents ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 });
export const pct = (f) => (f >= 0 ? '+' : '') + (f * 100).toFixed(2) + '%';
// the same pick every time for the same key (stable page content between visits)
export function seeded(key) { let s = 0; for (const c of String(key)) s = (s * 31 + c.charCodeAt(0)) | 0; return () => { s = (s * 1103515245 + 12345) | 0; return ((s >>> 8) & 0xffff) / 0x10000; }; }
// a little line chart into a canvas (crisp on high-DPI screens); opts: { color, fill, grid, labels }
export function lineChart(cv, data, opts = {}) {
  const r = window.devicePixelRatio || 1, W = cv.clientWidth || +cv.getAttribute('width') || 300, H = cv.clientHeight || +cv.getAttribute('height') || 120;
  cv.width = Math.round(W * r); cv.height = Math.round(H * r);
  const g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H);
  if (!data.length) return;
  const pad = opts.labels ? { l: 6, r: 58, t: 10, b: 18 } : { l: 1, r: 1, t: 2, b: 2 };
  let lo = Math.min(...data), hi = Math.max(...data); if (hi - lo < 1e-6) { hi += 1; lo -= 1; }
  const m = (hi - lo) * 0.08; lo -= m; hi += m;
  const X = (i) => pad.l + (i / Math.max(1, data.length - 1)) * (W - pad.l - pad.r), Y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  if (opts.grid) {
    g.strokeStyle = opts.grid; g.lineWidth = 1; g.fillStyle = opts.text || '#667'; g.font = '11px Arial, sans-serif'; g.textBaseline = 'middle';
    for (let k = 0; k <= 4; k++) { const v = lo + ((hi - lo) * k) / 4, y = Math.round(Y(v)) + 0.5; g.beginPath(); g.moveTo(pad.l, y); g.lineTo(W - pad.r, y); g.stroke(); if (opts.labels) g.fillText(v.toFixed(opts.dp ?? 2), W - pad.r + 6, y); }
    if (opts.labels) { g.textBaseline = 'alphabetic'; opts.labels.forEach((t, k, a) => { const x = pad.l + (k / Math.max(1, a.length - 1)) * (W - pad.l - pad.r); g.textAlign = k === 0 ? 'left' : k === a.length - 1 ? 'right' : 'center'; g.fillText(t, x, H - 4); }); g.textAlign = 'left'; }
  }
  const col = opts.color || (data[data.length - 1] >= data[0] ? '#1aa260' : '#d93b30');
  g.beginPath(); data.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v))));
  if (opts.fill !== false) {
    g.save(); g.lineTo(X(data.length - 1), H - pad.b); g.lineTo(X(0), H - pad.b); g.closePath();
    const gr = g.createLinearGradient(0, pad.t, 0, H - pad.b); gr.addColorStop(0, col + '55'); gr.addColorStop(1, col + '00'); g.fillStyle = gr; g.fill(); g.restore();
    g.beginPath(); data.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v))));
  }
  g.strokeStyle = col; g.lineWidth = opts.width || 2; g.lineJoin = 'round'; g.stroke();
}
