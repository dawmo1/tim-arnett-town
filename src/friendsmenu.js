// The interaction menu's Friends section (I > Friends; src/imenu.js addSection): your friends with where they are or
// when they were last on (a waypoint to one in the world, a text, remove), friend requests to accept or decline, add
// someone who's online, and the phone's Friends site. Online with an account only. main.js hands it the same few game
// functions the rest of the menu uses (initFriendsMenu).
import * as imenu from './imenu.js';
import * as friends from './friends.js';
import * as blocks from './blocks.js';
import { fmtDist } from './util.js';

let sure = '', sureT = 0; // (removing a friend asks twice)

export function initFriendsMenu(c) {
  const dist = (m) => (m == null ? 'Far away' : fmtDist(m));
  const say = (err, ok) => c.flash(err || ok);
  const friendMenu = (f) => {
    const p = c.players().find((x) => x.uid === f.uid);
    return [
      p && p.x != null ? { label: 'Set a waypoint to them', sub: dist(p.dist), act: () => { c.waypoint(p.x, p.z); c.flash(`Waypoint set: ${f.n}`); imenu.close(); } } : null,
      { label: 'Send a text', act: () => { imenu.close(); c.text(f.uid, f.n); } },
      sure === f.uid && Date.now() - sureT < 5000
        ? { label: `Remove ${f.n}? Pick again`, act: async () => { sure = ''; say(await friends.remove(f.uid), `${f.n} is off your friends list`); return 'keep'; } }
        : { label: 'Remove friend', sub: 'Asks once more first', act: () => { sure = f.uid; sureT = Date.now(); return 'keep'; } },
    ].filter(Boolean);
  };
  const items = () => {
    const out = [];
    for (const r of friends.requests()) out.push({ label: r.n, sub: 'Wants to be friends', right: 'NEW', items: () => [
      { label: 'Accept', act: async () => { say(await friends.accept(r.uid), `You and ${r.n} are friends now`); return 'keep'; } },
      { label: 'Decline', act: async () => { say(await friends.decline(r.uid), 'Request declined'); return 'keep'; } },
    ] });
    const L = friends.list();
    for (const f of L) out.push({ label: f.n, sub: f.line, right: f.online ? (f.playing ? 'ON' : 'MENU') : '', dim: !f.online, items: () => friendMenu(f) });
    if (!L.length && !out.length) out.push({ label: 'No friends yet', sub: 'Add someone below, or by name on the Friends site', dim: true });
    out.push({ label: 'Add someone online', items: () => {
      const ps = c.players().filter((p) => !friends.isFriend(p.uid) && !blocks.has(p.uid));
      if (!ps.length) return [{ label: 'Nobody new online', dim: true }];
      return ps.map((p) => ({ label: p.name, sub: friends.sentTo(p.uid) ? 'Asked' : friends.askedBy(p.uid) ? 'Asked you: accept' : p.dist != null ? dist(p.dist) : 'Far away',
        act: async () => { if (friends.sentTo(p.uid)) return 'keep'; say(await friends.request(p.uid, p.name), friends.askedBy(p.uid) ? `You and ${p.name} are friends now` : `Friend request sent to ${p.name}`); return 'keep'; } }));
    } });
    out.push({ label: 'Open the Friends site', sub: 'Add by name, requests you sent', act: () => { imenu.close(); c.openWeb('friends'); } });
    return out;
  };
  imenu.addSection({
    id: 'friends', label: 'Friends', order: 72, show: () => friends.canUse(), items,
    sub: () => { const on = friends.list().filter((f) => f.online).length, rq = friends.requests().length; return [on ? `${on} online` : 'Nobody online', rq ? `${rq} request${rq > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · '); },
    right: () => (friends.requests().length ? String(friends.requests().length) : ''),
  });
}
