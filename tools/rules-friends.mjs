// Writes the friends list's rules (src/friends.js) into database.rules.json: top-level friendReq, friends and lastOn,
// and the rate stamp fq (a friend request). Put just before Instasnap's block (rules-snap.mjs cuts from "snaps" to the
// end of the file and writes it again, so anything after it would be lost). Idempotent.
//   node tools/rules-friends.mjs
//   friendReq/{to}/{from} = { n: the sender's name, t }   written once by the sender (with the fq stamp naming {to}),
//                                                         deleted by either; {to} reads the inbox, {from} its own request;
//                                                         refused while {to} has blocked {from} (blocks/{to}/{from})
//   friends/{uid}/{other} = { n: the other's name, t }    both sides written together by the one accepting a request
//                                                         from the other; either deletes; only {uid} reads the list
//   lastOn/{uid} = { t, n?, w? }                          the server's time while that player is online (menu or playing),
//                                                         w = their town or 'menu'; any signed-in player reads it
import fs from 'node:fs';

const FILE = new URL('../database.rules.json', import.meta.url);
const REQ_GAP = 2000;

const AUTH = 'auth != null';
const ACC = "auth.provider !== 'anonymous'"; // (accounts only: nobody plays online as a guest any more)
const NOBAN = "(!root.child('bans').child(auth.uid).child('u').isNumber() || root.child('bans').child(auth.uid).child('u').val() <= now)";
const NO = { $other: { '.validate': false } };
const NAME = { '.validate': "newData.isString() && newData.val().length >= 1 && newData.val().length <= 16 && !newData.val().matches(/[<>]/)" };
const R3 = 'newData.parent().parent().parent()'; // from friendReq/$to/$from: the new root

const blocks = {
  friendReq: {
    $to: {
      '.read': `${AUTH} && auth.uid === $to`,
      $from: {
        '.read': `${AUTH} && auth.uid === $from`,
        '.write': `${AUTH} && (newData.exists() ? auth.uid === $from && $from !== $to && !data.exists() && ${ACC} && ${NOBAN} && !root.child('friends/' + $to + '/' + $from).exists() && !root.child('blocks/' + $to + '/' + $from).exists() : (auth.uid === $to || auth.uid === $from))`,
        '.validate': `newData.hasChildren(['n', 't']) && newData.child('t').val() === now && ${R3}.child('rl/' + auth.uid + '/fq/t').val() === now && ${R3}.child('rl/' + auth.uid + '/fq/i').val() === $to`,
        n: NAME, t: { '.validate': true }, ...NO,
      },
    },
  },
  friends: {
    $u: {
      '.read': `${AUTH} && auth.uid === $u`,
      $o: {
        '.write': `${AUTH} && $u !== $o && (auth.uid === $u || auth.uid === $o) && (!newData.exists() || (!data.exists() && ${ACC} && root.child('friendReq/' + auth.uid + '/' + (auth.uid === $u ? $o : $u)).exists() && newData.parent().parent().child($o + '/' + $u).exists()))`,
        '.validate': "newData.hasChildren(['n', 't']) && newData.child('t').val() === now",
        n: NAME, t: { '.validate': true }, ...NO,
      },
    },
  },
  lastOn: {
    $uid: {
      '.read': AUTH,
      '.write': `${AUTH} && auth.uid === $uid`,
      '.validate': "newData.hasChildren(['t']) && newData.child('t').isNumber() && newData.child('t').val() <= now && newData.child('t').val() > now - 120000",
      t: { '.validate': true }, n: NAME, w: { '.validate': 'newData.isString() && newData.val().length <= 40' }, ...NO,
    },
  },
};

let text = fs.readFileSync(FILE, 'utf8');
const J = JSON.parse(text);
const START = ',\n    "friendReq": {', SNAP = ',\n    "snaps": {';
if (text.includes(START)) { // (a second run: take the old block out first)
  const a = text.indexOf(START), b = text.indexOf(SNAP, a);
  text = b > a ? text.slice(0, a) + text.slice(b) : text.slice(0, a) + '\n  }\n}\n';
}
const body = Object.entries(blocks).map(([k, v]) => `    ${JSON.stringify(k)}: ` + JSON.stringify(v, null, 2).split('\n').map((l, i) => (i ? '    ' + l : l)).join('\n')).join(',\n');
const at = text.indexOf(SNAP);
if (at >= 0) text = text.slice(0, at) + ',\n' + body + text.slice(at);
else { const end = text.lastIndexOf('\n  }\n}'); text = text.slice(0, end) + ',\n' + body + '\n  }\n}\n'; }
const rl = J.rules.rl.$uid.$k;
let w = rl['.write'], v = rl['.validate'];
if (!/[(|]fq[|)]/.test(w)) w = w.replace(')$/)', '|fq)$/)');
if (!v.includes("$k === 'fq'")) v = v.replace(': -1))', `: $k === 'fq' ? ${REQ_GAP} : -1))`);
text = text.replace(JSON.stringify(rl['.write']), () => JSON.stringify(w)).replace(JSON.stringify(rl['.validate']), () => JSON.stringify(v));
JSON.parse(text); // (still valid)
fs.writeFileSync(FILE, text);
console.log('friends rules written | file', text.length, 'bytes');
