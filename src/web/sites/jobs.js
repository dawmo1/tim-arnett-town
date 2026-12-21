// The Jobs app (phone home screen, online only; Phase 8): co-op jobs to join or invite people to (jobnet.js), player
// races to make or join (races.js), today's daily objectives and the crew's weekly goal (dailies.js), leaderboards
// (boards.js). Its styles are injected here (one <style>), so style.css stays as it is.
import { registerSite } from '../registry.js';
import { h, money } from '../dom.js';
import { net } from '../../net.js';
import * as jobnet from '../../jobnet.js';
import * as races from '../../races.js';
import * as dailies from '../../dailies.js';
import * as boards from '../../boards.js';
import * as crews from '../../crews.js';
import { STORY } from '../../story/mode.js';

const CSS = `
.jb{min-height:100%;background:#10141b;color:#e8edf3;font:14px/1.35 var(--ui,system-ui),sans-serif;padding:0 0 24px}
.jb header{background:linear-gradient(135deg,#1e88e5,#0d3c78);padding:16px 16px 10px}
.jb header b{font:700 22px/1 var(--ui,system-ui);letter-spacing:.04em}
.jb header p{margin:4px 0 0;opacity:.8;font-size:12px}
.jbTabs{display:flex;gap:4px;padding:8px 10px;background:#0b0f15;position:sticky;top:0;z-index:2}
.jbTabs button{flex:1;padding:8px 4px;border:0;border-radius:8px;background:#1b2330;color:#b8c4d2;font-weight:600;cursor:pointer}
.jbTabs button.on{background:#1e88e5;color:#fff}
.jbSec{margin:10px 12px;background:#18202b;border-radius:12px;padding:10px 12px}
.jbSec h3{margin:0 0 6px;font-size:12px;letter-spacing:.08em;color:#8fb6e0;text-transform:uppercase}
.jbRow{display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1px solid #243041}
.jbRow:first-of-type{border-top:0}
.jbRow div{flex:1;min-width:0}
.jbRow b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.jbRow small{color:#8a97a8}
.jbBtn{border:0;border-radius:8px;padding:7px 12px;background:#1e88e5;color:#fff;font-weight:700;cursor:pointer;white-space:nowrap}
.jbBtn.alt{background:#2c3a4d}.jbBtn.red{background:#c62828}.jbBtn[disabled]{opacity:.45;cursor:default}
.jbNote{color:#ffd23f;font-size:12px;margin:6px 12px}
.jbEmpty{color:#8a97a8;font-size:13px;padding:4px 0}
.jbBar{height:6px;background:#243041;border-radius:3px;margin-top:5px;overflow:hidden}.jbBar i{display:block;height:100%;background:#43a047}
.jbPick{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
.jbPick button{border:1px solid #2f3f55;background:#141b25;color:#cfd8e3;border-radius:16px;padding:5px 10px;cursor:pointer;font-size:12px}
.jbPick button.on{background:#1e88e5;border-color:#1e88e5;color:#fff}
.jbPaid{color:#43a047;font-weight:700}
.jbBoard li{display:flex;gap:8px;padding:5px 0;border-top:1px solid #243041}.jbBoard li.me{color:#ffd23f}
.jbBoard ol{list-style:none;margin:0;padding:0}.jbBoard li span:first-child{width:22px;color:#8a97a8}.jbBoard li span:nth-child(2){flex:1}
`;
let styled = false;
const style = () => { if (styled) return; styled = true; document.head.append(h('style', { html: CSS })); };
let tab = 'jobs', note = '', noteBad = false, mkKind = 'rand', mkFee = 0, mkLaps = 1, board = 'heists', boardRows = null, boardFor = '', boardAt = 0;
const km = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
const hrs = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 1440 ? `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h` : `${Math.floor(m / 60)}h ${m % 60}m`; };

if (!STORY) registerSite({
  id: 'jobs', name: 'Jobs', url: 'jobs.quadcity.app', color: '#1e88e5', icon: '🤝', group: 'Other',
  render(el, api) {
    style();
    const said = (p, ok) => Promise.resolve(p).then((why) => { note = why || ok || ''; noteBad = !!why; api.rerender(); });
    const tabs = h('nav.jbTabs', [['jobs', 'Co-op'], ['races', 'Races'], ['daily', 'Daily'], ['boards', 'Boards']].map(([k, l]) => h('button', { cls: tab === k ? 'on' : '', onclick: () => { tab = k; note = ''; api.rerender(); } }, l)));
    const page = h('div.jb', h('header', h('b', 'JOBS'), h('p', 'Do things together: co-op jobs, races, dailies and the boards.')), tabs, note ? h('p.jbNote', { style: { color: noteBad ? '#ff8a80' : '#9be7a0' } }, note) : null);
    if (!net.online) { page.append(h('div.jbSec', h('p.jbEmpty', 'Jobs only work online.'))); el.append(page); return; }
    if (tab === 'jobs') coop(page, said);
    else if (tab === 'races') raceTab(page, said, api);
    else if (tab === 'daily') daily(page);
    else boardTab(page, api);
    el.append(page);
    const iv = setInterval(() => { if (tab !== 'boards') api.rerender(); }, 2000);
    return { dispose: () => clearInterval(iv) };
  },
});

