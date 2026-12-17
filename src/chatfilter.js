// Chat filter: hides hard slurs (cussing is fine) and the name Lorece, in chat and player names.
// Matching is done on a copy of the text with look-alike characters mapped to letters (1 -> i, 0 -> o, $ -> s...),
// one character for one, so the match covers the same span in the original and only that span becomes ****.
// Long words also match with letters repeated or split by dots and spaces (n.i.g.g.a); short ones only as whole
// words, so 'spicy', 'raccoon' or 'this picture' are left alone. The word lists are base64 so the slurs don't sit
// in the source as plain text.
const LEET = { '1': 'i', '!': 'i', '|': 'i', '3': 'e', '4': 'a', '@': 'a', '0': 'o', '5': 's', '$': 's', '7': 't', '9': 'g', '6': 'g', '8': 'b', '+': 't' };
const dec = (b) => atob(b).split(',');
const letters = (w, sep) => [...w].map((c) => c + '+').join(sep);
const SPLIT = '[^a-z]*';
const LONG = [...dec('bmlnZ2VyLG5pZ2dhLG5pZ2dhaCxmYWdnb3Qsd2V0YmFjayx0b3dlbGhlYWQscmFnaGVhZCxqaWdhYm9vLHBvcmNobW9ua2V5LHRyYW5ueSxzYW5kbmlnZ2VyLGJlYW5lcg=='), 'lorece'].map((w) => new RegExp(letters(w, SPLIT), 'g'));
const SHORT = dec('Y2hpbmssZ29vayxzcGljLHNwaWNrLGtpa2Usa3lrZSxjb29uLGZhZyxkeWtlLG5pZyxuZWdyb2lk').map((w) => new RegExp('(?<![a-z])' + letters(w, '') + '(?:e?s|z)?(?![a-z])', 'g'));
const norm = (s) => { let o = ''; for (const ch of s.toLowerCase()) o += LEET[ch] || (ch.length === 1 ? ch : '?'); return o; };
export function censor(text) {
  const s = String(text ?? '');
  if (!s) return s;
  const chars = [...s], n = norm(s); // norm keeps one char per char (astral symbols become '?')
  if (n.length !== chars.length) return s;
  let hit = false;
  const mark = new Uint8Array(n.length);
  for (const re of [...LONG, ...SHORT]) {
    re.lastIndex = 0;
    for (let m; (m = re.exec(n)); ) { if (!m[0]) { re.lastIndex++; continue; } hit = true; for (let i = m.index; i < m.index + m[0].length; i++) mark[i] = 1; }
  }
  if (!hit) return s;
  return chars.map((c, i) => (mark[i] && /\S/.test(c) ? '*' : c)).join('');
}

// ---------- hate groups in names (Dain, 2026-12-17: crews can't be called KKK, Nazis, ISIS "or anything like that") ----------
// hateName(s): true when a name or tag names a hate or terror group or its symbols. Checked on a squashed copy (lower
// case, look-alike digits as letters, only letters kept; again with repeats squeezed, so "Naaazi" and "N.a.z.i" count).
// SUB matches anywhere; WORD only as a whole word or the whole name (isis is in "crisis", ss in "boss"); NUM on the
// digits as typed (1488, 88 alone).
const SUB = ['nazi', 'kukluxklan', 'kkk', 'hitler', 'siegheil', 'heilhitler', 'reich', 'gestapo', 'swastika', 'aryan', 'whitepower', 'whitepride', 'whitesupremac', 'skinhead', 'nationalsocialist', 'atomwaffen', 'proudboy', 'boogaloo', 'oathkeeper', 'patriotfront', 'alqaeda', 'alqaida', 'taliban', 'daesh', 'jihad', 'hezbollah', 'hizbollah', 'bokoharam', 'alshabaab', 'lashkar', 'waffenss', 'fourteenwords', 'ethniccleans', 'genocide', 'holocaust'];
const WORD = ['isis', 'isil', 'ss', 'kkk', 'klan', 'klans', 'heil', 'hamas', 'wpww', 'nsdap'];
const NUM = /1488|14\s*88|14\s*words|(^|[^0-9])88([^0-9]|$)/;
const squash = (s) => norm(String(s ?? '')).replace(/[^a-z ]+/g, '');
export function hateName(text) {
  const raw = String(text ?? '');
  if (!raw) return false;
  if (NUM.test(raw.toLowerCase())) return true;
  const sp = squash(raw), words = sp.split(/\s+/).filter(Boolean), flat = words.join('');
  const sq = (w) => w.replace(/(.)\1+/g, '$1'), flat1 = sq(flat);
  if (SUB.some((w) => flat.includes(w) || (sq(w).length >= 4 && flat1.includes(sq(w))))) return true;
  return words.some((w) => WORD.includes(w)) || WORD.includes(flat);
}
