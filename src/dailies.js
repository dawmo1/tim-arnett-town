// Daily objectives and weekly crew goals (review ACT-IDEA-3, Phase 8; online only), shown in the phone's Jobs app.
// Every day (Central time) three objectives, one easy, one medium, one hard, picked from the date, so everyone has the
// same three; each pays its reward into your cash the moment it's done; all three on a day keeps your streak going, and
// every 7th day in a row pays a STREAK_BONUS. Saved at the top-level dly/{uid} = { d (day), c/{0-2} (progress),
// p/{0-2} (the day each was paid: the rules take each once a day, with the rl/{uid}/dy stamp), s (streak), sd }.
// Weekly crew goal: one goal a week for every crew (from the week number), the members' work added up in
// rooms/WORLD/cgoal/{cid} = { w, k, n, c, p, t }; done, any member's game pays CG_PAY into the crew's treasury in the
// update that marks it paid (the rules tie the two).
import * as stats from './stats.js';
import { net, fbDb } from './net.js';
import * as crews from './crews.js';
import { addCash } from './economy.js';
import { STORY } from './story/mode.js';
import { K } from './events/kit.js';
import { onCoopDone } from './jobnet.js';
import { onRaceDone } from './races.js';
import * as boards from './boards.js';
import * as ui from './ui.js';
import * as fx from './fx.js';