function coop(page, said) {
  const list = jobnet.openJobs(), mine = list.find((j) => j.mine);
  const sec = h('div.jbSec', h('h3', 'Co-op jobs near you and your crew'));
  if (!list.length) sec.append(h('p.jbEmpty', 'Nothing open. Start a street event or a heist setup and people near you (and your crew) can join it.'));
  for (const j of list) {
    const act = j.mine ? h('small', `${j.m} in it`) : j.joined ? h('button.jbBtn.alt', { onclick: () => { jobnet.leave(); said('', 'You left the job.'); } }, 'Leave')
      : h('button.jbBtn', { disabled: !!j.why, title: j.why || '', onclick: () => said(jobnet.join(j.id), `Joined ${j.n}'s job.`) }, 'Join');
    sec.append(h('div.jbRow', h('div', h('b', `${j.heist ? '🏦 ' : ''}${j.l}`), h('small', `${j.mine ? 'Your job' : j.n} · ${km(j.d)} · ${j.m}/4${j.why && !j.mine && !j.joined ? ` · ${j.why}` : ''}`)), act));
  }
  page.append(sec);
  if (mine) {
    const inv = h('div.jbSec', h('h3', 'Invite someone to your job'));
    const others = Object.entries(net.players).filter(([u, p]) => u !== net.uid && p && Array.isArray(p.s)).sort((a, b) => (crews.mate(b[0]) - crews.mate(a[0])) || String(a[1].n).localeCompare(String(b[1].n))).slice(0, 24);
    if (!others.length) inv.append(h('p.jbEmpty', 'Nobody else is playing right now.'));
    for (const [u, p] of others) inv.append(h('div.jbRow', h('div', h('b', String(p.n || 'Player').slice(0, 20)), h('small', crews.mate(u) ? 'Crewmate' : 'Player')), h('button.jbBtn.alt', { onclick: () => said(jobnet.invite(u), `Invite sent to ${String(p.n || 'them').slice(0, 16)}.`) }, 'Invite')));
    page.append(inv);
  }
  page.append(h('div.jbSec', h('h3', 'How it works'), h('p.jbEmpty', `Walk up to someone's blue + on the map and press E, or join from here. Everyone who helps (${jobnet.PART_S} s near it) is paid: two players get 60% of the job's pay each, three 50%, four 45%. Heist setups: crewmates only, $${jobnet.SETUP_HELP.toLocaleString('en-US')} to each helper.`)));
}

function raceTab(page, said, api) {
  const L = races.list(), cur = L.find((r) => r.inIt);
  if (cur) {
    const sec = h('div.jbSec', h('h3', 'Your race'));
    sec.append(h('div.jbRow', h('div', h('b', cur.nm), h('small', `${cur.nc} checkpoints${cur.lp > 1 ? `, ${cur.lp} laps` : ''} · ${cur.fee ? money(cur.fee) + ' entry' : 'no entry fee'} · ${km(cur.d)} to the start`))));
    for (const r of cur.racers) sec.append(h('div.jbRow', h('div', h('b', r.n), h('small', r.fa ? `finished ${races.fmt((r.fa - cur.gs) / 1000)}` : r.cp < 0 ? 'on the grid' : `checkpoint ${r.cp}/${cur.nc}`))));
    const btns = h('div.jbPick');
    if (cur.mine && cur.st === 0) btns.append(h('button.jbBtn', { onclick: () => said(races.start(), 'Countdown started: get on the line!') }, 'Start the race'));
    if (cur.st === 0) btns.append(h('button.jbBtn.red', { onclick: () => said(races.leave(), cur.mine ? 'Race called off.' : 'You left the race.') }, cur.mine ? 'Call it off' : 'Leave'));
    sec.append(btns);
    page.append(sec);
  }
  const open = h('div.jbSec', h('h3', 'Races to join'));
  const others = L.filter((r) => !r.inIt && r.st === 0);
  if (!others.length) open.append(h('p.jbEmpty', 'No open races near you. Make one below.'));
  for (const r of others) open.append(h('div.jbRow', h('div', h('b', r.nm), h('small', `by ${r.n} · ${r.racers.length} racing · ${r.fee ? money(r.fee) + ' entry' : 'free'} · ${km(r.d)} away`)), h('button.jbBtn', { disabled: !!cur, onclick: () => said(races.join(r.id), `Joined ${r.nm}: drive to the start line.`) }, 'Join')));
  page.append(open);
  if (!cur) {
    const mk = h('div.jbSec', h('h3', 'Make a race'));
    const kinds = [['rand', 'Random sprint (2-3 km)'], ['wp', 'Sprint to my waypoint'], ...races.PRESETS.map((p) => [p.id, p.name])];
    mk.append(h('div.jbPick', kinds.map(([k, l]) => h('button', { cls: mkKind === k ? 'on' : '', onclick: () => { mkKind = k; api.rerender(); } }, l))));
    const P = races.PRESETS.find((p) => p.id === mkKind);
    if (P) mk.append(h('small', `${P.note}. Has a best-times board.`));
    if (P?.loop) mk.append(h('div.jbPick', [1, 2, 3].map((n) => h('button', { cls: mkLaps === n ? 'on' : '', onclick: () => { mkLaps = n; api.rerender(); } }, `${n} lap${n > 1 ? 's' : ''}`))));
    mk.append(h('div.jbPick', races.FEES.map((f) => h('button', { cls: mkFee === f ? 'on' : '', onclick: () => { mkFee = f; api.rerender(); } }, f ? `${money(f)} entry` : 'No entry fee'))));
    mk.append(h('button.jbBtn', { onclick: () => { note = 'Building the route...'; noteBad = false; api.rerender(); said(races.create(mkKind, mkLaps, mkFee), 'Race made: drive to the blue start line. Racers join there (E) or here.'); } }, 'Make it'));
    mk.append(h('p.jbEmpty', `The entry fees make the pot; the top finishers share it (2 racers: winner takes it, 3: 70/30, 4+: 60/30/10), less 5%. Up to 8 racers.`));
    page.append(mk);
  }
}

