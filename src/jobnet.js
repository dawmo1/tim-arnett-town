// Shared co-op jobs (review ACT-03 / ACT-IDEA-1, Phase 8). A street event or a heist setup that one player starts
// can be joined by other players: the starter's game (the host) runs the job as always and writes a small record;
// joiners see the same people, markers, objective line, timer and target blip, can hurt the job's people (their hits
// go to the host as pedHit events, the path ambnet.js uses for the shared crowd), and everyone who took part is paid.
//   rooms/WORLD/jobs/{id} = { by, n (host's name), k (event type), th (theme), l (label), x, z, t, u (heartbeat),
//                             st (0 on, 1 won, 2 failed, 3 called off), c (crew id for heist setups, else ''),
//                             g (objective line), te (timer end, server ms, 0 = none), bp ("x,z" target, or ''),
//                             a (what it paid, once won), np (how many took part), m/{uid} = { n, p (s spent near it) } }
//   rooms/WORLD/jobp/{id} = { p/{pid} = { k: "role|look|fair", d: packed person (netsync.packPed) }, mk: "x,z,colour,r;..." }
// Everyone listens to jobs (small headers); only the job's members listen to its jobp, and the host only writes
// jobp while someone has joined. Who may join: anyone within JOIN_R, crewmates from anywhere, and anyone the host
// invites (the Jobs site: a 'jinv' event, a text with a Join reply). Heist setups: crewmates only. Four at most.
// Pay (the split keeps two players trading wins from earning more than they would alone): a street job's pay (after
// kit.js streetPay) x SHARE[n] each, n = the host plus members who spent PART_S near it; heist setup helpers get
// SETUP_HELP into the bank (the setup itself still counts for the crew, as before). A member's game pays itself once,
// with the rl/{uid}/jp stamp naming the job (the rules want 20 s between them). The host leaving ends the job for
// everyone, unpaid (the job's state lives in the host's game).
import { net, roomDb, fbDb, sendEvent } from './net.js';
import * as crews from './crews.js';
import { isFriend } from './friends.js';
import { K, mission, clearMission, marker, dropMarker, moveMarker, timer, text as phoneText } from './events/kit.js';
import { walkers, addPuppet, dropMirror } from './npc.js';
import { packPed, unpackPed, pedDue, r1 } from './netsync.js';
import { poseBits, pedFlags } from './ambnet.js';
import { addBank } from './economy.js';
import { STORY } from './story/mode.js';
import * as fx from './fx.js';
import * as ui from './ui.js';

// the street events that can be shared (fights, chases, getaways, deliveries) and the six heist setups
export const COOP = new Set(['mugging', 'snatch', 'snatchride', 'carjack', 'holdup', 'armored', 'bikethief', 'drunkdriver', 'tagger', 'skimmer', 'vandal', 'dognapper', 'shakedown', 'getaway', 'breakin',
  'drunkguy', 'breakup', 'mascot', 'foodfight', 'carback', 'wallet', 'delivery',
  'heistcar', 'heistdrill', 'heistscout', 'cheistcard', 'cheistboat', 'cheistscout']);
const HEIST = new Set(['heistcar', 'heistdrill', 'heistscout', 'cheistcard', 'cheistboat', 'cheistscout']);
export const SHARE = [1, 1, 0.6, 0.5, 0.45]; // by how many took part (1 = alone: the job's own pay)
export const SETUP_HELP = 1500, PART_S = 15, JOIN_R = 300, MAX_IN = 4, NEAR_R = 150;
const STALE = 45000; // ms without the host's heartbeat: the job is gone

let ctxx = null; // { remote(uid) -> {x, z} | null } from events.js (main.js's remotes)
export function initJobNet(c) { ctxx = c; }
const W_ = 'rooms/WORLD/';
const myName = () => String(K.ctx?.me?.()?.name || net.players[net.uid]?.n || 'Player').slice(0, 24);
const online = () => !STORY && net.online && !!roomDb() && !!net.uid;
const TS = () => fbDb()?.M.serverTimestamp();
const cleanUid = (u) => String(u || 'me').replace(/[^A-Za-z0-9]/g, '').slice(0, 8);
const dist = (x, z) => Math.hypot(x - K.P.x, z - K.P.z);

