// Writes the Phase 8 "things to do together" rules into database.rules.json (safe to run again):
//   rooms/WORLD/jobs, jobp (co-op jobs, src/jobnet.js), races (player races, src/races.js), lb (leaderboards,
//   src/boards.js), cgoal (weekly crew goals, src/dailies.js), the top-level dly (daily objectives, src/dailies.js),
//   a crew treasury branch (crews/$cid/bk: + CG_PAY in the update that marks the week's crew goal paid) and the rate
//   stamps jc / jp / rc / rw / dy.
//   node tools/rules-coop.mjs   then tools/rules-test.mjs on the emulator, and publish the file by hand.
// Numbers that must match the game: CG_PAY / CG_KINDS / WEEK0 (dailies.js), FEES / MAX_CP (races.js).
import fs from 'node:fs';
const ROOT = new URL('../', import.meta.url).pathname, FILE = ROOT + 'database.rules.json';
const daily = fs.readFileSync(ROOT + 'src/dailies.js', 'utf8'), racesSrc = fs.readFileSync(ROOT + 'src/races.js', 'utf8');
const num = (src, re) => { const m = src.match(re); if (!m) throw new Error('not found: ' + re); return m[1]; };
const CG_PAY = +num(daily, /export const CG_PAY = (\d+)/), WEEK0 = +num(daily, /export const WEEK0 = (\d+)/);
const CG_N = [...num(daily, /export const CG_KINDS = \[([^\]]+)\]/).matchAll(/n: (\d+)/g)].map((m) => +m[1]);
const FEES = num(racesSrc, /export const FEES = \[([^\]]+)\]/).split(',').map((s) => +s.trim());
if (!CG_N.length || !FEES.length) throw new Error('numbers');

const NB = "(!root.child('bans').child(auth.uid).child('u').isNumber() || root.child('bans').child(auth.uid).child('u').val() <= now)";
const SIGNED = "auth != null && $room === 'WORLD'";
const up = (n) => 'newData' + '.parent()'.repeat(n);
const str = (max, min = 0) => `newData.isString() && newData.val().length <= ${max}${min ? ` && newData.val().length >= ${min}` : ''}`;
const int = (lo, hi) => `newData.isNumber() && newData.val() % 1 === 0 && newData.val() >= ${lo} && newData.val() <= ${hi}`;
const coord = 'newData.isNumber() && newData.val() >= -100000 && newData.val() <= 100000';
const keep = (v) => `(!data.exists() || newData.val() === data.val()) && (${v})`; // set once (on creation), never changed
const owner = (rl) => `newData.exists() ? ((!data.exists() && newData.child('by').val() === auth.uid && ${up(4)}.child('rl/' + auth.uid + '/${rl}/t').val() === now && ${up(4)}.child('rl/' + auth.uid + '/${rl}/i').val() === $id) || (data.exists() && data.child('by').val() === auth.uid))`;

// ---------- co-op jobs ----------
const JOB = "root.child('rooms/WORLD/jobs/' + $id";
const jobs = {
  '.read': SIGNED,
  $id: {
    '.write': `${SIGNED} && ${NB} && (${owner('jc')} : (data.child('by').val() === auth.uid || !data.child('u').isNumber() || data.child('u').val() < now - 120000))`,
    '.validate': "newData.hasChildren(['by', 'n', 'k', 'l', 'x', 'z', 't', 'u', 'st'])",
    by: { '.validate': 'newData.val() === (data.exists() ? data.val() : auth.uid)' },
    n: { '.validate': str(24, 1) },
    k: { '.validate': "newData.isString() && newData.val().matches(/^[a-z0-9]{2,16}$/)" },
    th: { '.validate': str(8) },
    l: { '.validate': str(40) },
    x: { '.validate': coord }, z: { '.validate': coord },
    t: { '.validate': 'newData.isNumber() && (data.exists() ? newData.val() === data.val() : newData.val() === now)' },
    u: { '.validate': 'newData.isNumber() && (newData.val() === now || newData.val() === data.val())' },
    st: { '.validate': `${int(0, 3)} && (!data.exists() ? newData.val() === 0 : (data.val() === 0 || newData.val() === data.val()))` },
    c: { '.validate': str(40) },
    g: { '.validate': str(160) },
    te: { '.validate': 'newData.isNumber() && newData.val() >= 0 && newData.val() <= 99999999999999' },
    bp: { '.validate': str(30) },
    a: { '.validate': `${int(0, 100000)} && newData.parent().child('st').val() === 1` },
    np: { '.validate': int(1, 4) },
    m: {
      $uid: {
        '.write': `auth != null && auth.uid === $uid && ${NB} && (newData.exists() ? ${JOB} + '/st').val() === 0 && ${JOB} + '/by').val() !== auth.uid : true)`,
        '.validate': "newData.hasChildren(['n', 'p']) && newData.parent().parent().child('by').val() !== $uid",
        n: { '.validate': str(24, 1) },
        p: { '.validate': int(0, 7200) },
        $other: { '.validate': false },
      },
    },
    $other: { '.validate': false },
  },
};
const jobp = {
  '.read': SIGNED,
  $id: {
    '.write': `${SIGNED} && ((${JOB} + '/by').val() === auth.uid || (!newData.exists() && (!${JOB}).exists() || !${JOB} + '/u').isNumber() || ${JOB} + '/u').val() < now - 120000))))`,
    p: {
      $pid: {
        '.validate': "$pid.matches(/^J[0-9a-z]{1,6}$/) && newData.hasChildren(['k', 'd'])",
        k: { '.validate': str(400) },
        d: { '.validate': str(80) },
        $other: { '.validate': false },
      },
    },
    mk: { '.validate': str(300) },
    $other: { '.validate': false },
  },
};

