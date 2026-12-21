// Admin console: Spudify moderation (src/beats.js). `tracks` lists the newest / most played / reported tracks,
// `trackdel <id>` takes one down (its reports and listen marks go with it), `trackok <id>` clears its reports.
import * as B from './beats.js';

const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`; };
export function musicCommands({ print, ok, err }) {
  const fail = (e) => err(/permission/i.test(e?.code || e?.message || '') ? 'refused (are the new database rules published? are you an admin?)' : e?.code || e?.message || String(e));
  const show = (t) => print(`${t.id}  "${t.ti}" by ${t.n}  ·  ${t.pl} paid listen${t.pl === 1 ? '' : 's'}  ·  ${ago(t.t)} ago`);
  return {
    tracks: { a: 1, use: '[new | top | reported | <artist uid>] [how many]', help: 'Spudify tracks: newest, most played, reported, or one artist\'s', async run(a) {
      if (!B.online()) return err('Offline: Spudify lives on the online server.');
      const k = String(a[0] || 'new').toLowerCase(), n = Math.max(1, Math.min(60, parseInt(a[1], 10) || 15));
      try {
        if (k === 'reported') {
          const l = await B.reported();
          if (!l.length) return print('No reported tracks.', 'dim');
          for (const r of l.slice(0, n)) { const t = await B.one(r.id); print(`${r.id}  ${r.n} report${r.n === 1 ? '' : 's'}${r.why.length ? ': ' + r.why.join(' / ') : ''}${t ? `  ·  "${t.ti}" by ${t.n} (${t.u})` : '  ·  (track already gone)'}`, 'err'); }
          return ok('trackdel <id> takes one down, trackok <id> clears its reports');
        }
        const l = k === 'top' ? await B.top(n) : k === 'new' ? await B.newest(n) : await B.byArtist(a[0]);
        if (!l.length) return print('No tracks.', 'dim');
        for (const t of l.slice(0, n)) show(t);
        ok(`${Math.min(n, l.length)} track${l.length === 1 ? '' : 's'}`);
      } catch (e) { fail(e); }
    } },
    trackdel: { a: 1, use: '<track id>', help: 'Take a Spudify track down (with its reports)', async run(a) {
      if (!a[0]) return err('trackdel <track id>   (tracks reported lists them)');
      try { const t = await B.one(a[0]); const e = await B.adminDelete(a[0]); if (e) return err(e); ok(t ? `Took down "${t.ti}" by ${t.n}` : 'Deleted (it was already gone; reports cleared)'); } catch (e) { fail(e); }
    } },
    trackok: { a: 1, use: '<track id>', help: 'Clear the reports on a Spudify track', async run(a) {
      if (!a[0]) return err('trackok <track id>');
      try { await B.clearReports(a[0]); ok('Reports cleared'); } catch (e) { fail(e); }
    } },
  };
}
