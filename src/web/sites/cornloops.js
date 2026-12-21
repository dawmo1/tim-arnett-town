// Cornfield Loops (www.cornfieldloops.com): the beat maker. A 16-step grid of 8 tracks (kick, snare, clap, hat, perc,
// bass, two synths), a tempo, swing, five kits and a note for each pitched track; play / stop, saved beats in this
// browser, and Post to Spudify. Sound: src/beatsynth.js. Opens from the phone, and from the laptop in a business you own.
import { registerSite } from '../registry.js';
import { h } from '../dom.js';
import * as K from '../kit.js';
import * as S from '../../beatsynth.js';
import * as B from '../../beats.js';
import { isOpen } from '../browser.js';
import { STORY } from '../../story/mode.js';
import { musicStyle } from './musicstyle.js';

const ROW = ['#ff7a45', '#ffd23f', '#f15bb5', '#9ef01a', '#00bbf9', '#9b5de5', '#4cc9f0', '#f72585'];
let cur = null; // the beat on the bench: { id?, ti, grid, bpm, k, nt, sw }
let cells = null, lastPh = -1, watch = 0;
const fresh = () => { const b = S.starter(); return { ti: '', grid: S.decode(b.p), bpm: b.bpm, k: b.k, nt: b.nt, sw: b.sw }; };
const asBeat = () => ({ id: cur.id, ti: cur.ti, p: S.encode(cur.grid), bpm: cur.bpm, k: cur.k, nt: cur.nt, sw: cur.sw });
// stop the music once the browser is closed (or moved on to another site)
function keepWatch() {
  clearInterval(watch);
  watch = setInterval(() => { if (!isOpen() || !cells || !cells[0]?.[0]?.isConnected) { if (S.playingTag() === 'cl') S.stop(); clearInterval(watch); } }, 500);
}
function playhead(s) {
  if (!cells) return;
  if (lastPh >= 0) for (const r of cells) r[lastPh]?.classList.remove('ph');
  lastPh = s;
  if (s >= 0) for (const r of cells) r[s]?.classList.add('ph');
}

