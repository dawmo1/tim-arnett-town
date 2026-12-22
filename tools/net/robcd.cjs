// Shared robbery cool-downs with two real pages: NODE_PATH=$(npm root -g) node tools/net/robcd.cjs   (1-2 minutes)
// Alpha holds up a corner store for real; Bravo, across the street and then inside, has to find the till empty, and both
// have to see it open again at the same moment. Needs the emulator on 9411 and tools/serve.py on 8765 (URL=).
const { client, start, own, wait } = require('./lib.cjs');
let bad = 0;
const check = (n, ok, got) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${n}${ok ? '' : '  ·  got ' + JSON.stringify(got)}`); };
const until = async (f, ms = 8000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f().catch((e) => 'ERR ' + e.message); if (v && !/^ERR/.test(v)) return v; await wait(300); } return v; };
(async () => {
  const b = await start(), errs = [], R = '/src/robbery.js', E = '/src/economy.js', L = 'rooms/WORLD/robcd';
  const [A, B] = await Promise.all([client(b, 'ra1', 'Alpha', errs), client(b, 'rb1', 'Bravo', errs)]);
  for (const p of [A, B]) await p.ev("renderer.render = () => {}; startGame('last')").catch(() => p.ev('startGame()'));
  check('both in play', await until(async () => await A.ev('playing') && await B.ev('playing'), 60000));
  const near = "m.stores.filter(s=>s.kind==='rob'&&s.w&&!s.inside).sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))[0]";
  for (const p of [A, B]) { await p.ev('teleport(1500,-1600)').catch(() => {}); await until(() => p.mod(E, `!!(${near})`), 30000); }
  const st = await A.mod(E, `(s=>({n:s.name,x:s.x,z:s.z,cx:s.cx,cz:s.cz,rk:s.rk}))(${near})`), key = `${Math.round(st.rk[0])},${Math.round(st.rk[1])}`;
  check('the same store under the same key for both', JSON.stringify(await B.mod(E, `${near}.rk`)) === JSON.stringify(st.rk), st);
  const cd = (p) => p.mod(E, `Math.round(${near}.cooldown)`), go = (p, x, z) => p.ev(`teleport(${x},${z})`);
  // (to the sidewalk, wait for the shop to build, then a step inside)
  const inside = async (p) => { await go(p, st.x, st.z); await until(() => p.mod(E, `!!${near}.room`), 20000); return until(async () => { await p.ev(`me.x=${st.cx};me.z=${st.cz}`); await wait(300); return p.ev('!!interior.room?.clerk'); }, 15000); };
  await go(B, st.x + 25, st.z); check('Alpha is inside', await inside(A));
  await A.ev("dropShield?.(); selectWeapon(2); locked = true; me.x = interior.room.clerk.x + Math.sin(interior.room.clerk.h||0)*2.2; me.z = interior.room.clerk.z + Math.cos(interior.room.clerk.h||0)*2.2;");
  const cash0 = await A.ev('eco.cash');
  await A.mod(R, 'm.startHoldUp()');
  const paid = await until(async () => { await A.ev('me.hp = 100'); await A.mod(R, 'm.startHoldUp()'); return (await own('GET', `${L}/${key}`))?.u === 'ra1'; }, 60000);
  check('Alpha empties the till and it goes up for everyone', paid && await A.ev('eco.cash') > cash0, [await own('GET', L), await A.ev('robberyPrompt')]);
  check('Bravo sees it empty from the street', await until(async () => await cd(B) > 200, 6000), await cd(B));
  check('Bravo is inside', await inside(B));
  await B.ev('selectWeapon(2)'); await wait(800);
  check('Bravo cannot hold it up', (await B.mod(R, 'm.startHoldUp()')) === false && await cd(B) > 200, await cd(B));
  const d = Math.abs(await cd(A) - await cd(B)); check('both count the same time down', d <= 2, d);
  // someone joining later gets it too, and it opens again for both at once
  await B.evaluate(() => localStorage.removeItem('tat-robcd'));
  await own('PATCH', `${L}/${key}`, { e: Date.now() + 5000 }); await wait(1500);
  check('Bravo: about to open', await cd(B) <= 5 && await cd(B) >= 0, await cd(B));
  check('Bravo: open again', await until(async () => await cd(B) === 0, 9000), await cd(B));
  check('no errors on either page', !errs.length, errs.slice(0, 6));
  await b.close(); console.log(bad ? bad + ' failed' : 'all as expected'); process.exit(bad);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
