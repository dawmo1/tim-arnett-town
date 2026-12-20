// Writes the crew hangout rules (src/crewbiz.js: rooms/WORLD/crewHq/{cid} = { b, t, by, u? }) into database.rules.json.
// u: the hangout upgrades bought (crewbiz.js HQ_UPS bits, a whole number 0-15; Phase 5, 2026-12-20).
// Only the crew's leader writes it (buys it, moves it, sells it); b must be one of the k 'hq' spots in
// src/city/crewspots.js; anyone may tidy up the hangout of a crew that's gone. Safe to run again.
//   node tools/rules-hq.mjs   then tools/rules-test.mjs on the emulator, and publish the file by hand.
import fs from 'node:fs';
const ROOT = new URL('../', import.meta.url).pathname, FILE = ROOT + 'database.rules.json';
const spots = [...fs.readFileSync(ROOT + 'src/city/crewspots.js', 'utf8').matchAll(/id: '([a-z0-9-]+)', k: 'hq'/g)].map((m) => m[1]);
if (!spots.length) throw new Error('no hq spots');
let text = fs.readFileSync(FILE, 'utf8');
const CREW = "root.child('rooms/WORLD/crews/' + $cid";
const block = {
  '.read': "auth != null && $room === 'WORLD'", // (Phase 2: every room child reads for signed-in players on its own)
  $cid: {
    '.write': `auth != null && $room === 'WORLD' && (${CREW} + '/by').val() === auth.uid || (!newData.exists() && !${CREW}).exists()))`,
    '.validate': "!newData.exists() || newData.hasChildren(['b', 't', 'by'])",
    b: { '.validate': `newData.isString() && (${spots.map((s) => `newData.val() === '${s}'`).join(' || ')})` },
    t: { '.validate': 'newData.isNumber() && (newData.val() === now || newData.val() === data.val())' },
    by: { '.validate': 'newData.val() === auth.uid' },
    u: { '.validate': 'newData.isNumber() && newData.val() % 1 === 0 && newData.val() >= 0 && newData.val() <= 15' },
    $other: { '.validate': false },
  },
};
// the block goes just before "heist" in rooms/$room (a rerun cuts the old one out first); the rest keeps its layout
const IND = '        ', START = IND + '"crewHq": {\n', AT = IND + '"heist": {\n';
if (text.includes(START)) { const a = text.indexOf(START); text = text.slice(0, a) + text.slice(text.indexOf('\n' + IND + '},\n', a) + IND.length + 4); }
const body = IND + '"crewHq": ' + JSON.stringify(block, null, 2).split('\n').map((l, i) => (i ? IND + l : l)).join('\n') + ',\n';
if (!text.includes(AT)) throw new Error('no heist block to insert before');
text = text.replace(AT, () => body + AT);
JSON.parse(text);
fs.writeFileSync(FILE, text);
console.log('crew hangout rules written | spots', spots.join(' '), '| file', text.length, 'bytes');