// ---------- player races ----------
const RACE = "root.child('rooms/WORLD/races/' + $id";
const ST = `${RACE} + '/st')`;
const RN = "newData.parent().parent().parent()", GS = `${RN}.child('gs')`, ST1 = `${RN}.child('st')`, NC = `${RN}.child('nc')`; // (validate: the race as it will be, so a new race can carry its host's entry)
const races = {
  '.read': SIGNED,
  $id: {
    '.write': `${SIGNED} && ${NB} && (${owner('rc')} : (data.child('by').val() === auth.uid || !data.child('u').isNumber() || data.child('u').val() < now - 600000 || (data.child('gs').isNumber() && data.child('lim').isNumber() && data.child('gs').val() > 0 && data.child('gs').val() + data.child('lim').val() < now - 300000)))`,
    '.validate': "newData.hasChildren(['by', 'n', 'nm', 'pts', 'lp', 'nc', 'fee', 'st', 't', 'u', 'gs', 'lim', 'sx', 'sz'])",
    by: { '.validate': 'newData.val() === (data.exists() ? data.val() : auth.uid)' },
    n: { '.validate': str(24, 1) },
    nm: { '.validate': str(40, 1) },
    rid: { '.validate': keep("newData.isString() && newData.val().matches(/^([a-z0-9]{2,16})?$/)") },
    pts: { '.validate': keep(str(1500, 3)) },
    lp: { '.validate': keep(int(1, 3)) },
    nc: { '.validate': keep(int(1, 180)) },
    fee: { '.validate': keep(`newData.isNumber() && (${FEES.map((f) => `newData.val() === ${f}`).join(' || ')})`) },
    lim: { '.validate': keep(int(60000, 900000)) },
    sx: { '.validate': keep(coord) }, sz: { '.validate': keep(coord) },
    st: { '.validate': `${int(0, 1)} && (!data.exists() ? newData.val() === 0 : (data.val() === 0 || newData.val() === 1))` },
    t: { '.validate': 'newData.isNumber() && (data.exists() ? newData.val() === data.val() : newData.val() === now)' },
    u: { '.validate': 'newData.isNumber() && (newData.val() === now || newData.val() === data.val())' },
    gs: { '.validate': "newData.isNumber() && (!data.exists() ? newData.val() === 0 : (newData.val() === data.val() || (data.val() === 0 && newData.val() > now && newData.val() < now + 30000 && newData.parent().child('st').val() === 1)))" },
    p: {
      $uid: {
        '.write': `auth != null && auth.uid === $uid && ${NB} && ${RACE}).exists() && (newData.exists() ? (data.exists() || ${ST}.val() === 0) : ${ST}.val() === 0)`,
        '.validate': "newData.hasChildren(['n', 'cp'])",
        n: { '.validate': str(24, 1) },
        cp: { '.validate': `newData.isNumber() && newData.val() % 1 === 0 && (!data.exists() ? newData.val() === -1 : (newData.val() === data.val() || (newData.val() === data.val() + 1 && ${ST1}.val() === 1 && (newData.val() === 0 || (${GS}.isNumber() && ${GS}.val() > 0 && ${GS}.val() <= now))))) && ${NC}.isNumber() && newData.val() <= ${NC}.val()` },
        fa: { '.validate': `!data.exists() && newData.val() === now && ${NC}.isNumber() && newData.parent().child('cp').val() === ${NC}.val() && ${GS}.isNumber() && ${GS}.val() > 0 && now >= ${GS}.val() + 10000` },
        pd: { '.validate': `newData.val() === true && !data.exists() && data.parent().child('fa').exists() && ${up(7)}.child('rl/' + auth.uid + '/rw/t').val() === now && ${up(7)}.child('rl/' + auth.uid + '/rw/i').val() === $id` },
        $other: { '.validate': false },
      },
    },
    $other: { '.validate': false },
  },
};