// ---------- what's out there (every game listens to the headers) ----------
export const jobs = {}; // id -> header
let listening = false, off = null;
export let avail = null; // false: the rules refused a job record (not published): co-op off this session
function listen() {
  if (listening || !online()) return;
  const r = roomDb(); listening = true;
  off = r.M.onValue(r.M.child(r.room, 'jobs'), (s) => {
    const v = s.val() || {};
    for (const k of Object.keys(jobs)) if (!v[k]) delete jobs[k];
    for (const [k, j] of Object.entries(v)) if (j && typeof j === 'object') jobs[k] = j;
  }, () => { listening = false; });
}
const alive = (j) => j && typeof j.u === 'number' && net.now() - j.u < STALE; // (the host's heartbeat alone: a presence record can blink out during a reconnect)
const members = (j) => Object.keys(j?.m || {}).filter((u) => u !== j.by);
const invited = new Set();
// can I join this one? '' = yes, else why not
export function joinBlock(id) {
  const j = jobs[id];
  if (!j || !alive(j) || j.st !== 0) return 'That job is over.';
  if (j.by === net.uid) return 'It\'s your job.';
  if (mine) return 'You\'re already in a job.';
  if (members(j).length >= MAX_IN - 1) return 'That job is full.';
  if (HEIST.has(j.k) && (!j.c || crews.myId() !== j.c)) return 'Only their crew can help with a heist setup.';
  const near = dist(j.x, j.z) < JOIN_R, mate = !!j.c && crews.myId() === j.c || crews.mate(j.by) || isFriend(j.by); // (crewmates and friends join from anywhere)
  if (!near && !mate && !invited.has(id)) return 'Get closer to join (or get an invite).';
  return '';
}
// the Jobs site's list: jobs I could join or am in
export function openJobs() {
  const out = [];
  for (const [id, j] of Object.entries(jobs)) {
    if (!alive(j) || j.st !== 0) continue;
    const why = joinBlock(id), inIt = mine?.id === id || hostOf(id);
    if (why && !inIt && !invited.has(id) && dist(j.x, j.z) > JOIN_R * 2 && !(j.c && crews.myId() === j.c)) continue;
    out.push({ id, l: String(j.l || 'Job'), n: String(j.n || 'Player'), d: dist(j.x, j.z), mine: j.by === net.uid, joined: mine?.id === id, why: inIt ? '' : why, m: members(j).length + 1, heist: HEIST.has(j.k) });
  }
  return out.sort((a, b) => (b.mine - a.mine) || (b.joined - a.joined) || a.d - b.d);
}

