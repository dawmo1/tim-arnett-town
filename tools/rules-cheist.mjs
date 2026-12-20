// Writes the casino heist rules (src/cheist.js, The Lucky Arnett) into database.rules.json: the rooms/$room/cheist block,
// the treasury branch that pays the crew's share into crews/$cid/bk, and the rate-stamp keys cq (the probe) and cz (the share).
// Safe to run again (it replaces what it wrote before). Run it after tools/rules-heist.mjs (it puts its block after heist's).
// The numbers are read from src/cheist.js and src/heistcasino.js:  node tools/rules-cheist.mjs
// Then run tools/rules-test.mjs on the emulator, and publish the file by hand.
import fs from 'node:fs';
const ROOT = new URL('../', import.meta.url).pathname, FILE = ROOT + 'database.rules.json';
const src = fs.readFileSync(ROOT + 'src/cheist.js', 'utf8'), bank = fs.readFileSync(ROOT + 'src/heistcasino.js', 'utf8');
const num = (name, s = src) => { const m = s.match(new RegExp(`\\b${name} = ([0-9* .]+)[,;]`)); if (!m) throw new Error(name); return eval(m[1]); };
const COOLDOWN = num('COOLDOWN'), RETRY = num('RETRY'), MAX_TREASURY = num('MAX_TREASURY');
const q = (k) => +src.match(new RegExp(`\\b${k} = \\{ q: (\\d+)`))[1];
const COUNTS_MAX = 2 * q('COUNT'), MAX_TAKE = 8 * q('CART') + 2 * q('COUNT') + 4 * q('GOLD') + q('STATUE'), THERMAL = num('THERMAL_SECS') * 1000;
const NH = (bank.match(/export const HOSTAGES = \[([\s\S]*?)\]\];/)?.[1].match(/\[/g) || []).length; if (NH < 1 || NH > 10) throw new Error('hostages ' + NH);
const LOOT = bank.match(/export const LOOT = /); if (!LOOT) throw new Error('LOOT');
const UID = '/^[A-Za-z0-9]{6,40}$/';

// ---------- rooms/$room/heist/$cid ----------
const CREW = "root.child('rooms/WORLD/crews/' + $cid";
const MEM = `(auth != null && $room === 'WORLD' && ${CREW} + '/m/' + auth.uid).exists())`;
const RANK = (n) => `(${CREW} + '/m/' + auth.uid + '/r').isNumber() && ${CREW} + '/m/' + auth.uid + '/r').val() >= ${n})`;
const LEADER = `(${CREW} + '/by').val() === auth.uid)`;
const HR = "root.child('rooms/WORLD/cheist/' + $cid";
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
  `${H('s/card')}.exists()`, `${H('s/boat')}.exists()`, `${H('s/scout')}.exists()`,
  "!newData.child('x').exists()", "!newData.child('bc').exists()", "!newData.child('al').exists()", "!newData.child('dg').exists()",
  "!newData.child('vo').exists()", "!newData.child('hk').exists()", "!newData.child('sw').exists()", "!newData.child('th').exists()",
  "!newData.child('tk').exists()", "!newData.child('b').exists()",
  "!newData.child('dl').exists()", "!newData.child('gd').exists()", "!newData.child('k').exists()", "!newData.child('hs').exists()",
  "!newData.child('gv').exists()", "!newData.child('ls').exists()",
].join(' && ');
const F = (p) => `newData.parent().child('${p}')`; // from f/vo: the job as written
const VAULT = `((${F('sw/0/u')}.isString() && ${F('sw/1/u')}.isString() && ${F('sw/0/u')}.val() !== ${F('sw/1/u')}.val() && ${F('sw/0/t')}.isNumber() && ${F('sw/1/t')}.isNumber() && ${F('sw/0/t')}.val() - ${F('sw/1/t')}.val() <= 2500 && ${F('sw/1/t')}.val() - ${F('sw/0/t')}.val() <= 2500)`
  + ` || (${F('th/0')}.isNumber() && ${F('th/1')}.isNumber() && ${F('th/0')}.val() <= now - ${THERMAL - 5000} && ${F('th/1')}.val() <= now - ${THERMAL - 5000}))`;
