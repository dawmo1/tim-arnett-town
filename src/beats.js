// Beats and Spudify (Dain, 2026-12-21: "FL studio mockup where you can make simple beats and post them to a mock spotify
// and get $5 for every listen"). Online only. The beat maker is the phone's Cornfield Loops (src/web/sites/cornloops.js),
// the streaming site Spudify (src/web/sites/spudify.js), the sound src/beatsynth.js. This file is the data.
// - Drafts: this browser's own (localStorage tat-beats, up to MAX_DRAFTS).
// - Posted tracks (top level, rules from tools/rules-music.mjs): beats/{id} = { u, n artist, ti title, p pattern, bpm, k
//   kit, nt notes, sw swing, t, pl paid listens }. Accounts only; a post needs the stamp rl/{uid}/bt (2 minutes apart);
//   the artist or an admin deletes it. Reports: beatRep/{id}/{uid} = { t, m } (admins read and clear them).
// - A paid listen: another player (an account) plays the track: beatStart/{me} = { b, t } goes up when it starts; after
//   LISTEN_SECS of playing one update writes beatPlays/{id}/{me} = today (UTC day number, once a day per track per
//   listener), beats/{id}/pl + 1, beatEarn/{artist}/{day} = { c: count + 1, i: the pay id } (at most DAY_CAP_LISTENS)
//   and beatPay/{artist}/{p<day>_<id>_<me>} = { a: PAY, b, l, n, t }. The rules tie all four together and check the
//   start stamp is LISTEN_SECS old, so no self-listens, no second pay the same day, no pay past the cap.
// - The artist's game banks each beatPay record once (ids remembered in localStorage tat-beatpay) and deletes it.
import { net, fbDb, account, isAdmin } from './net.js';
import { censor, hateName } from './chatfilter.js';
import { STORY } from './story/mode.js';
import { clean, ntCode, encode, decode } from './beatsynth.js';

export const PAY = 5, DAY_CAP_LISTENS = 100, DAY_CAP = PAY * DAY_CAP_LISTENS; // $5 a listen, $500 a day per artist
export const LISTEN_SECS = 20, POST_GAP = 120000, MAX_DRAFTS = 24, TITLE_MAX = 40;
const DAY = 86400000;
const DKEY = 'tat-beats', SEEN = 'tat-beatpay';
let ctx = null;
// main.js: { uid(), name(), ready() (the profile is loaded: banking sticks), addBank(n, why), save(), feed(text) }
export function initBeats(c) { ctx = c; setInterval(tick, 1000); }
export const online = () => !STORY && !!fbDb() && !!net.uid;
export const isAccount = () => { try { return !account().guest; } catch { return false; } };
export const myUid = () => net.uid;
const TS = () => fbDb().M.serverTimestamp();
export const today = () => Math.floor((net.now ? net.now() : Date.now()) / DAY);
const myName = () => String(account().name || ctx?.name?.() || 'Player').slice(0, 24);
export const cleanTitle = (t) => censor(String(t || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX));
export function titleProblem(t) {
  const s = String(t || '').trim();
  if (!s) return 'Give the beat a title';
  if (s.length > TITLE_MAX) return `Titles are ${TITLE_MAX} characters at most`;
  if (hateName(s)) return "That title isn't allowed";
  return '';
}

// ---------- drafts ----------
export function drafts() { try { const l = JSON.parse(localStorage.getItem(DKEY) || '[]'); return Array.isArray(l) ? l.filter((d) => d && d.id) : []; } catch { return []; } }
function keepDrafts(l) { try { localStorage.setItem(DKEY, JSON.stringify(l.slice(0, MAX_DRAFTS))); } catch { /* private mode */ } }
export function saveDraft(d) {
  const l = drafts(), b = clean(d), rec = { ...b, id: d.id || 'd' + Date.now().toString(36), ti: String(d.ti || 'Untitled').slice(0, TITLE_MAX), at: Date.now() };
  const i = l.findIndex((x) => x.id === rec.id);
  if (i >= 0) l.splice(i, 1);
  else if (l.length >= MAX_DRAFTS) return { err: `You have ${MAX_DRAFTS} saved beats: delete one first` };
  l.unshift(rec); keepDrafts(l);
  return { rec };
}
export function deleteDraft(id) { keepDrafts(drafts().filter((d) => d.id !== id)); }

