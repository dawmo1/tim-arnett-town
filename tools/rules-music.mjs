// Writes the database rules for Spudify (src/beats.js) and the sportsbook's kick-off seeds (src/book.js) into
// database.rules.json, plus the profile field `sb` (sportsbook bets), the econ odds knob `bk` (the book's margin) and the
// rate stamp `bt` (a beat post, 2 minutes apart). Safe to run again: it replaces what it wrote before.
//   node tools/rules-music.mjs
// The blocks go just before "snaps" (tools/rules-snap.mjs keeps its blocks last in the file and cuts from there on a
// rerun, so run this after it). Numbers from src/beats.js: PAY 5, DAY_CAP_LISTENS 100, LISTEN_SECS 20, POST_GAP 2 min.
import fs from 'node:fs';
const FILE = new URL('../database.rules.json', import.meta.url).pathname;
const PAY = 5, CAP = 100, LISTEN_MS = 20000, POST_GAP = 120000;
const AUTH = 'auth != null', ACC = "auth.provider !== 'anonymous'", ADMIN = "root.child('admins/' + auth.uid).val() === true";
const OK = "(!root.child('bans/' + auth.uid + '/u').isNumber() || root.child('bans/' + auth.uid + '/u').val() <= now)";
const DAY = '((now - now % 86400000) / 86400000)';
const ID = '/^b[a-z0-9]{6,20}$/';
const R2 = 'newData.parent().parent().parent()'; // the new root, two levels under it ($x/$y/...)
const str = (max, min = 1) => `newData.isString() && newData.val().length >= ${min} && newData.val().length <= ${max} && !newData.val().matches(/[<>]/)`;
const int = (lo, hi) => `newData.isNumber() && newData.val() % 1 === 0 && newData.val() >= ${lo} && newData.val() <= ${hi}`;

