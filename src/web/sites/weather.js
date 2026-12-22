// QC Weather (also a phone home-screen app): the weather now and the next few hours of it. Weather is worked out from
// the clock (src/daynight.js forecast), so this really is what's coming, the same for everyone.
import { registerSite } from '../registry.js';
import { h, seeded } from '../dom.js';
import * as K from '../kit.js';
import { forecast, sky } from '../../daynight.js';
import { net } from '../../net.js';

const KIND = {
  clear: ['☀️', 'Clear', 'Dry roads. Good day to be outside.'], cloudy: ['☁️', 'Cloudy', 'Grey, but dry.'], rain: ['🌧️', 'Rain', 'Slick roads: brake early.'],
  storm: ['⛈️', 'Thunderstorms', 'Heavy rain and wind. Slick roads, poor visibility.'], fog: ['🌫️', 'Fog', 'Thickest in the morning. Lights on.'], snow: ['❄️', 'Snow', 'Roads turn to ice. Take it slow.'],
};
const clock = (hr) => { const m = Math.floor(hr * 60 + 0.5) % 1440, a = Math.floor(m / 60); return `${a % 12 || 12}:${String(m % 60).padStart(2, '0')} ${a < 12 ? 'AM' : 'PM'}`; };
// °F: the month's usual, warmer in the afternoon, colder under cloud, rain and snow (snow is never above 32)
const USUAL = [25, 29, 41, 53, 64, 74, 78, 76, 68, 55, 41, 29];
function temp(t, hour, w) {
  const m = new Date(t - 21600000).getUTCMonth(), day = seeded('wx' + Math.floor(t / 86400000))() * 12 - 6;
  const f = USUAL[m] + day + 8 * Math.cos((hour - 15) / 24 * 2 * Math.PI) - (w === 'clear' ? 0 : w === 'cloudy' || w === 'fog' ? 3 : 7);
  return Math.round(w === 'snow' ? Math.min(32, f) : w === 'rain' || w === 'storm' ? Math.max(34, f) : f);
}
registerSite({
  id: 'weather', name: 'QC Weather', url: 'www.qcweather.com', color: '#2f7fd0', icon: '🌦️', group: 'Media and News',
  render(el, api) {
    const now = net.now(), F = forecast(now, 9), w = KIND[sky.weather] ? sky.weather : F[0].w, [ic, name, tip] = KIND[w], night = (x) => x >= 20.5 || x < 6;
    const glyph = (k, hr) => (k === 'clear' && night(hr) ? '🌙' : KIND[k][0]);
    const page = K.sitePage({ accent: '#7cc4ff', accentFg: '#06202e', bg: night(sky.hour) ? 'linear-gradient(180deg, #0d1838, #24365f)' : w === 'clear' ? 'linear-gradient(180deg, #2f7fd0, #86bfe6)' : 'linear-gradient(180deg, #4b5b6d, #7d8c9b)', card: 'rgba(8, 18, 34, .42)', line: 'rgba(255, 255, 255, .16)', muted: 'rgba(255, 255, 255, .78)', head: 'transparent' }, 'qcw');
    const big = h('div', { style: { textAlign: 'center', padding: '6px 0 14px' } }, h('div', { style: { fontSize: '64px', lineHeight: '1.1' } }, glyph(w, sky.hour)), h('div', { style: { fontSize: '54px', fontWeight: '300' } }, `${temp(now, sky.hour, w)}°`), h('b', { style: { fontSize: '20px' } }, name), h('p', { style: { margin: '4px 0 0', opacity: '.85' } }, tip));
    const warn = sky.tornado ? 'TORNADO WARNING: take shelter now.' : F.some((f) => f.w === 'storm') && w !== 'storm' ? 'Thunderstorms on the way.' : F.some((f) => f.w === 'snow') && w !== 'snow' ? 'Snow on the way.' : '';
    page.append(K.siteHead({ logo: 'QC WEATHER', tag: 'Davenport · Bettendorf · Rock Island · Moline' }), K.body(big, warn ? K.card(h('b', warn)) : null, K.heading('Coming up'),
      K.list(...F.slice(1).map((f) => { const min = Math.round((f.t - now) / 60000); return K.row(KIND[f.w][1], `${clock(f.hour)} · in ${min < 60 ? min + ' min' : Math.floor(min / 60) + ' h ' + (min % 60) + ' min'}`, `${temp(f.t, f.hour, f.w)}°`, { lead: h('span', { style: { fontSize: '24px' } }, glyph(f.w, f.hour)) }); }))));
    el.append(page);
    const iv = setInterval(() => { if (Math.floor(net.now() / 60000) !== Math.floor(now / 60000)) api.rerender(); }, 5000);
    return { dispose: () => clearInterval(iv) };
  },
});