// ---------- reading tracks ----------
const asTrack = (id, v) => (v && typeof v === 'object' && typeof v.u === 'string' ? { id, u: v.u, n: censor(String(v.n || 'Artist')).slice(0, 24), ti: censor(String(v.ti || 'Untitled')).slice(0, TITLE_MAX), ...clean(v), t: +v.t || 0, pl: Math.max(0, +v.pl || 0) } : null);
const list = (snap) => { const out = []; snap.forEach((c) => { const t = asTrack(c.key, c.val()); if (t) out.push(t); }); return out; };
export async function newest(n = 30) {
  const d = fbDb(); if (!d) return [];
  const { M, db } = d;
  return list(await M.get(M.query(M.ref(db, 'beats'), M.orderByChild('t'), M.limitToLast(n)))).sort((a, b) => b.t - a.t);
}
export async function top(n = 30) {
  const d = fbDb(); if (!d) return [];
  const { M, db } = d;
  return list(await M.get(M.query(M.ref(db, 'beats'), M.orderByChild('pl'), M.limitToLast(n)))).sort((a, b) => b.pl - a.pl || b.t - a.t);
}
export async function byArtist(uid) {
  const d = fbDb(); if (!d) return [];
  const { M, db } = d;
  return list(await M.get(M.query(M.ref(db, 'beats'), M.orderByChild('u'), M.equalTo(uid)))).sort((a, b) => b.t - a.t);
}
export async function one(id) {
  const d = fbDb(); if (!d || !/^[A-Za-z0-9_-]{4,40}$/.test(id)) return null;
  return asTrack(id, (await d.M.get(d.M.ref(d.db, 'beats/' + id))).val());
}
// what an artist made today (paid listens) and in all
export async function earnings(uid = net.uid) {
  const d = fbDb(); if (!d) return { today: 0, all: 0, tracks: 0 };
  const [e, mine] = await Promise.all([d.M.get(d.M.ref(d.db, `beatEarn/${uid}/${today()}`)).catch(() => null), byArtist(uid)]);
  const c = +(e?.val()?.c) || 0;
  return { today: c, all: mine.reduce((a, t) => a + t.pl, 0), tracks: mine.length, list: mine };
}

// ---------- posting ----------
let lastPost = 0;
export async function post(beat) {
  if (!online()) return { err: 'Spudify only works online' };
  if (!isAccount()) return { err: 'Make an account (Character > Account) to post beats: guests can\'t be paid' };
  const bad = titleProblem(beat.ti);
  if (bad) return { err: bad };
  if (Date.now() - lastPost < POST_GAP) return { err: `One post every ${POST_GAP / 60000} minutes: wait ${Math.ceil((POST_GAP - (Date.now() - lastPost)) / 1000)} s` };
  const b = clean(beat);
  if (!decode(b.p).some(Boolean)) return { err: "There's nothing in the beat yet" };
  const { M, db } = fbDb(), id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), uid = net.uid;
  const rec = { u: uid, n: myName(), ti: cleanTitle(beat.ti), p: encode(decode(b.p)), bpm: b.bpm, k: b.k, nt: ntCode(b.nt), sw: b.sw, t: TS(), pl: 0 };
  try {
    await M.update(M.ref(db), { ['beats/' + id]: rec, [`rl/${uid}/bt`]: { t: TS(), i: id } });
    lastPost = Date.now();
    return { id };
  } catch (e) {
    return { err: /permission/i.test(e?.code || e?.message || '') ? 'Spudify refused the post (posting too fast, or the site is closed for now)' : 'Could not post: ' + (e?.message || e) };
  }
}
export async function remove(id) {
  const d = fbDb(); if (!d) return 'Offline';
  try { await d.M.remove(d.M.ref(d.db, 'beats/' + id)); return ''; } catch { return 'Not allowed'; }
}
export async function report(id, why) {
  const d = fbDb(); if (!d) return 'Offline';
  try { await d.M.set(d.M.ref(d.db, `beatRep/${id}/${net.uid}`), { t: TS(), m: String(why || 'Reported').replace(/[<>]/g, '').slice(0, 60) }); return ''; } catch { return 'Already reported, or not allowed'; }
}