const blocks = {
  // posted tracks
  beats: {
    '.read': AUTH,
    '.indexOn': ['t', 'pl', 'u'],
    $id: {
      '.write': `${AUTH} && (newData.exists() ? !data.exists() && ${ACC} && ${OK} : (data.child('u').val() === auth.uid || ${ADMIN}))`,
      '.validate': `$id.matches(${ID}) && newData.hasChildren(['u', 'n', 'ti', 'p', 'bpm', 'k', 'nt', 'sw', 't', 'pl'])`,
      u: { '.validate': 'newData.val() === auth.uid' },
      n: { '.validate': str(24) },
      ti: { '.validate': str(40) },
      p: { '.validate': "newData.isString() && newData.val().matches(/^[0-9a-f]{32}$/)" },
      bpm: { '.validate': int(60, 180) },
      k: { '.validate': int(0, 4) },
      nt: { '.validate': "newData.isString() && newData.val().matches(/^[0-9a-n]{3}$/)" },
      sw: { '.validate': int(0, 60) },
      // (only written when the track is made: the post's rate stamp names it)
      t: { '.validate': `newData.val() === now && ${R2}.child('rl/' + auth.uid + '/bt/i').val() === $id && ${R2}.child('rl/' + auth.uid + '/bt/t').val() === now` },
      // paid listens: 0 when made, then + 1 only in the update that marks a new listen (beatPlays) by someone else
      pl: {
        '.write': `${AUTH} && ${ACC} && data.isNumber() && root.child('beats/' + $id + '/u').val() !== auth.uid && ${R2}.child('beatPlays/' + $id + '/' + auth.uid).val() !== root.child('beatPlays/' + $id + '/' + auth.uid).val()`,
        '.validate': `newData.isNumber() && (data.isNumber() ? newData.val() === data.val() + 1 : newData.val() === 0)`,
      },
      $other: { '.validate': false },
    },
  },
  // the start of a listen (a paid listen needs it LISTEN_MS old)
  beatStart: {
    $uid: {
      '.read': `${AUTH} && auth.uid === $uid`,
      '.write': `${AUTH} && auth.uid === $uid && (!newData.exists() || ${OK})`,
      '.validate': "newData.hasChildren(['b', 't'])",
      b: { '.validate': `newData.isString() && newData.val().matches(${ID})` },
      t: { '.validate': 'newData.val() === now' },
      $other: { '.validate': false },
    },
  },
  // beatPlays/{track}/{listener} = the UTC day number of their last paid listen
  beatPlays: {
    $b: {
      '.read': AUTH,
      '.write': `${AUTH} && !newData.exists() && (${ADMIN} || !newData.parent().parent().child('beats/' + $b).exists())`,
      $u: {
        '.write': `${AUTH} && $u === auth.uid && ${ACC} && ${OK} && newData.exists() && root.child('beats/' + $b).exists() && root.child('beats/' + $b + '/u').val() !== auth.uid`
          + ` && newData.val() === ${DAY} && (!data.exists() || (data.isNumber() && data.val() < newData.val()))`
          + ` && root.child('beatStart/' + auth.uid + '/b').val() === $b && root.child('beatStart/' + auth.uid + '/t').isNumber() && root.child('beatStart/' + auth.uid + '/t').val() <= now - ${LISTEN_MS} && root.child('beatStart/' + auth.uid + '/t').val() >= now - 900000`
          + ` && root.child('beats/' + $b + '/pl').isNumber() && ${R2}.child('beats/' + $b + '/pl').val() === root.child('beats/' + $b + '/pl').val() + 1`
          + ` && ${R2}.child('beatPay/' + root.child('beats/' + $b + '/u').val() + '/p' + ${DAY} + '_' + $b + '_' + auth.uid).exists()`,
        '.validate': 'newData.isNumber()',
      },
    },
  },
  // what each listen owes the artist: written with the listen, banked and deleted by the artist's game
  beatPay: {
    $a: {
      '.read': `${AUTH} && auth.uid === $a`,
      $id: {
        '.write': `${AUTH} && (newData.exists() ? !data.exists() : auth.uid === $a)`,
        '.validate': `newData.hasChildren(['a', 'b', 'l', 'n', 't']) && $a !== auth.uid && root.child('beats/' + newData.child('b').val() + '/u').val() === $a`
          + ` && $id === 'p' + ${DAY} + '_' + newData.child('b').val() + '_' + auth.uid`
          + ` && ${R2}.child('beatPlays/' + newData.child('b').val() + '/' + auth.uid).val() === ${DAY} && root.child('beatPlays/' + newData.child('b').val() + '/' + auth.uid).val() !== ${DAY}`
          + ` && ${R2}.child('beatEarn/' + $a + '/' + ${DAY} + '/i').val() === $id`,
        a: { '.validate': `newData.val() === ${PAY}` },
        b: { '.validate': `newData.isString() && newData.val().matches(${ID})` },
        l: { '.validate': 'newData.val() === auth.uid' },
        n: { '.validate': str(24, 0) },
        t: { '.validate': 'newData.val() === now' },
        $other: { '.validate': false },
      },
    },
  },
  // an artist's paid listens a day: at most CAP (the pay cap), each step tied to a new beatPay record
  beatEarn: {
    $a: {
      '.read': AUTH,
      $d: {
        '.write': `${AUTH} && (newData.exists() ? $d === '' + ${DAY} : (auth.uid === $a || ($d !== '' + ${DAY} && $d !== '' + (${DAY} - 1))))`,
        '.validate': `newData.hasChildren(['c', 'i']) && newData.child('c').isNumber() && newData.child('c').val() === (data.child('c').isNumber() ? data.child('c').val() : 0) + 1 && newData.child('c').val() <= ${CAP}`
          + ` && newData.child('i').isString() && ${R2}.child('beatPay/' + $a + '/' + newData.child('i').val()).exists() && !root.child('beatPay/' + $a + '/' + newData.child('i').val()).exists()`,
        c: { '.validate': true },
        i: { '.validate': 'newData.isString() && newData.val().length <= 120' },
        $other: { '.validate': false },
      },
    },
  },
  // reports on a track: admins read and clear them
  beatRep: {
    '.read': `${AUTH} && ${ADMIN}`,
    $b: {
      '.write': `${AUTH} && !newData.exists() && (${ADMIN} || !newData.parent().parent().child('beats/' + $b).exists())`,
      $u: {
        '.write': `${AUTH} && $u === auth.uid && newData.exists() && !data.exists() && root.child('beats/' + $b).exists() && ${OK}`,
        '.validate': "newData.hasChildren(['t', 'm'])",
        t: { '.validate': 'newData.val() === now' },
        m: { '.validate': str(60) },
        $other: { '.validate': false },
      },
    },
  },
  // the sportsbook: one seed per kick-off minute, the server's time of the first write, which may only come at or
  // after kick-off (so no result can be worked out while bets are open); anyone tidies seeds over 30 days old
  bookSeed: {
    '.read': AUTH,
    $k: {
      '.write': `${AUTH} && (newData.exists() ? !data.exists() && ${OK} : data.child('r').isNumber() && data.child('r').val() < now - 2592000000)`,
      '.validate': "$k.matches(/^[0-9]{6,9}$/) && newData.hasChildren(['k', 'r']) && newData.child('k').isNumber() && '' + newData.child('k').val() === $k && newData.child('k').val() * 60000 <= now && newData.child('r').val() === now",
      k: { '.validate': true },
      r: { '.validate': true },
      $other: { '.validate': false },
    },
  },
};

