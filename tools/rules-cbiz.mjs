// Writes the crew business rules (src/crewbiz.js) into database.rules.json: the rooms/$room/cbiz block, the treasury
// branches that tie crews/$cid/bk to it, and the rate-stamp keys. Safe to run again (it replaces what it wrote before).
// The numbers (price, upkeep, cap, unit, secs, supc, run) and the buildings are read from src/crewbiz.js and
// src/city/crewspots.js, so change them there and rerun:  node tools/rules-cbiz.mjs
// Then run tools/rules-test.mjs on the emulator, and publish the file by hand.
import fs from 'node:fs';
const ROOT = new URL('../', import.meta.url).pathname, FILE = ROOT + 'database.rules.json';
const src = fs.readFileSync(ROOT + 'src/crewbiz.js', 'utf8'), spotsSrc = fs.readFileSync(ROOT + 'src/city/crewspots.js', 'utf8');
const KINDS = {};
for (const k of ['print', 'lab', 'dock']) {
  const line = src.match(new RegExp(`^\\s*${k}: \\{(.*)\\},?$`, 'm'))?.[1]; if (!line) throw new Error('no kind ' + k);
  const n = (f) => { const m = line.match(new RegExp(`\\b${f}: ([0-9.]+)`)); if (!m) throw new Error(k + ' ' + f); return +m[1]; };
  KINDS[k] = { price: n('price'), upkeep: n('upkeep'), cap: n('cap'), unit: n('unit'), secs: n('secs'), supc: n('supc'), run: n('run') };
}
const SPOTS = [...spotsSrc.matchAll(/id: '([a-z0-9-]+)', k: '([a-z]+)'/g)].map((m) => ({ id: m[1], k: m[2] }));
const num = (name) => { const m = src.match(new RegExp(`\\b${name} = ([0-9* ]+)[,;]`)); if (!m) throw new Error(name); return eval(m[1]); };
const DAY = 86400000, PREPAY = num('PREPAY'), RAID_GAP = num('RAID_GAP'), MIN_DRIVE = num('MIN_DRIVE');
const KS = Object.keys(KINDS), KRE = `/^(${KS.join('|')})$/`;
// a per-kind number, picked by an expression that holds the kind's name
const kv = (expr, f, bad = '1000000000000000') => '(' + KS.map((k) => `${expr} === '${k}' ? ${KINDS[k][f]} : `).join('') + bad + ')';
const par = (n) => 'newData' + '.parent()'.repeat(n);

