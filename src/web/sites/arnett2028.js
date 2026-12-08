// Arnett 2028: Mayor Tim Arnett's campaign site. Donations go through the bank like any website buy (bank, then cash).
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';

const PLANKS = [
  ['🌊', 'Riverfront', 'Flood walls, levee repairs and riverfront parks.'],
  ['🅿', 'Parking', 'More public parking downtown.'],
  ['🌽', 'Farming', 'Support for local farms.'],
  ['🌉', 'Bridges', 'Repairs and upkeep for the river bridges.'],
  ['🎆', 'Downtown', 'Investment in downtown Davenport.'],
  ['🚔', 'Public safety', 'More police patrols.'],
];
const DONATE = [[20, 'Supporter', 'Campaign button.'], [100, 'Yard sign', 'Campaign yard sign.'], [1000, 'Dinner', 'Dinner with the Mayor.'], [25000, 'Major donor', 'Listed as a major donor.']];
registerSite({
  id: 'arnett2028', name: 'Arnett 2028', url: 'www.arnett2028.gov', color: '#2f5fbf', icon: '★', group: 'Government and Politics',
  render(el, api) {
    el.classList.add('ar');
    const days = Math.max(0, Math.ceil((Date.UTC(2028, 10, 7) - Date.now()) / 86400000));
    el.append(
      h('header.ar-hero', h('div.ar-stars', '★ ★ ★ ★ ★'), h('h1', 'TIM ARNETT', h('span', '2028')), h('p', 'Mayor Tim Arnett, running for re-election.'),
        h('div.ar-count', h('b', String(days)), ' days until the election')),
      h('section.ar-planks', h('h2', 'The Plan'), h('div.ar-grid', PLANKS.map(([i, t, d]) => h('div.ar-plank', h('span', i), h('h3', t), h('p', d))))),
      h('section.ar-donate', h('h2', 'Donate'), h('p', 'Donations come from your bank account, then cash.'),
        h('div.ar-tiers', DONATE.map(([n, t, d]) => h('button.ar-tier', {
          onclick: () => {
            if (!api.spend(n, 'Arnett 2028 donation')) return api.note('Not enough money', true);
            api.note(`Donated ${money(n)}`);
            api.text('Mayor Tim Arnett', `Thank you for your ${money(n)} donation.`);
            api.rerender();
          },
        }, h('b', money(n)), h('span', t), h('small', d))))),
      h('footer.ar-foot', 'Paid for by Citizens for Tim Arnett.'));
  },
});
