// Arnett 2028: Mayor Tim Arnett's campaign site. Donations go through the bank like any website buy (bank, then cash).
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';

const PLANKS = [
  ['🌊', 'A River For Every Citizen', 'Every household gets a river. It\'s the same river. Please share.'],
  ['🅿', 'Free Parking (Somewhere)', 'There is a free spot downtown. Tim knows where. Tim will not tell you.'],
  ['🌽', 'Corn Before Country', 'Subsidies for corn, for corn-adjacent products, and for anyone who looks like they eat corn.'],
  ['🌉', 'More Bridges', 'Bridges to Iowa. Bridges to Illinois. A bridge to the other bridge. Bridges.'],
  ['🎆', 'Make Davenport Davenport Again', 'It is already Davenport. Tim will keep it that way. You\'re welcome.'],
  ['🚔', 'Tough On Crime', 'Tim is against crime, especially crime that happens near Tim.'],
];
const DONATE = [[20, 'Button', 'A commemorative button. In the mail. The mail is also Tim.'], [100, 'Yard sign', 'A yard sign for your yard, or someone else\'s yard.'], [1000, 'Dinner', 'Dinner with the Mayor at a Sappy Joe\'s of his choosing.'], [25000, 'Bridge naming', 'A bridge named after you (renamed after Tim the next day).']];
registerSite({
  id: 'arnett2028', name: 'Arnett 2028', url: 'www.arnett2028.gov', color: '#2f5fbf', icon: '★', group: 'Government and Politics',
  render(el, api) {
    el.classList.add('ar');
    const days = Math.max(0, Math.ceil((Date.UTC(2028, 10, 7) - Date.now()) / 86400000));
    el.append(
      h('header.ar-hero', h('div.ar-stars', '★ ★ ★ ★ ★'), h('h1', 'TIM ARNETT', h('span', '2028')), h('p', 'He\'s already the Mayor. Imagine what he could do as the Mayor again.'),
        h('div.ar-count', h('b', String(days)), ' days until the election · ', h('b', '0'), ' opponents (that we know of)')),
      h('section.ar-planks', h('h2', 'The Plan'), h('div.ar-grid', PLANKS.map(([i, t, d]) => h('div.ar-plank', h('span', i), h('h3', t), h('p', d))))),
      h('section.ar-donate', h('h2', 'Donate'), h('p', 'Every dollar goes straight to the campaign. The campaign is a guy named Tim.'),
        h('div.ar-tiers', DONATE.map(([n, t, d]) => h('button.ar-tier', {
          onclick: () => {
            if (!api.spend(n, 'Arnett 2028 donation')) return api.note('Not enough money', true);
            api.note(`Thank you for your ${money(n)} donation!`);
            api.text('Mayor Tim Arnett', n >= 1000 ? `WOW. ${money(n)}. I'm naming a pothole after you. Thank you, friend!` : 'Thank you for your donation! Your button is in the mail. The mail is also me.');
            api.rerender();
          },
        }, h('b', money(n)), h('span', t), h('small', d))))),
      h('section.ar-endorse', h('h2', 'Endorsed by'), h('ul', ['Tim Arnett', 'Tim Arnett (again)', 'A barge (unconfirmed)', 'Sappy Joe\'s (the birthday song guy)', '3 out of 4 Quad Cities'].map((t) => h('li', t)))),
      h('footer.ar-foot', 'Paid for by Citizens for Tim Arnett (Tim Arnett, treasurer). Not affiliated with the actual government, which is also Tim Arnett.'));
  },
});
