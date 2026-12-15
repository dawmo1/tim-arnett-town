// Flynn's rage meter (story mode, docs/story.md). Once Mission 1 introduces it, the meter drains over 5 minutes of
// freeplay and stands still during a mission's story parts and cut-scenes. A hit of his vape (V on foot; vapes from any
// corner store's counter, 10 hits each) fills it again. Empty: red creeps in, then pure rage (red vision, fists that
// throw people and dent cars, faster on his feet), then a blackout; he comes to with everything round him wrecked and
// the cops on their way. Missions can also set it off on purpose (start({ wreck: false, ... })).
const SAVE = 'tat-story-rage', DRAIN = 300, HITS = 10;
const st = { on: false, m: 1, hits: 0 };
try { const p = JSON.parse(localStorage.getItem(SAVE) || 'null'); if (p) Object.assign(st, { on: !!p.on, m: Math.max(0.05, Math.min(1, +p.m || 1)), hits: Math.max(0, p.hits | 0) }); } catch { /* private mode */ }
st.m = 1; // (Dain 2026-12-15: every rejoin starts with the vape meter full)
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(st)); } catch { /* private mode */ } };
let ctx = null, rage = null, saveT = 0, el = null;

// main.js: { me(), puff(), say(text), fade(on), wreck(r), tipoff(), feed(t), sound(k) }
export function initRage(c) { ctx = c; }
export const on = () => st.on;
export const level = () => st.m;
export const hits = () => st.hits;
export const active = () => !!rage && rage.phase === 'rage';
export const busy = () => !!rage;
export const mul = () => (active() ? 6 : 1); // melee damage while raging
export const speed = () => (active() ? 1.35 : 1);
export function introduce() { st.on = true; st.m = 1; save(); }
export function setLevel(m) { st.m = Math.max(0.05, Math.min(1, m)); save(); } // (Mission 1's lesson: run it low, then a hit tops it up)
export function giveVape() { st.hits += HITS; save(); }
// V on foot: a hit (true = it happened)
export function hit() {
  if (!st.on || rage || st.hits <= 0) return false;
  st.hits--; st.m = 1; save();
  ctx.puff?.(); return true;
}

function overlay() {
  if (el) return el;
  el = document.createElement('div'); el.id = 'rageFx';
  document.body.append(el);
  return el;
}
// o: { wreck (default true): the blackout and the wrecked street after; secs: how long the rage lasts; onEnd() }
export function start(o = {}) {
  if (rage) return;
  rage = { phase: 'red', t: 0, wreck: o.wreck !== false, secs: o.secs ?? 14, onEnd: o.onEnd || null };
  overlay().className = 'red';
  ctx.sound?.('rage');
}
export function stop() { // (a mission ending early: no blackout)
  if (!rage) return;
  rage = null; if (el) el.className = '';
  st.m = 1; save();
}

export function update(dt, freeplay) {
  if (rage) {
    rage.t += dt;
    if (rage.phase === 'red' && rage.t > 1.6) { rage.phase = 'rage'; rage.t = 0; el.className = 'rage'; ctx.say?.(['RAAAAGH!', 'I SWEAR TO GOD!', 'AAAARGH!'][Math.floor(Math.random() * 3)]); }
    else if (rage.phase === 'rage' && rage.t > rage.secs) {
      if (!rage.wreck) { const f = rage.onEnd; stop(); f?.(); return; }
      rage.phase = 'black'; rage.t = 0; ctx.fade(true);
    } else if (rage.phase === 'black' && !rage.done && rage.t > 1.2) {
      rage.done = true; ctx.wreck?.(26); ctx.tipoff?.(); el.className = '';
    } else if (rage.phase === 'black' && rage.t > 2.6) {
      ctx.fade(false); ctx.feed?.('Flynn blacked out. When he came to, everything round him was wrecked.');
      const f = rage.onEnd; rage = null; st.m = 1; save(); f?.();
    }
    return;
  }
  if (!st.on || !freeplay) return;
  st.m = Math.max(0, st.m - dt / DRAIN);
  if ((saveT -= dt) <= 0) { saveT = 10; save(); }
  if (st.m <= 0) start();
}
