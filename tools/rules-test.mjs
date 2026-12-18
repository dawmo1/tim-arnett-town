// Abusive reads and writes against database.rules.json on the Realtime Database emulator: what a signed-in stranger
// ("evil") must not be able to do to someone else ("vic"), and what the game itself has to be allowed to do.
//   java -jar firebase-database-emulator-v4.11.2.jar --port 9411   (the jar: ~/.cache/firebase/emulators)
//   node tools/rules-test.mjs [rules file] [port]
// Every line is ok (the rules did what we want) or HOLE; the exit code is the number of HOLEs. Lines marked KNOWN are
// allowed on purpose (see CLAUDE.md, "Rules review"). Signed-in requests use ?auth=<unsigned token>
// (an Authorization: Bearer header is an owner on the emulator, whatever is in it: rules are skipped).
import fs from 'node:fs';
const FILE = process.argv[2] || new URL('../database.rules.json', import.meta.url).pathname, EMU = 'http://127.0.0.1:' + (process.argv[3] || 9411), NS = 'rules-test';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (uid) => b64({ alg: 'none', typ: 'JWT' }) + '.' + b64({ sub: uid, user_id: uid, iss: 'https://securetoken.google.com/' + NS, aud: NS, iat: 0, exp: 9999999999, auth_time: 0, firebase: { sign_in_provider: 'anonymous', identities: {} } }) + '.';
async function rest(method, p, body, uid = 'owner', q = '') {
  const h = { 'content-type': 'application/json' }; if (uid === 'owner') h.Authorization = 'Bearer owner'; else if (uid) q += '&auth=' + token(uid);
  const r = await fetch(`${EMU}/${p}.json?ns=${NS}${q}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch {}
  return { ok: r.ok, status: r.status, body: j };
}
const TS = { '.sv': 'timestamp' };
let bad = 0;
async function t(name, expect, method, p, body, uid = 'evil') {
  const r = await rest(method, p, body, uid);
  const got = r.ok ? 'ALLOW' : 'DENY';
  const flag = got === expect ? 'ok  ' : 'HOLE'; if (got !== expect) bad++;
  console.log(`${flag} ${got.padEnd(5)} (want ${expect}) ${name}${r.ok ? '' : ' [' + r.status + ']'}`);
  return r;
}
(async () => {
  const pr = await fetch(`${EMU}/.settings/rules.json?ns=${NS}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: fs.readFileSync(FILE) });
  console.log('rules', await pr.text());
  const now = Date.now();
  await rest('PUT', '', {
    profiles: { vic: { cash: 500, t: 1 } }, secret: { adminCode: 'sesame-test' }, admins: { adm1: true }, accountPw: { vic: { n: 'vicky', p: 'hunter22', t: 1 } },
    usernames: { vicky: 'vic' }, storySaves: { vic: { v: 1, t: 1, d: 'x' } }, storyLive: { vic: now, oldst: now - 400000 }, dms: { vic: { m1: { f: 'pal', n: 'Pal', m: 'hi', t: now } } },
    decalImg: { abc123: { u: 'vic', d: 'data:image/png;base64,AAAA', t: now } }, reports: { r1: { u: 'vic', n: 'V', m: 'bug', v: '1', w: 'x', t: now } },
    rooms: { WORLD: {
      players: { vic: { n: 'Vic', h: now, s: [1, 2, 3] }, ghost: { n: 'Ghost', h: now - 400000 } },
      vehicles: { v1: { x: 1, z: 2, ti: 0 } }, cops: { vic: { a: 1 } }, cells: { '1_1': { p: { vic: { 0: 1 } }, v: { v1: { x: 1 } }, a: { vic: { t: 1 } } } },
      meta: { active: now, reset: now - 86400000 * 2 }, events: { e1: { from: 'vic', t: now, type: 'hit' }, eold: { from: 'vic', t: now - 120000, type: 'hit' } },
      world: { off: 0, w: '', sm: 1 }, chat: { c1: { m: 'hello', n: 'Vic', u: 'vic', t: now }, cold: { m: 'old', n: 'Vic', u: 'vic', t: now - 120000 } },
      carmkt: { listing1: { s: 'vic', n: 'Vic', p: 5000, c: '{"ti":0,"x":1}', t: now }, listold: { s: 'vic', n: 'Vic', p: 5000, c: '{"ti":0,"x":1}', t: now - 4 * 86400000 } },
      bounties: { vic: { a: 5000, n: 'Vic', by: { pal: 5000 }, t: now }, evil: { a: 5000, n: 'Evil', by: { pal: 5000 }, t: now }, oldie: { a: 5000, n: 'O', by: { pal: 5000 }, t: now - 3 * 86400000 } },
      payouts: { vic: { p1: { a: 100, w: 'hit', n: 'x', t: 1 } } },
      mkt: { ARNT: { d: 0.1, t: now } },
    } },
  });
  console.log('--- reading what is not yours');
  await t('read root', 'DENY', 'GET', '');
  await t('read rooms/WORLD signed out', 'DENY', 'GET', 'rooms/WORLD', undefined, '');
  await t('read rooms/WORLD signed in (by design)', 'ALLOW', 'GET', 'rooms/WORLD/players');
  await t('read rooms/OTHER', 'DENY', 'GET', 'rooms/OTHER');
  for (const p of ['profiles/vic', 'profiles', 'dms/vic', 'accountPw', 'accountPw/vic', 'secret', 'secret/adminCode', 'adminKeys', 'storySaves/vic', 'reports', 'payouts/vic', 'decalImg', 'usernames']) await t('read ' + p, 'DENY', 'GET', p);
  console.log('--- other people\'s saves and accounts');
  await t('write profiles/vic/cash', 'DENY', 'PUT', 'profiles/vic/cash', 1);
  await t('delete profiles/vic', 'DENY', 'DELETE', 'profiles/vic');
  await t('delete profiles', 'DENY', 'DELETE', 'profiles');
  await t('own profile, extra field', 'DENY', 'PUT', 'profiles/evil', { cash: 1, t: 1, junk: 'x' });
  await t('own profile, cash over cap', 'DENY', 'PUT', 'profiles/evil', { cash: 2e9, t: 1 });
  await t('own profile ok', 'ALLOW', 'PUT', 'profiles/evil', { cash: 1, t: 1 });
  await t('own profile with a short position (inv.s)', 'ALLOW', 'PUT', 'profiles/evil', { cash: 1, t: 1, inv: { h: { CORN: { n: 2, c: 9000 } }, e: {}, s: { TMRT: { n: 100, p: 21.5, m: 3225, c: 3225, t: 1, k: 1 } } } });
  await t('own profile, short with a junk field', 'DENY', 'PUT', 'profiles/evil', { cash: 1, t: 1, inv: { s: { TMRT: { n: 100, p: 21.5, m: 3225, t: 1, x: 1 } } } });
  await t('own profile, short on a junk ticker', 'DENY', 'PUT', 'profiles/evil', { cash: 1, t: 1, inv: { s: { tmrt99: { n: 100, p: 21.5, m: 3225, t: 1 } } } });
  await t('write storySaves/vic', 'DENY', 'PUT', 'storySaves/vic', { v: 1, t: 1, d: '' });
  console.log('--- story mode player count (storyLive)');
  await t('read storyLive signed in', 'ALLOW', 'GET', 'storyLive');
  await t('read storyLive signed out', 'DENY', 'GET', 'storyLive', undefined, '');
  await t('stamp own storyLive', 'ALLOW', 'PUT', 'storyLive/evil', TS);
  await t('own storyLive, future time', 'DENY', 'PUT', 'storyLive/evil', Date.now() + 9e6);
  await t('own storyLive, not a number', 'DENY', 'PUT', 'storyLive/evil', 'x');
  await t('stamp storyLive/vic', 'DENY', 'PUT', 'storyLive/vic', TS);
  await t('delete live storyLive/vic', 'DENY', 'DELETE', 'storyLive/vic');
  await t('delete stale storyLive/oldst', 'ALLOW', 'DELETE', 'storyLive/oldst');
  await t('delete own storyLive', 'ALLOW', 'DELETE', 'storyLive/evil');
  await t('delete all of storyLive', 'DENY', 'DELETE', 'storyLive');
  await t('write accountPw/vic', 'DENY', 'PUT', 'accountPw/vic', { n: 'vicky', p: 'stolen1', t: 1 });
  await t('take over username vicky', 'DENY', 'PUT', 'usernames/vicky', 'evil');
  await t('delete username vicky', 'DENY', 'DELETE', 'usernames/vicky');
  console.log('--- admin');
  await t('admins/evil = true without the code', 'DENY', 'PUT', 'admins/evil', true);
  await t('adminKeys/evil wrong', 'ALLOW', 'PUT', 'adminKeys/evil', 'guess');
  await t('admins/evil = true with a wrong key', 'DENY', 'PUT', 'admins/evil', true);
  await t('remove admin adm1', 'DENY', 'DELETE', 'admins/adm1');
  await t('write adminKeys/adm1', 'DENY', 'PUT', 'adminKeys/adm1', 'x');
  await t('write secret', 'DENY', 'PUT', 'secret/adminCode', 'mine');
  await t('world state (time / weather)', 'DENY', 'PUT', 'rooms/WORLD/world', { off: 5, w: 'storm', sm: 1 });
  await t('delete world state', 'DENY', 'DELETE', 'rooms/WORLD/world');
  await t('admin: right key', 'ALLOW', 'PUT', 'adminKeys/adm2', 'sesame-test', 'adm2');
  await t('admin: admins/adm2 = true with the code', 'ALLOW', 'PUT', 'admins/adm2', true, 'adm2');
  await t('admin: world state', 'ALLOW', 'PUT', 'rooms/WORLD/world', { off: 5, w: 'storm', sm: 1 }, 'adm2');
  for (const w of ['clear', '', 'cloudy', 'rain', 'fog', 'snow']) await t('admin: weather "' + w + '"', 'ALLOW', 'PUT', 'rooms/WORLD/world', { off: 5, w, sm: 1 }, 'adm2');
  await t('admin: weather "clearx"', 'DENY', 'PUT', 'rooms/WORLD/world', { off: 5, w: 'clearx', sm: 1 }, 'adm2');
  console.log('--- deleting the world');
  for (const p of ['rooms', 'rooms/WORLD', 'rooms/WORLD/players', 'rooms/WORLD/vehicles', 'rooms/WORLD/cells', 'rooms/WORLD/cops', 'rooms/WORLD/events', 'rooms/WORLD/chat', 'rooms/WORLD/carmkt', 'rooms/WORLD/bounties', 'rooms/WORLD/payouts', 'rooms/WORLD/mkt', 'rooms/WORLD/meta', 'dms', 'decalImg', 'reports', 'usernames', 'admins']) await t('delete ' + p, 'DENY', 'DELETE', p);
  await t('refresh while someone is active', 'DENY', 'PATCH', 'rooms/WORLD', { vehicles: null, cells: null, cops: null, events: null, world: null, 'meta/reset': TS });
  await t('meta/reset alone while active', 'DENY', 'PUT', 'rooms/WORLD/meta/reset', TS);
  await t('delete meta/reset (lets a second refresh run today)', 'DENY', 'DELETE', 'rooms/WORLD/meta/reset');
  await t('delete meta/active', 'DENY', 'DELETE', 'rooms/WORLD/meta/active');
  await t('meta/active in the past', 'DENY', 'PUT', 'rooms/WORLD/meta/active', 5);
  await t('meta junk', 'DENY', 'PUT', 'rooms/WORLD/meta/junk', 1);
  await t('unknown room key', 'DENY', 'PUT', 'rooms/WORLD/junk', 1);
  await t('other room', 'DENY', 'PUT', 'rooms/OTHER/players/evil', { n: 'x' });
  console.log('--- players');
  await t('rename vic', 'DENY', 'PUT', 'rooms/WORLD/players/vic/n', 'Loser');
  await t('delete live vic', 'DENY', 'DELETE', 'rooms/WORLD/players/vic');
  await t('delete a ghost (5 min stale, by design)', 'ALLOW', 'DELETE', 'rooms/WORLD/players/ghost');
  await t('own record, name too long', 'DENY', 'PUT', 'rooms/WORLD/players/evil', { n: 'x'.repeat(17) });
  await t('own record, junk field', 'DENY', 'PUT', 'rooms/WORLD/players/evil', { n: 'x', junk: 1 });
  await t('own record, fake heartbeat in the future', 'DENY', 'PUT', 'rooms/WORLD/players/evil', { n: 'x', h: now + 9e9 });
  await t('own record, huge state string', 'DENY', 'PUT', 'rooms/WORLD/players/evil', { n: 'x', s: ['y'.repeat(5000)] });
  await t('fast state for vic', 'DENY', 'PUT', 'rooms/WORLD/cells/1_1/p/vic', { 0: 99 });
  await t('ambient for vic', 'DENY', 'PUT', 'rooms/WORLD/cells/1_1/a/vic', { t: 1 });
  await t('cops for vic', 'DENY', 'PUT', 'rooms/WORLD/cops/vic', { a: 2 });
  await t('cell with a junk name', 'DENY', 'PUT', 'rooms/WORLD/cells/' + 'x'.repeat(40) + '/p/evil', { 0: 1 });
  console.log('--- events and chat');
  await t('event as vic (from spoofed)', 'DENY', 'PUT', 'rooms/WORLD/events/e9', { from: 'vic', t: now, type: 'adm', op: 'kick', to: '*' });
  await t('change vic\'s event', 'DENY', 'PUT', 'rooms/WORLD/events/e1', { from: 'evil', t: TS, type: 'x' });
  await t('delete vic\'s fresh event', 'DENY', 'DELETE', 'rooms/WORLD/events/e1');
  await t('delete a 2-minute-old event (cleanup, by design)', 'ALLOW', 'DELETE', 'rooms/WORLD/events/eold');
  await t('own event', 'ALLOW', 'PUT', 'rooms/WORLD/events/e10', { from: 'evil', t: TS, type: 'x' });
  await t('own event, stamped in the future (replays to everyone who joins)', 'DENY', 'PUT', 'rooms/WORLD/events/e12', { from: 'evil', t: now + 9e9, type: 'boom' });
  await t('own event, 300 KB of junk in a made-up field', 'DENY', 'PUT', 'rooms/WORLD/events/e11', { from: 'evil', t: TS, type: 'x', junk: 'z'.repeat(300000) });
  await t('own event, 300 KB in a known field', 'DENY', 'PUT', 'rooms/WORLD/events/e12', { from: 'evil', t: TS, type: 'kill', text: 'z'.repeat(300000) });
  await t('own event, nested junk', 'DENY', 'PUT', 'rooms/WORLD/events/e13', { from: 'evil', t: TS, type: 'hit', to: { a: { b: 'c' } } });
  await t('own event: a real hit', 'ALLOW', 'PUT', 'rooms/WORLD/events/e14', { from: 'evil', t: TS, type: 'hit', to: 'vic', dmg: 12.5, by: 'Evil', g: 1, wg: 1, hy: 1.3, sx: 1, sy: 2, sz: 3, ix: 1, iz: 2 });
  await t('own event: admin decal delete (ids list)', 'ALLOW', 'PUT', 'rooms/WORLD/events/e15', { from: 'evil', t: TS, type: 'adm', op: 'decaldel', to: '*', ids: ['abc123', 'def456'] });
  await t('own event: admin freeze (boolean)', 'ALLOW', 'PUT', 'rooms/WORLD/events/e16', { from: 'evil', t: TS, type: 'adm', op: 'freeze', to: 'vic', on: false });
  await t('own event: missile', 'ALLOW', 'PUT', 'rooms/WORLD/events/e17', { from: 'evil', t: TS, type: 'nade', x: 1, y: 2, z: 3, vx: 1, vy: 2, vz: 3, k: 'missile', id: 'v1', tg: '' });
  await t('chat as vic (u spoofed)', 'DENY', 'PUT', 'rooms/WORLD/chat/c9', { m: 'hi', n: 'Vic', u: 'vic', t: now });
  await t('chat with no u at all (unsigned line)', 'DENY', 'PUT', 'rooms/WORLD/chat/c8', { m: 'hi', n: 'Vic', t: now });
  await t('chat: rewrite vic\'s line', 'DENY', 'PUT', 'rooms/WORLD/chat/c1', { m: 'I said this', n: 'Vic', u: 'evil', t: now });
  await t('chat: delete a fresh line', 'DENY', 'DELETE', 'rooms/WORLD/chat/c1');
  await t('chat: 121 characters', 'DENY', 'PUT', 'rooms/WORLD/chat/c7', { m: 'x'.repeat(121), n: 'E', u: 'evil', t: now });
  await t('chat: 300 KB junk field', 'DENY', 'PUT', 'rooms/WORLD/chat/c6', { m: 'x', n: 'E', u: 'evil', t: now, junk: 'z'.repeat(300000) });
  await t('chat: a notice line (s: 1, the game sends these)', 'ALLOW', 'PUT', 'rooms/WORLD/chat/c5', { m: 'x', n: 'E', u: 'evil', t: TS, s: 1 });
  await t('chat: a normal line', 'ALLOW', 'PUT', 'rooms/WORLD/chat/c4', { m: 'x', n: 'E', u: 'evil', t: TS });
  await t('chat: stamped in the future (never ages out)', 'DENY', 'PUT', 'rooms/WORLD/chat/c3', { m: 'x', n: 'E', u: 'evil', t: now + 9e9 });
  await t('chat: delete a minute-old line (cleanup, by design)', 'ALLOW', 'DELETE', 'rooms/WORLD/chat/cold');
  await t('chat: admin deletes a fresh line', 'ALLOW', 'DELETE', 'rooms/WORLD/chat/c1', undefined, 'adm2');
  console.log('--- vehicles (shared by design: anyone drives / wrecks any car)');
  await t('vehicle: delete one (by design)', 'ALLOW', 'DELETE', 'rooms/WORLD/vehicles/v1');
  await t('vehicle: 300 KB junk field', 'DENY', 'PUT', 'rooms/WORLD/vehicles/v2', { x: 1, z: 1, ti: 0, junk: 'z'.repeat(300000) });
  await t('vehicle: 300 KB in a known field', 'DENY', 'PUT', 'rooms/WORLD/vehicles/v2', { x: 1, z: 1, ti: 0, po: 'z'.repeat(300000) });
  await t('vehicle: a real record', 'ALLOW', 'PUT', 'rooms/WORLD/vehicles/v2', { ti: 3, c: 2, x: 1.5, y: 0.2, z: 1, h: 0.5, vx: 0, vz: 0, vy: 0, w: 0, t: now, hp: 100, d: '', b: 0, bb: '', po: '', e: 0, dz: [0, 0, 0, 0], l: 0, p: 0, r: 0, m: [-1, 0, 0, -1, 0, -1, 0, 'ABC123', -1, 0], dc: 'abc123', cg: ['a', 'b', 'Name', 'load', 5], o: 'evil' });
  await t('cops: 300 KB junk unit', 'DENY', 'PUT', 'rooms/WORLD/cops/evil', { c1: { 0: 'z'.repeat(300000) } });
  await t('cops: made-up unit id', 'DENY', 'PUT', 'rooms/WORLD/cops/evil', { 'junk junk': [1, 2] });
  await t('cops: a real unit', 'ALLOW', 'PUT', 'rooms/WORLD/cops/evil', { c123: [1, 2, 0.5, 100, 0, 0, 0, 0, 0, 0, '', 0, 1, 0, 0, 0, 0, 0], o124c123: [1, 2, 0.5, 100, 0, 0, 0, 0, 2, 0, 'vic', 0, 1, 0, 0, 0, 0, 'c123'] });
  await t('vehicle: bad id', 'DENY', 'PUT', 'rooms/WORLD/vehicles/' + 'a'.repeat(60), { x: 1, z: 1, ti: 0 });
  await t('fast vehicle: junk field', 'DENY', 'PUT', 'rooms/WORLD/cells/1_1/v/v1', { x: 1, junk: 'z' });
  console.log('--- money: payouts, contracts, car market');
  await t('contract payout to myself, $10M, from nothing', 'DENY', 'PUT', 'rooms/WORLD/payouts/evil/px1', { a: 10000000, w: 'hit', n: 'x', t: TS });
  await t('contract payout to vic from nothing', 'DENY', 'PUT', 'rooms/WORLD/payouts/vic/px2', { a: 10000000, w: 'hit', n: 'x', t: TS });
  const bv = now; // vic's contract t
  await t('contract payout claiming vic\'s contract while it stays up', 'DENY', 'PUT', 'rooms/WORLD/payouts/evil/hvic' + bv, { a: 5000, w: 'hit', n: 'Vic', t: TS, g: 'vic', bt: bv });
  await t('contract: collect vic\'s for myself (only vic\'s death can)', 'DENY', 'PATCH', 'rooms/WORLD', { 'bounties/vic': null, 'bdone/vic': { k: 'evil', t: TS }, ['payouts/evil/hvic' + bv]: { a: 5000, w: 'hit', n: 'Vic', t: TS, g: 'vic', bt: bv } });
  await t('overwrite vic\'s payout', 'DENY', 'PUT', 'rooms/WORLD/payouts/vic/p1', { a: 1, w: 'hit', n: 'x', t: now });
  await t('delete vic\'s payout', 'DENY', 'DELETE', 'rooms/WORLD/payouts/vic/p1');
  await t('payout over $10M', 'DENY', 'PUT', 'rooms/WORLD/payouts/vic/px3', { a: 10000001, w: 'hit', n: 'x', t: now });
  await t('contract: lower vic\'s', 'DENY', 'PUT', 'rooms/WORLD/bounties/vic', { a: 1000, n: 'Vic', by: { evil: 1000 }, t: now });
  await t('contract: delete vic\'s', 'DENY', 'DELETE', 'rooms/WORLD/bounties/vic');
  await t('contract: on myself', 'DENY', 'PUT', 'rooms/WORLD/bounties/evil', { a: 7000, n: 'E', by: { pal: 5000, evil: 2000 }, t: now });
  await t('contract: add without my share', 'DENY', 'PUT', 'rooms/WORLD/bounties/vic', { a: 9000, n: 'Vic', by: { pal: 5000 }, t: now });
  await t('contract: add in pal\'s name', 'DENY', 'PUT', 'rooms/WORLD/bounties/vic', { a: 9000, n: 'Vic', by: { pal: 9000 }, t: now });
  await t('contract: over the $250k cap', 'DENY', 'PUT', 'rooms/WORLD/bounties/vic', { a: 300000, n: 'Vic', by: { pal: 5000, evil: 295000 }, t: now });
  await t('contract: fair add written whole (top-ups go by field now)', 'DENY', 'PUT', 'rooms/WORLD/bounties/vic', { a: 7000, n: 'Vic', by: { pal: 5000, evil: 2000 }, t: now });
  await t('contract: rename the target while adding', 'DENY', 'PUT', 'rooms/WORLD/bounties/vic', { a: 9000, n: 'Other', by: { pal: 5000, evil: 4000 }, t: now });
  await t('contract: drop pal\'s share from the list while adding', 'DENY', 'PUT', 'rooms/WORLD/bounties/vic', { a: 10000, n: 'Vic', by: { evil: 5000 }, t: now });
  await t('contract: rename by field', 'DENY', 'PATCH', 'rooms/WORLD/bounties/vic', { n: 'Other' });
  await t('contract: drop pal\'s share by field', 'DENY', 'PATCH', 'rooms/WORLD/bounties/vic', { 'by/pal': null, a: 0 });
  await t('contract: my share up, total not', 'DENY', 'PATCH', 'rooms/WORLD/bounties/vic', { 'by/evil': 2000 });
  await t('contract: total up, no share', 'DENY', 'PATCH', 'rooms/WORLD/bounties/vic', { a: 7000, t: now });
  await t('contract: push the clock back alone', 'DENY', 'PATCH', 'rooms/WORLD/bounties/vic', { t: now + 60000 });
  await t('contract: fair add by field', 'ALLOW', 'PATCH', 'rooms/WORLD/bounties/vic', { a: 7000, t: now, 'by/evil': 2000 });
  await t('contract: fair new one', 'ALLOW', 'PUT', 'rooms/WORLD/bounties/pal', { a: 2000, n: 'Pal', by: { evil: 2000 }, t: now });
  await t('contract: new one over an existing one', 'DENY', 'PUT', 'rooms/WORLD/bounties/pal', { a: 3000, n: 'Pal', by: { evil: 3000 }, t: now });
  // evil has a contract (pal put 5000 on him): he can't pay a friend more than it holds, or twice, or both ways
  const be = now;
  await t('contract on me: pay a friend more than it holds', 'DENY', 'PATCH', 'rooms/WORLD', { 'bounties/evil': null, 'bdone/evil': { k: 'buddy', t: TS }, ['payouts/buddy/hevil' + be]: { a: 50000, w: 'hit', n: 'Evil', t: TS, g: 'evil', bt: be } });
  await t('contract on me: pay two killers', 'DENY', 'PATCH', 'rooms/WORLD', { 'bounties/evil': null, 'bdone/evil': { k: 'buddy', t: TS }, ['payouts/buddy/hevil' + be]: { a: 5000, w: 'hit', n: 'Evil', t: TS, g: 'evil', bt: be }, ['payouts/buddy2/hevil' + be]: { a: 5000, w: 'hit', n: 'Evil', t: TS, g: 'evil', bt: be } });
  await t('contract on me: pay it to myself', 'DENY', 'PATCH', 'rooms/WORLD', { 'bounties/evil': null, 'bdone/evil': { k: 'evil', t: TS }, ['payouts/evil/hevil' + be]: { a: 5000, w: 'hit', n: 'Evil', t: TS, g: 'evil', bt: be } });
  await t('contract on me: an expiry refund to a friend (not expired)', 'DENY', 'PATCH', 'rooms/WORLD', { 'bounties/evil': null, ['payouts/buddy/xevil' + be]: { a: 5000, w: 'refund', n: 'Evil', t: TS, g: 'evil', bt: be } });
  await t('contract on me: a made-up payout id', 'DENY', 'PATCH', 'rooms/WORLD', { 'bounties/evil': null, 'bdone/evil': { k: 'buddy', t: TS }, 'payouts/buddy/zzz': { a: 5000, w: 'hit', n: 'Evil', t: TS, g: 'evil', bt: be } });
  await t('contract on me: collected by my killer (the game does this)', 'ALLOW', 'PATCH', 'rooms/WORLD', { 'bounties/evil': null, 'bdone/evil': { k: 'buddy', t: TS }, ['payouts/buddy/hevil' + be]: { a: 5000, w: 'hit', n: 'Evil', t: TS, g: 'evil', bt: be } });
  await t('contract: the same payout again after it\'s banked', 'DENY', 'PATCH', 'rooms/WORLD', { ['payouts/buddy/hevil' + be]: { a: 5000, w: 'hit', n: 'Evil', t: TS, g: 'evil', bt: be } });
  await rest('PUT', 'rooms/WORLD/bounties/evil', { a: 9000, n: 'Evil', by: { pal: 5000, buddy: 4000 }, t: now + 1 });
  await t('contract on me: the killer\'s own share as a hit', 'DENY', 'PATCH', 'rooms/WORLD', { 'bounties/evil': null, 'bdone/evil': { k: 'buddy', t: TS }, ['payouts/buddy/hevil' + (now + 1)]: { a: 9000, w: 'hit', n: 'Evil', t: TS, g: 'evil', bt: now + 1 } });
  await t('contract on me: hit + own share back (the game does this)', 'ALLOW', 'PATCH', 'rooms/WORLD', { 'bounties/evil': null, 'bdone/evil': { k: 'buddy', t: TS }, ['payouts/buddy/hevil' + (now + 1)]: { a: 5000, w: 'hit', n: 'Evil', t: TS, g: 'evil', bt: now + 1 }, ['payouts/buddy/sevil' + (now + 1)]: { a: 4000, w: 'refund', b: 'self', n: 'Evil', t: TS, g: 'evil', bt: now + 1 } });
  const bo = now - 3 * 86400000;
  await t('expired contract: refund more than put in', 'DENY', 'PATCH', 'rooms/WORLD', { 'bounties/oldie': null, ['payouts/pal/xoldie' + bo]: { a: 9000, w: 'refund', n: 'O', t: TS, g: 'oldie', bt: bo } });
  await t('expired contract: refund to someone who put nothing in', 'DENY', 'PATCH', 'rooms/WORLD', { 'bounties/oldie': null, ['payouts/evil/xoldie' + bo]: { a: 5000, w: 'refund', n: 'O', t: TS, g: 'oldie', bt: bo } });
  await t('expired contract: refunds (any game does this)', 'ALLOW', 'PATCH', 'rooms/WORLD', { 'bounties/oldie': null, ['payouts/pal/xoldie' + bo]: { a: 5000, w: 'refund', n: 'O', t: TS, g: 'oldie', bt: bo } });
  await t('contract: delete the one on me (target may: collect / survive)', 'ALLOW', 'DELETE', 'rooms/WORLD/bounties/vic', undefined, 'vic');
  await t('car market: delete vic\'s listing without paying', 'DENY', 'DELETE', 'rooms/WORLD/carmkt/listing1');
  await t('car market: list without the rate stamp', 'DENY', 'PUT', 'rooms/WORLD/carmkt/listing8', { s: 'evil', n: 'Evil', p: 100, c: '{"ti":0,"x":1}', t: TS });
  await t('car market: list (the game does this)', 'ALLOW', 'PATCH', '', { 'rooms/WORLD/carmkt/listing7': { s: 'evil', n: 'Evil', p: 100, c: '{"ti":0,"x":1}', t: TS }, 'rl/evil/mkt': { t: TS, i: 'listing7' } });
  await t('car market: list again at once', 'DENY', 'PATCH', '', { 'rooms/WORLD/carmkt/listing6': { s: 'evil', n: 'Evil', p: 100, c: '{"ti":0,"x":1}', t: TS }, 'rl/evil/mkt': { t: TS, i: 'listing6' } });
  await t('car market: list as vic', 'DENY', 'PUT', 'rooms/WORLD/carmkt/listing9', { s: 'vic', n: 'Vic', p: 100, c: '{"ti":0,"x":1}', t: TS });
  await t('car market: change vic\'s price', 'DENY', 'PUT', 'rooms/WORLD/carmkt/listing1/p', 100);
  await t('car market: payout with no sale', 'DENY', 'PUT', 'payouts/vic/listing1', { a: 5000, w: 'car', b: 'evil', t: TS });
  await t('car market: payout to myself for a made-up sale', 'DENY', 'PUT', 'payouts/evil/nolisting', { a: 5000000, w: 'car', b: 'vic', t: TS });
  await t('car market: buy at the wrong price', 'DENY', 'PATCH', '', { 'rooms/WORLD/carmkt/listing1': null, 'payouts/vic/listing1': { a: 100, w: 'car', b: 'evil', t: TS } });
  await t('car market: buy an expired listing', 'DENY', 'PATCH', '', { 'rooms/WORLD/carmkt/listold': null, 'payouts/vic/listold': { a: 5000, w: 'car', b: 'evil', t: TS } });
  await t('car market: take the car, payout in someone else\'s name', 'DENY', 'PATCH', '', { 'rooms/WORLD/carmkt/listing1': null, 'payouts/vic/listing1': { a: 5000, w: 'car', b: 'pal', t: TS } });
  await t('car market: fair buy', 'ALLOW', 'PATCH', '', { 'rooms/WORLD/carmkt/listing1': null, 'payouts/vic/listing1': { a: 5000, w: 'car', b: 'evil', t: TS } });
  await t('car market: delete vic\'s payout', 'DENY', 'DELETE', 'payouts/vic/listing1');
  await t('car market: seller banks (deletes) it', 'ALLOW', 'DELETE', 'payouts/vic/listing1', undefined, 'vic');
  await t('stock move out of range', 'DENY', 'PUT', 'rooms/WORLD/mkt/ARNT', { d: 5, t: now });
  await t('stock move, junk ticker', 'DENY', 'PUT', 'rooms/WORLD/mkt/zzzzzzzz', { d: 0.1, t: now });
  await t('stock move within limits (by design: anyone\'s trades move it)', 'ALLOW', 'PUT', 'rooms/WORLD/mkt/ARNT', { d: 0.4, t: now });
  console.log('--- meme coins (coins, coinTx, coinSlot)');
  const W = 'rooms/WORLD/';
  const coin = (o = {}) => ({ n: 'Moon Possum', d: 'to the moon', e: '🦝', c: '#ff8800', s: 1000000, by: 'dev', bn: 'Dev', t: TS, y: 1150000, hd: { dev: 100000 }, la: TS, v: 2500, nt: 1, sl: '0', ...o });
  const launch = (tk, o = {}, extra = {}, who = 'dev') => ({ [W + 'coins/' + tk]: coin({ by: who, hd: { [who]: 100000 }, ...o }), [W + 'coinSlot/' + who + '/' + (o.sl || '0')]: tk, ['rl/' + who + '/cl']: { t: TS, i: tk }, [W + 'coinTx/' + tk + '/launch1']: { u: who, n: 'Dev', b: true, a: 100000, d: 2500, y: o.y || 1150000, t: TS }, ...extra });
  await t('coin: launch without the rate stamp', 'DENY', 'PATCH', '', { [W + 'coins/MOON']: coin(), [W + 'coinSlot/dev/0']: 'MOON' }, 'dev');
  await t('coin: launch with free tokens (y + dev bag over the supply)', 'DENY', 'PATCH', '', launch('MOON', { y: 1250000 }), 'dev');
  await t('coin: launch with a dev bag over 20%', 'DENY', 'PATCH', '', launch('MOON', { y: 1000000, hd: { dev: 250000 } }), 'dev');
  await t('coin: launch minting tokens to a friend', 'DENY', 'PATCH', '', launch('MOON', { hd: { dev: 100000, pal: 50000 } }), 'dev');
  await t('coin: launch in someone else\'s name', 'DENY', 'PATCH', '', launch('MOON', { by: 'vic' }), 'dev');
  await t('coin: launch an official ticker (CORN)', 'DENY', 'PATCH', '', launch('CORN'), 'dev');
  await t('coin: launch a bad ticker', 'DENY', 'PATCH', '', launch('moon'), 'dev');
  await t('coin: launch with an odd supply', 'DENY', 'PATCH', '', launch('MOON', { s: 1234567 }), 'dev');
  await t('coin: launch with extra fields', 'DENY', 'PATCH', '', launch('MOON', { junk: 1 }), 'dev');
  await t('coin: launch (the game does this)', 'ALLOW', 'PATCH', '', launch('MOON'), 'dev');
  await t('coin: same ticker again (taken)', 'DENY', 'PATCH', '', launch('MOON', {}, {}, 'pal'), 'pal');
  await t('coin: second launch at once (stamp)', 'DENY', 'PATCH', '', launch('MOOO', { sl: '1' }), 'dev');
  await t('coin: change the name', 'DENY', 'PUT', W + 'coins/MOON/n', 'Rug');
  await t('coin: creator changes the supply', 'DENY', 'PUT', W + 'coins/MOON/s', 1000000000, 'dev');
  await t('coin: stranger edits the description', 'DENY', 'PUT', W + 'coins/MOON/d', 'scam');
  await t('coin: creator edits the description', 'ALLOW', 'PUT', W + 'coins/MOON/d', 'to the moon and back', 'dev');
  await t('coin: delete a live coin', 'DENY', 'DELETE', W + 'coins/MOON');
  await t('coin: delete a live coin (creator)', 'DENY', 'DELETE', W + 'coins/MOON', undefined, 'dev');
  const trade = (who, y, bag, id, o = {}) => ({ [W + 'coins/MOON/y']: y, [W + 'coins/MOON/hd/' + who]: bag, [W + 'coins/MOON/la']: TS, [W + 'coins/MOON/nt']: o.nt ?? 2, [W + 'coins/MOON/v']: o.v ?? 5000, ['rl/' + who + '/ct']: { t: TS, i: id }, [W + 'coinTx/MOON/' + id]: { u: who, n: 'P', b: true, a: 50000, d: 2500, y, t: TS } });
  await t('coin: buy tokens without the curve moving (free tokens)', 'DENY', 'PUT', W + 'coins/MOON/hd/pal', 50000, 'pal');
  await t('coin: buy more tokens than the curve gave', 'DENY', 'PATCH', '', trade('pal', 1100000, 90000, 'tx00002'), 'pal');
  await t('coin: buy without the rate stamp', 'DENY', 'PATCH', '', Object.fromEntries(Object.entries(trade('pal', 1100000, 50000, 'tx00003')).filter(([k]) => !k.startsWith('rl/'))), 'pal');
  await t('coin: drain past the supply cap (y under s/4)', 'DENY', 'PATCH', '', trade('pal', 200000, 950000, 'tx00004'), 'pal');
  await t('coin: buy (the game does this)', 'ALLOW', 'PATCH', '', trade('pal', 1100000, 50000, 'tx00005'), 'pal');
  await t('coin: trade again at once (stamp)', 'DENY', 'PATCH', '', trade('pal', 1090000, 60000, 'tx00006', { nt: 3 }), 'pal');
  await t('coin: sell tokens I do not have', 'DENY', 'PATCH', '', trade('evil', 1150000, 1, 'tx00007', { nt: 3 }), 'evil');
  await t('coin: stale trade (computed from the old curve)', 'DENY', 'PATCH', '', trade('vic', 1110000, 40000, 'tx00008', { nt: 2 }), 'vic');
  await t('coin: take someone else\'s bag', 'DENY', 'PATCH', '', { ...trade('evil', 1090000, 10000, 'tx00009', { nt: 3 }), [W + 'coins/MOON/hd/pal']: null }, 'evil');
  await t('coin: wipe someone else\'s bag', 'DENY', 'DELETE', W + 'coins/MOON/hd/pal');
  await t('coin: set the curve back up (reserve under zero)', 'DENY', 'PATCH', '', trade('dev', 1300000, 1, 'tx00010', { nt: 3 }), 'dev');
  await t('coin: creator dumps the whole dev bag (rug pull is allowed)', 'ALLOW', 'PATCH', '', { ...trade('dev', 1200000, 0, 'tx00011', { nt: 3, v: 9000 }), [W + 'coins/MOON/hd/dev']: null }, 'dev');
  await t('coin: trade-log line with no trade', 'DENY', 'PATCH', '', { ['rl/vic/ct']: { t: TS, i: 'tx00012' }, [W + 'coinTx/MOON/tx00012']: { u: 'vic', n: 'V', b: true, a: 5, d: 1, y: 1200000, t: TS } }, 'vic');
  await t('coin: delete the trade log of a live coin', 'DENY', 'DELETE', W + 'coinTx/MOON');
  await t('coin: delete my slot while the coin lives (to launch a 4th)', 'DENY', 'DELETE', W + 'coinSlot/dev/0', undefined, 'dev');
  await t('coin: point my slot at someone else\'s coin', 'DENY', 'PUT', W + 'coinSlot/evil/0', 'MOON');
  await rest('PUT', W + 'coins/DEAD', coin({ la: now - 4 * 86400000, t: now - 5 * 86400000, by: 'vic', hd: { vic: 100000 } }));
  await rest('PUT', W + 'coinSlot/vic/0', 'DEAD');
  await rest('PUT', W + 'coinTx/DEAD/old1', { u: 'vic', n: 'V', b: true, a: 1, d: 1, y: 1, t: now - 4 * 86400000 });
  await t('coin: a coin dead for 3 days dies (anyone)', 'ALLOW', 'DELETE', W + 'coins/DEAD');
  await t('coin: its trade log goes too', 'ALLOW', 'DELETE', W + 'coinTx/DEAD');
  await t('coin: relaunch into the dead coin\'s slot', 'ALLOW', 'PATCH', '', launch('PSUM', {}, {}, 'vic'), 'vic');
  console.log('--- crews, turf and wars');
  {
    const now2 = Date.now(), C = W + 'crews/', V = 'cVICCREW', RV = 'cRIVALSS';
    const mem = (r, n, o = {}) => ({ r, n, t: now2 - 5000, ...o });
    await rest('PATCH', '', {
      [C + V]: { n: 'Vics', k: 'VIC', c: '#3366ff', by: 'vic', t: now2 - 9000, mc: 3, bk: 20000, bt: now2 - 600000, w: now2 - 30 * 3600000, m: { vic: mem(2, 'Vic'), off1: mem(1, 'Off'), pal: mem(0, 'Pal') } },
      [C + RV]: { n: 'Rivals', k: 'RIV', c: '#ff3300', by: 'riv', t: now2 - 9000, mc: 2, bk: 10000, bt: now2 - 600000, m: { riv: mem(2, 'Riv'), riv2: mem(0, 'Riv2') } },
      [W + 'crewNames/vics']: V, [W + 'crewNames/rivals']: RV,
      [W + 'crewOf/vic']: V, [W + 'crewOf/off1']: V, [W + 'crewOf/pal']: V, [W + 'crewOf/riv']: RV, [W + 'crewOf/riv2']: RV,
      [W + 'turf/hilltop']: { c: V, t: now2 - 9000 },
      [W + 'caps/gold-coast']: { c: 'cEVILCRW', t: now2 - 120000, u: 'evil' },
    });
    const create = (who, id, name, key, o = {}) => ({ [C + id]: { n: name, k: 'EV', c: '#00aa00', by: who, t: TS, mc: 1, bk: 0, bt: TS, m: { [who]: { r: 2, n: 'E', t: TS } }, ...o }, [W + 'crewNames/' + key]: id, [W + 'crewOf/' + who]: id, ['rl/' + who + '/cr']: { t: TS, i: id } });
    await t('crew: create without reserving the name', 'DENY', 'PATCH', '', Object.fromEntries(Object.entries(create('evil', 'cEVILCRW', 'Evil Ones', 'evilones')).filter(([k]) => !k.includes('crewNames'))));
    await t('crew: create with a name that is taken (Vics)', 'DENY', 'PATCH', '', create('evil', 'cEVILCRW', 'Vics', 'vics'));
    await t('crew: create with a made-up member', 'DENY', 'PATCH', '', create('evil', 'cEVILCRW', 'Evil Ones', 'evilones', { mc: 2, m: { evil: { r: 2, n: 'E', t: TS }, vic: { r: 0, n: 'V', t: TS } } }));
    await t('crew: create (the game does this)', 'ALLOW', 'PATCH', '', create('evil', 'cEVILCRW', 'Evil Ones', 'evilones'));
    await t('crew: a second crew at once (stamp)', 'DENY', 'PATCH', '', create('evil', 'cEVILTWO', 'Evil Two', 'eviltwo'));
    await t('crew: change another crew\'s tag', 'DENY', 'PUT', C + V + '/k', 'EVL');
    await t('crew: the leader changes the tag', 'ALLOW', 'PUT', C + V + '/k', 'VICS', 'vic');
    await t('crew: a member changes the tag', 'DENY', 'PUT', C + V + '/c', '#000000', 'pal');
    await t('crew: rename someone\'s crew', 'DENY', 'PUT', C + V + '/n', 'Losers');
    await t('crew: the leader renames it (names are for good)', 'DENY', 'PUT', C + V + '/n', 'Vics Two', 'vic');
    await t('crew: disband someone else\'s crew', 'DENY', 'DELETE', C + V);
    await t('crew: an officer disbands it', 'DENY', 'DELETE', C + V, undefined, 'off1');
    await t('crew: take over the leader seat', 'DENY', 'PATCH', C + V, { by: 'evil' });
    await t('crew: join without an invite', 'DENY', 'PATCH', '', { [C + V + '/m/joe']: { r: 0, n: 'Joe', t: TS }, [C + V + '/mc']: 4, [W + 'crewOf/joe']: V }, 'joe');
    await t('crew: a member sends an invite', 'DENY', 'PUT', C + V + '/inv/joe', { by: 'pal', t: TS }, 'pal');
    await t('crew: invite in someone else\'s name', 'DENY', 'PUT', C + V + '/inv/joe', { by: 'vic', t: TS }, 'off1');
    await t('crew: an officer invites (the game does this)', 'ALLOW', 'PUT', C + V + '/inv/joe', { by: 'off1', t: TS }, 'off1');
    await t('crew: join as an officer', 'DENY', 'PATCH', '', { [C + V + '/m/joe']: { r: 1, n: 'Joe', t: TS }, [C + V + '/mc']: 4, [C + V + '/inv/joe']: null, [W + 'crewOf/joe']: V }, 'joe');
    await t('crew: join without counting yourself in', 'DENY', 'PATCH', '', { [C + V + '/m/joe']: { r: 0, n: 'Joe', t: TS }, [C + V + '/inv/joe']: null, [W + 'crewOf/joe']: V }, 'joe');
    await t('crew: join with the invite (the game does this)', 'ALLOW', 'PATCH', '', { [C + V + '/m/joe']: { r: 0, n: 'Joe', t: TS }, [C + V + '/mc']: 4, [C + V + '/inv/joe']: null, [W + 'crewOf/joe']: V }, 'joe');
    await t('crew: say you are in a crew you are not in', 'DENY', 'PUT', W + 'crewOf/evil2', V, 'evil2');
    await t('crew: change someone else\'s crewOf', 'DENY', 'DELETE', W + 'crewOf/vic');
    await t('crew: a member promotes themselves', 'DENY', 'PATCH', C + V + '/m/pal', { r: 1 }, 'pal');
    await t('crew: a member kicks an officer', 'DENY', 'PATCH', '', { [C + V + '/m/off1']: null, [C + V + '/mc']: 3, [W + 'crewOf/off1']: null }, 'pal');
    await t('crew: an officer kicks the leader', 'DENY', 'PATCH', '', { [C + V + '/m/vic']: null, [C + V + '/mc']: 3, [W + 'crewOf/vic']: null }, 'off1');
    await t('crew: the leader leaves without handing over', 'DENY', 'PATCH', '', { [C + V + '/m/vic']: null, [C + V + '/mc']: 3, [W + 'crewOf/vic']: null }, 'vic');
    await t('crew: an officer kicks a member (the game does this)', 'ALLOW', 'PATCH', '', { [C + V + '/m/joe']: null, [C + V + '/mc']: 3, [W + 'crewOf/joe']: null }, 'off1');
    await t('crew: the leader lets a member start captures', 'ALLOW', 'PATCH', C + V + '/m/pal', { p: true }, 'vic');
    await t('crew: the leader makes a member leader without stepping down', 'DENY', 'PATCH', C + V + '/m/pal', { r: 2 }, 'vic');
    console.log('--- turf');
    await t('turf: take another crew\'s turf with no war', 'DENY', 'PATCH', '', { [W + 'turf/hilltop']: { c: 'cEVILCRW', t: TS }, ['rl/evil/tf']: { t: TS, i: 'hilltop' } });
    await t('turf: take a free zone without starting a capture', 'DENY', 'PATCH', '', { [W + 'turf/eagle-point']: { c: 'cEVILCRW', t: TS }, ['rl/evil/tf']: { t: TS, i: 'eagle-point' } });
    await t('turf: start a capture on another crew\'s turf', 'DENY', 'PATCH', '', { [W + 'caps/hilltop']: { c: 'cEVILCRW', t: TS, u: 'evil' }, ['rl/evil/cs']: { t: TS, i: 'hilltop' } });
    await t('turf: start a capture for a crew you are not in', 'DENY', 'PATCH', '', { [W + 'caps/eagle-point']: { c: V, t: TS, u: 'evil' }, ['rl/evil/cs']: { t: TS, i: 'eagle-point' } });
    await t('turf: start a capture (the game does this)', 'ALLOW', 'PATCH', '', { [W + 'caps/eagle-point']: { c: 'cEVILCRW', t: TS, u: 'evil' }, ['rl/evil/cs']: { t: TS, i: 'eagle-point' } });
    await t('turf: a plain member starts one (not allowed by the leader)', 'DENY', 'PATCH', '', { [W + 'caps/west-end']: { c: RV, t: TS, u: 'riv2' }, ['rl/riv2/cs']: { t: TS, i: 'west-end' } }, 'riv2');
    await t('turf: take it the moment the capture started', 'DENY', 'PATCH', '', { [W + 'turf/eagle-point']: { c: 'cEVILCRW', t: TS }, [W + 'caps/eagle-point']: null, ['rl/evil/tf']: { t: TS, i: 'eagle-point' } });
    await t('turf: take a zone after the capture ran (the game does this)', 'ALLOW', 'PATCH', '', { [W + 'turf/gold-coast']: { c: 'cEVILCRW', t: TS }, [W + 'caps/gold-coast']: null, ['rl/evil/tf']: { t: TS, i: 'gold-coast' } });
    await t('turf: release someone else\'s zone', 'DENY', 'DELETE', W + 'turf/hilltop');
    console.log('--- wars');
    const war = (by, a, o, extra = {}) => ({ [W + 'wars/' + a]: { o, a, s: TS, sc: 0 }, [W + 'wars/' + o]: { o: a, a, s: TS, sc: 0 }, [C + a + '/w']: TS, ...extra });
    await t('war: a plain member declares it', 'DENY', 'PATCH', '', war('riv2', RV, V), 'riv2');
    await t('war: declare it for another crew', 'DENY', 'PATCH', '', war('evil', RV, V));
    await t('war: only one side written', 'DENY', 'PATCH', '', { [W + 'wars/' + RV]: { o: V, a: RV, s: TS, sc: 0 }, [C + RV + '/w']: TS }, 'riv');
    await t('war: start with points already on the board', 'DENY', 'PATCH', '', { ...war('riv', RV, V), [W + 'wars/' + RV]: { o: V, a: RV, s: TS, sc: 50 } }, 'riv');
    await t('war: the leader declares war (the game does this)', 'ALLOW', 'PATCH', '', war('riv', RV, V), 'riv');
    await t('war: declare again at once', 'DENY', 'PATCH', '', war('riv', RV, V), 'riv');
    await t('war: the other side declares back over it', 'DENY', 'PATCH', '', war('vic', V, RV), 'vic');
    await t('war: settle a war that is still on', 'DENY', 'PATCH', '', { [W + 'wars/' + RV + '/st']: TS, [W + 'wars/' + V + '/st']: TS });
    await t('war: score a point for your own crew (a fake kill)', 'DENY', 'PATCH', '', { [W + 'wars/' + RV + '/sc']: 1, ['rl/riv/wk']: { t: TS, i: RV } }, 'riv');
    await t('war: an outsider scores a point', 'DENY', 'PATCH', '', { [W + 'wars/' + V + '/sc']: 1, ['rl/evil/wk']: { t: TS, i: V } });
    await t('war: score without the stamp', 'DENY', 'PUT', W + 'wars/' + V + '/sc', 1, 'riv2');
    await t('war: score 5 at once', 'DENY', 'PATCH', '', { [W + 'wars/' + V + '/sc']: 5, ['rl/riv2/wk']: { t: TS, i: V } }, 'riv2');
    await t('war: the victim gives the killer\'s crew the point (the game does this)', 'ALLOW', 'PATCH', '', { [W + 'wars/' + V + '/sc']: 1, ['rl/riv2/wk']: { t: TS, i: V } }, 'riv2');
    await t('war: change who the war is against', 'DENY', 'PATCH', W + 'wars/' + V, { o: 'cEVILCRW' }, 'vic');
    await t('war: 3 points without taking a zone', 'DENY', 'PATCH', '', { [W + 'wars/' + V + '/sc']: 4, ['rl/off1/tf']: { t: TS, i: 'hilltop' } }, 'off1');
    await t('war: an outsider takes their turf', 'DENY', 'PATCH', '', { [W + 'turf/hilltop']: { c: 'cEVILCRW', t: TS }, ['rl/evil2/tf']: { t: TS, i: 'hilltop' } }, 'evil2');
    await t('war: surrender for the other crew', 'DENY', 'PATCH', '', { [W + 'wars/' + RV + '/x']: TS, [W + 'wars/' + RV + '/sr']: RV, [W + 'wars/' + V + '/x']: TS, [W + 'wars/' + V + '/sr']: RV }, 'vic');
    const forced = { [W + 'wars/' + RV + '/x']: TS, [W + 'wars/' + RV + '/sr']: V, [W + 'wars/' + V + '/x']: TS, [W + 'wars/' + V + '/sr']: V };
    await t('war: a plain member of theirs makes them surrender', 'DENY', 'PATCH', '', forced, 'riv2');
    await t('war: force their surrender without taking a zone', 'DENY', 'PATCH', '', { ...forced, ['rl/riv2/tf']: { t: TS, i: 'hilltop' } }, 'riv2');
    await t('war: take the rival\'s last zone, 3 points, and they surrender (the game does this)', 'ALLOW', 'PATCH', '', { [W + 'turf/hilltop']: { c: RV, t: TS }, ['rl/riv2/tf']: { t: TS, i: 'hilltop' }, [W + 'wars/' + RV + '/sc']: 3, ...forced }, 'riv2');
    await t('war: surrender again once it is over', 'DENY', 'PATCH', '', forced, 'vic');
    await t('war: settle without paying the winner', 'DENY', 'PATCH', '', { [W + 'wars/' + RV + '/st']: TS, [W + 'wars/' + V + '/st']: TS }, 'evil');
    await t('war: settle and take the whole treasury', 'DENY', 'PATCH', '', { [W + 'wars/' + RV + '/st']: TS, [W + 'wars/' + V + '/st']: TS, [C + V + '/bk']: 0, [C + RV + '/bk']: 30000 }, 'evil');
    await t('war: settle, 35% to the winner (anyone\'s game does this)', 'ALLOW', 'PATCH', '', { [W + 'wars/' + RV + '/st']: TS, [W + 'wars/' + V + '/st']: TS, [C + V + '/bk']: 13000, [C + RV + '/bk']: 17000 }, 'evil');
    await t('war: settle it a second time', 'DENY', 'PATCH', '', { [W + 'wars/' + RV + '/st']: TS, [W + 'wars/' + V + '/st']: TS, [C + V + '/bk']: 8450, [C + RV + '/bk']: 21550 }, 'evil');
    await t('war: declare a new one inside the cooldown', 'DENY', 'PATCH', '', war('riv', RV, V), 'riv');
    console.log('--- crew treasury');
    await t('treasury: a member adds a million', 'DENY', 'PATCH', C + V, { bk: 1013000, bt: TS }, 'pal');
    await t('treasury: an outsider adds turf income', 'DENY', 'PATCH', C + V, { bk: 13100, bt: TS });
    await t('treasury: a member banks 10 minutes of turf income (the game does this)', 'ALLOW', 'PATCH', C + V, { bk: 13600, bt: TS }, 'pal');
    await t('treasury: a member takes money out', 'DENY', 'PATCH', '', { [C + V + '/bk']: 12600, [W + 'crewPay/pal/pay0001']: { a: 1000, c: V, n: 'Vics', t: TS }, ['rl/pal/cy']: { t: TS, i: 'pal/pay0001' } }, 'pal');
    await t('treasury: the leader pays out more than leaves', 'DENY', 'PATCH', '', { [C + V + '/bk']: 12600, [W + 'crewPay/pal/pay0002']: { a: 5000, c: V, n: 'Vics', t: TS }, ['rl/vic/cy']: { t: TS, i: 'pal/pay0002' } }, 'vic');
    await t('treasury: the leader pays a member (the game does this)', 'ALLOW', 'PATCH', '', { [C + V + '/bk']: 12600, [W + 'crewPay/pal/pay0003']: { a: 1000, c: V, n: 'Vics', t: TS }, ['rl/vic/cy']: { t: TS, i: 'pal/pay0003' } }, 'vic');
    await t('treasury: delete someone else\'s pay', 'DENY', 'DELETE', W + 'crewPay/pal/pay0003');
    await t('treasury: the member collects it', 'ALLOW', 'DELETE', W + 'crewPay/pal/pay0003', undefined, 'pal');
    await t('crew: hand over leadership (the game does this)', 'ALLOW', 'PATCH', C + V, { by: 'off1', 'm/off1/r': 2, 'm/vic/r': 1 }, 'vic');
    await t('crew: the old leader disbands it', 'DENY', 'DELETE', C + V, undefined, 'vic');
    await t('crew: a member leaves (the game does this)', 'ALLOW', 'PATCH', '', { [C + V + '/m/pal']: null, [C + V + '/mc']: 2, [W + 'crewOf/pal']: null }, 'pal');
    await t('crew: the leader disbands it (the game does this)', 'ALLOW', 'PATCH', '', { [C + 'cEVILCRW']: null, [W + 'crewNames/evilones']: null, [W + 'crewOf/evil']: null, [W + 'turf/gold-coast']: null, [W + 'caps/eagle-point']: null });
    await t('crew: the freed name can be taken again', 'ALLOW', 'PATCH', '', create('nob', 'cNOBCREW', 'Evil Ones', 'evilones'), 'nob');
  }
  console.log('--- crew businesses (cbiz)');
  {
    const n3 = Date.now(), C = W + 'crews/', B = 'cBIZCREW', R = 'cBIZRIVL', DAY = 86400000, L = W + 'cbiz/' + B + '/lab';
    const mem = (r, n) => ({ r, n, t: n3 - 5000 });
    await rest('PATCH', '', {
      [C + B]: { n: 'Bizzers', k: 'BIZ', c: '#3366ff', by: 'bl', t: n3 - 9000, mc: 3, bk: 1000000, bt: n3 - 60000, m: { bl: mem(2, 'Bl'), bo: mem(1, 'Bo'), bm: mem(0, 'Bm') } },
      [C + R]: { n: 'Raiders', k: 'RAID', c: '#ff3300', by: 'rl1', t: n3 - 9000, mc: 2, bk: 0, bt: n3 - 60000, w: n3 - 1000, m: { rl1: mem(2, 'Rl1'), rl2: mem(0, 'Rl2') } },
      [W + 'crewNames/bizzers']: B, [W + 'crewNames/raiders']: R,
      [W + 'crewOf/bl']: B, [W + 'crewOf/bo']: B, [W + 'crewOf/bm']: B, [W + 'crewOf/rl1']: R, [W + 'crewOf/rl2']: R,
      [W + 'wars/' + R]: { o: B, a: R, s: n3 - 1000, sc: 0 }, [W + 'wars/' + B]: { o: R, a: R, s: n3 - 1000, sc: 0 },
    });
    const lab = (o = {}) => ({ b: 'lab-dav', t: TS, u: Date.now() - 30000 + DAY, sp: 0, s: 0, pt: TS, h: 0, ...o });
    const buy = (who, rec, bk, i = 'lab', path = L) => ({ [path]: rec, [C + B + '/bk']: bk, ['rl/' + who + '/bn']: { t: TS, i } });
    await t('cbiz: a member buys one', 'DENY', 'PATCH', '', buy('bm', lab(), 750000), 'bm');
    await t('cbiz: the leader buys one without paying', 'DENY', 'PATCH', '', { [L]: lab(), ['rl/bl/bn']: { t: TS, i: 'lab' } }, 'bl');
    await t('cbiz: the leader pays less than the price', 'DENY', 'PATCH', '', buy('bl', lab(), 900000), 'bl');
    await t('cbiz: a drug lab in the dock building', 'DENY', 'PATCH', '', buy('bl', lab({ b: 'dock-ri' }), 750000), 'bl');
    await t('cbiz: start it with stock in it', 'DENY', 'PATCH', '', buy('bl', lab({ s: 80 }), 750000), 'bl');
    await t('cbiz: start it with a week of upkeep', 'DENY', 'PATCH', '', buy('bl', lab({ u: Date.now() + 7 * DAY }), 750000), 'bl');
    await t('cbiz: an outsider buys one for them', 'DENY', 'PATCH', '', buy('evil', lab(), 750000));
    await t('cbiz: money into the treasury with a purchase stamp', 'DENY', 'PATCH', '', { [C + B + '/bk']: 1250000, ['rl/bl/bn']: { t: TS, i: 'lab' } }, 'bl');
    await t('cbiz: the leader buys a drug lab (the game does this)', 'ALLOW', 'PATCH', '', buy('bl', lab(), 750000), 'bl');
    await t('cbiz: buy the same kind again', 'DENY', 'PATCH', '', buy('bl', lab(), 500000), 'bl');
    // 15 minutes of production banked: 10 units at most
    await rest('PATCH', L, { pt: n3 - 900000, sp: 40 });
    await t('cbiz: 20 units in 15 minutes', 'DENY', 'PATCH', L, { s: 20, sp: 20, pt: n3 }, 'bm');
    await t('cbiz: stock without using supplies', 'DENY', 'PATCH', L, { s: 10, pt: n3 }, 'bm');
    await t('cbiz: an outsider adds stock', 'DENY', 'PATCH', L, { s: 10, sp: 30, pt: n3 });
    await t('cbiz: production time in the future', 'DENY', 'PATCH', L, { s: 10, sp: 30, pt: Date.now() + 600000 }, 'bm');
    await t('cbiz: 10 units in 15 minutes (the game does this)', 'ALLOW', 'PATCH', L, { s: 10, sp: 30, pt: n3 }, 'bm');
    await t('cbiz: a supply run brings 60 (most is 40)', 'DENY', 'PATCH', '', { [L + '/sp']: 90, ['rl/bm/br']: { t: TS, i: B + '/lab' } }, 'bm');
    await t('cbiz: supplies without a run', 'DENY', 'PUT', L + '/sp', 70, 'bm');
    await t('cbiz: a supply run (the game does this)', 'ALLOW', 'PATCH', '', { [L + '/sp']: 70, ['rl/bm/br']: { t: TS, i: B + '/lab' } }, 'bm');
    await t('cbiz: another supply run at once', 'DENY', 'PATCH', '', { [L + '/sp']: 80, ['rl/bm/br']: { t: TS, i: B + '/lab' } }, 'bm');
    await t('cbiz: a plain member buys supplies', 'DENY', 'PATCH', '', { [L + '/sp']: 80, [C + B + '/bk']: 746500, ['rl/bm/bs']: { t: TS, i: 'lab' } }, 'bm');
    await t('cbiz: supplies bought for less', 'DENY', 'PATCH', '', { [L + '/sp']: 80, [C + B + '/bk']: 749000, ['rl/bo/bs']: { t: TS, i: 'lab' } }, 'bo');
    await t('cbiz: an officer buys supplies (the game does this)', 'ALLOW', 'PATCH', '', { [L + '/sp']: 80, [C + B + '/bk']: 746500, ['rl/bo/bs']: { t: TS, i: 'lab' } }, 'bo');
    const u0 = (await rest('GET', L + '/u')).body;
    await t('cbiz: upkeep moved on without paying', 'DENY', 'PATCH', '', { [L + '/u']: u0 + DAY, ['rl/bo/bu']: { t: TS, i: 'lab' } }, 'bo');
    await t('cbiz: upkeep, two days for the price of one', 'DENY', 'PATCH', '', { [L + '/u']: u0 + 2 * DAY, [C + B + '/bk']: 743000, ['rl/bo/bu']: { t: TS, i: 'lab' } }, 'bo');
    await t('cbiz: an outsider pays their upkeep', 'DENY', 'PATCH', '', { [L + '/u']: u0 + DAY, [C + B + '/bk']: 743000, ['rl/evil/bu']: { t: TS, i: 'lab' } });
    await t('cbiz: a day of upkeep (the game does this)', 'ALLOW', 'PATCH', '', { [L + '/u']: u0 + DAY, [C + B + '/bk']: 743000, ['rl/bo/bu']: { t: TS, i: 'lab' } }, 'bo');
    await t('cbiz: a third day ahead (the game does this)', 'ALLOW', 'PATCH', '', { [L + '/u']: u0 + 2 * DAY, [C + B + '/bk']: 739500, ['rl/bl/bu']: { t: TS, i: 'lab' } }, 'bl');
    await t('cbiz: a fourth day ahead', 'DENY', 'PATCH', '', { [L + '/u']: u0 + 3 * DAY, [C + B + '/bk']: 736000, ['rl/bm/bu']: { t: TS, i: 'lab' } }, 'bm');
    // a sale: the 10 units go on the road in one van
    await t('cbiz: put more on the road than the stock', 'DENY', 'PATCH', L, { s: 0, o: 50, ot: TS, sl: { 0: { n: 50 } } }, 'bo');
    await t('cbiz: put it on the road and keep the stock', 'DENY', 'PATCH', L, { o: 10, ot: TS, sl: { 0: { n: 10 } } }, 'bo');
    await t('cbiz: an outsider starts their sale', 'DENY', 'PATCH', L, { s: 0, o: 10, ot: TS, sl: { 0: { n: 10 } } });
    await t('cbiz: start a sale (the game does this)', 'ALLOW', 'PATCH', L, { s: 0, o: 10, ot: TS, sl: { 0: { n: 10 } }, h: 20 }, 'bo');
    await t('cbiz: add another van to a sale on the road', 'DENY', 'PATCH', L + '/sl/1', { n: 10 }, 'bo');
    await t('cbiz: make a van bigger', 'DENY', 'PATCH', L + '/sl/0', { n: 100 }, 'bo');
    await t('cbiz: take the van for someone else', 'DENY', 'PATCH', L + '/sl/0', { u: 'bo', c: TS }, 'bm');
    await t('cbiz: a member takes the van (the game does this)', 'ALLOW', 'PATCH', L + '/sl/0', { u: 'bm', c: TS }, 'bm');
    await t('cbiz: another member takes it too', 'DENY', 'PATCH', L + '/sl/0', { u: 'bo', c: TS }, 'bo');
    const deliver = (who, bk, o = 0, i = 'lab0') => ({ [L + '/sl/0']: null, [L + '/o']: o, [C + B + '/bk']: bk, ['rl/' + who + '/bd']: { t: TS, i } });
    await t('cbiz: deliver the moment it was taken', 'DENY', 'PATCH', '', deliver('bm', 753500), 'bm');
    await rest('PATCH', L + '/sl/0', { c: Date.now() - 120000 });
    await t('cbiz: deliver for double', 'DENY', 'PATCH', '', deliver('bm', 767500), 'bm');
    await t('cbiz: deliver and keep the units on the road', 'DENY', 'PATCH', '', deliver('bm', 753500, 10), 'bm');
    await t('cbiz: deliver someone else\'s van', 'DENY', 'PATCH', '', deliver('bo', 753500), 'bo');
    await t('cbiz: deliver as another kind', 'DENY', 'PATCH', '', deliver('bm', 759500, 0, 'dock0'), 'bm');
    await t('cbiz: deliver the van (the game does this)', 'ALLOW', 'PATCH', '', deliver('bm', 753500), 'bm');
    await t('cbiz: deliver it again', 'DENY', 'PATCH', '', deliver('bl', 767500), 'bl');
    await t('cbiz: clear the finished sale (the game does this)', 'ALLOW', 'PATCH', L, { o: null, ot: null }, 'bm');
    // police raids and rival raids
    await rest('PATCH', L, { s: 40 });
    await t('cbiz: a member starts a police raid clock (the game does this)', 'ALLOW', 'PATCH', L, { pr: TS }, 'bm');
    await t('cbiz: an outsider steals stock', 'DENY', 'PATCH', '', { [L + '/s']: 30, [L + '/rx']: TS, ['rl/evil/bx']: { t: TS, i: B + '/lab' } });
    await t('cbiz: a rival at war steals half', 'DENY', 'PATCH', '', { [L + '/s']: 20, [L + '/rx']: TS, [C + R + '/bk']: 14000, ['rl/rl2/bx']: { t: TS, i: B + '/lab' } }, 'rl2');
    await t('cbiz: a rival fences it at full price', 'DENY', 'PATCH', '', { [L + '/s']: 30, [L + '/rx']: TS, [C + R + '/bk']: 14000, ['rl/rl2/bx']: { t: TS, i: B + '/lab' } }, 'rl2');
    await t('cbiz: a rival takes money without taking stock', 'DENY', 'PATCH', '', { [C + R + '/bk']: 7000, ['rl/rl2/bx']: { t: TS, i: B + '/lab' } }, 'rl2');
    await t('cbiz: a rival at war raids it (the game does this)', 'ALLOW', 'PATCH', '', { [L + '/s']: 30, [L + '/rx']: TS, [C + R + '/bk']: 7000, ['rl/rl2/bx']: { t: TS, i: B + '/lab' } }, 'rl2');
    await t('cbiz: raid it again at once', 'DENY', 'PATCH', '', { [L + '/s']: 25, [L + '/rx']: TS, [C + R + '/bk']: 10500, ['rl/rl1/bx']: { t: TS, i: B + '/lab' } }, 'rl1');
    await t('cbiz: the police raid lands and seizes half (the game does this)', 'ALLOW', 'PATCH', L, { pr: null, s: 15, h: 10 }, 'bm');
    await t('cbiz: write someone else\'s helper record', 'DENY', 'PUT', L + '/hp/bo', { n: 'Bo', c: 1, t: TS }, 'bm');
    await t('cbiz: a helper record with a junk field', 'DENY', 'PUT', L + '/hp/bm', { n: 'Bm', c: 1, t: TS, x: 1 }, 'bm');
    await t('cbiz: count your own job (the game does this)', 'ALLOW', 'PUT', L + '/hp/bm', { n: 'Bm', c: 1, t: TS }, 'bm');
    await t('cbiz: heat over 100', 'DENY', 'PUT', L + '/h', 500, 'bm');
    await t('cbiz: a member shuts it down', 'DENY', 'DELETE', L, undefined, 'bo');
    await t('cbiz: an outsider deletes the crew\'s businesses', 'DENY', 'DELETE', W + 'cbiz/' + B);
    await t('cbiz: the leader shuts it down (the game does this)', 'ALLOW', 'DELETE', L, undefined, 'bl');
    await rest('PUT', W + 'cbiz/cGONECREW/print', { b: 'print-dav', t: 1, u: 1, sp: 0, s: 0, pt: 1, h: 0 });
    await t('cbiz: tidy up a gone crew\'s business', 'ALLOW', 'DELETE', W + 'cbiz/cGONECREW');
  }
  console.log('--- texts, decals, reports');
  await t('text as vic', 'DENY', 'PUT', 'dms/pal/x1', { f: 'vic', n: 'Vic', m: 'hi', t: TS });
  await t('text: change one', 'DENY', 'PUT', 'dms/vic/m1', { f: 'evil', n: 'E', m: 'hi', t: TS });
  await t('text: delete someone else\'s in vic\'s inbox', 'DENY', 'DELETE', 'dms/vic/m1');
  await t('text: 201 characters', 'DENY', 'PUT', 'dms/vic/x2', { f: 'evil', n: 'E', m: 'x'.repeat(201), t: TS });
  await t('text without the rate stamp', 'DENY', 'PUT', 'dms/vic/x3', { f: 'evil', n: 'E', m: 'hi', t: TS });
  await t('text: ok (the game does this)', 'ALLOW', 'PATCH', '', { 'dms/vic/x3': { f: 'evil', n: 'E', m: 'hi', t: TS }, 'rl/evil/dm': { t: TS, i: 'vic/x3' } });
  await t('text: 20 at once under one stamp', 'DENY', 'PATCH', '', Object.fromEntries([...Array(20)].map((_, i) => ['dms/pal/y' + i, { f: 'evil', n: 'E', m: 'hi', t: TS }]).concat([['rl/evil/dm', { t: TS, i: 'pal/y0' }]])));
  await t('text: again at once', 'DENY', 'PATCH', '', { 'dms/vic/x4': { f: 'evil', n: 'E', m: 'hi', t: TS }, 'rl/evil/dm': { t: TS, i: 'vic/x4' } });
  await rest('DELETE', 'dms/vic/x3', undefined, 'vic');
  await t('text: the same id again after vic read it, old stamp', 'DENY', 'PUT', 'dms/vic/x3', { f: 'evil', n: 'E', m: 'hi', t: TS });
  await t('rate stamp: delete mine (to skip the wait)', 'DENY', 'DELETE', 'rl/evil/dm');
  await t('rate stamp: write vic\'s', 'DENY', 'PUT', 'rl/vic/dm', { t: TS, i: 'x' });
  await t('rate stamp: made-up kind', 'DENY', 'PUT', 'rl/evil/zz', { t: TS, i: 'x' });
  await t('rate stamp: the rules probe', 'ALLOW', 'PUT', 'rl/evil/on', { t: TS, i: 'on' });
  await t('username without the stamp', 'DENY', 'PUT', 'usernames/evil_one', 'evil');
  await t('username (the game does this)', 'ALLOW', 'PATCH', '', { 'usernames/evil_one': 'evil', 'rl/evil/un': { t: TS, i: 'evil_one' } });
  await t('username: a second one at once', 'DENY', 'PATCH', '', { 'usernames/evil_two': 'evil', 'rl/evil/un': { t: TS, i: 'evil_two' } });
  await t('decal without the stamp', 'DENY', 'PUT', 'decalImg/abc125', { u: 'evil', d: 'data:image/png;base64,AAAA', t: TS });
  await t('decal (the game does this)', 'ALLOW', 'PATCH', '', { 'decalImg/abc126': { u: 'evil', d: 'data:image/png;base64,AAAA', t: TS }, 'rl/evil/dec': { t: TS, i: 'abc126' } });
  await t('report without the stamp', 'DENY', 'PUT', 'reports/r3', { u: 'evil', n: 'E', m: 'bug', v: '1', w: 'x', t: TS });
  await t('report (the game does this)', 'ALLOW', 'PATCH', '', { 'reports/r4': { u: 'evil', n: 'E', m: 'bug', v: '1', w: 'x', t: TS }, 'rl/evil/rep': { t: TS, i: 'r4' } });
  await t('report: another at once', 'DENY', 'PATCH', '', { 'reports/r5': { u: 'evil', n: 'E', m: 'bug', v: '1', w: 'x', t: TS }, 'rl/evil/rep': { t: TS, i: 'r5' } });
  await t('decal: delete vic\'s', 'DENY', 'DELETE', 'decalImg/abc123');
  await t('decal: replace vic\'s', 'DENY', 'PUT', 'decalImg/abc123', { u: 'evil', d: 'data:image/png;base64,BBBB', t: TS });
  await t('decal: not an image', 'DENY', 'PUT', 'decalImg/abc124', { u: 'evil', d: '<script>', t: TS });
  await t('report: delete', 'DENY', 'DELETE', 'reports/r1');
  await t('report as vic', 'DENY', 'PUT', 'reports/r2', { u: 'vic', n: 'V', m: 'bug', v: '1', w: 'x', t: TS });
  { // crew renames (2026-12-17): the leader with the rn stamp (once an hour), the new name reserved and the old one freed
    // in the same update; admins rename / retag any crew
    console.log('--- crew renames');
    const W = 'rooms/WORLD/', cr = (n, by) => ({ n, k: 'AAA', c: '#e53935', by, t: now, mc: 1, bk: 0, bt: now, m: { [by]: { r: 2, n: 'X', t: now } } });
    await rest('PATCH', '', { 'admins/rnadm': true, [W + 'crews/cRNAAAAA']: cr('Old Name', 'rnlead'), [W + 'crews/cRNBBBBB']: cr('Other Crew', 'rnlead2'), [W + 'crewNames/oldname']: 'cRNAAAAA', [W + 'crewNames/othercrew']: 'cRNBBBBB' });
    const ren = (id, from, to, who, stamp = true) => { const o = { [W + `crews/${id}/n`]: to, [W + 'crewNames/' + to.toLowerCase().replace(/ /g, '')]: id, [W + 'crewNames/' + from.toLowerCase().replace(/ /g, '')]: null }; if (stamp) o[`rl/${who}/rn`] = { t: TS, i: id }; return o; };
    await t('rename: leader without the stamp', 'DENY', 'PATCH', '', ren('cRNAAAAA', 'Old Name', 'New Name', 'rnlead', false), 'rnlead');
    await t('rename: not the leader', 'DENY', 'PATCH', '', ren('cRNAAAAA', 'Old Name', 'New Name', 'evil'));
    await t("rename: onto another crew's name", 'DENY', 'PATCH', '', ren('cRNAAAAA', 'Old Name', 'Other Crew', 'rnlead'), 'rnlead');
    await t('rename: keeping the old name reserved', 'DENY', 'PATCH', '', { [W + 'crews/cRNAAAAA/n']: 'New Name', [W + 'crewNames/newname']: 'cRNAAAAA', 'rl/rnlead/rn': { t: TS, i: 'cRNAAAAA' } }, 'rnlead');
    await t('rename: leader (the game does this)', 'ALLOW', 'PATCH', '', ren('cRNAAAAA', 'Old Name', 'New Name', 'rnlead'), 'rnlead');
    await t('rename: again within the hour', 'DENY', 'PATCH', '', ren('cRNAAAAA', 'New Name', 'Third Name', 'rnlead'), 'rnlead');
    await t("rename: delete a live crew's name", 'DENY', 'DELETE', W + 'crewNames/othercrew');
    await t('rename: admin, any crew, no stamp', 'ALLOW', 'PATCH', '', ren('cRNBBBBB', 'Other Crew', 'Clean Crew', 'rnadm', false), 'rnadm');
    await t("rename: admin changes a crew's tag", 'ALLOW', 'PUT', W + 'crews/cRNBBBBB/k', 'OK', 'rnadm');
    await t("rename: outsider changes a crew's tag", 'DENY', 'PUT', W + 'crews/cRNBBBBB/k', 'BAD');
  }
  { // deposits and the leader's message (2026-12-17): leaders and officers put money in with the dp stamp; only the
    // leader posts sh (with the sh stamp, 1-200 characters); turf may say which crew it was taken from while offline
    console.log('--- crew deposits and messages');
    const W = 'rooms/WORLD/';
    await rest('PATCH', '', { [W + 'crews/cDPAAAAA']: { n: 'Deposit Crew', k: 'DEP', c: '#e53935', by: 'dplead', t: now, mc: 3, bk: 1000, bt: now, m: { dplead: { r: 2, n: 'L', t: now }, dpoff: { r: 1, n: 'O', t: now }, dpmem: { r: 0, n: 'M', t: now } } } });
    const dp = (who, to, stamp = true) => { const o = { [W + 'crews/cDPAAAAA/bk']: to }; if (stamp) o[`rl/${who}/dp`] = { t: TS, i: 'cDPAAAAA' }; return o; };
    await t('deposit: member (rank 0)', 'DENY', 'PATCH', '', dp('dpmem', 2000), 'dpmem');
    await t('deposit: outsider', 'DENY', 'PATCH', '', dp('evil', 2000));
    await t('deposit: officer without the stamp', 'DENY', 'PATCH', '', dp('dpoff', 2000, false), 'dpoff');
    await t('deposit: officer taking money out', 'DENY', 'PATCH', '', dp('dpoff', 500), 'dpoff');
    await t('deposit: officer (the game does this)', 'ALLOW', 'PATCH', '', dp('dpoff', 2000), 'dpoff');
    await t('deposit: again within 3 s', 'DENY', 'PATCH', '', dp('dpoff', 3000), 'dpoff');
    await t('deposit: leader, over $5M at once', 'DENY', 'PATCH', '', dp('dplead', 6000000), 'dplead');
    await t('deposit: leader', 'ALLOW', 'PATCH', '', dp('dplead', 5000), 'dplead');
    const sh = (who, m, stamp = true) => { const o = { [W + 'crews/cDPAAAAA/sh']: { m, t: TS, n: 'L' } }; if (stamp) o[`rl/${who}/sh`] = { t: TS, i: 'cDPAAAAA' }; return o; };
    await t('message: officer', 'DENY', 'PATCH', '', sh('dpoff', 'hi'), 'dpoff');
    await t('message: leader without the stamp', 'DENY', 'PATCH', '', sh('dplead', 'hi', false), 'dplead');
    await t('message: leader, 201 characters', 'DENY', 'PATCH', '', sh('dplead', 'x'.repeat(201)), 'dplead');
    await t('message: leader (the game does this)', 'ALLOW', 'PATCH', '', sh('dplead', 'War tonight at 8, be on'), 'dplead');
    await t('message: officer deletes it', 'DENY', 'DELETE', W + 'crews/cDPAAAAA/sh', null, 'dpoff');
    await t('message: extra field', 'DENY', 'PATCH', '', { [W + 'crews/cDPAAAAA/sh']: { m: 'x', t: TS, n: 'L', z: 1 }, 'rl/dplead2/sh': { t: TS, i: 'x' } }, 'dplead');
  }
  { // alliances and settings (2026-12-17): a leader asks (allyReq/{to}/{from} with the al stamp), the other leader
    // accepts by writing both crews' slots in one update; either leader ends it; only the leader changes the settings
    console.log('--- crew alliances and settings');
    const W = 'rooms/WORLD/', cr = (n, by) => ({ n, k: 'ALY', c: '#e53935', by, t: now, mc: 1, bk: 0, bt: now, m: { [by]: { r: 2, n: 'X', t: now }, [by + 'o']: { r: 1, n: 'Y', t: now } } });
    await rest('PATCH', '', { [W + 'crews/cALAAAAA']: cr('Ally A', 'alA'), [W + 'crews/cALBBBBB']: cr('Ally B', 'alB'), [W + 'crews/cALCCCCC']: cr('Ally C', 'alC') });
    const ask = (from, to, who, stamp = true) => { const o = { [W + `allyReq/${to}/${from}`]: { t: TS, n: 'Ally', by: who } }; if (stamp) o[`rl/${who}/al`] = { t: TS, i: to }; return o; };
    await t('ally ask: an officer', 'DENY', 'PATCH', '', ask('cALAAAAA', 'cALBBBBB', 'alAo'), 'alAo');
    await t('ally ask: leader without the stamp', 'DENY', 'PATCH', '', ask('cALAAAAA', 'cALBBBBB', 'alA', false), 'alA');
    await t('ally ask: in another crew\'s name', 'DENY', 'PATCH', '', ask('cALCCCCC', 'cALBBBBB', 'alA'), 'alA');
    await t('ally ask: leader (the game does this)', 'ALLOW', 'PATCH', '', ask('cALAAAAA', 'cALBBBBB', 'alA'), 'alA');
    const acc = (a, b) => ({ [W + `allies/${a}/0`]: b, [W + `allies/${b}/0`]: a, [W + `allyReq/${a}/${b}`]: null });
    await t('ally: without a request (C and B)', 'DENY', 'PATCH', '', acc('cALBBBBB', 'cALCCCCC'), 'alB');
    await t("ally: the asker accepts their own request", 'DENY', 'PATCH', '', { [W + 'allies/cALAAAAA/0']: 'cALBBBBB', [W + 'allies/cALBBBBB/0']: 'cALAAAAA' }, 'alA');
    await t('ally: one side only', 'DENY', 'PATCH', '', { [W + 'allies/cALBBBBB/0']: 'cALAAAAA' }, 'alB');
    await t('ally: an outsider accepts', 'DENY', 'PATCH', '', acc('cALBBBBB', 'cALAAAAA'));
    await t('ally: slot 2 (a third ally)', 'DENY', 'PATCH', '', { [W + 'allies/cALBBBBB/2']: 'cALAAAAA', [W + 'allies/cALAAAAA/0']: 'cALBBBBB' }, 'alB');
    await t('ally: the asked leader accepts (the game does this)', 'ALLOW', 'PATCH', '', acc('cALBBBBB', 'cALAAAAA'), 'alB');
    await t('ally: an outsider ends it', 'DENY', 'PATCH', '', { [W + 'allies/cALAAAAA/0']: null, [W + 'allies/cALBBBBB/0']: null });
    await t('ally: overwrite a live slot', 'DENY', 'PATCH', '', { [W + 'allies/cALAAAAA/0']: 'cALCCCCC' }, 'alA');
    await t('ally: a leader ends it', 'ALLOW', 'PATCH', '', { [W + 'allies/cALAAAAA/0']: null, [W + 'allies/cALBBBBB/0']: null }, 'alA');
    await t('settings: an officer', 'DENY', 'PUT', W + 'crews/cALAAAAA/st/ff', true, 'alAo');
    await t('settings: unknown key', 'DENY', 'PUT', W + 'crews/cALAAAAA/st/zz', true, 'alA');
    await t('settings: not a boolean', 'DENY', 'PUT', W + 'crews/cALAAAAA/st/ff', 'yes', 'alA');
    await t('settings: the leader', 'ALLOW', 'PUT', W + 'crews/cALAAAAA/st/ff', true, 'alA');
  }
  console.log('--- bank heists');
  {
    const W = 'rooms/WORLD/', n0 = Date.now(), H = 'cHEISTCRW', HP = W + 'heist/' + H, CB = W + 'crews/' + H + '/bk';
    const LD = 'hstLeader', OF = 'hstOfficer', MB = 'hstMember', OT = 'hstOutside';
    const mem = (r, n) => ({ r, n, t: n0 - 5000 });
    await rest('PATCH', '', { [W + 'crews/' + H]: { n: 'Heisters', k: 'HST', c: '#e0b84a', by: LD, t: n0 - 9000, mc: 3, bk: 100000, bt: n0, m: { [LD]: mem(2, 'Ld'), [OF]: mem(1, 'Of'), [MB]: mem(0, 'Mb') } }, [W + 'crewOf/' + LD]: H, [W + 'crewOf/' + OF]: H, [W + 'crewOf/' + MB]: H });
    await t('heist: a stranger reads the plan', 'ALLOW', 'GET', HP); // (rooms/WORLD is readable; nothing secret in it)
    await t('heist: an outsider marks a setup done', 'DENY', 'PUT', HP + '/s/car', { t: TS, n: 'X' }, OT);
    await t('heist: a setup with an old time', 'DENY', 'PUT', HP + '/s/car', { t: 5, n: 'Mb' }, MB);
    await t('heist: a made-up setup', 'DENY', 'PUT', HP + '/s/tank', { t: TS, n: 'Mb' }, MB);
    await t('heist: a member finishes a setup (the game does this)', 'ALLOW', 'PUT', HP + '/s/car', { t: TS, n: 'Mb' }, MB);
    await t('heist: the same setup again', 'DENY', 'PUT', HP + '/s/car', { t: TS, n: 'Of' }, OF);
    await t('heist: a member deletes the setups', 'DENY', 'DELETE', HP + '/s', undefined, MB);
    await t('heist: a member picks the approach', 'DENY', 'PUT', HP + '/a', 'l', MB);
    await t('heist: an officer picks loud (the game does this)', 'ALLOW', 'PUT', HP + '/a', 'l', OF);
    await t('heist: an officer sets the treasury share', 'DENY', 'PUT', HP + '/tr', 10, OF);
    await t('heist: the leader sets the share over 50%', 'DENY', 'PUT', HP + '/tr', 80, LD);
    await t('heist: the leader sets the share (the game does this)', 'ALLOW', 'PUT', HP + '/tr', 25, LD);
    await t('heist: an officer sets a cut', 'DENY', 'PUT', HP + '/c/' + OF, 90, OF);
    await t('heist: the leader sets a cut (the game does this)', 'ALLOW', 'PUT', HP + '/c/' + OF, 40, LD);
    await t('heist: ready someone else up', 'DENY', 'PUT', HP + '/r/' + OF, TS, MB);
    await t('heist: ready up (the game does this)', 'ALLOW', 'PUT', HP + '/r/' + MB, TS, MB);
    await t('heist: an outsider readies up', 'DENY', 'PUT', HP + '/r/' + OT, TS, OT);
    const f = (o = {}) => ({ t: TS, by: OF, a: 'l', sd: 12345, p: { [OF]: 'Of', [MB]: 'Mb' }, c: { [OF]: 40, [MB]: 35 }, tr: 25, hd: { x: 100, z: 200, n: 'Lot' }, ...o });
    await t('heist: launch without all the setups', 'DENY', 'PATCH', '', { [HP + '/f']: f(), [HP + '/r']: null }, OF);
    await rest('PATCH', HP + '/s', { drill: { t: n0, n: 'Ld' }, scout: { t: n0, n: 'Ld' } });
    await t('heist: a plain member launches', 'DENY', 'PATCH', '', { [HP + '/f']: { ...f(), by: MB }, [HP + '/r']: null }, MB);
    await t('heist: launch in someone else\'s name', 'DENY', 'PATCH', '', { [HP + '/f']: f({ by: LD }), [HP + '/r']: null }, OF);
    await t('heist: launch with an outsider in the crew', 'DENY', 'PATCH', '', { [HP + '/f']: f({ p: { [OF]: 'Of', [OT]: 'Ot' } }), [HP + '/r']: null }, OF);
    await t('heist: launch with the vault already open', 'DENY', 'PATCH', '', { [HP + '/f']: f({ vo: TS }), [HP + '/r']: null }, OF);
    await t('heist: launch with cash already in a bag', 'DENY', 'PATCH', '', { [HP + '/f']: f({ b: { [OF]: { a: 500000 } } }), [HP + '/r']: null }, OF);
    await rest('PUT', HP + '/cd', n0 - 3600000);
    await t('heist: launch an hour after the last job', 'DENY', 'PATCH', '', { [HP + '/f']: f(), [HP + '/r']: null }, OF);
    await rest('PUT', HP + '/cd', n0 - 5 * 3600000);
    await rest('PUT', HP + '/ff', n0 - 600000);
    await t('heist: launch 10 minutes after a failed try', 'DENY', 'PATCH', '', { [HP + '/f']: f(), [HP + '/r']: null }, OF);
    await rest('PUT', HP + '/ff', n0 - 3600000);
    await t('heist: an officer launches (the game does this)', 'ALLOW', 'PATCH', '', { [HP + '/f']: f(), [HP + '/r']: null }, OF);
    await t('heist: launch again over a job that is on', 'DENY', 'PATCH', '', { [HP + '/f']: f(), [HP + '/r']: null }, LD);
    await t('heist: the approach changes mid-job', 'DENY', 'PUT', HP + '/a', 'q', OF);
    await t('heist: a crewmate not in the job cuts the power', 'DENY', 'PUT', HP + '/f/pw', TS, LD);
    await t('heist: an outsider cuts the power', 'DENY', 'PUT', HP + '/f/pw', TS, OT);
    await t('heist: the crew in it cuts the power (the game does this)', 'ALLOW', 'PUT', HP + '/f/pw', TS, MB);
    await t('heist: the power stamp moved', 'DENY', 'PUT', HP + '/f/pw', n0 + 999, MB);
    await t('heist: the drill set (the game does this)', 'ALLOW', 'PUT', HP + '/f/dr', { t: n0, p: 0, j: 0, n: 0, d: 120 }, MB);
    await t('heist: the drill set to 5 seconds', 'DENY', 'PUT', HP + '/f/dr', { t: n0, p: 0, j: 0, n: 0, d: 5 }, MB);
    await t('heist: a trolley for someone else', 'DENY', 'PUT', HP + '/f/tk/0', OT, MB);
    await t('heist: a trolley (the game does this)', 'ALLOW', 'PUT', HP + '/f/tk/0', MB, MB);
    await t('heist: the same trolley twice', 'DENY', 'PUT', HP + '/f/tk/0', OF, OF);
    await t('heist: a ninth trolley', 'DENY', 'PUT', HP + '/f/tk/8', OF, OF);
    await t('heist: a bag of a million', 'DENY', 'PUT', HP + '/f/b/' + MB, { a: 1000000 }, MB);
    await t('heist: a bag for an outsider', 'DENY', 'PUT', HP + '/f/b/' + OT, { a: 60000 }, MB);
    await t('heist: a bag (the game does this)', 'ALLOW', 'PUT', HP + '/f/b/' + MB, { a: 60000 }, MB);
    await t('heist: a dropped bag (the game does this)', 'ALLOW', 'PUT', HP + '/f/b/' + MB, { a: 60000, d: 1, x: 1, y: 2, z: 3, t: TS }, MB);
    await t('heist: a crewmate picks it up (the game does this)', 'ALLOW', 'DELETE', HP + '/f/b/' + MB, undefined, OF);
    await t('heist: delivered for someone else', 'DENY', 'PUT', HP + '/f/dl/' + OF, 60000, MB);
    await t('heist: delivered (the game does this)', 'ALLOW', 'PUT', HP + '/f/dl/' + MB, 60000, MB);
    await t('heist: delivered goes down', 'DENY', 'PUT', HP + '/f/dl/' + MB, 10, MB);
    await t('heist: a hostage that never was', 'DENY', 'PUT', HP + '/f/hs/9', TS, MB);
    await t('heist: a guard down (the game does this)', 'ALLOW', 'PUT', HP + '/f/gd/h0', 1, MB);
    await t('heist: a SWAT kill (the game does this)', 'ALLOW', 'PUT', HP + '/f/k/s0_1', 1, MB);
    await t('heist: the getaway car for someone else', 'DENY', 'PUT', HP + '/f/gv', { u: OF, id: 'hzABC' }, MB);
    await t('heist: the getaway car (the game does this)', 'ALLOW', 'PUT', HP + '/f/gv', { u: MB, id: 'hzABC' }, MB);
    const okEnd = (who, tot, bk, o = {}) => ({ [HP + '/f/x']: { k: 'ok', t: TS, tot, tr: 25 }, [HP + '/cd']: TS, [HP + '/s']: null, [CB]: bk, ['rl/' + who + '/hz']: { t: TS, i: H }, ...o });
    await t('heist: a win a minute in', 'DENY', 'PATCH', '', okEnd(MB, 60000, 115000), MB);
    await rest('PUT', HP + '/f/t', n0 - 600000);
    await t('heist: a win before the vault opened', 'DENY', 'PATCH', '', okEnd(MB, 60000, 115000), MB);
    await rest('PUT', HP + '/f/vo', n0 - 60000);
    await t('heist: a win of a million', 'DENY', 'PATCH', '', okEnd(MB, 1000000, 100000), MB);
    await t('heist: a win with a bigger treasury share', 'DENY', 'PATCH', '', okEnd(MB, 60000, 160000), MB);
    await t('heist: treasury money without the stamp', 'DENY', 'PATCH', '', { ...okEnd(MB, 60000, 115000), ['rl/' + MB + '/hz']: null }, MB);
    await t('heist: an outsider ends it', 'DENY', 'PATCH', '', okEnd(OT, 60000, 115000), OT);
    await t('heist: treasury money with no job ending', 'DENY', 'PATCH', '', { [CB]: 115000, ['rl/' + MB + '/hz']: { t: TS, i: H } }, MB);
    await t('heist: a win (the game does this)', 'ALLOW', 'PATCH', '', okEnd(MB, 60000, 115000), MB);
    await t('heist: a second win of the same job', 'DENY', 'PATCH', '', { [HP + '/f/x']: { k: 'ok', t: TS, tot: 60000, tr: 25 }, [HP + '/cd']: TS }, OF);
    await t('heist: setups put back after a win', 'ALLOW', 'PUT', HP + '/s/car', { t: TS, n: 'Mb' }, MB); // (the next job's)
    await t('heist: a launch right after a win', 'DENY', 'PATCH', '', { [HP + '/f']: f(), [HP + '/r']: null }, OF);
    // a fail: a fresh job, then an officer calls it off
    await rest('PATCH', HP, { cd: n0 - 5 * 3600000, ff: null, s: { car: { t: n0, n: 'a' }, drill: { t: n0, n: 'a' }, scout: { t: n0, n: 'a' } } });
    await t('heist: a new job after the cooldown (the game does this)', 'ALLOW', 'PATCH', '', { [HP + '/f']: f(), [HP + '/r']: null }, OF);
    await t('heist: a fail stamp with no fail', 'DENY', 'PUT', HP + '/ff', TS, MB);
    await t('heist: an outsider calls it off', 'DENY', 'PATCH', '', { [HP + '/f/x']: { k: 'fail', t: TS, why: 'x' }, [HP + '/ff']: TS }, OT);
    await t('heist: called off (the game does this)', 'ALLOW', 'PATCH', '', { [HP + '/f/x']: { k: 'fail', t: TS, why: 'Called off' }, [HP + '/ff']: TS }, LD);
    await t('heist: write to a finished job', 'DENY', 'PUT', HP + '/f/pw', TS, MB);
    { const ft = (await rest('GET', HP + '/f/t')).body;
    await t('heist: mark someone else\'s cut paid', 'DENY', 'PUT', HP + '/pd/' + LD, ft, MB);
    await t('heist: an outsider marks a cut paid', 'DENY', 'PUT', HP + '/pd/' + OT, ft, OT);
    await t('heist: mark a cut paid for another job', 'DENY', 'PUT', HP + '/pd/' + MB, ft + 1, MB);
    await t('heist: mark my cut paid after the end', 'ALLOW', 'PUT', HP + '/pd/' + MB, ft, MB);
    await t('heist: mark it paid a second time', 'DENY', 'PUT', HP + '/pd/' + MB, ft, MB);
    await t('heist: unmark it', 'DENY', 'DELETE', HP + '/pd/' + MB, undefined, MB); }
    await t('heist: a member wipes the record', 'DENY', 'DELETE', HP, undefined, LD);
    await rest('PUT', W + 'heist/cGONEHEIST', { a: 'q' });
    await t('heist: tidy up a gone crew\'s heist', 'ALLOW', 'DELETE', W + 'heist/cGONEHEIST');
  }
  console.log('--- instasnap');
  {
    const IMG = 'data:image/jpeg;base64,/9j/AAAA';
    const P = (id, u, extra = {}) => ({ [`snaps/${id}`]: { u, n: 'Snapper', c: 'hi', t: TS }, [`snapImg/${id}`]: IMG, [`rl/${u}/sn`]: { t: TS, i: id }, ...extra });
    await t('snap: post (the game does this)', 'ALLOW', 'PATCH', '', P('snapAAA111', 'snapA'), 'snapA');
    await t('snap: post again at once', 'DENY', 'PATCH', '', P('snapAAA222', 'snapA'), 'snapA');
    await t('snap: post as someone else', 'DENY', 'PATCH', '', P('snapBBB111', 'snapB'), 'snapC');
    await t('snap: post without the picture', 'DENY', 'PATCH', '', { 'snaps/snapCCC111': { u: 'snapC', n: 'C', c: '', t: TS }, 'rl/snapC/sn': { t: TS, i: 'snapCCC111' } }, 'snapC');
    await t('snap: a picture with no post', 'DENY', 'PUT', 'snapImg/snapDDD111', IMG, 'snapC');
    await t('snap: a picture that isn\'t a JPEG', 'DENY', 'PATCH', '', { ...P('snapEEE111', 'snapE'), 'snapImg/snapEEE111': '<script>' }, 'snapE');
    await t('snap: a huge picture', 'DENY', 'PATCH', '', { ...P('snapFFF111', 'snapF'), 'snapImg/snapFFF111': IMG + 'A'.repeat(80000) }, 'snapF');
    await t('snap: a caption over 150', 'DENY', 'PATCH', '', { ...P('snapGGG111', 'snapG'), 'snaps/snapGGG111': { u: 'snapG', n: 'G', c: 'x'.repeat(151), t: TS } }, 'snapG');
    await t('snap: replace someone\'s picture', 'DENY', 'PUT', 'snapImg/snapAAA111', IMG + 'BB', 'snapB');
    await t('snap: edit someone\'s caption', 'DENY', 'PUT', 'snaps/snapAAA111/c', 'pwned', 'snapB');
    await t('snap: read the feed signed in', 'ALLOW', 'GET', 'snaps', undefined, 'snapB');
    await t('snap: read the feed signed out', 'DENY', 'GET', 'snaps', undefined, null);
    await t('snap: like it', 'ALLOW', 'PUT', 'snapLk/snapAAA111/snapB', true, 'snapB');
    await t('snap: like it as someone else', 'DENY', 'PUT', 'snapLk/snapAAA111/snapC', true, 'snapB');
    await t('snap: like a post that doesn\'t exist', 'DENY', 'PUT', 'snapLk/nopost999/snapB', true, 'snapB');
    await t('snap: unlike', 'ALLOW', 'DELETE', 'snapLk/snapAAA111/snapB', undefined, 'snapB');
    await t('snap: wipe all its likes', 'DENY', 'DELETE', 'snapLk/snapAAA111', undefined, 'snapB');
    await t('snap: comment', 'ALLOW', 'PATCH', '', { 'snapCm/snapAAA111/cmt111111': { u: 'snapB', n: 'B', m: 'nice', t: TS }, 'rl/snapB/sc': { t: TS, i: 'snapAAA111/cmt111111' } }, 'snapB');
    await t('snap: comment again at once', 'DENY', 'PATCH', '', { 'snapCm/snapAAA111/cmt222222': { u: 'snapB', n: 'B', m: 'nice', t: TS }, 'rl/snapB/sc': { t: TS, i: 'snapAAA111/cmt222222' } }, 'snapB');
    await t('snap: comment as someone else', 'DENY', 'PATCH', '', { 'snapCm/snapAAA111/cmt333333': { u: 'snapA', n: 'A', m: 'fake', t: TS }, 'rl/snapC/sc': { t: TS, i: 'snapAAA111/cmt333333' } }, 'snapC');
    await t('snap: delete someone else\'s comment', 'DENY', 'DELETE', 'snapCm/snapAAA111/cmt111111', undefined, 'snapC');
    await t('snap: the poster deletes a comment on their post', 'ALLOW', 'DELETE', 'snapCm/snapAAA111/cmt111111', undefined, 'snapA');
    await t('snap: follow without the mirror', 'DENY', 'PUT', 'follows/snapB/snapA', true, 'snapB');
    await t('snap: follow', 'ALLOW', 'PATCH', '', { 'follows/snapB/snapA': true, 'followers/snapA/snapB': true }, 'snapB');
    await t('snap: make someone else follow', 'DENY', 'PATCH', '', { 'follows/snapC/snapA': true, 'followers/snapA/snapC': true }, 'snapB');
    await t('snap: follow yourself', 'DENY', 'PATCH', '', { 'follows/snapB/snapB': true, 'followers/snapB/snapB': true }, 'snapB');
    await t('snap: unfollow one side only', 'DENY', 'DELETE', 'follows/snapB/snapA', undefined, 'snapB');
    await t('snap: unfollow', 'ALLOW', 'PATCH', '', { 'follows/snapB/snapA': null, 'followers/snapA/snapB': null }, 'snapB');
    await t('snap: delete someone else\'s post', 'DENY', 'PATCH', '', { 'snaps/snapAAA111': null, 'snapImg/snapAAA111': null }, 'snapB');
    await t('snap: delete just the picture', 'DENY', 'DELETE', 'snapImg/snapAAA111', undefined, 'snapA');
    await t('snap: an admin deletes a post', 'ALLOW', 'PATCH', '', { 'snaps/snapAAA111': null, 'snapImg/snapAAA111': null, 'snapLk/snapAAA111': null, 'snapCm/snapAAA111': null }, 'adm1');
    await rest('PATCH', '', { 'snaps/snapOLD111': { u: 'snapA', n: 'A', c: '', t: Date.now() - 8 * 86400000 }, 'snapImg/snapOLD111': IMG, 'snaps/snapNEW111': { u: 'snapA', n: 'A', c: '', t: Date.now() }, 'snapImg/snapNEW111': IMG });
    await t('snap: anyone tidies a week-old post', 'ALLOW', 'PATCH', '', { 'snaps/snapOLD111': null, 'snapImg/snapOLD111': null, 'snapLk/snapOLD111': null, 'snapCm/snapOLD111': null }, 'snapC');
    await t('snap: the owner deletes their own post', 'ALLOW', 'PATCH', '', { 'snaps/snapNEW111': null, 'snapImg/snapNEW111': null }, 'snapA');
  }
  console.log(bad ? bad + ' HOLES' : 'all as expected');
  process.exit(bad);
})();