// ---------- cbiz/$cid/$k (a field at depth 1 under $k: field -> $k -> $cid -> cbiz -> $room) ----------
const MEM = "root.child('rooms/WORLD/crews/' + $cid + '/m/' + auth.uid).exists()";
const RANK1 = "(root.child('rooms/WORLD/crews/' + $cid + '/m/' + auth.uid + '/r').isNumber() && root.child('rooms/WORLD/crews/' + $cid + '/m/' + auth.uid + '/r').val() >= 1)";
const fRoom = par(4), fRoot = par(6); // from a field of the business
const st = (R, k, f) => `${R}.child('rl/' + auth.uid + '/${k}/${f}').val()`;
const newBk = (R) => `${R}.child('crews/' + $cid + '/bk')`, oldBk = "root.child('rooms/WORLD/crews/' + $cid + '/bk')";
const bkDown = (R, amt) => `(${newBk(R)}.isNumber() && ${oldBk}.isNumber() && ${newBk(R)}.val() === ${oldBk}.val() - ${amt})`;
const lapsed = `(newData.val() <= now + ${DAY} && newData.val() >= now + ${DAY - 120000})`;
const removed = [0, 1, 2, 3].map((i) => `(data.parent().child('sl/${i}/n').isNumber() && !newData.parent().child('sl/${i}').exists() ? data.parent().child('sl/${i}/n').val() : 0)`).join(' + ');
const W = (extra = '') => `auth != null && data.parent().exists() && ${MEM}${extra}`;
const spotOk = '(' + KS.map((k) => `$k === '${k}' ? (${SPOTS.filter((s) => s.k === k).map((s) => `newData.val() === '${s.id}'`).join(' || ') || 'false'})`).join(' : ') + ' : false)';
const cbiz = {
  $cid: {
    '.write': "auth != null && $room === 'WORLD' && !newData.exists() && !newData.parent().parent().child('crews/' + $cid).exists()",
    $k: {
      '.write': `auth != null && $room === 'WORLD' && $cid.matches(/^c[A-Za-z0-9]{6,24}$/) && $k.matches(${KRE}) && root.child('rooms/WORLD/crews/' + $cid + '/by').val() === auth.uid && (!data.exists() ? newData.exists() : !newData.exists())`,
      '.validate': `$k.matches(${KRE}) && newData.hasChildren(['b', 't', 'u', 'sp', 's', 'pt', 'h']) && (data.exists() || (newData.child('t').val() === now && newData.child('pt').val() === now && newData.child('s').val() === 0 && newData.child('sp').val() === 0 && newData.child('h').val() === 0 && !newData.child('o').exists() && !newData.child('ot').exists() && !newData.child('sl').exists() && !newData.child('pr').exists() && !newData.child('rx').exists() && !newData.child('hp').exists() && ${st(par(5), 'bn', 't')} === now && ${st(par(5), 'bn', 'i')} === $k && ${bkDown(par(3), kv('$k', 'price'))}))`,
      b: { '.validate': `newData.isString() && (data.exists() ? newData.val() === data.val() : ${spotOk})` },
      t: { '.validate': 'data.exists() ? newData.val() === data.val() : newData.val() === now' },
      u: {
        '.write': W(),
        '.validate': `newData.isNumber() && newData.val() <= now + ${PREPAY * DAY} && (!data.exists() ? ${lapsed} : ((data.isNumber() && data.val() > now ? newData.val() === data.val() + ${DAY} : ${lapsed}) && ${st(fRoot, 'bu', 't')} === now && ${st(fRoot, 'bu', 'i')} === $k && ${bkDown(fRoom, kv('$k', 'upkeep'))}))`,
      },
      sp: {
        '.write': W(),
        '.validate': `newData.isNumber() && newData.val() >= 0 && newData.val() <= ${kv('$k', 'cap')} && newData.val() % 1 === 0 && (!data.exists() ? newData.val() === 0 : (data.isNumber() && (newData.val() <= data.val() || (newData.val() - data.val() <= ${kv('$k', 'run')} && ${st(fRoot, 'br', 't')} === now && ${st(fRoot, 'br', 'i')} === $cid + '/' + $k) || (newData.val() === ${kv('$k', 'cap')} && ${RANK1} && ${st(fRoot, 'bs', 't')} === now && ${st(fRoot, 'bs', 'i')} === $k && ${bkDown(fRoom, `(${kv('$k', 'cap')} - data.val()) * ${kv('$k', 'supc')}`)}))))`,
      },
      s: {
        '.write': 'auth != null && data.parent().exists() && newData.exists()',
        '.validate': `newData.isNumber() && newData.val() >= 0 && newData.val() <= ${kv('$k', 'cap')} && newData.val() % 1 === 0 && (!data.exists() ? newData.val() === 0 : (data.isNumber() && ((${MEM} && (newData.val() <= data.val() || (newData.parent().child('pt').isNumber() && data.parent().child('pt').isNumber() && newData.parent().child('sp').isNumber() && data.parent().child('sp').isNumber() && (newData.val() - data.val()) * ${kv('$k', 'secs')} * 1000 <= newData.parent().child('pt').val() - data.parent().child('pt').val() && newData.parent().child('sp').val() === data.parent().child('sp').val() - (newData.val() - data.val())))) || (!${MEM} && newData.val() < data.val() && (data.val() - newData.val()) * 4 <= data.val() + 3 && newData.parent().child('rx').val() === now))))`,
      },
      pt: {
        '.write': W(),
        '.validate': `newData.isNumber() && newData.val() <= now && (!data.exists() ? newData.val() === now : (data.isNumber() && newData.val() >= data.val())) && newData.parent().child('u').isNumber() && newData.val() <= newData.parent().child('u').val()`,
      },
      h: { '.write': W(), '.validate': 'newData.isNumber() && newData.val() >= 0 && newData.val() <= 100' },
      pr: { '.write': W(), '.validate': 'newData.val() === now && !data.exists()' },
      rx: {
        '.write': 'auth != null && data.parent().exists() && newData.exists()',
        '.validate': `newData.val() === now && (!data.exists() || (data.isNumber() && data.val() < now - ${RAID_GAP})) && root.child('rooms/WORLD/crewOf/' + auth.uid).isString() && root.child('rooms/WORLD/wars/' + root.child('rooms/WORLD/crewOf/' + auth.uid).val() + '/o').val() === $cid && root.child('rooms/WORLD/wars/' + root.child('rooms/WORLD/crewOf/' + auth.uid).val() + '/s').isNumber() && root.child('rooms/WORLD/wars/' + root.child('rooms/WORLD/crewOf/' + auth.uid).val() + '/s').val() > now - ${DAY} && !root.child('rooms/WORLD/wars/' + root.child('rooms/WORLD/crewOf/' + auth.uid).val() + '/x').exists() && root.child('rooms/WORLD/crews/' + root.child('rooms/WORLD/crewOf/' + auth.uid).val() + '/m/' + auth.uid).exists() && ${st(fRoot, 'bx', 't')} === now && ${st(fRoot, 'bx', 'i')} === $cid + '/' + $k && newData.parent().child('s').isNumber() && data.parent().child('s').isNumber() && newData.parent().child('s').val() < data.parent().child('s').val()`,
      },
      ot: { '.write': W(" && (newData.exists() || !newData.parent().child('o').exists())"), '.validate': 'newData.val() === now && !data.exists()' },
      o: {
        '.write': W(" && (newData.exists() || !newData.parent().child('sl').exists())"),
        '.validate': `newData.isNumber() && newData.val() >= 0 && newData.val() % 1 === 0 && (!data.exists() ? (newData.val() >= 1 && data.parent().child('s').isNumber() && newData.val() === data.parent().child('s').val() && newData.parent().child('s').val() === 0 && newData.parent().child('ot').val() === now) : (data.isNumber() && newData.val() === data.val() - (${removed})))`,
      },
      sl: {
        '.write': W(),
        $i: {
          '.validate': "$i.matches(/^[0-3]$/) && newData.hasChildren(['n'])",
          n: { '.validate': `data.exists() ? newData.val() === data.val() : (newData.isNumber() && newData.val() >= 1 && newData.val() <= ${Math.max(...KS.map((k) => KINDS[k].cap))} && newData.val() % 1 === 0 && newData.parent().parent().parent().child('ot').val() === now && !data.parent().parent().parent().child('o').exists())` },
          u: { '.validate': 'newData.val() === auth.uid && !data.exists()' },
          c: { '.validate': "newData.val() === now && newData.parent().child('u').val() === auth.uid" },
          $other: { '.validate': false },
        },
      },
      hp: {
        $u: {
          '.write': `auth != null && auth.uid === $u && data.parent().parent().exists() && ${MEM}`,
          '.validate': "newData.hasChildren(['n', 'c', 't'])",
          n: { '.validate': 'newData.isString() && newData.val().length >= 1 && newData.val().length <= 16 && !newData.val().matches(/[<>]/)' },
          c: { '.validate': 'newData.isNumber() && newData.val() >= 1 && newData.val() <= 100000 && newData.val() % 1 === 0' },
          t: { '.validate': 'newData.val() === now' },
          $other: { '.validate': false },
        },
      },
      $other: { '.validate': false },
    },
  },
};