const CLOCK = 'newData.isNumber() && newData.val() <= now + 60000 && newData.val() >= now - 60000';
const cheist = {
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
        '.validate': "$k.matches(/^(card|boat|scout)$/) && newData.hasChildren(['t', 'n']) && newData.child('t').val() === now && newData.child('n').isString() && newData.child('n').val().length <= 20",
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
      al: stampOnce, dg: stampOnce, hk: stampOnce,
      // the vault opens: two keycard swipes from two of the crew within 2.5 s of each other, or both thermal charges burnt through
      vo: { ...stampOnce, '.validate': `${stampOnce['.validate']} && (data.exists() || ${VAULT})` },
      // the breach charge on the staff door and the thermal charges on the vault: when they were set (a client's clock, so a minute's slack)
      bc: { '.write': `${PART} && !data.exists()`, '.validate': CLOCK },
      th: { $i: { '.write': `${PART} && !data.exists()`, '.validate': `$i.matches(/^[01]$/) && ${CLOCK}` } },
      sw: { $i: {
        '.write': PART, '.validate': "$i.matches(/^[01]$/) && newData.hasChildren(['u', 't']) && newData.child('u').val() === auth.uid && newData.child('t').val() === now",
        u: { '.validate': true }, t: { '.validate': true }, ...NO,
      } },
      gd: { $id: { '.write': PART, '.validate': "$id.matches(/^(f[0-9]|b[0-9]|op)$/) && newData.val() === 1" } },
      k: { $id: { '.write': PART, '.validate': "$id.matches(/^[sd][0-9]{1,2}_[01]$/) && newData.val() === 1" } },
      tk: { $i: { '.write': `${PART} && !data.exists()`, '.validate': "$i.matches(/^(c[0-7]|n[01]|g[0-3]|s)$/) && newData.val() === auth.uid" } },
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
        '.validate': `newData.hasChildren(['k', 't']) && newData.child('t').val() === now && (newData.child('k').val() === 'fail' || (newData.child('k').val() === 'ok' && newData.hasChildren(['tot', 'tr']) && newData.child('tr').val() === newData.parent().child('tr').val() && newData.parent().child('t').isNumber() && newData.parent().child('t').val() < now - 180000 && (${HR} + '/f/vo').exists() || (newData.child('tot').isNumber() && newData.child('tot').val() <= ${COUNTS_MAX}))))`, // (the counting room's cash is outside the vault)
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
const X = (f) => `${R3}.child('cheist/' + $cid + '/f/x/${f}')`;
const BRANCH = [
  'data.isNumber()', 'newData.val() > data.val()',
  `${R5}.child('rl/' + auth.uid + '/cz/t').val() === now`, `${R5}.child('rl/' + auth.uid + '/cz/i').val() === $cid`,
  `${X('t')}.val() === now`, `${X('k')}.val() === 'ok'`,
  "!root.child('rooms/WORLD/cheist/' + $cid + '/f/x').exists()",
  `${X('tot')}.isNumber() && ${X('tr')}.isNumber()`,
  `newData.val() - data.val() <= ${X('tot')}.val() * ${X('tr')}.val() / 100`,
  "root.child('rooms/WORLD/crews/' + $cid + '/m/' + auth.uid).exists()",
].join(' && ');
const SENT = " || ('cbiz' === 'cbiz' && ", HSENT = " || ('cheist' === 'cheist' && ";

let text = fs.readFileSync(FILE, 'utf8');
const J = JSON.parse(text), room = J.rules.rooms.$room;
const oldBkV = room.crews.$cid.bk['.validate'];
if (!oldBkV.includes(SENT) || !oldBkV.includes(" || ('heist' === 'heist' && ")) throw new Error('run tools/rules-cbiz.mjs and tools/rules-heist.mjs first');
let bkV = oldBkV;
if (bkV.includes(HSENT)) bkV = bkV.slice(0, bkV.indexOf(HSENT)) + bkV.slice(bkV.indexOf(SENT));
bkV = bkV.replace(SENT, HSENT + '(' + BRANCH + '))' + SENT);
text = text.replace(JSON.stringify(oldBkV), () => JSON.stringify(bkV));
// the rate stamps
const rl = J.rules.rl.$uid.$k;
let w = rl['.write'].replace(/\|(cq|cz)(?=[|)])/g, '').replace(/\)\$\/\)/, '|cq|cz)$/)');
let v = rl['.validate'].replace(/\$k === 'c[z]' \? \d+ : /g, '').replace(' : -1))', " : $k === 'cz' ? 60000 : -1))");
text = text.replace(JSON.stringify(rl['.write']), () => JSON.stringify(w)).replace(JSON.stringify(rl['.validate']), () => JSON.stringify(v));
// (who may read it: members of the crew and its allies; review SEC-15)
cheist.$cid = { '.read': "auth != null && $room === 'WORLD' && (root.child('rooms/WORLD/crewOf/' + auth.uid).val() === $cid || (root.child('rooms/WORLD/crewOf/' + auth.uid).exists() && (root.child('rooms/WORLD/allies/' + $cid + '/0').val() === root.child('rooms/WORLD/crewOf/' + auth.uid).val() || root.child('rooms/WORLD/allies/' + $cid + '/1').val() === root.child('rooms/WORLD/crewOf/' + auth.uid).val())))", ...cheist.$cid };
// the block: replace it, or put it after cbiz
const block = (ind) => JSON.stringify(cheist, null, 2).split('\n').map((l, i) => (i ? ' '.repeat(ind) + l : l)).join('\n');
if (JSON.parse(text).rules.rooms.$room.cheist) {
  const start = text.indexOf('"cheist": {'), end = matchBrace(text, start + 10);
  text = text.slice(0, start) + '"cheist": ' + block(8) + text.slice(end + 1);
} else {
  const start = text.indexOf('"heist": {'), end = matchBrace(text, start + 9);
  text = text.slice(0, end + 1) + ',\n        "cheist": ' + block(8) + text.slice(end + 1);
}
JSON.parse(text);
fs.writeFileSync(FILE, text);
console.log('casino heist rules written: cooldown', COOLDOWN, 'retry', RETRY, 'max take', MAX_TAKE, 'treasury max', MAX_TREASURY, '| file', text.length, 'bytes');
function matchBrace(s, i) {
  let d = 0, q = false;
  for (; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '\\') i++; else if (c === '"') q = false; continue; }
    if (c === '"') q = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) return i; }
  }
  throw new Error('unbalanced');
}
