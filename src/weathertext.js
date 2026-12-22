// The weather in words and degrees: the QC Weather site and the phone's home screen both read it from here, so they agree.
import { seeded } from './web/dom.js';

export const KIND = {
  clear: ['☀️', 'Clear', 'Dry roads. Good day to be outside.'], cloudy: ['☁️', 'Cloudy', 'Grey, but dry.'], rain: ['🌧️', 'Rain', 'Slick roads: brake early.'],
  storm: ['⛈️', 'Thunderstorms', 'Heavy rain and wind. Slick roads, poor visibility.'], fog: ['🌫️', 'Fog', 'Thickest in the morning. Lights on.'], snow: ['❄️', 'Snow', 'Roads turn to ice. Take it slow.'],
};
export const clock = (hr) => { const m = Math.floor(hr * 60 + 0.5) % 1440, a = Math.floor(m / 60); return `${a % 12 || 12}:${String(m % 60).padStart(2, '0')} ${a < 12 ? 'AM' : 'PM'}`; };
// °F: the month's usual, warmer in the afternoon, colder under cloud, rain and snow (snow is never above 32)
const USUAL = [25, 29, 41, 53, 64, 74, 78, 76, 68, 55, 41, 29];
export function temp(t, hour, w) {
  const m = new Date(t - 21600000).getUTCMonth(), day = seeded('wx' + Math.floor(t / 86400000))() * 12 - 6;
  const f = USUAL[m] + day + 8 * Math.cos((hour - 15) / 24 * 2 * Math.PI) - (w === 'clear' ? 0 : w === 'cloudy' || w === 'fog' ? 3 : 7);
  return Math.round(w === 'snow' ? Math.min(32, f) : w === 'rain' || w === 'storm' ? Math.max(34, f) : f);
}