function daily(page) {
  const st = dailies.status();
  const sec = h('div.jbSec', h('h3', `Today's objectives · new ones in ${hrs(st.left)}`));
  if (!st.loaded) sec.append(h('p.jbEmpty', st.avail === false ? 'Daily objectives are closed right now.' : 'Loading...'));
  else for (const o of st.list) {
    sec.append(h('div.jbRow', h('div', h('b', o.text), h('small', o.dist ? `${km(o.n)} of ${km(o.target)}` : `${o.n} of ${o.target}`), h('div.jbBar', h('i', { style: { width: `${Math.round((o.n / o.target) * 100)}%` } }))), o.paid ? h('span.jbPaid', 'Paid') : h('small', money(o.reward))));
  }
  sec.append(h('p.jbEmpty', `Streak: ${st.streak} day${st.streak === 1 ? '' : 's'}${st.today ? ' (today done)' : ''}. Every ${st.every}th day in a row pays ${money(st.bonus)} more.`));
  page.append(sec);
  const g = dailies.crewGoal(), cs = h('div.jbSec', h('h3', 'Weekly crew goal'));
  if (!g) cs.append(h('p.jbEmpty', 'Join or found a crew for a weekly goal that pays into its treasury.'));
  else cs.append(h('div.jbRow', h('div', h('b', g.text), h('small', `${g.c} of ${g.n} · ends in ${hrs(g.left)}`), h('div.jbBar', h('i', { style: { width: `${Math.round((g.c / g.n) * 100)}%` } }))), g.paid ? h('span.jbPaid', 'Paid') : h('small', `${money(g.pay)} to the treasury`)));
  page.append(cs);
}

function boardTab(page, api) {
  const B = boards.BOARDS.find((b) => b.id === board) || boards.BOARDS[0];
  page.append(h('div.jbSec', h('div.jbPick', boards.BOARDS.map((b) => h('button', { cls: b.id === board ? 'on' : '', onclick: () => { board = b.id; boardRows = null; api.rerender(); } }, b.name)))));
  const sec = h('div.jbSec.jbBoard', h('h3', B.name + (B.time ? ' · best times' : '')));
  if (boardFor !== board || !boardRows && Date.now() - boardAt > 1500) {
    boardFor = board; boardAt = Date.now(); boardRows = null;
    boards.top(board).then((rows) => { if (boardFor === board) { boardRows = rows || []; api.rerender(); } });
  }
  if (!boardRows) sec.append(h('p.jbEmpty', 'Loading...'));
  else if (!boardRows.length) sec.append(h('p.jbEmpty', 'Nobody on this board yet.'));
  else sec.append(h('ol', boardRows.map((r, i) => h('li', { cls: r.me ? 'me' : '' }, h('span', `${i + 1}`), h('span', r.n), h('span', B.time ? races.fmt(r.v / 1000) : `${r.v.toLocaleString('en-US')}${B.unit || ''}`)))));
  page.append(sec);
}
