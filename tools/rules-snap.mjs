// Writes Instasnap's rules (the phone's photo app, src/snap.js) into database.rules.json: top-level snaps, snapImg,
// snapLk, snapCm, follows, followers and the rate stamps sn (a post) and sc (a comment). Rerun after changing the
// limits below (keep them in step with src/snap.js). Idempotent.
//   node tools/rules-snap.mjs
import fs from 'node:fs';

const FILE = new URL('../database.rules.json', import.meta.url);
const KEEP = 7 * 86400000;  // a post older than this may be deleted by anyone (keeps the database small)
const POST_GAP = 120000, CM_GAP = 3000;
const CAP = 150, NAME = 24, IMG = 70000; // caption / comment characters, name, image data-URL characters
const ID = '/^[A-Za-z0-9_-]{6,40}$/';

const AUTH = 'auth != null';
const NOBAN = "(!root.child('bans').child(auth.uid).child('u').isNumber() || root.child('bans').child(auth.uid).child('u').val() <= now)";
const ADMIN = "root.child('admins/' + auth.uid).val() === true";
const NO = { $other: { '.validate': false } };
const R = 'newData.parent().parent()'; // from snaps/$id (and the other $id levels): the new root
const stamp = (k, i) => `${R}.child('rl/' + auth.uid + '/${k}/t').val() === now && ${R}.child('rl/' + auth.uid + '/${k}/i').val() === ${i}`;
const str = (n, min = 1) => ({ '.validate': `newData.isString() && newData.val().length >= ${min} && newData.val().length <= ${n}` });

const blocks = {
  snaps: {
    '.read': AUTH, '.indexOn': ['u'],
    $id: {
      '.write': `${AUTH} && (newData.exists() ? !data.exists() && ${NOBAN} : (data.child('u').val() === auth.uid || ${ADMIN} || (data.child('t').isNumber() && data.child('t').val() < now - ${KEEP})))`,
      '.validate': `$id.matches(${ID}) && newData.hasChildren(['u', 'n', 'c', 't']) && ${R}.child('snapImg/' + $id).exists() && ${stamp('sn', '$id')}`,
      u: { '.validate': 'newData.val() === auth.uid' }, n: str(NAME), c: str(CAP, 0), t: { '.validate': 'newData.val() === now' }, ...NO,
    },
  },
  // the picture, apart from the post so a feed lists posts without downloading every picture
  snapImg: {
    $id: {
      '.read': AUTH,
      '.write': `${AUTH} && (newData.exists() ? !data.exists() && ${R}.child('snaps/' + $id + '/u').val() === auth.uid && !root.child('snaps/' + $id).exists() : !${R}.child('snaps/' + $id).exists())`,
      '.validate': `newData.isString() && newData.val().length <= ${IMG} && newData.val().beginsWith('data:image/jpeg;base64,')`,
    },
  },
  snapLk: {
    $id: {
      '.read': AUTH,
      '.write': `${AUTH} && !newData.exists() && !${R}.child('snaps/' + $id).exists()`, // (the post's gone: its likes go too)
      $u: { '.write': `${AUTH} && $u === auth.uid && (!newData.exists() || root.child('snaps/' + $id).exists())`, '.validate': 'newData.val() === true' },
    },
  },
  snapCm: {
    $id: {
      '.read': AUTH,
      '.write': `${AUTH} && !newData.exists() && !${R}.child('snaps/' + $id).exists()`,
      $c: {
        '.write': `${AUTH} && (newData.exists() ? !data.exists() && root.child('snaps/' + $id).exists() && ${NOBAN} : (data.child('u').val() === auth.uid || root.child('snaps/' + $id + '/u').val() === auth.uid || ${ADMIN}))`,
        '.validate': `$c.matches(${ID}) && newData.hasChildren(['u', 'n', 'm', 't']) && newData.parent().parent().parent().child('rl/' + auth.uid + '/sc/t').val() === now && newData.parent().parent().parent().child('rl/' + auth.uid + '/sc/i').val() === $id + '/' + $c`,
        u: { '.validate': 'newData.val() === auth.uid' }, n: str(NAME), m: str(CAP), t: { '.validate': 'newData.val() === now' }, ...NO,
      },
    },
  },
  // following: follows/{me}/{them} and followers/{them}/{me}, always written together
  follows: {
    $u: {
      '.read': AUTH,
      $t: {
        '.write': `${AUTH} && $u === auth.uid && $t !== $u && (newData.exists() || !newData.parent().parent().parent().child('followers/' + $t + '/' + $u).exists())`,
        '.validate': `newData.val() === true && newData.parent().parent().parent().child('followers/' + $t + '/' + $u).val() === true`,
      },
    },
  },
  followers: {
    $t: {
      '.read': AUTH,
      $u: {
        '.write': `${AUTH} && $u === auth.uid && $t !== $u && (newData.exists() ? newData.parent().parent().parent().child('follows/' + $u + '/' + $t).val() === true : !newData.parent().parent().parent().child('follows/' + $u + '/' + $t).exists())`,
        '.validate': 'newData.val() === true',
      },
    },
  },
};

let text = fs.readFileSync(FILE, 'utf8');
const J = JSON.parse(text);
// the blocks go last in "rules" (a rerun cuts the old ones off first); the rest of the file keeps its own layout
const START = ',\n    "snaps": {';
if (text.includes(START)) text = text.slice(0, text.indexOf(START)) + '\n  }\n}\n';
const body = Object.entries(blocks).map(([k, v]) => `    ${JSON.stringify(k)}: ` + JSON.stringify(v, null, 2).split('\n').map((l, i) => (i ? '    ' + l : l)).join('\n')).join(',\n');
const end = text.lastIndexOf('\n  }\n}');
text = text.slice(0, end) + ',\n' + body + '\n  }\n}\n';
const rl = J.rules.rl.$uid.$k;
let w = rl['.write'], v = rl['.validate'];
for (const k of ['sn', 'sc']) if (!new RegExp(`[(|]${k}[|)]`).test(w)) w = w.replace(')$/)', `|${k})$/)`);
const gaps = { sn: POST_GAP, sc: CM_GAP };
for (const [k, g] of Object.entries(gaps)) if (!v.includes(`$k === '${k}'`)) v = v.replace(': -1))', `: $k === '${k}' ? ${g} : -1))`);
text = text.replace(JSON.stringify(rl['.write']), () => JSON.stringify(w)).replace(JSON.stringify(rl['.validate']), () => JSON.stringify(v));
JSON.parse(text); // (still valid)
fs.writeFileSync(FILE, text);
console.log('snap rules written | file', text.length, 'bytes');