// ---------- hosting: our own events ----------
const hosted = new Map(); // ev -> H { id, sent: {}, peds: Map(w -> P), pidN, pubT, beatT, endT }
const hostOf = (id) => [...hosted.values()].some((H) => H.id === id);
export const myJobId = () => { for (const [ev, H] of hosted) if (!ev.done) return H.id; return null; };
function shareable(ev) {
  if (!COOP.has(ev.id) || ev.done || !ev.seen) return false;
  if (HEIST.has(ev.id) && !crews.myId()) return false;
  return true;
}
let hostFailAt = -1e9;
async function open(ev) {
  const d = fbDb(); if (!d) return;
  const id = 'j' + cleanUid(net.uid).slice(0, 6) + Date.now().toString(36);
  const H = { id, sent: {}, peds: new Map(), pidN: 0, pubT: 0, beatT: 0, endT: 0, ok: false, mk: '' };
  hosted.set(ev, H); ev.coopId = id;
  const rec = { by: net.uid, n: myName(), k: ev.id, th: String(ev.theme || '').slice(0, 8), l: String(ev.label || 'Job').slice(0, 40), x: r1(ev.x), z: r1(ev.z), t: TS(), u: TS(), st: 0, c: HEIST.has(ev.id) ? crews.myId() || '' : '', g: '', te: 0, bp: '' };
  try {
    await d.M.update(d.M.ref(d.db), { [W_ + 'jobs/' + id]: rec, [`rl/${net.uid}/jc`]: { t: TS(), i: id } });
    H.ok = true; avail = true;
    for (const k of ['g', 'te', 'bp', 'x', 'z', 'st']) H.sent[k] = rec[k];
  } catch (e) { hosted.delete(ev); ev.coopId = 'x'; avail = false; hostFailAt = performance.now(); }
}
function up(o) { const d = fbDb(); if (!d) return Promise.resolve(); return d.M.update(d.M.ref(d.db), o).catch(() => {}); }
// who took part (the host counts): members who spent PART_S near it
function partCount(id) { const j = jobs[id]; return 1 + members(j).filter((u) => (+j.m[u]?.p || 0) >= PART_S).length; }
// kit.js win(): the host's own share of a shared job's pay (the record keeps the whole amount for the others)
export function hostShare(ev, cash) {
  const H = hosted.get(ev); if (!H || !H.ok) return cash;
  const n = Math.min(MAX_IN, partCount(H.id));
  ev.coopN = n; ev.coopFull = cash;
  return HEIST.has(ev.id) ? cash : Math.round(cash * SHARE[n]);
}
function blipOf(ev) {
  try { const b = ev.blip ? ev.blip()[0] : null; if (b) return `${r1(b.x)},${r1(b.z)}`; } catch (e) { /* (an event's own blip code) */ }
  if (ev.dest) return `${r1(ev.dest.x)},${r1(ev.dest.z)}`;
  return '';
}
function marksOf(ev) { return ev.marks.filter((m) => m.visible).slice(0, 6).map((m) => `${r1(m.position.x)},${r1(m.position.z)},${m.material.color.getHex().toString(36)},${r1(m.scale.x)}`).join(';'); }
function hostTick(ev, H, dt) {
  if (!H.ok) return;
  const now = net.now(), j = jobs[H.id], u = {};
  const P = W_ + 'jobs/' + H.id + '/';
  if (ev.done) {
    if (!H.endT) {
      H.endT = performance.now();
      const won = !!ev.ok;
      u[P + 'st'] = won ? 1 : 2; u[P + 'g'] = String(ev._ln || '').slice(0, 160); u[P + 'u'] = TS();
      if (won) { u[P + 'a'] = Math.max(0, Math.min(100000, Math.round(ev.coopFull ?? ev.cash ?? 0))); u[P + 'np'] = Math.min(MAX_IN, ev.coopN || partCount(H.id)); }
      up(u);
      if (won && members(j).length) bumpDone();
    } else if (performance.now() - H.endT > 30000) { up({ [W_ + 'jobs/' + H.id]: null, [W_ + 'jobp/' + H.id]: null }); hosted.delete(ev); }
    return;
  }
  // the header: the objective line, timer, target, where it is, a heartbeat
  const g = String(ev._ln || '').slice(0, 160);
  if (g !== H.sent.g) { u[P + 'g'] = g; H.sent.g = g; }
  const te = ev._tl != null && ev._tlAt ? Math.round(now + (ev._tl - (performance.now() - ev._tlAt) / 1000) * 1000) : 0;
  if ((te === 0) !== (H.sent.te === 0) || Math.abs(te - H.sent.te) > 1500) { u[P + 'te'] = te; H.sent.te = te; }
  const bp = blipOf(ev);
  if (bp !== H.sent.bp) { const [a, b] = bp.split(',').map(Number), [c, d] = String(H.sent.bp).split(',').map(Number); if (!bp || !H.sent.bp || Math.hypot(a - c, b - d) > 12) { u[P + 'bp'] = bp; H.sent.bp = bp; } }
  if (Math.hypot(ev.x - H.sent.x, ev.z - H.sent.z) > 30) { u[P + 'x'] = r1(ev.x); u[P + 'z'] = r1(ev.z); H.sent.x = r1(ev.x); H.sent.z = r1(ev.z); }
  if ((H.beatT -= dt) <= 0 || Object.keys(u).length) { H.beatT = 10; u[P + 'u'] = TS(); }
  if (Object.keys(u).length) up(u);
  // the people and markers, only while someone has joined
  if (!members(j).length) { if (H.peds.size) { H.peds.clear(); up({ [W_ + 'jobp/' + H.id]: null }); H.mk = ''; } return; }
  if ((H.pubT -= dt) > 0) return;
  const tick = 0.4 - H.pubT; H.pubT = 0.4;
  const q = {}, Q = W_ + 'jobp/' + H.id + '/', t = performance.now() / 1000, seenW = new Set();
  for (const w of ev.people) {
    if (!w || !walkers.includes(w)) continue;
    seenW.add(w);
    let R = H.peds.get(w);
    const cur = { x: w.x, z: w.z, h: Math.atan2(Math.sin(w.h), Math.cos(w.h)), vx: 0, vz: 0, pose: poseBits(w.np), flags: pedFlags(w), shots: (w.shots || 0) % 36 };
    if (R) { cur.vx = (w.x - R.px) / tick; cur.vz = (w.z - R.pz) / tick; if (Math.hypot(cur.vx, cur.vz) < 0.15 || Math.hypot(cur.vx, cur.vz) > 12) cur.vx = cur.vz = 0; }
    if (!R) {
      R = { pid: 'J' + (++H.pidN).toString(36), last: null, at: 0, px: w.x, pz: w.z };
      H.peds.set(w, R); w.nid = R.pid; // (a joiner's hit comes back as a pedHit naming this id: ambnet.pedHitEvent finds it)
      const look = Array.isArray(w.ch?.look) ? w.ch.look.map((n) => +n || 0).join(',') : '';
      q[Q + 'p/' + R.pid] = { k: `${String(w.role || 'walk').slice(0, 24)}|${look}|${w.fair ? 1 : 0}`, d: packPed(cur.x, cur.z, cur.h, cur.vx, cur.vz, cur.pose, cur.flags, cur.shots) };
      R.last = unpackPed(q[Q + 'p/' + R.pid].d); R.at = t;
    } else if (pedDue(R.last, unpackPed(packPed(cur.x, cur.z, cur.h, cur.vx, cur.vz, cur.pose, cur.flags, cur.shots)), t - R.at, 1)) {
      const d = packPed(cur.x, cur.z, cur.h, cur.vx, cur.vz, cur.pose, cur.flags, cur.shots);
      q[Q + 'p/' + R.pid + '/d'] = d; R.last = unpackPed(d); R.at = t;
    }
    R.px = w.x; R.pz = w.z;
  }
  for (const [w, R] of H.peds) if (!seenW.has(w)) { q[Q + 'p/' + R.pid] = null; H.peds.delete(w); }
  const mk = marksOf(ev);
  if (mk !== H.mk) { q[Q + 'mk'] = mk; H.mk = mk; }
  if (Object.keys(q).length) up(q);
}

