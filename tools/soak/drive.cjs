const lib = require('./lib.cjs');
module.exports = async (api) => {
  await lib.install(api);
  const { ev, E, log, wait, tag, until, arrive, tp } = api;
  const towns = await ev(() => __dbg.W.places.towns.map((t) => ({ id: t.name, x: Math.round(t.x), z: Math.round(t.z) })));
  log('towns', towns);
  const air = await ev(() => { const P = __dbg.W.places; return Object.keys(P); });
  log('places', air);
  const T = (n) => towns.find((t) => t.id === n) || towns[0];
  const legs = [[0, 'Davenport', 'Bettendorf', 30], [32, 'Bettendorf', 'Moline', 45], [4, 'Moline', 'Rock Island', 35], [46, 'Rock Island', 'Davenport', 24], [50, 'Davenport', 'Bettendorf', 28], [7, 'Moline', 'East Moline', 22], [85, 'East Moline', 'Silvis', 45], [17, 'Milan', 'Rock Island', 25], [25, 'Davenport', 'Rock Island', 12], [49, 'Geneseo', 'Colona', 25]];
  for (const [ti, a, b, sp] of legs.slice(+(process.env.FROM || 0))) {
    const A = T(a), Bt = T(b);
    await tag(`drive ${ti} ${a}->${b}`);
    await tp(A.x, A.z, false);
    const r0 = await ev(([ti]) => { const rs = __dbg.W.roadSpot(__dbg.me.x, __dbg.me.z, 5, 60); if (rs) { __dbg.me.x = rs.x; __dbg.me.z = rs.z; __dbg.cam(rs.h || 0, 0.2); } const v = __h.car(ti); __h.seat(v); return { name: v.T.name, in: __dbg.me.veh === v, rs: !!rs }; }, [ti]);
    await wait(800);
    await ev(([x, z, sp]) => __bot.driveTo(x, z, { speed: sp, reach: 40 }), [Bt.x, Bt.z, sp]);
    const r = await arrive(150000);
    const st = await ev(() => { const v = __dbg.me.veh; return v ? { hp: Math.round(v.hp), y: +v.y.toFixed(1), gy: +__dbg.W.groundHeight(v.x, v.z).toFixed(1), upset: !!v.upset, flat: !!v.flat } : { out: true, dead: __dbg.me.dead, hp: __dbg.me.hp }; });
    log('leg', r0, r, st);
    if (await ev(() => __dbg.me.dead)) { await until(() => !__dbg.me.dead, 40000); await wait(3000); }
    await ev(() => { __bot.stop(); __ev('if (me.veh) ejectMe()'); });
    await wait(500);
  }
  // boat on the river
  await tag('boat');
  await tp(-40, 330, true); // mid-river south of downtown Davenport?
  log('boat start', await ev(() => ({ land: __dbg.W.isLand(__dbg.me.x, __dbg.me.z), p: [__dbg.me.x, __dbg.me.z], swim: __dbg.me.swim })));
  // find water near
  const wspot = await ev(() => { const W = __dbg.W, me = __dbg.me; for (let r = 0; r < 1500; r += 40) for (let a = 0; a < 6.28; a += 0.4) { const x = me.x + Math.sin(a) * r, z = me.z + Math.cos(a) * r; let ok = true; for (let k = 0; k < 6.28; k += 0.8) if (W.isLand(x + Math.sin(k) * 60, z + Math.cos(k) * 60)) ok = false; if (ok && !W.isLand(x, z)) return { x, z }; } return null; });
  log('water', wspot);
  if (wspot) {
    for (const ti of [8, 52, 53]) {
      await tp(wspot.x, wspot.z, true);
      await ev(([ti]) => { const v = __h.car(ti); v.x = __dbg.me.x + 4; v.z = __dbg.me.z; __h.seat(v); }, [ti]);
      await wait(1000);
      // run west then east along the river 1.2 km each way (direct)
      for (const dx of [-900, 900, 0]) {
        const tgt = await ev(([wx, wz, dx]) => { const W = __dbg.W; let x = wx + dx, z = wz; for (let k = 0; k < 40 && W.isLand(x, z); k++) z += 15; return [x, z]; }, [wspot.x, wspot.z, dx]);
        await ev(([x, z]) => __bot.driveTo(x, z, { speed: 30, direct: true, reach: 30 }), tgt);
        const r = await arrive(70000);
        log('boat leg', ti, dx, r, await ev(() => { const v = __dbg.me.veh; return v ? { y: +v.y.toFixed(2), land: __dbg.W.isLand(v.x, v.z), hp: Math.round(v.hp) } : { out: 1, swim: __dbg.me.swim, dead: __dbg.me.dead }; }));
      }
      await ev(() => { __bot.stop(); __ev('if (me.veh) ejectMe()'); });
      await wait(3000);
      log('after boat exit', await ev(() => ({ swim: __dbg.me.swim, y: __dbg.me.y, hp: __dbg.me.hp })));
    }
  }
  // helicopter: Davenport -> Moline and land
  await tag('heli');
  const D0 = T('Davenport'), M0 = T('Moline');
  await tp(D0.x, D0.z, false);
  for (const ti of [9, 88]) {
    await ev(([ti]) => { const v = __h.car(ti); __h.seat(v); }, [ti]); await wait(1000);
    await ev(([x, z]) => __bot.flyTo(x, z, 70), ti === 9 ? [M0.x, M0.z] : [D0.x, D0.z]);
    const r = await arrive(180000);
    await until(() => !__dbg.me.veh || !(__dbg.me.veh.alt > 1.5) || __dbg.me.dead, 60000);
    log('heli', ti, r, await ev(() => { const v = __dbg.me.veh; return v ? { alt: v.alt, y: +v.y.toFixed(1), gy: +__dbg.W.groundHeight(v.x, v.z).toFixed(1), hp: Math.round(v.hp), crash: !!v.crash } : { out: 1, dead: __dbg.me.dead }; }));
    if (await ev(() => __dbg.me.dead)) { await until(() => !__dbg.me.dead, 40000); await wait(3000); }
    await ev(() => { __bot.stop(); __ev('if (me.veh) ejectMe()'); }); await wait(1500);
  }
  // plane: from the airport
  await tag('plane');
  const ap = await ev(() => { const W = __dbg.W; const a = (W.places.airports || [])[0] || W.places.airport; return a ? { x: a.x, z: a.z } : null; });
  log('airport', ap);
  for (const ti of [23, 26]) {
    await tp(D0.x, D0.z, false);
    await ev(([ti]) => { const rs = __dbg.W.roadSpot(__dbg.me.x, __dbg.me.z, 5, 60); const v = __h.car(ti); if (rs) { v.x = rs.x; v.z = rs.z; v.h = rs.h ?? v.h; } __h.seat(v); }, [ti]); await wait(1000);
    await ev(([x, z]) => __bot.planeTo(x, z, 150), [M0.x, M0.z]);
    const r = await arrive(120000);
    log('plane', ti, r, await ev(() => { const v = __dbg.me.veh; return v ? { air: v.air, y: +v.y.toFixed(1), sp: +v.speed.toFixed(1), hp: Math.round(v.hp) } : { out: 1, dead: __dbg.me.dead }; }));
    // bail out and parachute
    if (await ev(() => !!__dbg.me.veh && !__dbg.me.dead)) { await ev(() => { __bot.stop(); __dbg.toggleVehicle(); }); await wait(2500); await api.key('Space'); const landed = await until(() => !__dbg.me.sky && !__ev('me.rag') && !__dbg.me.ch.rag, 90000); log('bail', { landed }, await ev(() => ({ y: +__dbg.me.y.toFixed(1), gy: +__dbg.W.groundHeight(__dbg.me.x, __dbg.me.z).toFixed(1), hp: __dbg.me.hp, dead: __dbg.me.dead, sky: !!__dbg.me.sky }))); }
    if (await ev(() => __dbg.me.dead)) { await until(() => !__dbg.me.dead, 40000); await wait(3000); }
  }
  await wait(5000);
};
