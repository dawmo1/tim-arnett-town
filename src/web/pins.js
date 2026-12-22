// Your own shortcuts to websites: the ones put on the phone's home screen (the browser bar's "Add to home screen"
// button; none by default, Dain 2026-12-22: apps that are only a website live on the Internet) and the ones you opened
// last (the top row of RiverFind). Kept in this browser (localStorage, story mode its own copy). A pin carries what its
// icon needs, so the phone's home screen draws it without loading the sites.
import { STORY, skey } from '../story/mode.js';

const KEY = skey('tat-phone-pins'), REC = skey('tat-web-recent');
export const MAX_PINS = 8;
const load = (k) => { try { const a = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: until the page closes */ } };
let P = load(KEY).filter((p) => p && typeof p.id === 'string' && typeof p.n === 'string').slice(0, MAX_PINS), R = load(REC).filter((x) => typeof x === 'string').slice(0, 12);

export const pins = () => P;
export const isPinned = (id) => P.some((p) => p.id === id);
// true = on the home screen now, false = taken off, null = no room
export function toggle(site) {
  if (isPinned(site.id)) { P = P.filter((p) => p.id !== site.id); save(KEY, P); return false; }
  if (P.length >= MAX_PINS) return null;
  P = [...P, { id: site.id, n: short(site), i: site.icon || site.name[0], c: site.color || '#456' }]; save(KEY, P); return true;
}
export const recent = () => R;
export function visited(id) { if (R[0] === id) return; R = [id, ...R.filter((x) => x !== id)].slice(0, 12); save(REC, R); }

// how RiverFind lists each site: [section, short name, what it's for, more words the search knows]. A site that isn't here
// goes under Town.
export const SECTIONS = [['money', 'Money'], ['work', 'Work and business'], ['people', 'People and music'], ['cars', 'Cars'], ['home', 'Homes and shopping'], ['town', 'Around town']];
export const INFO = {
  bank: ['money', 'Bank', 'Balance, deposits, statement', 'cash atm deposit withdraw savings interest'],
  cashtapp: ['money', 'Cash Tapp', 'Send or ask for money', 'pay request transfer player'],
  trade: ['money', 'Trade', 'Swap cash and cars, face to face', 'deal swap player'],
  stocks: ['money', 'BargeX', 'Stocks, funds, bonds, crypto', 'bargex invest shares index etf coins short leverage'],
  moonbarge: ['money', 'Moonbarge', 'Meme coins by players', 'crypto coin token'],
  bettendorf: ['money', 'Sportsbook', 'Bet on tonight\'s games', 'gamble betting odds hockey football baseball basketball'],
  goals: ['work', 'Goals', 'Your next step, with a bonus', 'start new first help reward'],
  jobs: ['work', 'Jobs', 'Co-op jobs, races, dailies', 'daily race leaderboard board crew work coop'],
  rookco: ['work', 'Business', 'Run everything you own', 'hustle supplies safe rook company'],
  lienstreet: ['work', 'Lien Street', 'Businesses for sale', 'buy business building foreclosure'],
  looseends: ['work', 'Loose Ends', 'Contracts on players', 'bounty hit kill contract'],
  crews: ['people', 'Crew', 'Your crew, turf, wars, heists', 'gang turf war heist treasury'],
  friends: ['people', 'Friends', 'Requests and who is on', 'add request online join'],
  instasnap: ['people', 'Instasnap', 'Photos from everyone', 'photo picture camera selfie post'],
  spudify: ['people', 'Spudify', 'Tracks by players', 'music song listen stream'],
  cornloops: ['people', 'Beats', 'Make your own beat', 'music beat maker loops studio'],
  tims: ['cars', "Tim's Wheels", 'Cheap used cars', 'car dealer used'],
  plaza: ['cars', 'Auto Plaza', 'Trucks, SUVs, bikes, work vehicles', 'car dealer truck suv motorcycle van'],
  legends: ['cars', 'Levee Legends', 'Sports, muscle, luxury', 'car dealer fast supercar'],
  sky: ['cars', 'SkyRiver', 'Planes, helicopters, boats', 'plane helicopter boat aircraft'],
  farm: ['cars', 'Farm', 'Tractors and farm trucks', 'tractor combine farm truck'],
  surplus: ['cars', 'Surplus', 'Army trucks, a tank, a jet', 'military tank jet army'],
  craigslot: ['cars', "Craig's Lot", 'Cars from other players', 'buy sell used player market'],
  arnettauto: ['cars', 'Garage', 'Your cars: deliver, sell', 'garage my cars deliver mechanic'],
  mutual: ['cars', 'Insurance', 'Claim a wrecked car', 'insurance claim destroyed mutual'],
  dynasty: ['home', 'Real estate', 'Homes, garages, hangars', 'property apartment house garage hangar penthouse buy home'],
  smashley: ['home', 'Smashley', 'Furniture and decor', 'furniture decor couch bed'],
  arms: ['home', 'Arnett Arms', 'Guns, ammo, gunsmith', 'gun ammo weapon armor'],
  tattler: ['town', 'Tattler', 'The news', 'news paper stories'],
  weather: ['town', 'Weather', 'Now and the next few hours', 'forecast rain snow storm'],
  bridge: ['town', 'Bridge', 'Bridge status', 'bridge traffic'],
  dale: ['town', "Dale's site", 'The truth, allegedly', 'uncle dale blog alien'],
  arnett2028: ['town', 'Arnett 2028', 'The Mayor wants your vote', 'mayor politics election vote'],
};
export const short = (s) => INFO[s.id]?.[1] || s.name;
export const sectionOf = (s) => INFO[s.id]?.[0] || 'town';
// what fills the top row until you have favorites and history of your own
export const POPULAR = STORY ? ['bank', 'arnettauto', 'arms', 'tattler', 'weather', 'smashley'] : ['bank', 'goals', 'rookco', 'jobs', 'friends', 'stocks', 'cashtapp', 'dynasty'];