// ---------- joining someone else's ----------
let mine = null; // { id, by, pev (a stand-in event for kit.js markers / line), puppets: Map(pid -> w), nearT, lastNear, pT, g, bp, off, data }
export const inJob = () => !!mine;
export async function join(id) {
  const why = joinBlock(id); if (why) return why;
  const d = fbDb(), j = jobs[id]; if (!d) return 'Offline.';
  try { await d.M.set(d.M.ref(d.db, W_ + 'jobs/' + id + '/m/' + net.uid), { n: myName(), p: 0 }); } catch (e) { return 'Couldn\'t join that job.'; }
  const r = roomDb();
  mine = { id, by: j.by, pev: { marks: [], props: [], people: [], label: j.l }, puppets: new Map(), nearT: 0, lastNear: -1e9, pT: 0, g: '', bp: '', te: 0, mk: '', data: null, heist: HEIST.has(j.k), th: j.th };
  mine.off = r.M.onValue(r.M.child(r.room, 'jobp/' + id), (s) => { if (mine?.id === id) mine.data = s.val(); }, () => {});
  mission(mine.pev, `You joined *${j.n}*'s job: *${j.l}*.`, 6);
  if (dist(j.x, j.z) > 60) K.ctx.waypoint?.(j.x, j.z);
  fx.soundClick?.();
  return '';
}
export function leave(why = 'You left the job.') {
  if (!mine) return;
  const M = mine; mine = null;
  try { M.off?.(); } catch (e) { /* */ }
  for (const w of M.puppets.values()) dropMirror(w);
  for (const mk of [...M.pev.marks]) dropMarker(M.pev, mk);
  if (M.bp) { const [x, z] = M.bp.split(',').map(Number); K.ctx.clearWaypoint?.(x, z); }
  if (why) mission(M.pev, why, 5); else clearMission(M.pev);
  setTimeout(() => clearMission(M.pev), 5200);
  const j = jobs[M.id];
  if (j && j.st === 0) up({ [W_ + 'jobs/' + M.id + '/m/' + net.uid]: null });
}
function memberTick(dt) {
  const M = mine, j = jobs[M.id];
  if (!j || !alive(j)) { leave(j ? `${j.n} left the game. The job fell through.` : 'The job fell through.'); return; }
  // took part: near the job (or the host)
  const h = ctxx?.remote?.(M.by), dHost = h && Number.isFinite(h.x) ? Math.hypot(h.x - K.P.x, h.z - K.P.z) : Infinity;
  if (!K.P.dead && (dist(j.x, j.z) < NEAR_R || dHost < NEAR_R)) { M.nearT += dt; M.lastNear = performance.now(); }
  if ((M.pT -= dt) <= 0) { M.pT = 10; const p = Math.min(7200, Math.floor(M.nearT)); if (p !== M.sentP && j.st === 0) { M.sentP = p; up({ [W_ + 'jobs/' + M.id + '/m/' + net.uid + '/p']: p }); } }
  if (j.st !== 0) { finishMember(j); return; }
  // the line, timer and target
  if (j.g && j.g !== M.g) { M.g = j.g; mission(M.pev, j.g, 9); }
  if (j.te && j.te > net.now()) timer(M.pev, (j.te - net.now()) / 1000); else if (M.te) timer(M.pev, null);
  M.te = j.te || 0;
  if (j.bp !== M.bp) {
    if (M.bp) { const [x, z] = M.bp.split(',').map(Number); K.ctx.clearWaypoint?.(x, z); }
    M.bp = String(j.bp || '');
    if (M.bp) { const [x, z] = M.bp.split(',').map(Number); if (Number.isFinite(x) && Number.isFinite(z)) K.ctx.waypoint?.(x, z); }
  }
  // the people
  const D = M.data || {}, P = D.p || {}, nowMs = performance.now();
  for (const [pid, e] of Object.entries(P)) {
    if (!e || typeof e.d !== 'string') continue;
    let w = M.puppets.get(pid);
    if (w && !walkers.includes(w)) { M.puppets.delete(pid); w = null; }
    if (!w) {
      const [role, look, fair] = String(e.k || '').split('|'), N = unpackPed(e.d);
      const L = look ? look.split(',').map(Number) : null;
      w = addPuppet(role || 'walk', L && L.every(Number.isFinite) ? L : null, N.x, N.z, N.h);
      if (!w) continue;
      w.owner = M.by; w.nid = pid; w.fair = fair === '1'; w.coopPid = pid;
      M.puppets.set(pid, w); w.netD = '';
    }
    if (w.netD !== e.d) { w.netD = e.d; const N = unpackPed(e.d); N.at = nowMs; w.net = N; }
  }
  for (const [pid, w] of M.puppets) if (!P[pid]) { dropMirror(w); M.puppets.delete(pid); }
  // the markers
  const mk = String(D.mk || '');
  if (mk !== M.mk) {
    M.mk = mk;
    for (const m of [...M.pev.marks]) dropMarker(M.pev, m);
    for (const s of mk.split(';')) { const [x, z, c, r] = s.split(','); if (Number.isFinite(+x) && Number.isFinite(+z)) marker(M.pev, +x, +z, parseInt(c, 36) || 0xffd23f, Math.max(1, Math.min(9, +r || 3)), 3); }
  }
}
let paidIds = new Set();
try { paidIds = new Set(JSON.parse(localStorage.getItem('tat-coop-paid') || '[]')); } catch (e) { /* */ }
async function finishMember(j) {
  const M = mine, id = M.id;
  if (j.st !== 1) { leave(j.g ? `${String(j.g).replace(/[*#@]/g, '')}` : 'The job failed.'); return; }
  const near = performance.now() - M.lastNear < 30000, took = M.nearT >= PART_S;
  leave('');
  if (!took || !near) { mission(M.pev, took ? 'The job was done, but you were too far away for a cut.' : 'The job was done before you got there.', 6); setTimeout(() => clearMission(M.pev), 6200); return; }
  if (paidIds.has(id)) return;
  paidIds.add(id); try { localStorage.setItem('tat-coop-paid', JSON.stringify([...paidIds].slice(-40))); } catch (e) { /* */ }
  const d = fbDb();
  try { await d.M.update(d.M.ref(d.db), { [`rl/${net.uid}/jp`]: { t: TS(), i: id } }); } catch (e) { K.ctx.feed?.('Co-op cut refused: one cut every 20 seconds.'); return; }
  if (M.heist) {
    addBank(SETUP_HELP, `Helped with ${j.l}`);
    ui.announce('SETUP COMPLETE', `${j.l} · +$${SETUP_HELP.toLocaleString('en-US')} to your bank`, '#7cf29a');
    fx.soundGoal?.(); fx.soundCash?.();
  } else {
    const n = Math.max(2, Math.min(MAX_IN, +j.np || 2)), cash = Math.round((+j.a || 0) * SHARE[n]);
    if (cash > 0) K.ctx.reward(cash, `Co-op with ${j.n}: ${j.l}`, 'CO-OP JOB');
  }
  bumpDone();
}
function bumpDone() { for (const f of doneHooks) try { f(); } catch (e) { /* */ } }
const doneHooks = [];
export const onCoopDone = (f) => doneHooks.push(f); // (dailies.js, boards.js: a co-op job finished with someone else)