// ---------- leaderboards ----------
const V = "newData.child('v')", DV = "data.child('v')";
const lb = {
  '.read': SIGNED,
  $b: {
    '.indexOn': ['v'],
    '.validate': "$b.matches(/^(heists|coop|races|streak|wars|race_[a-z0-9]{2,16})$/)",
    $k: {
      '.write': `${SIGNED} && ${NB} && newData.exists() && ($b === 'wars' ? root.child('rooms/WORLD/crews/' + $k + '/m/' + auth.uid).exists() : auth.uid === $k)`,
      '.validate': `newData.hasChildren(['v', 'n', 't']) && newData.child('t').val() === now && ${V}.isNumber() && ${V}.val() % 1 === 0 && (!data.child('t').isNumber() || data.child('t').val() < now - ($b === 'streak' ? 72000000 : 20000)) && ($b.beginsWith('race_') ? (${V}.val() >= 15000 && ${V}.val() <= 3600000 && (!${DV}.isNumber() || ${V}.val() < ${DV}.val())) : ((!${DV}.isNumber() ? ${V}.val() === 1 : ${V}.val() === ${DV}.val() + 1) && ($b !== 'wars' || (newData.child('w').isNumber() && (!data.child('w').isNumber() || newData.child('w').val() !== data.child('w').val())))))`,
      v: { '.validate': true }, t: { '.validate': true },
      n: { '.validate': str(24, 1) },
      w: { '.validate': 'newData.isNumber()' },
      $other: { '.validate': false },
    },
  },
};

// ---------- weekly crew goals ----------
const MEMBER = "root.child('rooms/WORLD/crews/' + $cid + '/m/' + auth.uid).exists()";
const NEWWEEK = "(!data.exists() || newData.parent().child('w').val() !== data.parent().child('w').val())";
const SAMEWEEK = "(data.exists() && newData.parent().child('w').val() === data.parent().child('w').val())";
const BK_NEW = `${up(3)}.child('crews/' + $cid + '/bk')`, BK_OLD = "root.child('rooms/WORLD/crews/' + $cid + '/bk')";
const cgoal = {
  '.read': SIGNED,
  $cid: {
    '.write': `${SIGNED} && ${NB} && (newData.exists() ? ${MEMBER} : !root.child('rooms/WORLD/crews/' + $cid).exists())`,
    '.validate': "newData.hasChildren(['w', 'k', 'n', 'c', 'p', 't'])",
    w: { '.validate': `${int(0, 100000)} && newData.val() * 604800000 + ${WEEK0} <= now && (!data.exists() || newData.val() >= data.val())` },
    k: { '.validate': `${int(0, CG_N.length - 1)} && (${NEWWEEK} || newData.val() === data.val())` },
    n: { '.validate': `newData.isNumber() && (${CG_N.map((n, k) => `(newData.parent().child('k').val() === ${k} && newData.val() === ${n})`).join(' || ')})` },
    c: { '.validate': `${int(0, 100000)} && (${NEWWEEK} ? newData.val() <= 50 : (newData.val() >= data.val() && newData.val() <= data.val() + 50))` },
    p: { '.validate': `newData.isBoolean() && (newData.val() === false ? (${NEWWEEK} || data.val() !== true) : ((data.val() === true && ${SAMEWEEK}) || (newData.parent().child('c').isNumber() && newData.parent().child('n').isNumber() && newData.parent().child('c').val() >= newData.parent().child('n').val() && ${BK_NEW}.isNumber() && ${BK_OLD}.isNumber() && ${BK_NEW}.val() - ${BK_OLD}.val() === ${CG_PAY})))` },
    t: { '.validate': 'newData.val() === now && (!data.exists() || data.val() < now - 3000)' },
    $other: { '.validate': false },
  },
};
const CGBRANCH = `newData.isNumber() && data.isNumber() && newData.val() - data.val() === ${CG_PAY} && ${up(3)}.child('cgoal/' + $cid + '/p').val() === true && root.child('rooms/WORLD/cgoal/' + $cid + '/p').val() !== true && data.parent().child('m/' + auth.uid).exists()`;

