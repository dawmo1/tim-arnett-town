// Uncle Dale's Truth Zone: a 1998 home page that never stopped. Tiled background, a scrolling banner, a hit counter,
// UNDER CONSTRUCTION, and the truth about the Skybridge.
// The easter egg (src/daleegg.js, online only): one post says he wants 341,298 visitors one day. Click the visitor counter,
// type that number, and a new post goes up: where he thinks the aliens landed, with a Set GPS waypoint button.
import { registerSite } from '../registry.js';
import { h } from '../dom.js';
import { STORY } from '../../story/mode.js';
import * as egg from '../../daleegg.js';

const POSTS = [
  ['The Skybridge Is A Radio Tower (For Birds)', 'Why else would it light up at night? Birds can\'t read. They need COLORS. I have counted the colors. There are more than they tell you.'],
  ['Five Quad Cities: The Proof They Buried', 'Davenport, Bettendorf, Rock Island, Moline, East Moline. FIVE. "Quad" means four. Somebody is LYING and I think it\'s the dictionary.'],
  ['My Goal For The Truth Zone', 'One day I want 341,298 visitors on this site. Why that number? Because that is exactly how many ears are in the cornfield behind the water tower. I counted. Twice. Every visitor is one ear of corn that knows the TRUTH. Keep clicking, people.'],
  ['Is Corn Listening? (Yes)', 'Ever notice corn has EARS? Exactly. Whisper near a cornfield at your own risk. I said one bad thing about Hi-Fee in 2009 and my coupons stopped working.'],
  ['Barges Carrying More Barges: A Photo Essay', 'Photo 1: a barge. Photo 2: the same barge but closer. Photo 3: my thumb (sorry). Conclusion: the barges are multiplying.'],
  ['Why Has Nobody Seen The Mayor Blink?', 'I watched 4 hours of city council tape. Zero blinks. Ask yourself: what kind of man doesn\'t blink? A man with something to hide. Or contacts.'],
  ['Bettendorf: Real Town Or Hologram?', 'Drive to Bettendorf. Now drive back. Did you see Bettendorf? You THINK you did. That\'s what the hologram wants.'],
  ['The Lock & Dam Is A Time Machine', 'Boats go in at one height and come out at another. That\'s not "water levels," that\'s physics they don\'t teach you in Moline.'],
];
const landing = () => ['THEY LANDED. I HAVE PROOF. (NOT A DRILL)',
  'Tuesday night, 2:14 AM, I was out checking my trail camera (for deer, the deer are fine) and the sky went PURPLE. Something came down humming like a microwave the size of a church and plowed into ' + egg.SITE_NAME + ', out past the Hennepin Canal.',
  'I drove out there with a thermos and my good shotgun. It\'s still there. It\'s still HUMMING. The beans around it are cooked. The sheriff said "Dale, go home." I did not go home.',
  'If you are reading this, you are visitor number 341,298, which means you are THE ONE. Come out to the field. Bring something with a trigger. Don\'t tell anybody. Especially not the corn.'];

const state = { open: false, msg: '' };
registerSite({
  id: 'dale', name: "Uncle Dale's Truth Zone", url: 'www.daletruth.net', color: '#4b6b2b', icon: '👁', group: 'Media and News',
  render(el, api) {
    el.classList.add('dz');
    const visits = 3 + (Math.floor(Date.now() / 86400000) % 7);
    const posted = !STORY && egg.posted(), done = posted && egg.done();
    // the counter: click it to report your visitor number (the easter egg)
    const count = h('div.dz-count', { title: 'Visitor counter', onclick: () => { if (STORY || posted) return; state.open = !state.open; state.msg = ''; api.rerender(); } }, String(posted ? egg.GOAL : 4000 + visits).padStart(7, '0'));
    if (!STORY && !posted) count.classList.add('dz-click');
    const counterBox = h('div.dz-box', h('b', 'YOU ARE VISITOR #'), count);
    if (state.open && !posted) {
      const input = h('input', { type: 'text', inputmode: 'numeric', maxlength: '9', placeholder: '0000000', 'aria-label': 'Visitor number' });
      const form = h('form.dz-form', {
        onsubmit: (e) => {
          e.preventDefault();
          const n = parseInt(String(input.value).replace(/[^0-9]/g, ''), 10);
          if (n === egg.GOAL && egg.post()) { state.open = false; state.msg = ''; api.note?.('Uncle Dale posted something new'); }
          else state.msg = 'WRONG NUMBER. The government has been notified. (Just kidding.) (Maybe.)';
          api.rerender();
        },
      }, h('p', 'REPORT YOUR VISITOR NUMBER:'), input, h('button', { type: 'submit' }, 'SUBMIT'), state.msg ? h('p.dz-msg', state.msg) : null);
      counterBox.append(form);
      setTimeout(() => input.focus(), 0);
    }
    const L = landing(), post = !posted ? null : done
      ? h('div.dz-post.dz-gone', h('h2', '9. [POST REMOVED]'), h('p', 'There was never a post here. Nothing landed anywhere. I was fishing. Have a nice day.'), h('small', 'Posted by Dale · Visitors to this post: 0'))
      : h('div.dz-post.dz-new', h('p.dz-blink', '!!! NEW !!! NEW !!! NEW !!!'), h('h2', `9. ${L[0]}`), ...L.slice(1).map((t) => h('p', t)),
        h('button.dz-gps', { type: 'button', onclick: () => { egg.gps(); api.note?.('Waypoint set'); state.msg = 'Waypoint set. Follow the GPS on your map.'; api.rerender(); } }, 'SET GPS WAYPOINT TO THE LANDING SITE'),
        state.msg && posted ? h('p.dz-msg', state.msg) : null,
        h('small', 'Posted by Dale · Visitors to this post: 341,298 (1 is Dale)'));
    el.append(
      h('div.dz-marq', h('span', '*** WELCOME TO THE TRUTH ZONE *** THEY ARE WATCHING *** BEST VIEWED IN NETSCAPE 4 AT 800x600 *** SIGN MY GUESTBOOK *** THE CORN KNOWS *** ')),
      h('header.dz-head', h('h1', "Uncle Dale's", h('br'), 'TRUTH ZONE'), h('p.dz-blink', '!!! UNDER CONSTRUCTION !!!'), h('div.dz-eye', '👁')),
      h('div.dz-body',
        h('div.dz-posts', post, POSTS.map(([t, b], i) => h('div.dz-post', h('h2', `${i + 1}. ${t}`), h('p', b), h('small', `Posted by Dale · Visitors to this post: ${visits} (${Math.min(visits, 2)} are Dale)`)))),
        h('aside.dz-side',
          counterBox,
          h('div.dz-box', h('b', 'WEBRING'), h('p', '‹ Prev · Corn Truthers of the Midwest · Next ›')),
          h('div.dz-box', h('b', 'GUESTBOOK'), h('p', '"great site dale" — Dale'), h('p', '"call your mother" — Mom'), h('p', '"stop posting about the mayor" — Mayor Tim Arnett')),
          h('div.dz-box.dz-gif', h('span', '🚧'), h('span', '👷'), h('span', '🚧')))),
      h('footer.dz-foot', '© 1998-forever Dale. This site is protected by tinfoil.'));
  },
});