if (!STORY) registerSite({
  id: 'cornloops', name: 'Cornfield Loops', url: 'www.cornfieldloops.com', color: '#f4c430', icon: '🌽', group: 'Media and News',
  render(el, api) {
    musicStyle();
    cur ||= fresh();
    const playing = S.playingTag() === 'cl';
    const changed = () => { if (S.playingTag() === 'cl') S.update(asBeat()); };
    const page = K.sitePage({ accent: '#f4c430', accentFg: '#1d2a10', bg: '#141c0e', head: '#1c2913', card: '#1f2e15', line: '#3a5228', fg: '#f4f1d6', muted: '#aab78e' }, 'cl');
    const playBtn = h('button.clPlay', { type: 'button', cls: playing ? 'on' : '', title: playing ? 'Stop' : 'Play', 'aria-label': playing ? 'Stop' : 'Play', onclick: () => {
      if (S.playingTag() === 'cl') { S.stop(); playhead(-1); } else { S.play(asBeat(), { tag: 'cl', onStep: (s) => playhead(s) }); keepWatch(); }
      api.rerender();
    } }, playing ? '■' : '▶');
    const knob = (label, val, min, max, step, set, fmt = (v) => v) => {
      const b = h('b', fmt(val));
      return h('label.clKnob', h('span', label, ' '), b, h('input', { type: 'range', min, max, step, value: val, oninput: (e) => { set(+e.target.value); b.textContent = fmt(+e.target.value); changed(); } }));
    };
    const title = K.input({ value: cur.ti, maxlength: B.TITLE_MAX, placeholder: 'Untitled beat', oninput: (e) => { cur.ti = e.target.value; } });
    // the grid
    cells = []; lastPh = -1;
    const grid = h('div.clGrid', { role: 'grid', 'aria-label': 'Step sequencer' });
    grid.append(h('span'), ...Array.from({ length: 16 }, (_, s) => h('span.clNum', s % 4 === 0 ? String(s / 4 + 1) : '')));
    S.TRACKS.forEach((name, t) => {
      const lab = h('div.clLab', h('span', name));
      if (t >= 5) {
        const sel = h('select', { 'aria-label': name + ' note', onchange: (e) => { cur.nt[t - 5] = +e.target.value; changed(); if (!S.playing()) S.preview(t, asBeat()); } },
          Array.from({ length: 24 }, (_, n) => h('option', { value: n, selected: cur.nt[t - 5] === n }, S.noteName(t, n))));
        lab.append(sel);
      }
      grid.append(lab);
      const row = [];
      for (let s = 0; s < 16; s++) {
        const b = h('button.clStep', { type: 'button', cls: (S.on(cur.grid, t, s) ? 'on ' : '') + (Math.floor(s / 4) % 2 ? 'q' : ''), style: { '--row': ROW[t] }, 'aria-label': `${name} step ${s + 1}`, 'aria-pressed': String(S.on(cur.grid, t, s)), onclick: () => {
          cur.grid[t] ^= 1 << s; const on = S.on(cur.grid, t, s);
          b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
          if (on && !S.playing()) S.preview(t, asBeat());
          changed();
        } });
        row.push(b); grid.append(b);
      }
      cells.push(row);
    });
    const saved = B.drafts();
    const save = () => { const r = B.saveDraft(asBeat()); if (r.err) return api.note(r.err, true); cur.id = r.rec.id; api.note(`Saved "${r.rec.ti}"`); api.rerender(); };
    const post = async () => {
      const bad = B.titleProblem(cur.ti); if (bad) return api.note(bad, true);
      api.note('Posting to Spudify…');
      const r = await B.post(asBeat());
      if (r.err) return api.note(r.err, true);
      api.note('Posted. Every listen by another player pays you $5.');
      api.go('spudify', 'me');
    };
    const online = B.online(), acct = B.isAccount();
    page.append(
      K.siteHead({ logo: h('span.clLogo', h('i', '🌽'), 'Cornfield', h('em', 'Loops')), tag: 'Beat studio', api }),
      K.body(
        K.card(
          h('form', { onsubmit: (e) => { e.preventDefault(); title.blur(); } }, K.field('Title', title)),
          h('div.clTop', playBtn, h('div.clKnobs',
            knob('Tempo', cur.bpm, S.BPM[0], S.BPM[1], 1, (v) => { cur.bpm = v; }, (v) => `${v} BPM`),
            knob('Swing', cur.sw, 0, 60, 1, (v) => { cur.sw = v; }, (v) => `${v}%`))),
          K.field('Kit', K.chips(S.KITS.map((k, i) => ({ id: i, label: k.name })), cur.k, (i) => { cur.k = i; changed(); api.rerender(); if (!S.playing()) S.preview(0, asBeat()); }))),
        K.card(grid),
        K.actions(
          K.btn('Save beat', { sub: cur.id ? 'Overwrites this saved beat' : `${saved.length} / ${B.MAX_DRAFTS} saved`, on: save }),
          K.btn('Post to Spudify', { sub: !online ? 'Online only' : !acct ? 'Accounts only' : 'Earn $5 a listen', kind: 'gold', off: !online || !acct, on: post }),
          K.btn('New beat', { kind: 'secondary', on: () => { S.stop(); cur = fresh(); api.rerender(); } }),
          K.btn('Clear grid', { kind: 'secondary', on: () => { cur.grid = S.emptyGrid(); changed(); api.rerender(); } })),
        K.heading('Saved beats'),
        saved.length ? h('div.wkList.clSaved', saved.map((d) => K.row(d.ti || 'Untitled', `${d.bpm} BPM · ${S.KITS[d.k]?.name || ''}`, h('span.clSmall',
          h('button', { type: 'button', onclick: () => { S.stop(); cur = { id: d.id, ti: d.ti, grid: S.decode(d.p), bpm: d.bpm, k: d.k, nt: [...d.nt], sw: d.sw }; api.rerender(); } }, 'Load'),
          h('button', { type: 'button', onclick: () => { B.deleteDraft(d.id); if (cur.id === d.id) delete cur.id; api.rerender(); } }, 'Delete')), { cls: cur.id === d.id ? 'on' : '' })))
          : K.empty('No saved beats yet', 'Save one and it stays in this browser.')),
      K.foot('Cornfield Loops · every sound made right here, no samples · click a step to turn it on'));
    el.append(page);
    if (playing) keepWatch();
    return { dispose() { /* (the music carries on through redraws; keepWatch stops it once the page is gone) */ } };
  },
});
