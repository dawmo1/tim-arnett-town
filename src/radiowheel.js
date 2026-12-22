// The radio wheel (Dain, 2026-12-22): hold N in a vehicle, point at a station (mouse, arrows, scroll or a stick) and let
// go. A quick tap of N still goes to the next one. The stations and what they're playing come from radio.js.
import { listStations, setStation, radio } from './radio.js';

const LOGO = {
  'Tim FM': '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#e8337f"/><path d="M8 40h48" stroke="#ffd23f" stroke-width="5"/><text x="32" y="35" text-anchor="middle" font-size="22" fill="#fff">TIM</text><text x="32" y="55" text-anchor="middle" font-size="13" fill="#ffd23f">FM</text></svg>',
  'Bayside Lo-Fi': '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#2b2f77"/><circle cx="40" cy="22" r="9" fill="#ffc9a8"/><path d="M4 40q7-6 14 0t14 0 14 0 14 0M8 49q6-5 12 0t12 0 12 0 12 0" fill="none" stroke="#7fd6e8" stroke-width="3.4"/><text x="21" y="29" text-anchor="middle" font-size="13" fill="#fff">LO-FI</text></svg>',
  'Gator Country': '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#2f6b34"/><path d="M6 34q12-9 26-8l26 3-4 4 4 3-5 3 3 3q-20 4-32 2L6 39z" fill="#a8d05a"/><circle cx="20" cy="29" r="2.4" fill="#10240f"/><path d="M30 36l3 4 3-4 3 4 3-4 3 4 3-4" fill="none" stroke="#fff" stroke-width="2"/><text x="32" y="56" text-anchor="middle" font-size="10" fill="#ffe08a">COUNTRY</text></svg>',
  'QC Beats 563': '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#15161a"/><circle cx="32" cy="32" r="25" fill="none" stroke="#f2b632" stroke-width="2.6"/><text x="32" y="32" text-anchor="middle" font-size="22" fill="#f2b632">563</text><text x="32" y="46" text-anchor="middle" font-size="10.5" fill="#fff">QC BEATS</text></svg>',
  off: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#25282c"/><path d="M32 15v17M21.5 21.5a16 16 0 1 0 21 0" fill="none" stroke="#fff" stroke-width="4.4" stroke-linecap="round"/></svg>',
};
let el = null, open = false, at = 0, L = [], px = 0, py = 0;
export const radioWheelOpen = () => open;
export function openRadioWheel(parent) {
  if (open) return;
  if (!el) { el = document.createElement('div'); el.id = 'radioWheel'; el.innerHTML = '<div class="rwRing"></div><div class="rwHub"><b></b><span></span></div>'; parent.append(el); }
  L = [...listStations(), { name: 'Radio off', sub: '', off: true }]; open = true; px = py = 0; at = radio.on ? radio.station : L.length - 1;
  el.querySelector('.rwRing').replaceChildren(...L.map((s, i) => { const d = document.createElement('i'), a = (i / L.length) * Math.PI * 2; d.innerHTML = LOGO[s.off ? 'off' : s.name] || ''; d.style.left = 50 + Math.sin(a) * 40 + '%'; d.style.top = 50 - Math.cos(a) * 40 + '%'; return d; }));
  draw(); el.classList.add('on');
}
function draw() {
  [...el.querySelector('.rwRing').children].forEach((d, i) => d.classList.toggle('on', i === at));
  el.querySelector('b').textContent = L[at].name; el.querySelector('span').textContent = L[at].sub ? L[at].sub + (L[at].title ? ' · ' + L[at].title : '') : '';
}
const go = (i, sound) => { i = (i + L.length) % L.length; if (i === at) return; at = i; draw(); sound?.(); };
// point somewhere: x right, y down, from the middle
function aim(x, y, sound) { const a = Math.atan2(x, -y); go(Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2 / L.length)) % L.length, sound); }
export function radioWheelMove(dx, dy, sound) { px += dx; py += dy; const r = Math.hypot(px, py); if (r > 90) { px *= 90 / r; py *= 90 / r; } if (r > 26) aim(px, py, sound); }
export function radioWheelStick(x, y, sound) { if (open) aim(x, y, sound); }
export function radioWheelStep(d, sound) { go(at + d, sound); }
// let go: tune in (nothing happens if it's what is already playing). Returns the station picked
export function closeRadioWheel(pick = true) {
  if (!open) return null;
  open = false; el.classList.remove('on');
  return pick ? setStation(L[at].off ? -1 : at) : null;
}
