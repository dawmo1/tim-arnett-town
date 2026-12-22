// Scratch-off tickets on the account, with real pages: NODE_PATH=$(npm root -g) node tools/net/scratch.cjs   (~1 minute)
// Buy tickets, open the same account in a clean browser: they're there, a half-scratched one as it was left, and each
// pays once. Needs the emulator on 9411 and tools/serve.py on 8765 (URL=).
const { client, start, own, wait } = require('./lib.cjs');
let bad = 0;
const check = (n, ok, got) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${n}${ok ? '' : '  ·  got ' + JSON.stringify(got)}`); };
const until = async (f, ms = 8000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f().catch((e) => 'ERR ' + e.message); if (v && !/^ERR/.test(v)) return v; await wait(300); } return v; };
(async () => {
  const S = '/src/scratch.js', P = 'profiles/sc1', b = await start(), errs = [];
  await own('DELETE', P);
  const join = async () => { const p = await client(b, 'sc1', 'Scratchy', errs); await p.ev("renderer.render = () => {}; startGame('last')").catch(() => p.ev('startGame()')); await until(() => p.ev('playing && profileReady'), 60000); return p; };
  const A = await join();
  await A.ev('eco.cash = 5000; saveNow()');
  const got = await A.mod(S, "m.buy('meat', 3).length"); check('bought 3', got === 3, got);
  const s1 = await until(async () => { const p = await own('GET', P); return p?.sct?.t?.length === 3 && p; });
  check('the tickets and the money went up in one save', s1?.cash === 4925 && s1.sct.n === 4, s1 && [s1.cash, s1.sct]);
  // a winner for certain: a seed that pays, put in through the save's own format
  const win = await A.mod(S, "(()=>{for(let a=1;;a++){const L=m.deal(m.byId.meat,a,7);if(L.prize>=50&&L.prize<5000)return{a,p:L.prize}}})()");
  await A.mod(S, `m.setData({ n: 9, c: 0, w: 0, b: 0, t: ['meat.${win.a}.7.0.8', ...m.data().t] })`);
  await A.mod(S, 'm.progress(8, 5)');
  check('a half-scratched one is saved', await until(async () => (await own('GET', P))?.sct?.t?.[0] === `meat.${win.a}.7.5.8`, 12000), (await own('GET', P))?.sct);
  await A.context().close(); await wait(500);
  const B = await join(); // (a new browser: nothing stored in it)
  check('a clean browser on the same account has them', await B.mod(S, 'm.count()') === 4 && await B.mod(S, 'm.held()[0].r') === 5, await B.mod(S, 'm.held()'));
  const c0 = await B.ev('eco.cash'), pay = await B.mod(S, 'm.settle(8)');
  check('it pays its prize', pay === win.p && await B.ev('eco.cash') === c0 + win.p, [pay, win.p]);
  check('only once', await B.mod(S, 'm.settle(8)') === null && await B.ev('eco.cash') === c0 + win.p);
  check('prize and ticket saved together', await until(async () => { const p = await own('GET', P); return p?.cash === c0 + win.p && p.sct.t.length === 3 && p.sct.w === win.p; }), (await own('GET', P))?.sct);
  check('no errors', !errs.length, errs.slice(0, 5));
  await b.close(); console.log(bad ? bad + ' failed' : 'all as expected'); process.exit(bad);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
