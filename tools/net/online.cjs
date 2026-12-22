// Two players online, end to end (review QA-IDEA-3): NODE_PATH=$(npm root -g) node tools/net/online.cjs   (about a minute)
// Money sent through Cash Tapp, a faked payment event, a trade of cash for a car, a trade the other side walks out of,
// chat, the crew statement, an error report and the admin radar. Prints ok / FAIL for each, exits with the failures.
const { client, start, own, wait } = require('./lib.cjs');
let bad = 0;
const check = (name, ok, got) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${ok ? '' : '  ·  got ' + JSON.stringify(got)}`); };
const until = async (f, ms = 8000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f(); if (v) return v; await wait(200); } return v; };
(async () => {
  const b = await start(), errs = [], T = '/src/trade.js';
  const [A, B] = await Promise.all([client(b, 'pa1', 'Alpha', errs), client(b, 'pb1', 'Bravo', errs)]);
  const bank = (p) => p.ev('eco.bank'), set = '(()=>{profileReady=true;eco.bank=50000;eco.cash=0;})()';
  await A.ev(set); await B.ev(set); await B.ev("garage.putCar({ti:2,color:0xff0000,mods:{engine:2}})");
  check('both online', await A.ev('net.online') && await B.ev('net.online'));
  check('the money rules are up', await until(async () => await A.ev('pay.wire') && await B.ev('pay.wire')));
  // Cash Tapp
  await A.ev("pay.send('pb1',2500)");
  check('Cash Tapp: $2,500 arrives, once', await until(async () => await bank(B) === 52500) && await bank(A) === 47500, [await bank(A), await bank(B)]);
  await A.ev("sendEvent('payTx',{to:'pb1',id:'fake123',a:9999})"); await wait(900);
  check('a faked payment event pays nothing', await bank(B) === 52500, await bank(B));
  // a trade (both games sit in the menu, so who's nearby is given to trade.js)
  const near = (p, uid, name) => p.evaluate(async ([u, n]) => { const t = await import('/src/trade.js'); t.initTrade({ name: () => n === 'Bravo' ? 'Alpha' : 'Bravo', ready: () => true, busy: () => false, others: () => [{ uid: u, name: n, d: 1 }], text: (f, m, r) => { window.__r = r || window.__r; }, flash() {}, open() {}, sound() {}, save() {} }); }, [uid, name]);
  await near(A, 'pb1', 'Bravo'); await near(B, 'pa1', 'Alpha');
  const open = async () => { const e = await A.mod(T, "m.start('pb1')"), id = Object.keys(await own('GET', 'trades') || {})[0]; await B.mod(T, `m.invited({id:'${id}',from:'pa1'})`); await B.evaluate(() => window.__r[0].act()); await until(() => B.mod(T, '!!m.current()')); return e; };
  const cars = (p) => p.ev('garage.cars().length');
  await wait(2600); await open();
  await A.mod(T, 'm.offer(10000,-1)'); await until(() => B.mod(T, 'm.current().theirs.c===10000')); await B.mod(T, 'm.offer(0,0)'); await until(() => A.mod(T, '!!m.current().theirs.car'));
  await A.mod(T, 'm.agree()'); await B.mod(T, 'm.agree()');
  check('trade: $10,000 for a car', await until(async () => await cars(A) === 1 && await cars(B) === 0 && await bank(A) === 37500 && await bank(B) === 62500), [await cars(A), await cars(B), await bank(A), await bank(B)]);
  check('the finished trade is cleared away', await until(async () => !(await own('GET', 'trades'))));
  // the other side walks out after we've paid in
  await wait(800); await own('PUT', 'sent', null); await open(); await B.mod(T, 'm.offer(5000,-1)'); await until(() => A.mod(T, 'm.current()?.theirs.c===5000')); await A.mod(T, 'm.agree()'); await A.close(); await B.mod(T, 'm.agree()');
  check('paid in: the money is held', await until(async () => await bank(B) === 57500), await bank(B));
  // (the 20 s it takes to give up on them are used for the rest)
  // the statement
  await own('PUT', 'rooms/WORLD/crews/c1', { n: 'Testers', k: 'TST', c: '#ff0000', by: 'pb1', t: Date.now(), mc: 1, bk: 5000, m: { pb1: { r: 2, n: 'Bravo', t: Date.now() } } }); await own('PUT', 'rooms/WORLD/crewOf/pb1', 'c1');
  { const m = await until(() => B.mod('/src/crews.js', "m.myId()==='c1'"), 5000); check('the crew shows up', m, await B.mod('/src/crews.js', '[m.avail,m.ready()]')); await B.mod('/src/crews.js', "m.logBk('Put in',1200)"); await B.mod('/src/crews.js', "m.logBk('Turf income',90)"); await B.mod('/src/crews.js', "m.logBk('Turf income',45)"); }
  const st = await until(async () => { const s = await B.mod('/src/crews.js', 'm.statement()').catch((e) => e.message); return s.length === 2 && s; }, 5000) || [];
  check('the crew statement keeps its lines', st.length === 2 && st.some((s) => s.a === 135), st);
  // errors and the radar
  await B.evaluate(async () => { const f = await import('/src/faults.js'); f.report(Object.assign(new TypeError('x.y is not a function'), { stack: 'TypeError: x\n    at tick (http://localhost:8765/src/npc.js:12:9)' })); });
  check('an error report arrives', await until(async () => Object.values(await own('GET', 'faults') || {})[0]?.s === 'npc.js:12 tick'), await own('GET', 'faults'));
  await own('PUT', 'admins/pb1', true); await own('PATCH', 'sent/pb1', { d: Math.floor(Date.now() / 86400000), s: 1500000, i: 'x', t: Date.now() });
  const fl = await B.evaluate(async () => { const n = await import('/src/net.js'), r = await import('/src/adminradar.js'); return r.flagsOf(await n.richest(40), await n.radarData(), Math.floor(Date.now() / 86400000)); }).catch((e) => e.message);
  check('the radar sees a big sender', Array.isArray(fl) && fl.some((f) => f.uid === 'pb1' && /sent/.test(f.f[0])), fl);
  check('they never paid in: it comes back', await until(async () => await bank(B) === 62500, 26000), await bank(B));
  check('no errors on either page', !errs.length, errs.slice(0, 8));
  if (process.env.SHOT) { const sh = async (n) => { await B.evaluate(() => { document.getElementById('menu')?.setAttribute('hidden', ''); }); await wait(700); await B.screenshot({ path: `${process.env.SHOT}/${n}.png` }); }; await B.ev("phone.openWeb('trade', null, 'phone')"); await sh('trade'); await B.ev("phone.openWeb('crews', null, 'phone')"); await wait(300); await B.evaluate(() => { for (const x of document.querySelectorAll('button')) if (/Treasury statement/.test(x.textContent)) { x.click(); x.scrollIntoView(); } }); await sh('statement'); }
  await b.close(); console.log(bad ? bad + ' failed' : 'all as expected'); process.exit(bad);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
