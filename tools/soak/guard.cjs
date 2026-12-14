// fault injection: something in update() throws every frame (the camera must still follow), and a respawn whose loading step throws
const lib = require('./lib.cjs');
module.exports = async (api) => {
  await lib.install(api);
  const { ev, log, wait, tp, until, flag } = api;
  await tp(163, 125, false); await wait(3000);
  // 1: a subsystem that throws every frame: does the camera still follow, the HUD still run?
  const r = await ev(async () => {
    const cam0 = __ev('camera.position.clone()');
    window.__boom = true;
    const wk = __ev('walkers'); const bad = { get dead() { if (window.__boom) throw new Error('soak: injected fault'); return true; }, mode: 'gone' };
    wk.push(bad);
    await new Promise((r) => setTimeout(r, 500));
    __dbg.me.x += 30; // moved while it throws
    await new Promise((r) => setTimeout(r, 1500));
    const cam1 = __ev('camera.position.clone()');
    window.__boom = false; const i = wk.indexOf(bad); if (i >= 0) wk.splice(i, 1);
    return { camMoved: +cam0.distanceTo(cam1).toFixed(1), faults: __ev('[...updFaults.entries()]') };
  });
  log('fault', r); if (!(r.camMoved > 20)) flag('camera frozen while update throws');
  await wait(1500);
  // 2: die with the preload throwing: do we come back?
  const d = await ev(async () => {
    __ev('me.hp = 0; me.dead = true; me.deadAt = performance.now(); 0');
    __ev('window.__ld = loading; loading = async () => { throw new Error("soak: loading broke"); }; 0');
    let err = null; try { await __ev('beginRespawn()'); } catch (e) { err = String(e.message); }
    __ev('loading = window.__ld; 0');
    await new Promise((r) => setTimeout(r, 1500));
    return { err, dead: __dbg.me.dead, hp: __dbg.me.hp, respawning: __ev('respawning') };
  });
  log('respawn with a throw', d); if (d.dead || d.respawning) flag('stuck dead');
  // 3: normal death and bust still work
  await ev(() => { __ev('damageMe(500)'); }); await wait(1000);
  const ok = await until(() => !__dbg.me.dead && __dbg.me.hp === 100, 60000);
  log('normal death back', ok, await ev(() => ({ dead: __dbg.me.dead, hp: __dbg.me.hp, r: __ev('respawning'), loader: !document.querySelector('#loader').hidden })));
  await wait(3000);
  await ev(() => { __ev('bustMe()'); });
  await wait(12000);
  log('bust', await ev(() => ({ busted: __dbg.me.busted, r: __ev('respawning'), p: [__dbg.me.x | 0, __dbg.me.z | 0] })));
  await ev(() => __ev('taxiTo(1800, -2100)')); await wait(8000);
  log('taxi', await ev(() => ({ p: [__dbg.me.x | 0, __dbg.me.z | 0], loaderCls: document.querySelector('#loader')?.className })));
};
