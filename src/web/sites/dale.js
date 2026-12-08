// Uncle Dale's Truth Zone: a 1998 home page that never stopped. Tiled background, a scrolling banner, a hit counter,
// UNDER CONSTRUCTION, and the truth about the Skybridge.
import { registerSite } from '../registry.js';
import { h } from '../dom.js';

const POSTS = [
  ['The Skybridge Is A Radio Tower (For Birds)', 'Why else would it light up at night? Birds can\'t read. They need COLORS. I have counted the colors. There are more than they tell you.'],
  ['Five Quad Cities: The Proof They Buried', 'Davenport, Bettendorf, Rock Island, Moline, East Moline. FIVE. "Quad" means four. Somebody is LYING and I think it\'s the dictionary.'],
  ['Is Corn Listening? (Yes)', 'Ever notice corn has EARS? Exactly. Whisper near a cornfield at your own risk. I said one bad thing about Hi-Fee in 2009 and my coupons stopped working.'],
  ['Barges Carrying More Barges: A Photo Essay', 'Photo 1: a barge. Photo 2: the same barge but closer. Photo 3: my thumb (sorry). Conclusion: the barges are multiplying.'],
  ['Why Has Nobody Seen The Mayor Blink?', 'I watched 4 hours of city council tape. Zero blinks. Ask yourself: what kind of man doesn\'t blink? A man with something to hide. Or contacts.'],
  ['Bettendorf: Real Town Or Hologram?', 'Drive to Bettendorf. Now drive back. Did you see Bettendorf? You THINK you did. That\'s what the hologram wants.'],
  ['The Lock & Dam Is A Time Machine', 'Boats go in at one height and come out at another. That\'s not "water levels," that\'s physics they don\'t teach you in Moline.'],
];
registerSite({
  id: 'dale', name: "Uncle Dale's Truth Zone", url: 'www.daletruth.net', color: '#4b6b2b', icon: '👁', group: 'Media and News',
  render(el) {
    el.classList.add('dz');
    const visits = 3 + (Math.floor(Date.now() / 86400000) % 7);
    el.append(
      h('div.dz-marq', h('span', '*** WELCOME TO THE TRUTH ZONE *** THEY ARE WATCHING *** BEST VIEWED IN NETSCAPE 4 AT 800x600 *** SIGN MY GUESTBOOK *** THE CORN KNOWS *** ')),
      h('header.dz-head', h('h1', "Uncle Dale's", h('br'), 'TRUTH ZONE'), h('p.dz-blink', '!!! UNDER CONSTRUCTION !!!'), h('div.dz-eye', '👁')),
      h('div.dz-body',
        h('div.dz-posts', POSTS.map(([t, b], i) => h('div.dz-post', h('h2', `${i + 1}. ${t}`), h('p', b), h('small', `Posted by Dale · Visitors to this post: ${visits} (${Math.min(visits, 2)} are Dale)`)))),
        h('aside.dz-side',
          h('div.dz-box', h('b', 'YOU ARE VISITOR #'), h('div.dz-count', String(4000 + visits).padStart(7, '0'))),
          h('div.dz-box', h('b', 'WEBRING'), h('p', '‹ Prev · Corn Truthers of the Midwest · Next ›')),
          h('div.dz-box', h('b', 'GUESTBOOK'), h('p', '"great site dale" — Dale'), h('p', '"call your mother" — Mom'), h('p', '"stop posting about the mayor" — Mayor Tim Arnett')),
          h('div.dz-box.dz-gif', h('span', '🚧'), h('span', '👷'), h('span', '🚧')))),
      h('footer.dz-foot', '© 1998-forever Dale. This site is protected by tinfoil.'));
  },
});
