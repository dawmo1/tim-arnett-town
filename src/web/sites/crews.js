// The Crew app (phone home screen, and a tile in the browser): found or join a crew, run its members, its turf, its
// treasury and its wars. The rules and the network side are in src/crews.js; this is only the page. Online only.
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';
import * as C from '../../crews.js';
import * as CB from '../../crewbiz.js';
import * as BK from '../../heist.js';
import * as CH from '../../cheist.js'; // the casino heist (The Lucky Arnett)
import { byId } from '../../turf.js';
import { fmtDist } from '../../util.js';
import { net } from '../../net.js';
import { STORY } from '../../story/mode.js';
import { bizJob } from '../../events/biz.js';
import { cancelJob } from '../../biz.js';

let stmt = null, stmtFor = ''; // the treasury statement, while it's open
let tab = 'crew', nm = '', tg = '', rnm = '', dep = '', shm = '', col = C.COLORS[5], payWho = '', payAmt = '', sure = '', sureAt = 0;
const RANK = ['Member', 'Officer', 'Leader'];
const left = (ms) => { const hr = Math.floor(ms / 3600000), m = Math.ceil((ms % 3600000) / 60000); return hr ? `${hr} h ${m} min` : `${m} min`; };
const tagEl = (k, c) => h('b.crTag', { style: { '--c': c || '#fff' } }, k);