// ---------- daily objectives (top level: only you read and write your own) ----------
const D = "newData.parent().parent().child('d')";
const dly = {
  $uid: {
    '.read': 'auth != null && auth.uid === $uid',
    '.write': `auth != null && auth.uid === $uid && ${NB}`,
    '.validate': "newData.hasChildren(['d'])",
    d: { '.validate': `${int(0, 1000000)} && newData.val() * 86400000 + 21600000 <= now && newData.val() * 86400000 + 21600000 > now - 172800000 && (!data.exists() || newData.val() >= data.val())` },
    c: { $i: { '.validate': `$i.matches(/^[0-2]$/) && ${int(0, 1000000)}` } },
    p: { $i: { '.validate': `$i.matches(/^[0-2]$/) && newData.isNumber() && newData.val() === ${D}.val() && data.val() !== newData.val() && ${up(4)}.child('rl/' + $uid + '/dy/t').val() === now && ${up(4)}.child('rl/' + $uid + '/dy/i').val() === newData.val() + '|' + $i` } },
    s: { '.validate': `${int(0, 3650)} && (newData.val() === data.val() || ((newData.val() === 1 || (data.isNumber() && newData.val() === data.val() + 1)) && newData.parent().child('sd').val() === newData.parent().child('d').val() && newData.parent().child('p/0').val() === newData.parent().child('d').val() && newData.parent().child('p/1').val() === newData.parent().child('d').val() && newData.parent().child('p/2').val() === newData.parent().child('d').val()))` },
    sd: { '.validate': "newData.isNumber() && (newData.val() === data.val() || newData.val() === newData.parent().child('d').val())" },
    $other: { '.validate': false },
  },
};

// ---------- write it all ----------
let text = fs.readFileSync(FILE, 'utf8');
const cut = (key, ind) => { // take an old copy of a block out (a rerun)
  const IND = ' '.repeat(ind), S = IND + `"${key}": {\n`;
  if (!text.includes(S)) return;
  const a = text.indexOf(S), b = text.indexOf('\n' + IND + '},\n', a);
  if (b < 0) throw new Error('block end ' + key);
  text = text.slice(0, a) + text.slice(b + IND.length + 4);
};
const put = (key, obj, ind, before) => {
  cut(key, ind);
  const IND = ' '.repeat(ind), AT = IND + `"${before}": {\n`;
  if (!text.includes(AT)) throw new Error('no ' + before + ' block to insert before');
  text = text.replace(AT, () => IND + `"${key}": ` + JSON.stringify(obj, null, 2).split('\n').map((l, i) => (i ? IND + l : l)).join('\n') + ',\n' + AT);
};
for (const [k, o] of [['jobs', jobs], ['jobp', jobp], ['races', races], ['lb', lb], ['cgoal', cgoal]]) put(k, o, 8, 'heist');
put('dly', dly, 4, 'profiles');
// the treasury branch (before the heist one: tools/rules-heist.mjs cuts from its own marker to the cbiz one)
let J = JSON.parse(text);
const oldBkV = J.rules.rooms.$room.crews.$cid.bk['.validate'], HSENT = " || ('heist' === 'heist' && ", CSENT = " || ('cgoal' === 'cgoal' && ";
if (!oldBkV.includes(HSENT)) throw new Error('run tools/rules-heist.mjs first');
let bkV = oldBkV;
if (bkV.includes(CSENT)) bkV = bkV.slice(0, bkV.indexOf(CSENT)) + bkV.slice(bkV.indexOf(HSENT));
bkV = bkV.replace(HSENT, CSENT + '(' + CGBRANCH + '))' + HSENT);
text = text.replace(JSON.stringify(oldBkV), () => JSON.stringify(bkV));
// the rate stamps
J = JSON.parse(text);
const rl = J.rules.rl.$uid.$k, KEYS = { jc: 10000, jp: 20000, rc: 30000, rw: 20000, dy: 2000 };
let w = rl['.write'].replace(/\|(jc|jp|rc|rw|dy)(?=[|)])/g, '').replace(/\)\$\/\)/, '|' + Object.keys(KEYS).join('|') + ')$/)');
let v = rl['.validate'].replace(/\$k === '(jc|jp|rc|rw|dy)' \? \d+ : /g, '').replace(' : -1))', ' : ' + Object.entries(KEYS).map(([k, ms]) => `$k === '${k}' ? ${ms}`).join(' : ') + ' : -1))');
text = text.replace(JSON.stringify(rl['.write']), () => JSON.stringify(w)).replace(JSON.stringify(rl['.validate']), () => JSON.stringify(v));
JSON.parse(text);
fs.writeFileSync(FILE, text);
console.log('co-op rules written | crew goal', CG_PAY, 'targets', CG_N.join('/'), '| fees', FEES.join('/'), '| file', text.length, 'bytes');