// ---------- invites (the Jobs site) ----------
export function invite(uid) {
  const id = myJobId(); if (!id || !uid || uid === net.uid) return 'Start a job first.';
  const ev = [...hosted.keys()].find((e) => hosted.get(e).id === id);
  sendEvent('jinv', { to: uid, id, n: String(ev?.label || 'a job').slice(0, 40), msg: myName() });
  return '';
}
// main.js: someone invited us
export function onInvite(e) {
  if (STORY || typeof e.id !== 'string' || !/^j[A-Za-z0-9]{4,24}$/.test(e.id)) return;
  invited.add(e.id);
  const who = String(e.msg || net.players[e.from]?.n || 'A player').slice(0, 24), what = String(e.n || 'a job').slice(0, 40);
  phoneText(who, `Come help me with ${what}. Join on the Jobs site, or reply Join.`, [{ label: 'Join', act: () => { join(e.id).then((why) => { if (why) K.ctx.feed?.(why); }); } }, { label: 'Not now', act: () => {} }]);
}

// ---------- the map and the street ----------
export function blips() {
  const out = [];
  for (const [id, j] of Object.entries(jobs)) {
    if (!alive(j) || j.st !== 0 || j.by === net.uid || mine?.id === id) continue;
    if (joinBlock(id)) continue;
    if (dist(j.x, j.z) > 1500) continue;
    out.push({ x: j.x, z: j.z, color: '#4aa3ff', size: 6, label: '+', name: `Co-op: ${j.l} with ${j.n} (walk up, E to join)` });
  }
  if (mine && mine.bp) { const [x, z] = mine.bp.split(',').map(Number); if (Number.isFinite(x)) out.push({ x, z, type: mine.heist ? 'mdrop' : null, color: '#ffd23f', size: 6, label: '', name: `Co-op: ${mine.pev.label}` }); }
  return out;
}
function nearestJoinable(x, z) {
  let best = null, bd = Infinity;
  for (const [id, j] of Object.entries(jobs)) {
    if (j.by === net.uid || joinBlock(id)) continue;
    const h = ctxx?.remote?.(j.by), pts = [[j.x, j.z]]; if (h && Number.isFinite(h.x)) pts.push([h.x, h.z]);
    for (const [px, pz] of pts) { const d = Math.hypot(px - x, pz - z); if (d < 9 && d < bd) { bd = d; best = id; } }
  }
  return best;
}
export function joinHint(x, z) { const id = nearestJoinable(x, z); return id ? `Press <kbd>E</kbd> to join ${String(jobs[id].n).replace(/[<>&]/g, '')}'s job: ${String(jobs[id].l).replace(/[<>&]/g, '')}` : ''; }
export function joinHere(x, z) { const id = nearestJoinable(x, z); if (!id) return false; join(id).then((why) => { if (why) K.ctx.feed?.(why); }); return true; }