if (!STORY) registerSite({
  id: 'crews', name: 'Crew', url: 'www.crews.qc', color: '#c62828', icon: '⚔️', group: 'Other',
  render(el, api) {
    C.setListener(() => api.rerender()); BK.setListener(() => api.rerender()); CH.setListener(() => api.rerender());
    const page = h('div.rk.cr'), list = h('div.rkList');
    const btn = (label, sub, on, off = false, cls = '') => h('button.rkBtn', { cls: cls + (off ? ' off' : ''), disabled: off, onclick: on }, h('span', label), sub ? h('em', sub) : null);
    const said = (p, ok) => p.then((e) => { if (e) api.note(e, true); else if (ok) api.note(ok); api.rerender(); });
    // asks twice for the ones you can't take back
    const twice = (key, label, sub, fn, ok) => btn(sure === key && Date.now() - sureAt < 6000 ? 'Press again to confirm' : label, sub, () => { if (sure === key && Date.now() - sureAt < 6000) { sure = ''; said(fn(), ok); } else { sure = key; sureAt = Date.now(); api.rerender(); } }, false, 'red');
    const my = C.mine(), id = C.myId(), r = C.myRank();
    page.append(h('header.rkHead',
      h('div', h('b.rkLogo', 'CREWS'), h('span.rkTag', 'Run with a crew. Hold turf. Go to war.')),
      h('div.rkStats', my ? h('span', h('small', 'Your crew'), `[${my.k}] ${my.n}`) : null, my ? h('span', h('small', 'Treasury'), money(+my.bk || 0)) : h('span', h('small', 'Bank'), money(api.bank())))));
    const done = () => { page.append(list, h('footer.rkFoot', 'Crews · Quad Cities')); el.append(page); return { dispose() { C.setListener(null); BK.setListener(null); CH.setListener(null); } }; };
    if (!C.online()) { list.append(h('p.rkNote', 'Crews only work when you play online.')); return done(); }
    if (C.avail === false) { list.append(h('p.rkNote', 'Crews are unavailable right now. Nothing has been charged.')); return done(); }
    if (!C.ready() || C.avail !== true) { list.append(h('p.rkNote', 'Loading...')); return done(); }
    const tabs = h('nav.rkTabs');
    const T = my ? [['crew', 'Crew'], ['heist', BK.running() || CH.running() ? 'Heist ●' : 'Heists'], ['biz', 'Business'], ['turf', 'Turf'], ['war', 'War'], ['allies', C.allyRequests().length && r === 2 ? `Allies (${C.allyRequests().length})` : 'Allies'], ['all', 'All crews']] : [['crew', 'Start a crew'], ['all', 'All crews']];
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
      if (my.sh?.m) list.append(h('div.rkCard.crShout', { style: { '--c': my.c } }, h('small', `Message from ${String(my.sh.n || 'the leader').slice(0, 16)}${typeof my.sh.t === 'number' ? ' · ' + new Date(my.sh.t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''}`), h('p', String(my.sh.m))));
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
      list.append(h('h4.rkH', 'Crew settings'));
      list.append(h('div.rkCard', C.SETTINGS.map(([k, label, sub]) => { const on = C.setting(k); return h('div.rkRow', h('span', h('b', label), h('em', sub)), r === 2 ? btn(on ? 'Allowed' : 'Off', on ? 'Tap to turn off' : 'Tap to allow', () => said(C.setSetting(k, !on), `${label}: ${on ? 'off' : 'allowed'}`), false, on ? 'gold' : '') : h('em', on ? 'Allowed' : 'Off')); }),
        r === 2 ? null : h('p.rkNote', 'Only the leader changes these.')));
      if (r === 2) {
        list.append(h('h4.rkH', 'Message to the crew'));
        const sm = h('textarea.ctAmt.crIn.crShoutIn', { maxlength: String(C.SHOUT_MAX), rows: '3', placeholder: 'Everyone in the crew gets it once, when they come online', 'aria-label': 'Message to the crew', oninput: (e) => { shm = e.target.value; } }, shm);
        list.append(h('div.rkCard', sm, h('div.rkActs', btn('Post it', my.sh?.m ? 'Replaces the last one' : 'Every member is told once', () => said(C.shout(shm).then((e) => { if (!e) shm = ''; return e; }), 'Posted'), false, 'gold'))));
      }
      if (r >= 1) {
        list.append(h('h4.rkH', r === 2 ? 'Treasury' : 'Put money in'));
        const da = h('input.ctAmt', { type: 'number', min: '1', step: '100', placeholder: '0', inputmode: 'numeric', value: dep, 'aria-label': 'Amount to put in', oninput: (e) => { dep = e.target.value; } });
        list.append(h('div.rkCard', h('p.rkNote', `${money(+my.bk || 0)} in the treasury. Put money in from your bank (${money(api.bank())}).`), h('div.ctAmtRow', h('span', '$'), da),
          h('div.rkActs', btn('Put it in', 'From your bank', () => said(C.deposit(dep).then((e) => { if (!e) dep = ''; return e; }), 'Money put in'), false, 'gold'))));
      }
      list.append(h('div.rkActs', btn(stmt ? 'Hide the treasury statement' : 'Treasury statement', 'Who put in or took out what', () => { if (stmt) { stmt = null; api.rerender(); return; } stmt = []; C.statement().then((s) => { stmt = s; stmtFor = C.myId(); api.rerender(); }, () => { stmt = null; api.note("Couldn't load it. Try again", true); }); })));
      if (stmt && stmtFor === id) {
        if (!stmt.length) list.append(h('p.rkNote', 'Nothing in the last two weeks.'));
        for (const s of stmt) list.append(h('div.rkRow', h('span', h('b', String(s.w)), h('em', `${s.w === 'Turf income' ? '' : String(s.n || '') + ' · '}${new Date(+s.t || 0).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`)), h('strong', { style: { color: s.a < 0 ? '#ff8a80' : '#7cf29a' } }, `${s.a < 0 ? '-' : '+'}${money(Math.abs(+s.a || 0))}`)));
      }
      if (r === 2) {
        list.append(h('h4.rkH', 'Pay out'));
        const amt = h('input.ctAmt', { type: 'number', min: '1', step: '100', placeholder: '0', inputmode: 'numeric', value: payAmt, 'aria-label': 'Amount', oninput: (e) => { payAmt = e.target.value; } });
        list.append(h('div.rkCard', h('p.rkNote', `${money(+my.bk || 0)} in the treasury. Turf pays ${money(C.RATE)} a minute per zone into it; a war won takes ${Math.round(C.SPOILS_MIN * 100)}-${Math.round(C.SPOILS * 100)}% of the loser's, by the zones taken.`),
          h('div.ctPeople', ms.map((m) => h('button.ctWho', { cls: payWho === m.uid ? 'on' : '', onclick: () => { payWho = m.uid; api.rerender(); } }, m.n))), h('div.ctAmtRow', h('span', '$'), amt),
          h('div.rkActs', btn('Pay out', 'To their bank', () => said(C.payOut(payWho, payAmt).then((e) => { if (!e) payAmt = ''; return e; }), 'Paid'), !payWho, 'gold'))));
        list.append(h('h4.rkH', 'Look'));
        const tag = h('input.ctAmt.crIn.crTagIn', { maxlength: '4', value: tg || my.k, 'aria-label': 'Crew tag', oninput: (e) => { tg = e.target.value.toUpperCase(); e.target.value = tg; } });
        list.append(h('div.rkCard', tag, h('div.crCols', C.COLORS.map((c) => h('button.crCol', { cls: c === (col || my.c) ? 'on' : '', style: { background: c }, 'aria-label': 'Colour ' + c, onclick: () => { col = c; api.rerender(); } }))),
          h('div.rkActs', btn('Save tag and colour', '', () => said(C.setLook(tg || my.k, col || my.c), 'Saved')))));
        list.append(h('h4.rkH', 'Name'));
        const rn = h('input.ctAmt.crIn', { maxlength: '20', value: rnm, placeholder: my.n, 'aria-label': 'New crew name', oninput: (e) => { rnm = e.target.value; } });
        list.append(h('div.rkCard', h('p.rkNote', `Renaming the crew costs ${money(C.RENAME_FEE)} from your bank, once an hour at most.`), rn,
          h('div.rkActs', twice('rename', 'Rename the crew', money(C.RENAME_FEE), () => C.rename(rnm).then((e) => { if (!e) rnm = ''; return e; }), 'Crew renamed'))));
      }
      list.append(h('div.rkActs', r === 2 ? twice('disband', 'Disband the crew', 'Its turf goes free; the treasury is lost', () => C.disband(), 'Crew disbanded') : twice('leave', 'Leave the crew', '', () => C.leave(), 'You left')));
    } else if (tab === 'heist') {
      heistPage(list, btn, said, twice, api, r);
    } else if (tab === 'biz') {
      bizPage(list, btn, said, twice, api, r);
    } else if (tab === 'turf') {
      const here = C.zoneHere(), block = C.captureBlock(), me = api.ctx?.player?.() || { x: 0, z: 0 };
      list.append(h('div.rkCard', h('div.rkInfo', h('small', here ? 'YOU ARE IN' : 'NOT IN A ZONE'), h('h3', here ? here.name : 'Find a zone on the pause map (TURF view)'), here ? h('p', C.turfOf(here.id) ? `Held by [${C.crew(C.turfOf(here.id)).k}] ${C.crew(C.turfOf(here.id)).n}` : 'Unclaimed') : null),
        h('div.rkActs', btn('Start capturing', block || 'Stand in the zone with your crew', () => said(C.startCapture(), 'Capture started: stay in the zone'), !!block, 'gold'))));
      list.append(h('p.rkNote', `Your crew holds ${C.zonesOf(id).length} of ${C.turfCap(id)} zones (1 for every ${C.PER_ZONE} members, at most ${C.MAX_TURF}; in a war you can take zones past it, but once the war is over the newest ones go free until you're back at the cap). You need turf of your own to declare war. A capture fills while your crew is in the zone (about ${Math.round(C.CAP_TIME / 60 * 10) / 10} min alone, faster together) and stalls while anyone from another crew is in it. Held turf can only be taken by a crew at war with its holder.`));
      const mineZ = C.zonesOf(id);
      if (mineZ.length) list.append(h('h4.rkH', 'Your turf'));
      for (const z of mineZ.map((k) => byId.get(k)).filter(Boolean)) list.append(h('div.rkRow', h('span', h('b', z.name), h('em', `${fmtDist(Math.hypot(z.x - me.x, z.z - me.z))} away`)), btn('GPS', '', () => { C.gps(z.ax, z.az); api.note(`Waypoint set: ${z.name}`); })));
    } else if (tab === 'allies') {
      const al = C.alliesOf(id), req = C.allyRequests();
      list.append(h('p.rkNote', `Up to ${C.MAX_ALLIES} allied crews. Allies show on your map, can't be declared war on and don't stall each other's captures. Your crew's settings (friendly fire, contracts, car theft) only cover crewmates: to everything else allies are like anyone. The leader makes and ends alliances.`));
      if (req.length) {
        list.append(h('h4.rkH', 'Requests'));
        for (const q of req) { const c = C.crew(q.id); list.append(h('div.rkRow', h('span', h('b', tagEl(c.k, c.c), ' ', c.n), h('em', `${C.memberCount(q.id)} members · ${C.zonesOf(q.id).length} zones`)), r === 2 ? h('div.rkActs', btn('Accept', '', () => said(C.acceptAlly(q.id), `Allied with ${c.n}`), false, 'gold'), btn('Decline', '', () => said(C.declineAlly(q.id), 'Declined'))) : h('em', 'Your leader answers'))); }
      }
      list.append(h('h4.rkH', `Allies (${al.length} / ${C.MAX_ALLIES})`));
      if (!al.length) list.append(h('p.rkNote', 'No allies yet.'));
      for (const a of al) { const c = C.crew(a); list.append(h('div.rkRow', h('span', h('b', tagEl(c.k, c.c), ' ', c.n), h('em', `${C.memberCount(a)} members · ${C.playingNow(a)} playing`)), r === 2 ? twice('unal' + a, 'End alliance', '', () => C.breakAlly(a), 'Alliance ended') : null)); }
      if (r === 2 && al.length < C.MAX_ALLIES) {
        list.append(h('h4.rkH', 'Ask a crew'));
        for (const c of C.list().filter((c) => c.id !== id && !al.includes(c.id))) { const b = C.allyBlock(c.id); list.append(h('div.rkRow', h('span', h('b', tagEl(c.k, c.c), ' ', c.n), h('em', `${c.mc} members · ${c.zones} zones`)), btn('Ask to ally', b || 'Goes to their leader', () => said(C.askAlly(c.id), 'Request sent to their leader'), !!b))); }
      }
    } else if (tab === 'war') {
      if (war?.active) {
        list.append(h('p.rkNote', `Kills on their members score ${C.KILL_PTS}, a zone taken from them ${C.TURF_PTS}. Their turf is yours just by holding it. A crew's last zone is safe for the first ${C.LAST_LOCK / 3600000} hours, and while none of them are online; lose it after that and your crew surrenders. The winner takes ${Math.round(C.SPOILS * 100)}% of the loser's treasury for a full sweep, otherwise a share by the zones taken (at least ${Math.round(C.SPOILS_MIN * 100)}%).`));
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

// the Business tab: the crew's businesses (src/crewbiz.js), one of each kind
const hm = (ms) => { if (ms <= 0) return 'overdue'; const d = Math.floor(ms / 86400000), hr = Math.floor((ms % 86400000) / 3600000), m = Math.floor((ms % 3600000) / 60000); return d ? `${d} d ${hr} h` : hr ? `${hr} h ${m} min` : `${m} min`; };
const meter = (label, n, cap, color, note = '') => h('div.cbMeter', h('div.cbMeterTop', h('span', label), h('b', note || `${Math.floor(n)} / ${cap}`)), h('div.cbBar', h('i', { style: { width: `${Math.max(0, Math.min(100, (n / cap) * 100))}%`, background: color } })));
// the bank heist (src/heist.js): setups, the plan, the crew and their cuts, launch, and how the job's going
// Two jobs share the page: a chooser at the top (a job that's on is picked for you), then that job's own text (HEISTS).
let heistWhich = 'bank';
const HEISTS = {
  bank: { M: BK, small: 'THE BIG ONE', title: 'Davenport Bank Vault', place: 'Davenport Bank', town: 'Davenport', setupPre: 'heist',
    about: () => `2 to ${BK.MAX_CREW} of the crew take the vault under the Davenport Bank on 3rd St. ${money(BK.TROLLEY.l * 8)} to ${money(BK.MAX_TAKE)} in eight trolleys, carried out in bags to a drop-off once the police are lost. Once every 4 hours.`,
    alert: 'The bank is on alert after your last job.', go: 'The heist is on: get to the bank',
    quiet: 'Cut the power, slip past the guards, 2 stars · $70k a trolley', loud: 'Storm it, hold the hostages, fight SWAT, 4 stars · $60k a trolley',
    tip: 'Quiet goes loud if a guard or camera spots you, or a shot is fired. Scouting the bank shows the guards on your map and the cameras\' view on the floor.' },
  casino: { M: CH, small: 'THE BIGGER ONE', title: 'The Lucky Arnett Vault', place: 'The Lucky Arnett', town: 'Bettendorf', setupPre: 'cheist',
    about: () => `2 to ${CH.MAX_CREW} of the crew hit the vault under The Lucky Arnett casino in Bettendorf: through the staff door, past the security room and the laser curtain, into a vault of cash carts, the counting room, gold and the Golden Horseshoe itself. ${money(CH.MIN_TAKE)} to ${money(CH.MAX_TAKE)}, out by boat. Once every 4 hours.`,
    alert: 'The casino is on alert after your last job.', go: 'The heist is on: get to The Lucky Arnett',
    quiet: 'Stolen keycard, hack the cameras, two-person vault swipe, 2 stars · the full take',
    loud: 'Breach charge, thermal charges on the vault, 4 stars · about 15% less',
    tip: 'Quiet goes loud if a guard, a camera or the laser curtain catches you, or a shot is fired. The vault opens with two keycard swipes at once, so quiet needs two of you at the readers. Hack the security room first or the Golden Horseshoe trips the alarm.' },
};
function heistPage(list, btn, said, twice, api, r) {
  if (BK.running()) heistWhich = 'bank'; else if (CH.running()) heistWhich = 'casino';
  const D = HEISTS[heistWhich], HS = D.M;
  if (!BK.running() && !CH.running()) list.append(h('div.rkActs', ['bank', 'casino'].map((k) => btn((heistWhich === k ? '● ' : '') + HEISTS[k].title, HEISTS[k].town, () => { heistWhich = k; api.rerender(); }, false, heistWhich === k ? 'gold' : ''))));
  if (HS.avail === false) { list.append(h('p.rkNote', 'Heists are unavailable right now.')); return; }
  if (!HS.ready() || HS.avail !== true) { list.append(h('p.rkNote', 'Loading...')); return; }
  const f = HS.fin(), on = HS.running(f), mineIn = HS.inJob(f), my = C.mine(), q = HS.approach();
  list.append(h('div.rkCard.hsTop', h('div.rkInfo', h('small', D.small), h('h3', D.title),
    h('p', D.about()))));
  if (on) {
    const crew = Object.entries(f.p || {}).map(([u, n]) => `${n}${(f.c || {})[u] !== undefined ? ` (${f.c[u]}%)` : ''}`).join(', ');
    list.append(h('section.rkJob', h('div', h('small', f.a === 'l' || f.al ? 'HEIST ON · LOUD' : 'HEIST ON · QUIET'), h('h3', HS.status()), h('p', `Crew: ${crew} · treasury ${f.tr || 0}%`),
      h('div.rkActs', btn('GPS there', mineIn ? 'Follow the mission line' : 'You are not in this one', () => { HS.gpsBank(); api.note(`Waypoint set: ${D.place}`); }),
        r >= 1 ? twice('habort', 'Call it off', 'It counts as a failed try', () => HS.abort(), 'Heist called off') : null))));
    return;
  }
  // a setup you're running: what it is, and a way out (a drill job whose police you can't lose shouldn't need dying)
  const sj = bizJob.ev && String(bizJob.ev.id || '').startsWith(D.setupPre) && !bizJob.ev.done ? bizJob.ev : null;
  if (sj) list.append(h('section.rkJob', h('div', h('small', 'SETUP ON'), h('h3', sj.label || 'Heist setup'), h('p', String(sj.line || '').replace(/\*/g, '')),
    h('div.rkActs', twice('hsetup', 'Call it off', 'You can start it again', () => cancelJob() || '', 'Setup called off')))));
  const x = f?.x; // the last one
  if (x && net.now() - (+x.t || 0) < 6 * 3600000) list.append(h('p.rkNote', x.k === 'ok' ? `Last job: ${money(+x.tot || 0)} taken.` : `Last try failed: ${String(x.why || '').slice(0, 80)}`));
  const cd = HS.cooldownLeft(), rt = HS.retryLeft();
  if (cd > 0) list.append(h('p.cbAlert', `${D.alert} Next one in ${HS.hm(cd)}.`));
  else if (rt > 0) list.append(h('p.cbAlert', `Lie low after the failed try: ${HS.hm(rt)}. The setups are kept.`));
  // setups
  list.append(h('h4.rkH', `Setups (${HS.SETUPS.filter((s) => HS.setupDone(s.k)).length} / 3)`));
  for (const st of HS.SETUPS) {
    const d = HS.rec().s?.[st.k], bad = HS.setupBlock(st.k);
    list.append(h('div.rkRow', h('span', h('b', (d ? '✓ ' : '') + st.name), h('em', d ? `Done by ${String(d.n || 'a crewmate').slice(0, 16)}` : st.what)),
      d ? null : btn('Start', bad || 'Anyone in the crew', () => said(HS.startSetup(st.k), `${st.name}: follow the mission line`), !!bad, 'gold')));
  }
  // the approach
  list.append(h('h4.rkH', 'Approach'));
  const ap = (k, label, sub) => btn((q === k ? '● ' : '') + label, sub, () => { if (q !== k) said(HS.setApproach(k)); }, r < 1, q === k ? 'gold' : ''); // (the picked one stays bright, not greyed out)
  list.append(h('div.rkCard', h('div.rkActs', ap('q', 'Quiet', D.quiet), ap('l', 'Loud', D.loud)),
    h('p.rkNote', r < 1 ? 'The leader or an officer picks the approach.' : D.tip)));
  // the crew and the cuts
  const ready = HS.readyList(), cuts = HS.cutsFor(ready), tr = HS.treasury(), raw = HS.rec().c || {};
  list.append(h('h4.rkH', `The crew (${ready.length} / ${HS.MAX_CREW} ready)`));
  const card = h('div.rkCard');
  if (!ready.length) card.append(h('p.rkNote', `Nobody is ready. Ready up below: it lasts 10 minutes and needs you to be playing. ${HS.MIN_CREW} to ${HS.MAX_CREW} go.`));
  for (const p of ready) {
    const step = (d) => said(HS.setCut(p.uid, Math.max(0, Math.min(100, (typeof raw[p.uid] === 'number' ? raw[p.uid] : cuts[p.uid]) + d))));
    card.append(h('div.rkRow', h('span', h('b', p.n), h('em', `${cuts[p.uid] || 0}% · about ${money((HS.MAX_TAKE * (cuts[p.uid] || 0)) / 100)} on a full take`)),
      r === 2 ? h('div.rkActs', btn('−5%', '', () => step(-5)), btn('+5%', '', () => step(5))) : null));
  }
  card.append(h('div.rkRow', h('span', h('b', 'Crew treasury'), h('em', `${tr}% · about ${money((HS.MAX_TAKE * tr) / 100)} on a full take`)),
    r === 2 ? h('div.rkActs', btn('−5%', '', () => said(HS.setTreasury(tr - 5)), tr <= 0), btn('+5%', '', () => said(HS.setTreasury(tr + 5)), tr >= HS.MAX_TREASURY)) : null));
  card.append(h('p.rkNote', r === 2 ? `You set the cuts: they're scaled to fill what the treasury leaves (up to ${HS.MAX_TREASURY}% to the treasury). Everyone's cut goes straight into their own bank when the job's done.` : 'The leader sets the cuts. Your cut goes straight into your bank when the job is done.'));
  list.append(card);
  const isR = HS.isReady(), lb = HS.launchBlock();
  list.append(h('div.rkActs', btn(isR ? 'Not ready' : 'Ready up', isR ? 'You are in the next job' : 'For 10 minutes', () => said(HS.setReady(!isR), isR ? '' : 'You are ready'), false, isR ? '' : 'gold'),
    r >= 1 ? btn('Launch the heist', lb || `${ready.length} going · ${q === 'l' ? 'loud' : 'quiet'}`, () => said(HS.launch(), D.go), !!lb, 'gold') : null));
}
function bizPage(list, btn, said, twice, api, r) {
  if (CB.avail === false) { list.append(h('p.rkNote', 'Crew businesses are unavailable right now. Nothing has been charged.')); return; }
  if (!CB.ready() || CB.avail !== true) { list.append(h('p.rkNote', 'Loading...')); return; }
  const my = C.mine();
  list.append(h('p.rkNote', `Bigger operations run by the whole crew. The leader buys them from the treasury (${money(+my.bk || 0)}) and every sale goes back into it. Anyone in the crew who does a job for one gets a bonus. They make stock while someone in the crew is online, cost upkeep every day, draw police raids as the heat builds, and crews at war with you can raid them.`));
  const job = CB.myJob();
  for (const k of CB.ORDER) {
    const K = CB.KINDS[k], b = CB.mineOf(k);
    if (!b) {
      list.append(h('h4.rkH', K.name));
      const batch = K.cap * K.unit, hrs = (K.cap * K.secs) / 3600;
      list.append(h('div.rkCard', h('p.rkNote', `${money(K.price)} from the treasury, ${money(K.upkeep)} a day upkeep. Makes ${K.product}: up to ${K.cap} units worth ${money(batch)} a full batch (about ${Math.round(hrs * 10) / 10} h of making it, supplies ${money(K.cap * K.supc)}).`),
        r === 2 ? h('div.rkActs', CB.SPOTS.filter((sp) => sp.k === k).map((sp) => { const bad = CB.buyBlock(k, sp.id); return twice('buy' + sp.id, sp.name, bad || `${sp.area} · ${money(K.price)}`, () => CB.buy(k, sp.id), `${K.name} is up and running`); })) : h('p.rkNote', 'Your leader can start one from the treasury.')));
      continue;
    }
    const sp = CB.spotById(b.b), left = CB.upkeepLeft(b), stock = Math.floor(+b.s || 0);
    list.append(h('h4.rkH', `${K.name} · ${sp?.name || ''}`));
    const card = h('div.rkCard', { style: { '--c': K.color } });
    if (CB.raidOn(b)) card.append(h('p.cbAlert', 'POLICE RAID: get someone from the crew to the door before it lands, or half the stock is seized.'));
    card.append(meter('Stock', stock, K.cap, K.color, `${stock} / ${K.cap} · ${money(CB.value(k, stock))}`), meter('Supplies', +b.sp || 0, K.cap, '#90a4ae'), meter('Heat', +b.h || 0, 100, (+b.h || 0) >= CB.HEAT_RAID ? '#e53935' : '#ffb300', `${Math.round(+b.h || 0)}%`));
    card.append(h('p.rkNote', left > 0 ? `Upkeep paid for ${hm(left)} (${money(K.upkeep)} a day, taken from the treasury when it's due).` : `Upkeep unpaid: production has stopped. ${money(K.upkeep)} gets it going again.`));
    const acts = [btn('GPS', sp?.area || '', () => { CB.gps(sp.x, sp.z); api.note(`Waypoint set: ${sp.name}`); })];
    if (CB.saleOn(b)) {
      const sl = Object.entries(b.sl || {});
      card.append(h('p.rkNote', `${K.sell}: ${sl.length} ${K.what}${sl.length === 1 ? '' : 's'} still to deliver, ${hm(CB.SALE_TTL - (net.now() - (+b.ot || net.now())))} left.`));
      for (const [i, s] of sl) {
        const who = s.u ? (C.mine()?.m?.[s.u]?.n || 'Someone') : '';
        const bad = CB.claimBlock(k, i);
        acts.push(s.u ? btn(`${K.what[0].toUpperCase() + K.what.slice(1)} ${+i + 1}: ${s.n} units`, s.u === net.uid ? 'You are driving it' : `${who} is driving it`, () => {}, true) : btn(`Drive ${K.what} ${+i + 1}`, bad || `${s.n} units · ${money(CB.value(k, s.n))}`, () => said(CB.claim(k, +i), `Go to the ${sp.name}`), !!bad, 'gold'));
      }
    } else acts.push(btn(K.sell, CB.saleBlock(k) || `${stock} units · ${money(CB.value(k, stock))} into the treasury`, () => said(CB.startSale(k), `${K.sell} started`), !!CB.saleBlock(k), 'gold'));
    acts.push(btn('Supply run', CB.runBlock(k) || `+${K.run} supplies · a bonus for you`, () => said(CB.supplyRun(k), 'Supply run started'), !!CB.runBlock(k)));
    acts.push(btn('Buy supplies', CB.suppliesBlock(k) || `${money(CB.suppliesCost(k))} from the treasury`, () => said(CB.buySupplies(k), 'Supplies bought'), !!CB.suppliesBlock(k)));
    acts.push(btn('Pay upkeep', CB.upkeepBlock(k) || `${money(K.upkeep)} for a day`, () => said(CB.payUpkeep(k), 'Upkeep paid'), !!CB.upkeepBlock(k)));
    card.append(h('div.rkActs', acts));
    const hp = CB.helpers(b);
    if (hp.length) card.append(h('p.rkNote', 'Helped run it: ' + hp.slice(0, 6).map((x) => `${x.n} (${x.c})`).join(', ')));
    if (r === 2) card.append(h('div.rkActs', twice('close' + k, 'Shut it down', 'Nothing comes back', () => CB.close(k), `${K.name} shut down`)));
    list.append(card);
  }
  if (job) list.append(h('p.rkNote', 'You are on a job for the crew: follow the mission line.'));
  // the crew hangout: one building per crew, bought by the leader from their own bank, a club room to meet in
  if (!CB.HQ_ON) return;
  const hq = CB.myHq(), hs = hq && CB.spotById(hq.b);
  list.append(h('h4.rkH', hs ? `Crew hangout · ${hs.name}` : 'Crew hangout'));
  const hc = h('div.rkCard', h('p.rkNote', hs ? `Your crew's own club in ${hs.area}. Anyone in the crew walks in at the door (E).` : `A club of your own for the crew to meet in: bar, lounge, music. The leader buys it from their own bank for ${money(CB.HQ_PRICE)}, no upkeep.`));
  const ha = [];
  if (hs) ha.push(btn('GPS', hs.area, () => { CB.gps(hs.x, hs.z); api.note(`Waypoint set: ${hs.name}`); }));
  if (r === 2) for (const sp of CB.hqSpots()) if (sp.id !== hq?.b) { const bad = CB.hqBlock(sp.id); ha.push(twice('hq' + sp.id, (hs ? 'Move to ' : '') + sp.name, bad || `${sp.area} · ${money(CB.HQ_PRICE)} from your bank`, () => CB.buyHq(sp.id), 'The crew hangout is yours')); }
  if (r === 2 && hs) ha.push(twice('hqsell', 'Give it up', 'Nothing comes back', () => CB.sellHq(), 'Hangout given up'));
  if (r !== 2 && !hs) hc.append(h('p.rkNote', 'Your leader can buy one.'));
  if (ha.length) hc.append(h('div.rkActs', ha));
  // upgrades: shown with their prices even before the hangout is bought (something to aim for); the leader pays once, no upkeep
  const U = CB.hqUps(), ua = [];
  hc.append(h('p.rkNote', `Hangout upgrades: bought once by the leader from their own bank, no upkeep, kept if the hangout moves. ${CB.HQ_UPS.filter((x) => U & x.b).length} of ${CB.HQ_UPS.length} installed.`));
  for (const x of CB.HQ_UPS) {
    if (U & x.b) { ua.push(btn(`${x.name} ✓`, x.d, () => {}, true)); continue; }
    const bad = CB.hqUpBlock(x.k);
    ua.push(r === 2 && !bad ? twice('hqup' + x.k, `${x.name} · ${money(x.price)}`, x.d, () => CB.buyHqUp(x.k), `${x.name} installed`) : btn(`${x.name} · ${money(x.price)}`, bad && r === 2 ? bad : x.d, () => {}, true));
  }
  hc.append(h('div.rkActs', ua));
  list.append(hc);
}