// ---------- listening ----------
// lst: the listen in progress { id, artist, secs, started, state: 'counting' | 'paid' | 'free: why' }
let lst = null;
export const listen = () => lst;
// a track starts playing: why it won't pay (or '' if it will once LISTEN_SECS have played)
export function startListen(tr) {
  lst = { id: tr.id, artist: tr.u, n: tr.n, secs: 0, state: 'counting', why: '' };
  const why = !online() ? 'offline' : tr.u === net.uid ? 'your own track' : !isAccount() ? 'guests don\'t pay artists: make an account' : paidToday(tr.id) ? 'already counted today' : '';
  if (why) { lst.state = 'free'; lst.why = why; return why; }
  const { M, db } = fbDb();
  M.set(M.ref(db, 'beatStart/' + net.uid), { b: tr.id, t: TS() }).then(() => { if (lst && lst.id === tr.id) lst.startOk = true; }, () => { if (lst && lst.id === tr.id) { lst.state = 'free'; lst.why = 'Spudify is closed for now'; } });
  return '';
}
export function stopListen() { lst = null; }
// seconds of playing (the streaming site's player calls this while it plays); resolves to the new state when it pays
export async function addListen(dt) {
  if (!lst || lst.state !== 'counting') return null;
  lst.secs += dt;
  if (lst.secs < LISTEN_SECS + 0.5 || lst.busy || !lst.startOk) return null;
  lst.busy = true;
  const r = await payListen(lst.id, lst.artist);
  if (!lst) return null;
  lst.busy = false; lst.state = r.ok ? 'paid' : 'free'; lst.why = r.why || '';
  return lst;
}
const PAID_KEY = 'tat-beatheard';
function paidMap() { try { return JSON.parse(localStorage.getItem(PAID_KEY) || '{}') || {}; } catch { return {}; } }
const paidToday = (id) => paidMap()[id] === today();
function markPaid(id) {
  const m = paidMap(), d = today(); m[id] = d;
  for (const k of Object.keys(m)) if (m[k] < d - 2) delete m[k];
  try { localStorage.setItem(PAID_KEY, JSON.stringify(m)); } catch { /* private mode */ }
}
export async function payListen(id, artist, tries = 2) {
  const { M, db } = fbDb(), me = net.uid, d = today();
  try {
    const [pl, ea, heard] = await Promise.all([M.get(M.ref(db, `beats/${id}/pl`)), M.get(M.ref(db, `beatEarn/${artist}/${d}`)), M.get(M.ref(db, `beatPlays/${id}/${me}`))]);
    if (!pl.exists()) return { ok: false, why: 'the track was taken down' };
    if (heard.val() === d) { markPaid(id); return { ok: false, why: 'already counted today' }; }
    const c = +(ea.val()?.c) || 0;
    if (c >= DAY_CAP_LISTENS) return { ok: false, why: 'the artist hit today\'s pay cap' };
    const pid = `p${d}_${id}_${me}`;
    await M.update(M.ref(db), {
      [`beatPlays/${id}/${me}`]: d,
      [`beats/${id}/pl`]: (+pl.val() || 0) + 1,
      [`beatEarn/${artist}/${d}`]: { c: c + 1, i: pid },
      [`beatPay/${artist}/${pid}`]: { a: PAY, b: id, l: me, n: myName(), t: TS() },
    });
    markPaid(id);
    return { ok: true };
  } catch (e) {
    if (tries > 1) { await new Promise((r) => setTimeout(r, 400 + Math.random() * 600)); return payListen(id, artist, tries - 1); } // (someone else's listen got in first: read again)
    return { ok: false, why: /permission/i.test(e?.code || e?.message || '') ? 'not counted (Spudify said no)' : 'not counted (offline?)' };
  }
}

// ---------- the artist's side: banking what listeners paid ----------
let seen = []; try { seen = JSON.parse(localStorage.getItem(SEEN) || '[]') || []; } catch { seen = []; }
let payRef = null, payUid = '', pend = { ids: [], a: 0 };
function remember(id) { seen.push(id); if (seen.length > 400) seen.splice(0, seen.length - 400); try { localStorage.setItem(SEEN, JSON.stringify(seen)); } catch { /* private mode */ } }
// pay-outs that came in during the last second go into the bank as one deposit (one feed line, one statement line)
function flush() {
  if (!pend.ids.length || !ctx?.ready?.()) return;
  const { ids, a } = pend; pend = { ids: [], a: 0 };
  for (const id of ids) remember(id);
  ctx.addBank(a, `Spudify: ${ids.length} listen${ids.length > 1 ? 's' : ''}`);
  try { ctx.save?.(); } catch { /* ignore */ }
  const d = fbDb(); if (d && payRef) for (const id of ids) d.M.remove(d.M.child(payRef, id)).catch(() => {});
}
function tick() {
  flush();
  if (!ctx || !online() || !ctx.ready?.()) return;
  if (payRef && payUid === net.uid) return;
  const { M, db } = fbDb();
  payUid = net.uid; payRef = M.ref(db, 'beatPay/' + payUid);
  M.onChildAdded(payRef, (s) => got(s.key, s.val()), () => { payRef = null; }); // (refused: the rules aren't published yet; tried again next tick)
}
function got(id, r) {
  if (seen.includes(id)) { const d = fbDb(); if (d && payRef) d.M.remove(d.M.child(payRef, id)).catch(() => {}); return; } // (banked; the delete didn't go through last time)
  if (!r || typeof r !== 'object' || pend.ids.includes(id)) return;
  const a = Math.floor(+r.a || 0);
  if (a >= 1 && a <= PAY) { pend.ids.push(id); pend.a += a; } else { remember(id); }
}

// ---------- admin console (src/adminmusic.js) ----------
export async function reported() {
  const d = fbDb(); if (!d) return [];
  const s = (await d.M.get(d.M.ref(d.db, 'beatRep'))).val() || {};
  return Object.entries(s).map(([id, by]) => ({ id, n: Object.keys(by || {}).length, why: Object.values(by || {}).map((x) => x?.m).filter(Boolean).slice(0, 3) })).sort((a, b) => b.n - a.n);
}
export async function adminDelete(id) {
  const d = fbDb(); if (!d || !isAdmin()) return 'Not connected as an admin';
  if (!/^[A-Za-z0-9_-]{4,40}$/.test(id)) return 'Not a track id';
  await d.M.update(d.M.ref(d.db), { ['beats/' + id]: null, ['beatRep/' + id]: null, ['beatPlays/' + id]: null });
  return '';
}
export async function clearReports(id) { const d = fbDb(); if (!d) return; await d.M.remove(d.M.ref(d.db, 'beatRep/' + id)); }