// [id, text, target, counter]: counters are bumped by mark(counter, n)
export const POOL = [
  [ // easy: $500
    ['crime1', 'Stop a street crime', 1, 'crime'], ['help1', 'Help someone in the street', 1, 'help'], ['walk1', 'Walk or run half a mile', 805, 'foot'],
    ['snap1', 'Post a photo on Instasnap', 1, 'snap'], ['ebike', 'Ride an e-bike 1 mile', 1609, 'ebike'], ['drive5', 'Drive 3 miles', 4828, 'drive'],
  ],
  [ // medium: $1,000
    ['crime3', 'Stop 3 street crimes', 3, 'crime'], ['drive15', 'Drive 10 miles', 16093, 'drive'], ['biz1', 'Finish a business or starter job', 1, 'biz'],
    ['srace', 'Win a street race or a stunt', 1, 'srace'], ['help3', 'Help 3 people in the street', 3, 'help'],
  ],
  [ // hard: $2,000
    ['ev5', 'Finish 5 street events', 5, 'ev'], ['coop', 'Finish a co-op job with another player', 1, 'coop'], ['prace', 'Finish a player race against someone', 1, 'prace'],
    ['drive40', 'Drive 25 miles', 40234, 'drive'], ['biz3', 'Finish 3 business or starter jobs', 3, 'biz'],
  ],
];
export const REWARD = [500, 1000, 2000], STREAK_BONUS = 3000, STREAK_EVERY = 7; // ($3,500 a day at most; Dain 2026-12-21: lowered from 1,500 / 3,000 / 5,000 + 7,500, "a lot of cash for like posting on instasnap")
// weekly crew goals: { text, n (target), counter }
export const CG_KINDS = [
  { text: 'Finish 30 street events or co-op jobs between you', n: 30, c: 'ev' },
  { text: 'Finish 6 player races between you', n: 6, c: 'prace' },
  { text: 'Finish 3 heist setups', n: 3, c: 'setup' },
  { text: 'Drive 250 miles between you', n: 250, c: 'km' },
];
export const CG_PAY = 50000;
export const WEEK0 = 1797228000000; // Monday 2026-12-14 00:00 Central (UTC-6): week 0
const DAY = 86400000, WEEK = 604800000, TZ = 21600000;
export const dayNo = (ms = net.now()) => Math.floor((ms - TZ) / DAY);
export const weekNo = (ms = net.now()) => Math.max(0, Math.floor((ms - WEEK0) / WEEK));
const hash = (n) => { let x = (n * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return x >>> 0; };
export function todays(d = dayNo()) { return POOL.map((tier, i) => tier[hash(d * 3 + i + 11) % tier.length]); }
export const weekKind = (w = weekNo()) => hash(w + 977) % CG_KINDS.length;

const online = () => !STORY && net.online && !!fbDb() && !!net.uid;
const TS = () => fbDb()?.M.serverTimestamp();
const up = (o) => { const d = fbDb(); return d ? d.M.update(d.M.ref(d.db), o) : Promise.reject(new Error('offline')); };
// my state for today
const S = { loaded: false, loading: false, d: -1, c: [0, 0, 0], p: [0, 0, 0], s: 0, sd: -1, dirty: false, saveT: 0, avail: null, paying: false };
async function load() {
  if (S.loaded || S.loading || !online()) return;
  S.loading = true;
  try {
    const d = fbDb(), v = (await d.M.get(d.M.ref(d.db, 'dly/' + net.uid))).val() || {};
    S.d = +v.d || -1; S.c = [0, 1, 2].map((i) => +v.c?.[i] || 0); S.p = [0, 1, 2].map((i) => +v.p?.[i] || 0); S.s = +v.s || 0; S.sd = +v.sd || -1;
    S.loaded = true; S.avail = true;
  } catch (e) { S.avail = false; S.failAt = performance.now(); }
  S.loading = false;
}
function roll() { // a new day: fresh progress (the streak stays until a day is missed)
  const d = dayNo();
  if (S.d === d) return;
  S.d = d; S.c = [0, 0, 0]; S.dirty = true;
  if (S.sd < d - 1) S.s = 0;
}
// something that counts happened (n: how much; distances in metres)
const pendingCrew = { ev: 0, prace: 0, setup: 0, km: 0 };
export function mark(counter, n = 1) {
  if (!online() || !(n > 0)) return;
  stats.fromDaily(counter, n); // (the menu Profile's lifetime stats)
  if (pendingCrew[counter] !== undefined) pendingCrew[counter] += counter === 'km' ? n / 1609.344 : n;
  if (counter === 'drive') pendingCrew.km += n / 1609.344; // (the counter is still called km; it counts miles)
  if (!S.loaded) return;
  roll();
  todays().forEach(([, , target, c], i) => { if (c === counter && S.c[i] < target) { S.c[i] = Math.min(target, S.c[i] + n); S.dirty = true; } });
}
// the list for the app: [{ text, target, n, reward, paid }], plus the streak
export function status() {
  if (S.loaded) roll();
  const list = todays().map(([id, text, target], i) => ({ id, text, target, n: Math.min(target, S.c[i] || 0), reward: REWARD[i], paid: S.p[i] === S.d, dist: target >= 800 }));
  return { list, streak: S.s, today: S.sd === S.d, bonus: STREAK_BONUS, every: STREAK_EVERY, loaded: S.loaded, avail: S.avail, left: DAY - ((net.now() - TZ) % DAY) };
}
async function claim(i) {
  const d = S.d, [, text] = todays(d)[i];
  try { await up({ [`dly/${net.uid}/p/${i}`]: d, [`dly/${net.uid}/d`]: d, [`dly/${net.uid}/c/${i}`]: Math.floor(S.c[i]), [`rl/${net.uid}/dy`]: { t: TS(), i: `${d}|${i}` } }); }
  catch (e) { return false; }
  S.p[i] = d;
  addCash(REWARD[i], `Daily: ${text}`);
  ui.announce('DAILY DONE', `${text} · +$${REWARD[i].toLocaleString('en-US')}`, '#7cf29a'); fx.soundGoal?.(); fx.soundCash?.();
  if (S.p.every((x) => x === d) && S.sd !== d) {
    const s = S.sd === d - 1 ? S.s + 1 : 1;
    await new Promise((r) => setTimeout(r, 2200)); // (the dy stamp wants 2 s between writes)
    try {
      const o = { [`dly/${net.uid}/s`]: s, [`dly/${net.uid}/sd`]: d };
      if (s % STREAK_EVERY === 0) o[`rl/${net.uid}/dy`] = { t: TS(), i: `${d}|s` };
      await up(o);
      S.s = s; S.sd = d;
      if (s % STREAK_EVERY === 0) { addCash(STREAK_BONUS, `Daily streak: ${s} days`); ui.announce('STREAK BONUS', `${s} days in a row · +$${STREAK_BONUS.toLocaleString('en-US')}`, '#ffd23f'); }
      else ui.addFeed?.(`Daily streak: ${s} day${s === 1 ? '' : 's'}`);
      boards.streak(s);
    } catch (e) { /* (tried again next time the app or a tick looks) */ }
  }
  return true;
}
// ---------- weekly crew goal ----------
const CG = { rec: null, at: -1e9, busy: false, seen: {} };
try { CG.seen = JSON.parse(localStorage.getItem('tat-cgoal-seen') || '{}'); } catch (e) { /* */ }
export function crewGoal() {
  const cid = crews.myId(); if (!cid) return null;
  const w = weekNo(), k = weekKind(w), K_ = CG_KINDS[k], r = CG.rec && CG.rec.cid === cid && +CG.rec.w === w ? CG.rec : null;
  return { cid, w, k, text: K_.text, n: K_.n, c: Math.min(K_.n, Math.floor(+r?.c || 0)), paid: r?.p === true, pay: CG_PAY, left: WEEK - ((net.now() - WEEK0) % WEEK) };
}
async function crewTick() {
  const cid = crews.myId(), d = fbDb();
  if (!cid || !d || CG.busy) return;
  CG.busy = true;
  try {
    const w = weekNo(), k = weekKind(w), K_ = CG_KINDS[k];
    const add = Math.min(50, Math.floor(pendingCrew[K_.c] || 0));
    const ref = d.M.ref(d.db, 'rooms/WORLD/cgoal/' + cid);
    if (add > 0) {
      pendingCrew[K_.c] -= add;
      const r = await d.M.runTransaction(ref, (cur) => {
        if (!cur || +cur.w !== w) return { w, k, n: K_.n, c: add, p: false, t: d.M.serverTimestamp() };
        return { ...cur, c: Math.min(100000, (+cur.c || 0) + add), t: d.M.serverTimestamp() };
      }).catch(() => null);
      if (!r || !r.committed) pendingCrew[K_.c] += add;
    }
    for (const c of Object.keys(pendingCrew)) if (c !== K_.c) pendingCrew[c] = 0; // (only this week's kind counts)
    const v = (await d.M.get(ref)).val();
    CG.rec = v ? { ...v, cid } : null;
    if (v && +v.w === w && v.p !== true && +v.c >= +v.n) {
      const bk = (await d.M.get(d.M.ref(d.db, `rooms/WORLD/crews/${cid}/bk`))).val();
      if (typeof bk === 'number') await up({ [`rooms/WORLD/cgoal/${cid}/p`]: true, [`rooms/WORLD/crews/${cid}/bk`]: bk + CG_PAY }).then(() => { CG.rec.p = true; crews.logBk('Weekly crew goal', CG_PAY, cid); }, () => {});
    }
    const key = cid + ':' + w;
    if (CG.rec?.p === true && +CG.rec.w === w && !CG.seen[key]) {
      CG.seen = { [key]: 1 }; try { localStorage.setItem('tat-cgoal-seen', JSON.stringify(CG.seen)); } catch (e) { /* */ }
      ui.announce('CREW GOAL DONE', `${K_.text} · +$${CG_PAY.toLocaleString('en-US')} to the treasury`, '#7cf29a');
    }
  } catch (e) { /* (rules not published, offline: tried again in a minute) */ }
  CG.busy = false;
}

// ---------- every frame (events.js) ----------
let last = null, flushT = 0, crewT = 10;
export function tick(dt) {
  if (!online()) return;
  if (!S.loaded && (S.avail !== false || performance.now() - (S.failAt || 0) > 600000)) load();
  // distances: on foot, driving, on an e-bike
  const me = K.ctx?.me?.(), v = me?.veh, x = v ? v.x : K.P.x, z = v ? v.z : K.P.z;
  if (last && !K.P.dead && me) {
    const d = Math.hypot(x - last.x, z - last.z);
    if (d > 0.05 && d < 60 * Math.max(dt, 0.016)) {
      if (!v && !me.swim) mark('foot', d);
      else if (v && !me.seat && v.T?.ebike) mark('ebike', d);
      else if (v && !me.seat && !v.T?.bike && !v.T?.boat && !v.T?.heli && !v.T?.plane) mark('drive', d);
    }
  }
  last = { x, z };
  if (S.loaded && !S.paying) {
    roll();
    const t = todays(), i = t.findIndex(([, , target], k) => S.c[k] >= target && S.p[k] !== S.d);
    if (i >= 0) { S.paying = true; claim(i).finally(() => { S.paying = false; }); }
  }
  if (S.loaded && S.dirty && (flushT -= dt) <= 0) {
    flushT = 30; S.dirty = false;
    up({ [`dly/${net.uid}/d`]: S.d, [`dly/${net.uid}/c/0`]: Math.floor(S.c[0]), [`dly/${net.uid}/c/1`]: Math.floor(S.c[1]), [`dly/${net.uid}/c/2`]: Math.floor(S.c[2]) }).catch(() => { S.dirty = true; });
  }
  if ((crewT -= dt) <= 0) { crewT = 60; crewTick(); }
}
export const pokeCrew = () => { crewT = Math.min(crewT, 1); };
// a street event / job / setup finished (events.js)
export function evDone(ev) {
  if (!ev.ok) return;
  const th = ev.theme;
  if (th === 'crime') mark('crime');
  if (th === 'help' || th === 'chaos') mark('help');
  if (th === 'race') mark('srace');
  if (th === 'biz' || th === 'starter') mark('biz');
  if (th === 'heist') mark('setup');
  if (th === 'crime' || th === 'help' || th === 'chaos' || th === 'race') mark('ev');
}
if (!STORY) {
  onCoopDone(() => { mark('coop'); mark('ev'); });
  onRaceDone(({ racers }) => { if (racers >= 2) mark('prace'); });
}
