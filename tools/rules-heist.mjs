// Writes the bank heist rules (src/heist.js) into database.rules.json: the rooms/$room/heist block, the treasury branch
// that pays the crew's share into crews/$cid/bk, and the rate-stamp keys hq (the probe) and hz (the share).
// Safe to run again (it replaces what it wrote before), and tools/rules-cbiz.mjs keeps what it wrote.
// The numbers are read from src/heist.js:  node tools/rules-heist.mjs
// Then run tools/rules-test.mjs on the emulator, and publish the file by hand.
import fs from 'node:fs';
const ROOT = new URL('../', import.meta.url).pathname, FILE = ROOT + 'database.rules.json';
const src = fs.readFileSync(ROOT + 'src/heist.js', 'utf8'), bank = fs.readFileSync(ROOT + 'src/heistbank.js', 'utf8');
const num = (name, s = src) => { const m = s.match(new RegExp(`\\b${name} = ([0-9* .]+)[,;]`)); if (!m) throw new Error(name); return eval(m[1]); };
const COOLDOWN = num('COOLDOWN'), RETRY = num('RETRY'), MAX_TREASURY = num('MAX_TREASURY');
const TQ = +src.match(/TROLLEY = \{ q: (\d+)/)[1], MAX_TAKE = 8 * TQ;
const NT = (bank.match(/export const TROLLEYS = \[([^\n]*)\];/)?.[1].match(/\[/g) || []).length; if (NT !== 8) throw new Error('trolleys ' + NT);
const NH = (bank.match(/export const HOSTAGES = \[([\s\S]*?)\]\];/)?.[1].match(/\[/g) || []).length; if (NH < 1) throw new Error('hostages');
const UID = '/^[A-Za-z0-9]{6,40}$/';

// ---------- rooms/$room/heist/$cid ----------
const CREW = "root.child('rooms/WORLD/crews/' + $cid";
const MEM = `(auth != null && $room === 'WORLD' && ${CREW} + '/m/' + auth.uid).exists())`;
const RANK = (n) => `(${CREW} + '/m/' + auth.uid + '/r').isNumber() && ${CREW} + '/m/' + auth.uid + '/r').val() >= ${n})`;
const LEADER = `(${CREW} + '/by').val() === auth.uid)`;
const HR = "root.child('rooms/WORLD/heist/' + $cid";
// in the job that's on (written at launch, not finished)
const PART = `(${MEM} && ${HR} + '/f/p/' + auth.uid).exists() && !${HR} + '/f/x').exists())`;
const nowOrSame = 'newData.isNumber() && (newData.val() === now || newData.val() === data.val())';
const intIn = (a, b) => `newData.isNumber() && newData.val() >= ${a} && newData.val() <= ${b} && newData.val() % 1 === 0`;
const NO = { '$other': { '.validate': false } };
const stampOnce = { '.write': PART, '.validate': `newData.isNumber() && (data.exists() ? newData.val() === data.val() : newData.val() === now)` };
// a launch: f is new (or the last one's finished), stamped now by the officer launching it, off cooldown and retry,
// all three setups done
const H = (p) => `newData.parent().child('${p}')`; // from f: the heist record as written
const launchOk = [
  "newData.child('t').val() === now", "newData.child('by').val() === auth.uid",
  `(!${H('cd')}.exists() || (${H('cd')}.isNumber() && ${H('cd')}.val() < now - ${COOLDOWN}))`,
  `(!${H('ff')}.exists() || (${H('ff')}.isNumber() && ${H('ff')}.val() < now - ${RETRY}))`,
  `${H('s/car')}.exists()`, `${H('s/drill')}.exists()`, `${H('s/scout')}.exists()`,
  "!newData.child('x').exists()", "!newData.child('pw').exists()", "!newData.child('al').exists()", "!newData.child('dg').exists()",
  "!newData.child('vo').exists()", "!newData.child('dr').exists()", "!newData.child('tk').exists()", "!newData.child('b').exists()",
  "!newData.child('dl').exists()", "!newData.child('gd').exists()", "!newData.child('k').exists()", "!newData.child('hs').exists()",
  "!newData.child('gv').exists()", "!newData.child('ls').exists()",
].join(' && ');
const heist = {
  $cid: {
    // tidy-up: a crew that's gone (or going, in the same update)
    '.write': "auth != null && $room === 'WORLD' && !newData.exists() && !newData.parent().parent().child('crews/' + $cid).exists()",
    '.validate': "$cid.matches(/^c[A-Za-z0-9]{6,24}$/)",
    a: { '.write': `${MEM} && ${RANK(1)} && !(${HR} + '/f').exists() && !${HR} + '/f/x').exists())`, '.validate': "newData.isString() && newData.val().matches(/^(q|l)$/)" },
    tr: { '.write': `${MEM} && ${LEADER}`, '.validate': intIn(0, MAX_TREASURY) },
    c: { $u: { '.write': `${MEM} && ${LEADER}`, '.validate': `$u.matches(${UID}) && ${intIn(0, 100)}` } },
    r: {
      '.write': `${MEM} && ${RANK(1)} && !newData.exists()`, // (cleared by the launch)
      $u: { '.write': `${MEM} && $u === auth.uid`, '.validate': 'newData.val() === now' },
    },
    s: {
      '.write': `${MEM} && !newData.exists() && newData.parent().child('f/x/t').val() === now && newData.parent().child('f/x/k').val() === 'ok'`, // (a finished job: new setups next time)
      $k: {
        '.write': `${MEM} && !data.exists() && newData.exists()`,
        '.validate': "$k.matches(/^(car|drill|scout)$/) && newData.hasChildren(['t', 'n']) && newData.child('t').val() === now && newData.child('n').isString() && newData.child('n').val().length <= 20",
        t: { '.validate': true }, n: { '.validate': true }, ...NO,
      },
    },
    // paid: each member marks their own cut of a finished job taken (the job's t), once (so a second device can't take it again)
    pd: { $u: { '.write': `${MEM} && $u === auth.uid && newData.exists() && ${HR} + '/f/x').exists()`, '.validate': `newData.isNumber() && newData.val() === ${HR} + '/f/t').val() && (!data.exists() || (data.isNumber() && data.val() < newData.val()))` } },
    cd: { '.write': MEM, '.validate': "newData.val() === now && newData.parent().child('f/x/t').val() === now && newData.parent().child('f/x/k').val() === 'ok'" },
    ff: { '.write': MEM, '.validate': "newData.val() === now && newData.parent().child('f/x/t').val() === now && newData.parent().child('f/x/k').val() === 'fail'" },
    f: {
      '.write': `${MEM} && ${RANK(1)} && newData.exists() && (!data.exists() || data.child('x').exists())`,
      '.validate': `newData.hasChildren(['t', 'by', 'a', 'sd', 'p', 'c', 'tr', 'hd']) && (data.exists() && !data.child('x').exists() ? newData.child('t').val() === data.child('t').val() : (${launchOk}))`,
      t: { '.validate': nowOrSame },
      by: { '.validate': `newData.isString() && newData.val().matches(${UID})` },
      a: { '.validate': "newData.isString() && newData.val().matches(/^(q|l)$/) && (!data.exists() || newData.val() === data.val() || newData.parent().child('t').val() === now)" },
      sd: { '.validate': intIn(0, 1e9) },
      p: { $u: { '.validate': `$u.matches(${UID}) && ${CREW} + '/m/' + $u).exists() && newData.isString() && newData.val().length <= 20` } },
      c: { $u: { '.validate': `$u.matches(${UID}) && newData.parent().parent().child('p/' + $u).exists() && ${intIn(0, 100)}` } },
      tr: { '.validate': intIn(0, MAX_TREASURY) },
      hd: { '.validate': "newData.hasChildren(['x', 'z', 'n'])", x: { '.validate': 'newData.isNumber()' }, z: { '.validate': 'newData.isNumber()' }, n: { '.validate': 'newData.isString() && newData.val().length <= 60' }, ...NO },
      pw: stampOnce, al: stampOnce, dg: stampOnce, vo: stampOnce,
      dr: {
        '.write': PART, '.validate': "newData.hasChildren(['t', 'p', 'j', 'n', 'd'])",
        t: { '.validate': 'newData.isNumber() && newData.val() <= now + 60000 && newData.val() >= now - 60000' },
        p: { '.validate': 'newData.isNumber() && newData.val() >= 0 && newData.val() <= 1' },
        j: { '.validate': intIn(0, 1) }, n: { '.validate': intIn(0, 9) }, d: { '.validate': intIn(30, 600) }, ...NO,
      },
      gd: { $id: { '.write': PART, '.validate': "$id.matches(/^[hv][0-9]$/) && newData.val() === 1" } },
      k: { $id: { '.write': PART, '.validate': "$id.matches(/^[sd][0-9]{1,2}_[01]$/) && newData.val() === 1" } },
      tk: { $i: { '.write': `${PART} && !data.exists()`, '.validate': `$i.matches(/^[0-${NT - 1}]$/) && newData.val() === auth.uid` } },
      hs: { $i: { '.write': `${PART} && !data.exists()`, '.validate': `$i.matches(/^[0-${NH - 1}]$/) && newData.val() === now` } },
      // bags: anyone in the job (a pick-up takes someone else's, the closer clears lost ones)
      b: {
        $u: {
          '.write': PART,
          '.validate': `$u.matches(${UID}) && newData.parent().parent().child('p/' + $u).exists() && newData.hasChild('a')`,
          a: { '.validate': `newData.isNumber() && newData.val() > 0 && newData.val() <= ${MAX_TAKE}` },
          d: { '.validate': 'newData.val() === 1' },
          x: { '.validate': 'newData.isNumber()' }, y: { '.validate': 'newData.isNumber()' }, z: { '.validate': 'newData.isNumber()' },
          t: { '.validate': 'newData.val() === now' }, ...NO,
        },
      },
      dl: { $u: { '.write': `${PART} && $u === auth.uid`, '.validate': `newData.isNumber() && newData.val() >= 0 && newData.val() <= ${MAX_TAKE} && (!data.exists() || newData.val() >= data.val())` } },
      ls: { '.write': PART, '.validate': `newData.isNumber() && newData.val() >= 0 && newData.val() <= ${MAX_TAKE} && (!data.exists() || newData.val() >= data.val())` },
      gv: { '.write': `${PART} && !data.exists()`, '.validate': "newData.hasChildren(['u', 'id']) && newData.child('u').val() === auth.uid && newData.child('id').isString() && newData.child('id').val().length <= 40", u: { '.validate': true }, id: { '.validate': true }, ...NO },
      // the end: once, by anyone in the crew (the closer, an officer calling it off, a crewmate tidying up a job nobody's in)
      x: {
        '.write': `${MEM} && !data.exists() && newData.exists() && data.parent().exists()`,
        '.validate': `newData.hasChildren(['k', 't']) && newData.child('t').val() === now && (newData.child('k').val() === 'fail' || (newData.child('k').val() === 'ok' && newData.hasChildren(['tot', 'tr']) && newData.child('tr').val() === newData.parent().child('tr').val() && newData.parent().child('t').isNumber() && newData.parent().child('t').val() < now - 180000 && ${HR} + '/f/vo').exists()))`,
        k: { '.validate': "newData.isString() && newData.val().matches(/^(ok|fail)$/)" },
        t: { '.validate': true },
        tot: { '.validate': `newData.isNumber() && newData.val() >= 0 && newData.val() <= ${MAX_TAKE}` },
        tr: { '.validate': intIn(0, MAX_TREASURY) },
        why: { '.validate': 'newData.isString() && newData.val().length <= 80' }, ...NO,
      },
      ...NO,
    },
    ...NO,
  },
};

// ---------- the treasury: crews/$cid/bk (newData.parent() = the crew, ^3 = the room, ^5 = the root) ----------
const R3 = 'newData.parent().parent().parent()', R5 = R3 + '.parent().parent()';
const X = (f) => `${R3}.child('heist/' + $cid + '/f/x/${f}')`;
const BRANCH = [
  'data.isNumber()', 'newData.val() > data.val()',
  `${R5}.child('rl/' + auth.uid + '/hz/t').val() === now`, `${R5}.child('rl/' + auth.uid + '/hz/i').val() === $cid`,
  `${X('t')}.val() === now`, `${X('k')}.val() === 'ok'`,
  "!root.child('rooms/WORLD/heist/' + $cid + '/f/x').exists()",
  `${X('tot')}.isNumber() && ${X('tr')}.isNumber()`,
  `newData.val() - data.val() <= ${X('tot')}.val() * ${X('tr')}.val() / 100`,
  "root.child('rooms/WORLD/crews/' + $cid + '/m/' + auth.uid).exists()",
].join(' && ');
const SENT = " || ('cbiz' === 'cbiz' && ", HSENT = " || ('heist' === 'heist' && ";

let text = fs.readFileSync(FILE, 'utf8');
const J = JSON.parse(text), room = J.rules.rooms.$room;
const oldBkV = room.crews.$cid.bk['.validate'];
if (!oldBkV.includes(SENT)) throw new Error('run tools/rules-cbiz.mjs first (no cbiz marker in the bk rule)');
let bkV = oldBkV;
if (bkV.includes(HSENT)) bkV = bkV.slice(0, bkV.indexOf(HSENT)) + bkV.slice(bkV.indexOf(SENT));
bkV = bkV.replace(SENT, HSENT + '(' + BRANCH + '))' + SENT);
text = text.replace(JSON.stringify(oldBkV), () => JSON.stringify(bkV));
// the rate stamps
const rl = J.rules.rl.$uid.$k;
let w = rl['.write'].replace(/\|(hq|hz)(?=[|)])/g, '').replace(/\)\$\/\)/, '|hq|hz)$/)');
let v = rl['.validate'].replace(/\$k === 'h[qz]' \? \d+ : /g, '').replace(' : -1))', " : $k === 'hz' ? 60000 : -1))");
text = text.replace(JSON.stringify(rl['.write']), () => JSON.stringify(w)).replace(JSON.stringify(rl['.validate']), () => JSON.stringify(v));
// (who may read it: members of the crew and its allies; review SEC-15)
heist.$cid = { '.read': "auth != null && $room === 'WORLD' && (root.child('rooms/WORLD/crewOf/' + auth.uid).val() === $cid || (root.child('rooms/WORLD/crewOf/' + auth.uid).exists() && (root.child('rooms/WORLD/allies/' + $cid + '/0').val() === root.child('rooms/WORLD/crewOf/' + auth.uid).val() || root.child('rooms/WORLD/allies/' + $cid + '/1').val() === root.child('rooms/WORLD/crewOf/' + auth.uid).val())))", ...heist.$cid };
// the block: replace it, or put it after cbiz
const block = (ind) => JSON.stringify(heist, null, 2).split('\n').map((l, i) => (i ? ' '.repeat(ind) + l : l)).join('\n');
if (JSON.parse(text).rules.rooms.$room.heist) {
  const start = text.indexOf('"heist": {'), end = matchBrace(text, start + 9);
  text = text.slice(0, start) + '"heist": ' + block(8) + text.slice(end + 1);
} else {
  const start = text.indexOf('"cbiz": {'), end = matchBrace(text, start + 8);
  text = text.slice(0, end + 1) + ',\n        "heist": ' + block(8) + text.slice(end + 1);
}
JSON.parse(text);
fs.writeFileSync(FILE, text);
console.log('heist rules written: cooldown', COOLDOWN, 'retry', RETRY, 'max take', MAX_TAKE, 'treasury max', MAX_TREASURY, '| file', text.length, 'bytes');
function matchBrace(s, i) {
  let d = 0, q = false;
  for (; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '\\') i++; else if (c === '"') q = false; continue; }
    if (c === '"') q = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) return i; }
  }
  throw new Error('unbalanced');
}