let text = fs.readFileSync(FILE, 'utf8');
// cut what an earlier run wrote (from "beats" up to "snaps", or to the end)
const START = ',\n    "beats": {', SNAPS = ',\n    "snaps": {';
if (text.includes(START)) {
  const a = text.indexOf(START), b = text.indexOf(SNAPS, a);
  text = b > 0 ? text.slice(0, a) + text.slice(b) : text.slice(0, a) + '\n  }\n}\n';
}
const body = Object.entries(blocks).map(([k, v]) => `    ${JSON.stringify(k)}: ` + JSON.stringify(v, null, 2).split('\n').map((l, i) => (i ? '    ' + l : l)).join('\n')).join(',\n');
if (text.includes(SNAPS)) { const at = text.indexOf(SNAPS); text = text.slice(0, at) + ',\n' + body + text.slice(at); }
else { const end = text.lastIndexOf('\n  }\n}'); text = text.slice(0, end) + ',\n' + body + '\n  }\n}\n'; }
const J = JSON.parse(text);
// the rate stamp bt
const rl = J.rules.rl.$uid.$k;
let w = rl['.write'], v = rl['.validate'];
if (!/[(|]bt[|)]/.test(w)) w = w.replace(')$/)', '|bt)$/)');
if (!v.includes("$k === 'bt'")) v = v.replace(': -1))', `: $k === 'bt' ? ${POST_GAP} : -1))`);
text = text.replace(JSON.stringify(rl['.write']), () => JSON.stringify(w)).replace(JSON.stringify(rl['.validate']), () => JSON.stringify(v));
// the profile field sb (sportsbook bets: a JSON string) and the econ knob bk
const SB = '"sb": { ".validate": "newData.isString() && newData.val().length <= 16000" },';
if (!text.includes('"sb": {')) {
  const p = text.indexOf('"profiles": {'), g = text.indexOf('"gl": {', p);
  if (p < 0 || g < 0) throw new Error('profiles / gl not found');
  const ind = text.slice(text.lastIndexOf('\n', g) + 1, g);
  text = text.slice(0, g) + SB + '\n' + ind + text.slice(g);
}
const BK = '"bk": { ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 0.5" },';
if (!text.includes('"bk": { ".validate"')) {
  const e = text.indexOf('"econ": {'), l = text.indexOf('"lk": {', e);
  if (e < 0 || l < 0) throw new Error('econ / lk not found');
  const ind = text.slice(text.lastIndexOf('\n', l) + 1, l);
  text = text.slice(0, l) + BK + '\n' + ind + text.slice(l);
}
JSON.parse(text); // (still valid)
fs.writeFileSync(FILE, text);
console.log('music / sportsbook rules written | file', text.length, 'bytes');
