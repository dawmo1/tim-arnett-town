import { fmtDist } from './util.js';
// The interaction menu's (I, src/imenu.js) Jobs section (Phase 8, online only): co-op jobs you can join or are in,
// your race (start / leave) and the races to join, today's daily objectives, and a shortcut into the Jobs site.
import { addSection, close } from './imenu.js';
import { net } from './net.js';
import * as jobnet from './jobnet.js';
import * as races from './races.js';
import * as dailies from './dailies.js';
import { openWeb } from './web/browser.js';
import { STORY } from './story/mode.js';
import * as ui from './ui.js';

const km = (m) => fmtDist(m); // (feet and miles only)
const say = (p, ok) => Promise.resolve(p).then((why) => ui.addFeed(why || ok)).catch(() => {});
const app = (t) => { close(); import('./web/sites/jobs.js').then((m) => m.jobsTab(t)).catch(() => {}).finally(() => openWeb('jobs', null, 'phone')); };

function items() {
  const out = [];
  for (const j of jobnet.openJobs().slice(0, 6)) {
    if (j.mine) out.push({ label: `Your job: ${j.l}`, right: `${j.m}/4`, sub: 'Invite people from the Jobs site', act: () => app('jobs') });
    else if (j.joined) out.push({ label: `Leave ${j.n}'s job`, sub: j.l, act: () => { jobnet.leave(); return 'keep'; } });
    else out.push({ label: `Join: ${j.l}`, sub: `${j.n} · ${km(j.d)}${j.why ? ` · ${j.why}` : ''}`, dim: !!j.why, act: () => { if (j.why) return 'keep'; say(jobnet.join(j.id), `Joined ${j.n}'s job`); close(); } });
  }
  const L = races.list(), cur = L.find((r) => r.inIt);
  if (cur && cur.st === 0) {
    if (cur.mine) out.push({ label: `Start ${cur.nm}`, right: `${cur.racers.length} in`, sub: 'From the start line', act: () => { say(races.start(), 'Countdown started'); close(); } });
    out.push({ label: cur.mine ? 'Call the race off' : `Leave ${cur.nm}`, act: () => { races.leave(); return 'keep'; } });
  } else if (!cur) for (const r of L.filter((x) => x.st === 0).slice(0, 4)) out.push({ label: `Race: ${r.nm}`, sub: `${r.n} · ${r.fee ? '$' + r.fee.toLocaleString('en-US') + ' entry' : 'free'} · ${km(r.d)}`, act: () => { say(races.join(r.id), `Joined ${r.nm}`); close(); } });
  const st = dailies.status();
  if (st.loaded) out.push({ label: 'Daily objectives', right: `${st.list.filter((o) => o.paid).length}/${st.list.length}`, items: () => st.list.map((o) => ({ label: o.text, right: o.paid ? 'PAID' : `${Math.floor(Math.min(o.n, o.target))}/${o.target}`, dim: o.paid, act: () => 'keep' })) });
  out.push({ label: 'Open the Jobs site', sub: 'Co-op jobs, races, dailies, boards', act: () => app('jobs') });
  out.push({ label: 'Make a race', act: () => app('races') });
  return out;
}

if (!STORY) addSection({
  id: 'jobs', label: 'Jobs', order: 55, show: () => !!net.online,
  sub: () => { const n = jobnet.openJobs().filter((j) => !j.mine && !j.why).length; return n ? `${n} co-op job${n > 1 ? 's' : ''} to join` : 'Co-op jobs, races, dailies'; },
  items,
});
