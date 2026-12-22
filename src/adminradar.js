// Admin console: what's going wrong and who's up to something. `faults` lists the errors players' games ran into
// (src/faults.js), `radar` flags accounts whose money or writes don't look like ordinary play, `features` times the parts
// of this game's frame, `audio` shows what the sound mixer is doing.
import { net, isAdmin, listFaults, delFaults, richest, radarData } from './net.js';
import { audioState } from './sound.js';
import { DAY_MAX } from './paytx.js';

const usd = (n) => '$' + Math.round(n).toLocaleString('en-US');
const why = (e) => (/permission|index/i.test(e?.code || e?.message || '') ? 'refused (are the new database rules published?)' : e?.code || e?.message || String(e));
// what counts as out of the ordinary; an admin decides, nothing here acts on anyone
export const FLAGS = { perHour: 3e6, minWorth: 5e6, unknown: 250000, sent: 0.5 * DAY_MAX, cars: 25, events: 60, crowd: 140, chat: 25 };
// rows: richest(); D: radarData(); today: the UTC day number. Pure, so it can be checked in node.
export function flagsOf(rows, D, today) {
  const by = new Map(), add = (uid, n, f, s) => { if (!uid || typeof uid !== 'string') return; const r = by.get(uid) || { uid, n: '', f: [], s: 0 }; if (n) r.n = n; r.f.push(f); r.s += s; by.set(uid, r); };
  for (const r of rows) {
    const h = r.pt / 3600;
    // (play time has only been counted since the profile update: under an hour of it says nothing about an old account)
    if (r.total > FLAGS.minWorth && h >= 1 && r.total / h > FLAGS.perHour) add(r.uid, r.n, `worth ${usd(r.total)} after ${h.toFixed(1)} h counted`, 2);
    if (r.total > 9e8) add(r.uid, r.n, `at the money cap (${usd(r.total)})`, 5);
    const odd = (r.log || []).filter((x) => x && +x.a >= FLAGS.unknown && /^(unknown)?$/i.test(String(x.w || '')));
    if (odd.length) add(r.uid, r.n, `${odd.length} unexplained gain${odd.length === 1 ? '' : 's'} up to ${usd(Math.max(...odd.map((x) => +x.a)))}`, 3);
  }
  for (const [uid, m] of Object.entries(D.sent)) if (m?.d === today && m.s >= FLAGS.sent) add(uid, '', `sent ${usd(m.s)} to other players today`, 2);
  const count = (list, f) => { const c = new Map(); for (const x of list) { const u = f(x); if (typeof u === 'string' && u) c.set(u, (c.get(u) || 0) + 1); } return c; };
  const many = (c, max, what) => { for (const [u, n] of c) if (n > max) add(u, '', `${n} ${what}`, Math.min(6, 2 * n / max)); };
  many(count(Object.entries(D.vehicles), ([id, v]) => v?.po || v?.d || (/^a(.+)_[dv]/.exec(id) || [])[1]), FLAGS.cars, 'cars in the world');
  many(count(Object.values(D.events), (e) => e?.from), FLAGS.events, 'events waiting');
  many(count(Object.values(D.chat), (e) => e?.u), FLAGS.chat, 'chat lines');
  const crowd = new Map(); for (const c of Object.values(D.cells)) for (const [u, a] of Object.entries(c?.a || {})) crowd.set(u, (crowd.get(u) || 0) + Object.keys(a || {}).length);
  many(crowd, FLAGS.crowd, 'townspeople and cars published');
  return [...by.values()].sort((a, b) => b.s - a.s);
}

export function radarCommands({ print, ok, err, C }) {
  const online = () => { if (net.online && isAdmin()) return true; err('Not connected as an admin.'); return false; };
  return {
    faults: { a: 1, use: '[all | clear]', help: "Errors players' games ran into, most games first (this build; all = every build)", async run([a]) {
      if (!online()) return;
      try {
        const all = Object.entries(await listFaults()).map(([id, f]) => ({ id, ...f }));
        if (a === 'clear') { if (all.length) await delFaults(all.map((f) => f.id)); return ok(`Deleted ${all.length}.`); }
        const b = document.querySelector('meta[name="tat-build"]')?.content || '', rows = (a === 'all' ? all : all.filter((f) => f.b === b)).sort((x, y) => y.n - x.n || y.t - x.t);
        if (!rows.length) return print(`No errors reported${a === 'all' ? '' : ` for this build (${all.length} for older ones: faults all)`}.`, 'dim');
        for (const f of rows.slice(0, 40)) { print(`${f.n} game${f.n === 1 ? '' : 's'}  ·  ${f.m}`); print(`   ${f.s}  ·  last ${new Date(f.t).toLocaleString()}${a === 'all' ? '  ·  build ' + f.b : ''}`, 'dim'); }
        return ok(`${rows.length} kind${rows.length === 1 ? '' : 's'} of error`);
      } catch (e) { return err('Could not read them: ' + why(e)); }
    } },
    radar: { a: 1, help: "Accounts whose money or activity doesn't look like ordinary play (look before you ban: balance <name>)", async run() {
      if (!online()) return;
      print('Reading saves and the busiest writers...', 'dim');
      try {
        const [rows, D] = await Promise.all([richest(40), radarData()]), out = flagsOf(rows, D, Math.floor(net.now() / 86400000));
        if (!out.length) return ok('Nothing stands out.');
        for (const r of out.slice(0, 25)) print(`${r.n || net.players[r.uid]?.n || '?'}  ·  ${r.uid}${net.players[r.uid] ? '  ·  online' : ''}`) || print('   ' + r.f.join('  ·  '), 'dim');
        return ok(`${out.length} to look at. balance <uid> shows their money moves.`);
      } catch (e) { return err('Could not read it: ' + why(e)); }
    } },
    features: { a: 1, use: '[seconds]', help: 'Which parts of the game take the most time in a frame (default 5 s)', run([a]) {
      const s = Math.max(2, Math.min(30, +a || 5)); print(`timing for ${s} s...`, 'dim');
      C.featTimes(s).then((r) => {
        for (const x of r.rows.slice(0, 14)) print(`${x.k.padEnd(18)} ${(x.ms / r.frames).toFixed(3)} ms a frame${x.bad ? `  ·  failed ${x.bad} times` : ''}`, x.bad ? 'err' : undefined);
        ok(`${r.frames} frames`);
      });
    } },
    audio: { a: 1, help: 'What the sound mixer is playing right now', run() {
      const a = audioState();
      print(`one-shots playing ${a.voices}  ·  loops ${a.loops.length}${a.meter ? `  ·  level ${(20 * Math.log10(a.meter.rms || 1e-5)).toFixed(1)} dB, peak ${(20 * Math.log10(a.meter.peak || 1e-5)).toFixed(1)} dB` : ''}`);
      for (const l of a.loops.slice(0, 12)) print(`  ${l.name}  ·  ${Math.round(l.d * 3.28084)} ft  ·  gain ${l.g.toFixed(3)}  ·  ${l.id}`, 'dim');
    } },
  };
}
