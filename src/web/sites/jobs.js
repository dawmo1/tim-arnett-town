import { fmtDist } from '../../util.js';
// The Jobs app (phone home screen, online only; Phase 8): co-op jobs to join or invite people to (jobnet.js), player
// races to make or join (races.js), today's daily objectives and the crew's weekly goal (dailies.js), leaderboards
// (boards.js). Built from the site kit (src/web/kit.js). Another module opens it on a tab with jobsTab('races') and
// then openWeb('jobs').
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';
import * as K from '../kit.js';
import { net } from '../../net.js';
import * as jobnet from '../../jobnet.js';
import * as races from '../../races.js';
import * as dailies from '../../dailies.js';
import * as boards from '../../boards.js';
import * as crews from '../../crews.js';
import { isFriend } from '../../friends.js';
import { STORY } from '../../story/mode.js';

let tab = 'jobs', msg = '', msgBad = false, mkKind = 'rand', mkFee = 0, mkLaps = 1, board = 'heists', boardRows = null, boardFor = '', boardAt = 0;
const TABS = [['jobs', 'Co-op'], ['races', 'Races'], ['daily', 'Daily'], ['boards', 'Boards']];
export function jobsTab(t) { if (TABS.some(([k]) => k === t)) { tab = t; msg = ''; } }
const km = (m) => fmtDist(m); // (feet and miles only)
const hrs = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 1440 ? `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h` : `${Math.floor(m / 60)}h ${m % 60}m`; };

if (!STORY) registerSite({
  id: 'jobs', name: 'Jobs', url: 'jobs.quadcity.app', color: '#1e88e5', icon: '🤝', group: 'Other',
  render(el, api) {
    const said = (p, ok) => Promise.resolve(p).then((why) => { msg = why || ok || ''; msgBad = !!why; api.rerender(); });
    const page = K.sitePage({ accent: '#1e88e5', bg: '#10141b', head: 'linear-gradient(135deg,#1e88e5,#0d3c78)' }, 'jb');
    page.append(K.siteHead({ logo: 'JOBS', tag: 'Co-op jobs, races, dailies and the boards', api }), K.tabs(TABS, tab, (k) => { tab = k; msg = ''; api.rerender(); }));
    const b = K.body();
    if (msg) b.append(msgBad ? K.warn(msg) : K.note(msg));
    if (!net.online) b.append(K.empty('Online only', 'Jobs, races and dailies work in the online world.'));
    else if (tab === 'jobs') coop(b, said);
    else if (tab === 'races') raceTab(b, said, api);
    else if (tab === 'daily') daily(b);
    else boardTab(b, api);
    page.append(b);
    el.append(page);
    const iv = setInterval(() => { if (tab !== 'boards') api.rerender(); }, 2000);
    return { dispose: () => clearInterval(iv) };
  },
});

function coop(b, said) {
  const L = jobnet.openJobs(), mine = L.find((j) => j.mine);
  b.append(K.heading('Co-op jobs near you and your crew'));
  if (!L.length) b.append(K.empty('Nothing open', 'Start a street event or a heist setup and people near you (and your crew) can join it.'));
  else b.append(K.list(...L.map((j) => K.row(`${j.heist ? '🏦 ' : ''}${j.l}`,
    `${j.mine ? 'Your job' : j.n} · ${km(j.d)} · ${j.m}/4${j.why && !j.mine && !j.joined ? ` · ${j.why}` : ''}`,
    j.mine ? `${j.m} in it` : j.joined ? K.btn('Leave', { kind: 'secondary', on: () => { jobnet.leave(); said('', 'You left the job.'); } })
      : K.btn('Join', { off: !!j.why, on: () => said(jobnet.join(j.id), `Joined ${j.n}'s job.`) })))));
  if (mine) {
    b.append(K.heading('Invite someone to your job'));
    const others = Object.entries(net.players).filter(([u, p]) => u !== net.uid && p && Array.isArray(p.s)).sort((x, y) => (crews.mate(y[0]) - crews.mate(x[0])) || (isFriend(y[0]) - isFriend(x[0])) || String(x[1].n).localeCompare(String(y[1].n))).slice(0, 24);
    if (!others.length) b.append(K.empty('Nobody else is playing right now'));
    else b.append(K.list(...others.map(([u, p]) => K.row(String(p.n || 'Player').slice(0, 20), crews.mate(u) ? 'Crewmate' : isFriend(u) ? 'Friend' : 'Player',
      K.btn('Invite', { kind: 'secondary', on: () => said(jobnet.invite(u), `Invite sent to ${String(p.n || 'them').slice(0, 16)}.`) })))));
  }
  b.append(K.foot(`Crewmates and friends can join from anywhere; anyone else within 1,000 ft. Walk up to someone's blue + on the map and press E, or join from here or the I menu. Everyone who helps (${jobnet.PART_S} s near it) is paid: two players get 60% of the job's pay each, three 50%, four 45%. Heist setups: crewmates only, ${money(jobnet.SETUP_HELP)} to each helper.`));
}