// ---------- every frame (events.js) ----------
let tickAt = 0;
export function tick(dt, events) {
  { const n = performance.now(); dt = Math.min(1, Math.max(0, (n - (tickAt || n)) / 1000)); tickAt = n; } // (real seconds: heartbeats and timers mustn't crawl when frames are slow)
  if (!online()) { if (mine) leave(''); return; }
  listen();
  if (avail !== false || performance.now() - hostFailAt > 600000) {
    for (const ev of events) if (!ev.coopId && !mine && shareable(ev) && !myJobId()) open(ev);
  }
  for (const [ev, H] of [...hosted]) { if (!events.includes(ev) && !ev.done) { ev.done = true; ev.ok = false; } hostTick(ev, H, dt); }
  if (mine) memberTick(dt);
  // tidy: anyone deletes a job (and its people) whose host went quiet for 2 minutes
  if ((tidyT -= dt) <= 0) {
    tidyT = 60;
    const now = net.now(), del = {};
    for (const [id, j] of Object.entries(jobs)) if (typeof j.u !== 'number' || now - j.u > 120000) { del[W_ + 'jobs/' + id] = null; del[W_ + 'jobp/' + id] = null; }
    if (Object.keys(del).length) up(del);
  }
}
let tidyT = 20;
export const busy = () => !!mine; // (no new street events of our own while we help someone)
export const stats = () => ({ jobs: Object.keys(jobs).length, hosted: [...hosted.values()].map((H) => ({ id: H.id, peds: H.peds.size, ok: H.ok })), mine: mine ? { id: mine.id, puppets: mine.puppets.size, nearT: Math.round(mine.nearT) } : null, avail });