// ---------- the treasury: crews/$cid/bk (newData.parent() = the crew, ^3 = the room, ^5 = the root) ----------
const bRoom = par(3), bRoot = par(5), sti = (k) => st(bRoot, k, 'i');
const OLD = (I, p) => `root.child('rooms/WORLD/cbiz/' + $cid + '/' + ${I} + '${p}')`, NEW = (I, p) => `${bRoom}.child('cbiz/' + $cid + '/' + ${I} + '${p}')`;
const MEMC = "data.parent().child('m/' + auth.uid).exists()", RANKC = "(data.parent().child('m/' + auth.uid + '/r').isNumber() && data.parent().child('m/' + auth.uid + '/r').val() >= 1)";
const kOk = (k) => `${sti(k)}.matches(${KRE})`;
const deliver = KS.flatMap((k) => [0, 1, 2, 3].map((i) => {
  const o = (p) => `root.child('rooms/WORLD/cbiz/' + $cid + '/${k}${p}')`, n = (p) => `${bRoom}.child('cbiz/' + $cid + '/${k}${p}')`;
  return `(${sti('bd')} === '${k}${i}' && ${o(`/sl/${i}/u`)}.val() === auth.uid && ${o(`/sl/${i}/c`)}.isNumber() && ${o(`/sl/${i}/c`)}.val() < now - ${MIN_DRIVE} && ${o(`/sl/${i}/n`)}.isNumber() && !${n(`/sl/${i}`)}.exists() && ${n('/o')}.isNumber() && ${o('/o')}.isNumber() && ${n('/o')}.val() <= ${o('/o')}.val() - ${o(`/sl/${i}/n`)}.val() && newData.val() - data.val() === ${o(`/sl/${i}/n`)}.val() * ${KINDS[k].unit})`;
})).join(' || ');
const raid = KS.map((k) => {
  const I = sti('bx'), o = `root.child('rooms/WORLD/cbiz/' + ${I} + '/s')`, n = `${bRoom}.child('cbiz/' + ${I} + '/s')`;
  return `(${I}.endsWith('/${k}') && ${o}.isNumber() && ${n}.isNumber() && ${bRoom}.child('cbiz/' + ${I} + '/rx').val() === now && newData.val() - data.val() === (${o}.val() - ${n}.val()) * ${KINDS[k].unit / 2})`;
}).join(' || ');
const BRANCHES = [
  `(${st(bRoot, 'bn', 't')} === now && ${kOk('bn')} && data.parent().child('by').val() === auth.uid && !${OLD(sti('bn'), '')}.exists() && ${NEW(sti('bn'), '/t')}.val() === now && data.val() - newData.val() === ${kv(sti('bn'), 'price')})`,
  `(${st(bRoot, 'bu', 't')} === now && ${kOk('bu')} && ${MEMC} && ${NEW(sti('bu'), '/u')}.val() !== ${OLD(sti('bu'), '/u')}.val() && data.val() - newData.val() === ${kv(sti('bu'), 'upkeep')})`,
  `(${st(bRoot, 'bs', 't')} === now && ${kOk('bs')} && ${RANKC} && ${OLD(sti('bs'), '/sp')}.isNumber() && ${NEW(sti('bs'), '/sp')}.val() === ${kv(sti('bs'), 'cap')} && data.val() - newData.val() === (${kv(sti('bs'), 'cap')} - ${OLD(sti('bs'), '/sp')}.val()) * ${kv(sti('bs'), 'supc')})`,
  `(${st(bRoot, 'bd', 't')} === now && ${MEMC} && (${deliver}))`,
  `(${st(bRoot, 'bx', 't')} === now && ${MEMC} && root.child('rooms/WORLD/crewOf/' + auth.uid).val() === $cid && (${raid}))`,
];
const SENT = " || ('cbiz' === 'cbiz' && ";
const ADD = SENT + '(' + BRANCHES.join(' || ') + '))';