function raceTab(b, said, api) {
  const L = races.list(), cur = L.find((r) => r.inIt);
  if (cur) {
    b.append(K.card(h('small.wkKicker', 'YOUR RACE'), h('b.wkBig', cur.nm),
      K.note(`${cur.nc} checkpoints${cur.lp > 1 ? `, ${cur.lp} laps` : ''} · ${cur.fee ? money(cur.fee) + ' entry' : 'no entry fee'} · ${km(cur.d)} to the start`),
      K.list(...cur.racers.map((r) => K.row(r.n, r.fa ? `finished ${races.fmt((r.fa - cur.gs) / 1000)}` : r.cp < 0 ? 'on the grid' : `checkpoint ${r.cp}/${cur.nc}`))),
      K.actions(
        cur.mine && cur.st === 0 ? K.btn('Start the race', { on: () => said(races.start(), 'Countdown started: get on the line!') }) : null,
        cur.st === 0 ? K.btn(cur.mine ? 'Call it off' : 'Leave', { kind: 'danger', on: () => said(races.leave(), cur.mine ? 'Race called off.' : 'You left the race.') }) : null)));
  }
  b.append(K.heading('Races to join'));
  const others = L.filter((r) => !r.inIt && r.st === 0);
  if (!others.length) b.append(K.empty('No open races near you', 'Make one below.'));
  else b.append(K.list(...others.map((r) => K.row(r.nm, `by ${r.n} · ${r.racers.length} racing · ${r.fee ? money(r.fee) + ' entry' : 'free'} · ${km(r.d)} away`,
    K.btn('Join', { off: !!cur, on: () => said(races.join(r.id), `Joined ${r.nm}: drive to the start line.`) })))));
  if (!cur) {
    b.append(K.heading('Make a race'));
    const kinds = [{ id: 'rand', label: 'Random sprint', sub: '1-2 miles' }, { id: 'wp', label: 'Sprint to my waypoint' }, ...races.PRESETS.map((p) => ({ id: p.id, label: p.name }))];
    const P = races.PRESETS.find((p) => p.id === mkKind);
    b.append(K.card(
      K.chips(kinds, mkKind, (k) => { mkKind = k; api.rerender(); }),
      P ? K.note(`${P.note}. Has a best-times board.`) : null,
      P?.loop ? K.chips([1, 2, 3].map((n) => ({ id: n, label: `${n} lap${n > 1 ? 's' : ''}` })), mkLaps, (n) => { mkLaps = n; api.rerender(); }) : null,
      K.chips(races.FEES.map((f) => ({ id: f, label: f ? `${money(f)} entry` : 'No entry fee' })), mkFee, (f) => { mkFee = f; api.rerender(); }),
      K.actions(K.btn('Make it', { on: () => { msg = 'Building the route...'; msgBad = false; api.rerender(); said(races.create(mkKind, mkLaps, mkFee), 'Race made: drive to the blue start line. Racers join there (E) or here.'); } }))));
    b.append(K.foot('The entry fees make the pot; the top finishers share it (2 racers: the winner takes it, 3: 70/30, 4+: 60/30/10), less 5%. Up to 8 racers.'));
  }
}

function daily(b) {
  const st = dailies.status();
  b.append(K.heading(`Today's objectives · new ones in ${hrs(st.left)}`));
  if (!st.loaded) b.append(K.empty(st.avail === false ? 'Daily objectives are closed right now' : 'Loading...'));
  else b.append(K.list(...st.list.map((o) => K.row(o.text, K.bar(o.n / o.target, o.dist ? `${km(o.n)} of ${km(o.target)}` : `${o.n} of ${o.target}`), o.paid ? 'Paid' : money(o.reward), { cls: o.paid ? 'done' : '' }))));
  b.append(K.note(`Streak: ${st.streak} day${st.streak === 1 ? '' : 's'}${st.today ? ' (today done)' : ''}. Every ${st.every}th day in a row pays ${money(st.bonus)} more.`));
  const g = dailies.crewGoal();
  b.append(K.heading('Weekly crew goal'));
  if (!g) b.append(K.empty('No crew', 'Join or found a crew for a weekly goal that pays into its treasury.'));
  else b.append(K.list(K.row(g.text, K.bar(g.c / g.n, `${g.c} of ${g.n} · ends in ${hrs(g.left)}`), g.paid ? 'Paid' : `${money(g.pay)} to the treasury`, { cls: g.paid ? 'done' : '' })));
}

function boardTab(b, api) {
  const B = boards.BOARDS.find((x) => x.id === board) || boards.BOARDS[0];
  b.append(K.chips(boards.BOARDS.map((x) => ({ id: x.id, label: x.name })), board, (id) => { board = id; boardRows = null; api.rerender(); }));
  b.append(K.heading(B.name + (B.time ? ' · best times' : '')));
  if (boardFor !== board || (!boardRows && Date.now() - boardAt > 1500)) {
    boardFor = board; boardAt = Date.now(); boardRows = null;
    boards.top(board).then((rows) => { if (boardFor === board) { boardRows = rows || []; api.rerender(); } });
  }
  if (!boardRows) b.append(K.empty('Loading...'));
  else if (!boardRows.length) b.append(K.empty('Nobody on this board yet'));
  else b.append(K.list(...boardRows.map((r, i) => K.row(r.n, '', B.time ? races.fmt(r.v / 1000) : `${r.v.toLocaleString('en-US')}${B.unit || ''}`, { lead: String(i + 1), cls: r.me ? 'cur' : '' }))));
  b.append(K.foot('Money totals are never on a board.'));
}
