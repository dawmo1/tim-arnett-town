// Is The Bridge Open?: the river bridges' status. The Government Bridge at the Arsenal really does swing open for
// barges (the big answer and the webcam follow it); the statuses change every 10 minutes, the same for everyone.
import { registerSite } from '../registry.js';
import { h, seeded } from '../dom.js';
import { clockText } from '../../daynight.js';

const BRIDGES = [
  ['Government Bridge', 'Arsenal Island · swing span', null], // (follows the webcam: t % 2)
  ['Centennial Bridge', 'Davenport to Rock Island · US 67', ['Open to traffic.', 'Open, one lane closed.', 'Open to traffic.', 'Slow: construction.']],
  ['I-74 Bridge', 'Bettendorf to Moline', ['Open to traffic.', 'Open. Wind advisory.', 'Open to traffic.', 'Slow traffic.']],
  ['I-280 Bridge', 'West Davenport to Rock Island', ['Open to traffic.', 'Open to traffic.', 'Open. Speed enforcement at the Iowa end.']],
  ['I-80 Bridge', 'LeClaire to Rapids City', ['Open to traffic.', 'Open. Heavy truck traffic.', 'Open, one lane closed for inspection.']],
  ['Crescent Rail Bridge', 'Rail only · swing span', ['Train crossing.', 'Swing span open for a barge.', 'Clear.']],
];

function cam(t) {
  const hr = +String(clockText()).split(':')[0] || 12, night = hr < 6 || hr >= 20, dusk = hr === 6 || hr === 19;
  const sky = night ? ['#0b1430', '#1b2550'] : dusk ? ['#f08a4b', '#6a4c93'] : ['#8ec9f0', '#d8eefc'];
  const open = t % 2; // the swing span turned (barge passing) or closed
  return h('div.br-cam', h('svg', { viewBox: '0 0 320 150', 'aria-label': 'Bridge webcam', html: `
    <defs><linearGradient id="brs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs>
    <rect width="320" height="150" fill="url(#brs)"/>
    ${night ? '<circle cx="270" cy="28" r="10" fill="#f4f1d0"/>' : '<circle cx="260" cy="30" r="14" fill="#ffe27a" opacity=".9"/>'}
    <path d="M0 92 L40 84 L80 90 L120 82 L160 88 L200 80 L240 86 L280 80 L320 88 V100 H0Z" fill="${night ? '#0d1a14' : '#3f6b3a'}"/>
    <rect y="100" width="320" height="50" fill="${night ? '#101c2c' : '#4f7c97'}"/>
    <g stroke="${night ? '#5b6a80' : '#2c3036'}" stroke-width="3" fill="none">
      <path d="M0 92 H110"/><path d="M210 92 H320"/>
      ${open ? '<path d="M145 92 L160 72"/><path d="M175 92 L160 72"/><path d="M160 72 V100"/>' : '<path d="M110 92 H210"/><path d="M120 92 L140 78 L180 78 L200 92"/>'}
      <path d="M30 92 V112 M80 92 V112 M240 92 V112 M290 92 V112 M160 92 V112"/>
    </g>
    ${open ? '<g><rect x="60" y="104" width="70" height="10" fill="#7a4b2a"/><rect x="132" y="104" width="34" height="10" fill="#7a4b2a"/><rect x="168" y="98" width="20" height="16" fill="#e8e8e8"/></g>' : ''}
    ${night ? '<g fill="#ffd36b"><circle cx="40" cy="89" r="1.5"/><circle cx="100" cy="89" r="1.5"/><circle cx="230" cy="89" r="1.5"/><circle cx="290" cy="89" r="1.5"/></g>' : ''}
    <rect x="6" y="6" width="96" height="16" fill="rgba(0,0,0,.55)"/><text x="12" y="18" font-family="monospace" font-size="11" fill="#fff">CAM 3 · LIVE</text>
    <circle cx="94" cy="14" r="3.5" fill="#e33"/>` }), h('p', `Webcam: Government Bridge, ${clockText()}. ${open ? 'Span open: barge passing.' : 'Span closed: cars crossing.'}`));
}
registerSite({
  id: 'bridge', name: 'Is The Bridge Open?', url: 'www.isthebridgeopen.com', color: '#2b6f8f', icon: '🌉', group: 'Travel and Transport',
  render(el, api) {
    const t = Math.floor(Date.now() / 600000), r = seeded('br' + t);
    el.classList.add('br');
    el.append(
      h('header.br-head', h('p', 'Mississippi River bridges, Quad Cities'), h('h1', 'Is The Bridge Open?'),
        h('div.br-answer', t % 2 ? 'NO' : 'YES'), h('p.br-upd', `Government Bridge · updated ${1 + Math.floor(r() * 9)} minutes ago`)),
      h('div.br-body',
        cam(t),
        h('div.br-list', BRIDGES.map(([name, where, says], i) => {
          const s = says ? says[Math.floor(seeded('b' + i + t)() * says.length)] : t % 2 ? 'Closed: swing span open for a barge.' : 'Open to traffic.', bad = /closed|construction|wind|slow|train crossing|span open/i.test(s);
          return h('div.br-row', h('i.br-dot' + (bad ? '.bad' : '')), h('div', h('b', name), h('small', where)), h('span', s));
        })),
        h('p.br-foot', 'Statuses update every 10 minutes.')));
  },
});
