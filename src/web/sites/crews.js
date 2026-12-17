// The Crew app (phone home screen, and a tile in the browser): found or join a crew, run its members, its turf, its
// treasury and its wars. The rules and the network side are in src/crews.js; this is only the page. Online only.
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';
import * as C from '../../crews.js';
import { byId } from '../../turf.js';
import { fmtDist } from '../../util.js';
import { net } from '../../net.js';
import { STORY } from '../../story/mode.js';

let tab = 'crew', nm = '', tg = '', col = C.COLORS[5], payWho = '', payAmt = '', sure = '', sureAt = 0;
const RANK = ['Member', 'Officer', 'Leader'];
const left = (ms) => { const hr = Math.floor(ms / 3600000), m = Math.ceil((ms % 3600000) / 60000); return hr ? `${hr} h ${m} min` : `${m} min`; };
const tagEl = (k, c) => h('b.crTag', { style: { '--c': c || '#fff' } }, k);

if (!STORY) registerSite({
  id: 'crews', name: 'Crew', url: 'www.crews.qc', color: '#c62828', icon: '⚔️', group: 'Other',
  render(el, api) {
    C.setListener(() => api.rerender());
    const page = h('div.rk.cr'), list = h('div.rkList');
    const btn = (label, sub, on, off = false, cls = '') => h('button.rkBtn', { cls: cls + (off ? ' off' : ''), disabled: off, onclick: on }, h('span', label), sub ? h('em', sub) : null);
    const said = (p, ok) => p.then((e) => { if (e) api.note(e, true); else if (ok) api.note(ok); api.rerender(); });
    // asks twice for the ones you can't take back
    const twice = (key, label, sub, fn, ok) => btn(sure === key && Date.now() - sureAt < 6000 ? 'Press again to confirm' : label, sub, () => { if (sure === key && Date.now() - sureAt < 6000) { sure = ''; said(fn(), ok); } else { sure = key; sureAt = Date.now(); api.rerender(); } }, false, 'red');
    const my = C.mine(), id = C.myId(), r = C.myRank();
    page.append(h('header.rkHead',
      h('div', h('b.rkLogo', 'CREWS'), h('span.rkTag', 'Run with a crew. Hold turf. Go to war.')),
      h('div.rkStats', my ? h('span', h('small', 'Your crew'), `[${my.k}] ${my.n}`) : null, my ? h('span', h('small', 'Treasury'), money(+my.bk || 0)) : h('span', h('small', 'Bank'), money(api.bank())))));
    const done = () => { page.append(list, h('footer.rkFoot', 'Crews · Quad Cities')); el.append(page); return { dispose() { C.setListener(null); } }; };
    if (!C.online()) { list.append(h('p.rkNote', 'Crews only work when you play online.')); return done(); }
    if (C.avail === false) { list.append(h('p.rkNote', 'Crews are unavailable right now. Nothing has been charged.')); return done(); }
    if (!C.ready() || C.avail !== true) { list.append(h('p.rkNote', 'Loading...')); return done(); }
    const tabs = h('nav.rkTabs');
    const T = my ? [['crew', 'Crew'], ['turf', 'Turf'], ['war', 'War'], ['all', 'All crews']] : [['crew', 'Start a crew'], ['all', 'All crews']];
    if (!T.some(([k]) => k === tab)) tab = 'crew';
    for (const [k, label] of T) tabs.append(h('button', { cls: tab === k ? 'on' : '', onclick: () => { tab = k; api.rerender(); } }, label));
    page.append(tabs);
    const war = C.myWar();
    if (war?.active) list.append(h('section.rkJob', h('div', h('small', 'AT WAR'), h('h3', `vs [${C.crew(war.o)?.k}] ${C.crew(war.o)?.n}`), h('p', `${+war.w.sc || 0} - ${+(war.ow?.sc) || 0} · ${left(war.w.s + C.WAR_DUR - net.now())} left`))));

    if (tab === 'crew' && !my) {
      const inv = C.invites();
      if (inv.length) {
        list.append(h('h4.rkH', 'Invites'));
        for (const i of inv) list.append(h('div.rkRow', h('span', h('b', tagEl(i.k, i.c), ' ', i.n), h('em', `from ${i.by}`)), h('div.rkActs', btn('Join', '', () => said(C.accept(i.id), `You joined ${i.n}`), false, 'gold'), btn('No thanks', '', () => said(C.decline(i.id))))));
      }
      list.append(h('h4.rkH', 'Start a crew'));
      const name = h('input.ctAmt.crIn', { maxlength: '20', placeholder: 'Crew name', value: nm, 'aria-label': 'Crew name', oninput: (e) => { nm = e.target.value; } });
      const tag = h('input.ctAmt.crIn.crTagIn', { maxlength: '4', placeholder: 'TAG', value: tg, 'aria-label': 'Crew tag, 2 to 4 letters', oninput: (e) => { tg = e.target.value.toUpperCase(); e.target.value = tg; } });
      const sw = h('div.crCols', C.COLORS.map((c) => h('button.crCol', { cls: c === col ? 'on' : '', style: { background: c }, 'aria-label': 'Colour ' + c, onclick: () => { col = c; api.rerender(); } })));
      list.append(h('div.rkCard', name, tag, sw,
        h('div.rkActs', btn('Found the crew', `${money(C.FEE)} from your bank`, () => said(C.create(nm, tg, col).then((e) => { if (!e) { nm = tg = ''; } return e; }), 'Your crew is up'), false, 'gold')),
        h('p.rkNote', `Names are for good (3 to 20 letters, numbers and spaces). The tag shows by your name. Up to ${C.MAX_MEMBERS} members. You lead it; invite people who are online.`)));
    } else if (tab === 'crew') {
      const ms = C.members(id);
      list.append(h('div.rkCard', { style: { '--c': my.c } }, h('div.rkInfo', h('small', `${RANK[r]} · ${ms.length} / ${C.MAX_MEMBERS} members · ${C.zonesOf(id).length} zones`), h('h3', tagEl(my.k, my.c), ' ', my.n))));
      for (const m of ms) {
        const acts = [];
        if (r === 2 && m.uid !== net.uid) {
          acts.push(btn(m.r === 1 ? 'Make member' : 'Make officer', '', () => said(C.setRank(m.uid, m.r === 1 ? 0 : 1))));
          if (m.r === 0) acts.push(btn(m.p ? 'Stop captures' : 'Allow captures', 'Starting turf captures', () => said(C.setCap(m.uid, !m.p))));
          acts.push(twice('lead' + m.uid, 'Make leader', 'You become an officer', () => C.handOver(m.uid), `${m.n} leads the crew now`));
        }
        if (r >= 1 && r > m.r && m.uid !== net.uid) acts.push(twice('kick' + m.uid, 'Kick', '', () => C.kick(m.uid), `${m.n} is out`));
        list.append(h('div.rkRow', h('span', h('b', m.n, m.uid === net.uid ? ' (you)' : ''), h('em', [RANK[m.r], m.p && m.r === 0 ? 'can capture' : '', m.on ? 'online' : 'offline'].filter(Boolean).join(' · '))), acts.length ? h('div.rkActs', acts) : null));
      }
      if (r >= 1) {
        const free = Object.entries(net.players).filter(([u, p]) => u !== net.uid && p && !C.crewIdOf(u));
        list.append(h('h4.rkH', 'Invite someone online'));
        if (!free.length) list.append(h('p.rkNote', 'Nobody online without a crew right now.'));
        else list.append(h('div.ctPeople', free.map(([u, p]) => h('button.ctWho', { onclick: () => said(C.invite(u), `Invite sent to ${String(p.n || 'them').slice(0, 16)}`) }, String(p.n || 'Player').slice(0, 16)))));
      }
      if (r === 2) {
        list.append(h('h4.rkH', 'Treasury'));
        const amt = h('input.ctAmt', { type: 'number', min: '1', step: '100', placeholder: '0', inputmode: 'numeric', value: payAmt, 'aria-label': 'Amount', oninput: (e) => { payAmt = e.target.value; } });
        list.append(h('div.rkCard', h('p.rkNote', `${money(+my.bk || 0)} in the treasury. Turf pays ${money(C.RATE)} a minute per zone into it; a war won takes ${Math.round(C.SPOILS * 100)}% of the loser's.`),
          h('div.ctPeople', ms.map((m) => h('button.ctWho', { cls: payWho === m.uid ? 'on' : '', onclick: () => { payWho = m.uid; api.rerender(); } }, m.n))), h('div.ctAmtRow', h('span', '$'), amt),
          h('div.rkActs', btn('Pay out', 'To their bank', () => said(C.payOut(payWho, payAmt).then((e) => { if (!e) payAmt = ''; return e; }), 'Paid'), !payWho, 'gold'))));
        list.append(h('h4.rkH', 'Look'));
        const tag = h('input.ctAmt.crIn.crTagIn', { maxlength: '4', value: tg || my.k, 'aria-label': 'Crew tag', oninput: (e) => { tg = e.target.value.toUpperCase(); e.target.value = tg; } });
        list.append(h('div.rkCard', tag, h('div.crCols', C.COLORS.map((c) => h('button.crCol', { cls: c === (col || my.c) ? 'on' : '', style: { background: c }, 'aria-label': 'Colour ' + c, onclick: () => { col = c; api.rerender(); } }))),
          h('div.rkActs', btn('Save tag and colour', '', () => said(C.setLook(tg || my.k, col || my.c), 'Saved')))));
      }
      list.append(h('div.rkActs', r === 2 ? twice('disband', 'Disband the crew', 'Its turf goes free; the treasury is lost', () => C.disband(), 'Crew disbanded') : twice('leave', 'Leave the crew', '', () => C.leave(), 'You left')));
    } else if (tab === 'turf') {
      const here = C.zoneHere(), block = C.captureBlock(), me = api.ctx?.player?.() || { x: 0, z: 0 };
      list.append(h('div.rkCard', h('div.rkInfo', h('small', here ? 'YOU ARE IN' : 'NOT IN A ZONE'), h('h3', here ? here.name : 'Find a zone on the pause map (TURF view)'), here ? h('p', C.turfOf(here.id) ? `Held by [${C.crew(C.turfOf(here.id)).k}] ${C.crew(C.turfOf(here.id)).n}` : 'Unclaimed') : null),
        h('div.rkActs', btn('Start capturing', block || 'Stand in the zone with your crew', () => said(C.startCapture(), 'Capture started: stay in the zone'), !!block, 'gold'))));
      list.append(h('p.rkNote', `Your crew holds ${C.zonesOf(id).length} of ${C.turfCap(id)} zones (1 for every ${C.PER_ZONE} members, at most ${C.MAX_TURF}; a war isn't capped). You need turf of your own to declare war. A capture fills while your crew is in the zone (about ${Math.round(C.CAP_TIME / 60 * 10) / 10} min alone, faster together) and stalls while anyone from another crew is in it. Held turf can only be taken by a crew at war with its holder.`));
      const mineZ = C.zonesOf(id);
      if (mineZ.length) list.append(h('h4.rkH', 'Your turf'));
      for (const z of mineZ.map((k) => byId.get(k)).filter(Boolean)) list.append(h('div.rkRow', h('span', h('b', z.name), h('em', `${fmtDist(Math.hypot(z.x - me.x, z.z - me.z))} away`)), btn('GPS', '', () => { C.gps(z.x, z.z); api.note(`Waypoint set: ${z.name}`); })));
    } else if (tab === 'war') {
      if (war?.active) {
        list.append(h('p.rkNote', `Kills on their members score ${C.KILL_PTS}, a zone taken from them ${C.TURF_PTS}. Their turf is yours just by holding it. Lose all your turf and your crew surrenders. When the war ends the winner takes ${Math.round(C.SPOILS * 100)}% of the loser's treasury.`));
        if (r >= 1) list.append(h('div.rkActs', twice('surr', 'Surrender', 'They win the war now', () => C.surrender(), 'Your crew surrendered')));
      } else {
        list.append(h('p.rkNote', `A war lasts 24 hours. Pick a crew that holds turf and has a member online and playing. ${money(C.WAR_FEE)} from your bank, and your crew can declare once every ${C.WAR_GAP / 3600000} hours.`));
        for (const c of C.list().filter((c) => c.id !== id)) {
          const b = C.warBlock(c.id);
          list.append(h('div.rkRow', h('span', h('b', tagEl(c.k, c.c), ' ', c.n), h('em', `${c.zones} zones · ${c.mc} members · ${c.on} online${c.war ? ' · at war' : ''}`)), r >= 1 ? twice('war' + c.id, 'Declare war', b || money(C.WAR_FEE), () => C.declareWar(c.id), `War declared on ${c.n}`) : null));
        }
      }
    } else {
      const all = C.list();
      if (!all.length) list.append(h('p.rkNote', 'No crews yet. Start one.'));
      for (const c of all) list.append(h('div.rkRow', h('span', h('b', tagEl(c.k, c.c), ' ', c.n, c.id === id ? ' (yours)' : ''), h('em', `${c.zones} zones · ${c.mc} members · ${c.on} online${c.war ? ` · at war with ${C.crew(c.war.o)?.n || 'a crew'}` : ''}`))));
    }
    return done();
  },
});