// ---------- write it into the file (text edits, so the rest of the file keeps its layout) ----------
let text = fs.readFileSync(FILE, 'utf8');
const J = JSON.parse(text), room = J.rules.rooms.$room;
// the bk line
const oldBkV = room.crews.$cid.bk['.validate'];
let base = oldBkV.includes(SENT) ? oldBkV.slice(0, oldBkV.indexOf(SENT)) + '))' : oldBkV;
if (!base.endsWith(')))')) throw new Error('bk rule changed shape');
const newBkV = base.slice(0, -2) + ADD + '))';
text = text.replace(JSON.stringify(oldBkV), () => JSON.stringify(newBkV));
// the rate stamps
const rl = J.rules.rl.$uid.$k, keys = ['bp', 'bn', 'bu', 'bs', 'br', 'bd', 'bx'], gaps = { bn: 60000, bu: 3000, bs: 3000, br: 240000, bd: 15000, bx: 60000 };
let w = rl['.write'].replace(/\|(bp|bn|bu|bs|br|bd|bx)(?=[|)])/g, '');
w = w.replace(/\)\$\/\)/, '|' + keys.join('|') + ')$/)');
let v = rl['.validate'].replace(/\$k === 'b[pnusrdx]' \? \d+ : /g, '');
v = v.replace(" : -1))", ' : ' + Object.entries(gaps).map(([k, g]) => `$k === '${k}' ? ${g} : `).join('') + '-1))');
text = text.replace(JSON.stringify(rl['.write']), () => JSON.stringify(w)).replace(JSON.stringify(rl['.validate']), () => JSON.stringify(v));
// (who may read it: members of the crew and its allies, or a crew at war with it; review SEC-15)
cbiz.$cid = { '.read': "auth != null && $room === 'WORLD' && ((root.child('rooms/WORLD/crewOf/' + auth.uid).val() === $cid || (root.child('rooms/WORLD/crewOf/' + auth.uid).exists() && (root.child('rooms/WORLD/allies/' + $cid + '/0').val() === root.child('rooms/WORLD/crewOf/' + auth.uid).val() || root.child('rooms/WORLD/allies/' + $cid + '/1').val() === root.child('rooms/WORLD/crewOf/' + auth.uid).val()))) || root.child('rooms/WORLD/wars/' + root.child('rooms/WORLD/crewOf/' + auth.uid).val() + '/o').val() === $cid)", ...cbiz.$cid };
// the cbiz block: replace it, or put it after crewPay
const block = (ind) => JSON.stringify(cbiz, null, 2).split('\n').map((l, i) => (i ? ' '.repeat(ind) + l : l)).join('\n');
const J2 = JSON.parse(text);
if (J2.rules.rooms.$room.cbiz) {
  const start = text.indexOf('"cbiz": {'), end = matchBrace(text, start + 8);
  text = text.slice(0, start) + '"cbiz": ' + block(8) + text.slice(end + 1);
} else {
  const start = text.indexOf('"crewPay": {'), end = matchBrace(text, start + 11);
  text = text.slice(0, end + 1) + ',\n        "cbiz": ' + block(8) + text.slice(end + 1);
}
JSON.parse(text);
fs.writeFileSync(FILE, text);
console.log('crew business rules written:', Object.entries(KINDS).map(([k, K]) => `${k} ${JSON.stringify(K)}`).join('; '), '| spots', SPOTS.map((s) => s.id).join(' '), '| file', text.length, 'bytes');
// the } that closes the { at i (strings skipped)
function matchBrace(s, i) {
  let d = 0, q = false;
  for (; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '\\') i++; else if (c === '"') q = false; continue; }
    if (c === '"') q = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) return i; }
  }
  throw new Error('unbalanced');
}
