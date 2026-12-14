const lib = require('./lib.cjs');
module.exports = async (api) => {
  await lib.install(api);
  const { ev, E, log, wait, tag, until, arrive, tp, flag } = api;
  const towns = await ev(() => __dbg.W.places.towns.map((t) => ({ id: t.name, x: Math.round(t.x), z: Math.round(t.z) })));
  const T = (n) => towns.find((t) => t.id === n);
  const alive = async () => { if (await ev(() => __dbg.me.dead || __ev('respawning'))) { const ok = await until(() => !__dbg.me.dead && !__ev('respawning') && document.getElementById('loader').hidden, 60000); if (!ok) flag('respawn never finished'); await wait(2500); } };
  // can I walk? try 4 directions for 1.2 s each, expect > 1.5 m of movement in some direction
  const canMove = async () => { let best = 0; for (const a of [0, 1.57, 3.14, 4.71]) { const p0 = await ev((a) => { __dbg.cam(a, 0.2); __dbg.keys.add('KeyW'); return [__dbg.me.x, __dbg.me.z]; }, a); await wait(1200); const p1 = await ev(() => { __dbg.keys.delete('KeyW'); return [__dbg.me.x, __dbg.me.z]; }); best = Math.max(best, Math.hypot(p1[0] - p0[0], p1[1] - p0[1])); if (best > 1.5) break; } return +best.toFixed(1); };

  const SECT = process.env.SECT || 'ABCD';
  if (SECT.includes('A')) {
  // ---- A: in and out
  let nExit = 0, badExit = 0;
  for (const tn of ['Davenport', 'Moline', 'Rock Island', 'Geneseo']) {
    await tag('exits ' + tn);
    await tp(T(tn).x, T(tn).z, false); await wait(3000);
    for (let i = 0; i < 14; i++) {
      // a spot right against a wall: walk a ray out from me until it enters a walled footprint
      const spot = await ev((i) => { const W = __dbg.W, me = __dbg.me; for (let k = 0; k < 40; k++) { const a = Math.random() * 6.28, dx = Math.sin(a), dz = Math.cos(a); for (let d = 3; d < 90; d += 0.5) { const x = me.x + dx * d, z = me.z + dz * d, gy = W.groundHeight(x, z); if (W.walledAt(x, z) > gy + 1) { if (d < 6) break; return { x: x - dx * (1.2 + (i % 3) * 0.4), z: z - dz * (1.2 + (i % 3) * 0.4), a, d }; } } } return null; }, i);
      if (!spot) { log('no wall spot'); break; }
      const ti = [0, 12, 4, 3, 32, 11, 7][i % 7];
      // the car parallel to the wall (driver's door toward or away from it), or nose in
      const r = await ev(([s, ti, i]) => { const D = __dbg, me = D.me; const v = __h.car(ti); const h = i % 3 === 0 ? s.a : i % 3 === 1 ? s.a + Math.PI / 2 : s.a - Math.PI / 2; v.x = s.x; v.z = s.z; v.h = h; v.y = D.W.groundHeight(v.x, v.z); __h.seat(v); window.__lv = v; return { name: v.T.name }; }, [spot, ti, i]);
      await wait(1500);
      await ev(() => __dbg.toggleVehicle()); // the normal way out
      const out = await until(() => !__dbg.me.veh && !__ev('me.exitStep') && !__ev('me.exitT > 0'), 8000);
      await wait(600);
      const st = await ev(() => { const D = __dbg, me = D.me, W = D.W, gy = W.groundHeight(me.x, me.z); return { inWall: __h.inWall(), y: +(me.y - gy).toFixed(1), stand: W.canStand(me.x, me.z, me.y), d: +Math.hypot(me.x - __lv.x, me.z - __lv.z).toFixed(1), p: [+me.x.toFixed(1), +me.z.toFixed(1)], inVeh: !!me.veh }; });
      const mv = out ? await canMove() : -1; nExit++;
      const st2 = await ev(() => ({ inWall: __h.inWall() }));
      if (!out || st.inWall || st2.inWall || mv < 1.5 || st.d > 12) { badExit++; flag('bad car exit', JSON.stringify({ tn, i, r, out, st, mv, st2 })); await api.shot('badexit_' + tn + i); }
      // and back in the normal way: walk to the door, E
      const back = await ev(() => { const D = __dbg, me = D.me; D.toggleVehicle(); return !!__ev('me.enter'); });
      let inAgain = false;
      if (back) inAgain = await until(() => __dbg.me.veh === __lv, 12000);
      if (!inAgain) { const st3 = await ev(() => ({ enter: __ev('me.enter && me.enter.phase'), d: +Math.hypot(__dbg.me.x - __lv.x, __dbg.me.z - __lv.z).toFixed(1), locked: __lv.locked, hot: __ev('!!me.veh') })); if (st3.d < 4) flag('could not get back in', JSON.stringify({ tn, i, r, st3 })); await ev(() => __ev('cancelEnter()')); }
      else { await ev(() => __ev('ejectMe()')); }
      await ev(() => { const v = __lv; __ev('0'); v.keep = false; const i = __dbg.vehicles.indexOf(v); if (i >= 0) { __dbg.vehicles.splice(i, 1); __dbg.scene.remove(v.mesh); __ev('vehById').delete(v.id); } });
      await alive();
    }
  }
  log('exits', { nExit, badExit });

  // ---- A2: real parked cars: walk up, E, break in / hotwire, drive 5 s, get out ----
  await tag('parked cars');
  await tp(T('Davenport').x, T('Davenport').z, false); await wait(4000);
  let got = 0, tried = 0;
  for (let i = 0; i < 12; i++) {
    const c = await ev(() => { const D = __dbg, me = D.me; const l = D.vehicles.filter((v) => v.mode === 'parked' && !v.tried && Math.hypot(v.x - me.x, v.z - me.z) < 120).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z)); const v = l[0]; if (!v) return null; v.tried = true; window.__pv = v; return { x: v.x + Math.cos(v.h) * (v.T.wid / 2 + 0.5), z: v.z - Math.sin(v.h) * (v.T.wid / 2 + 0.5), name: v.T.name, locked: !!v.locked }; });
    if (!c) break; tried++;
    await ev(([x, z]) => __bot.walkTo(x, z, true, 0.5), [c.x, c.z]); const w = await arrive(40000);
    await api.key('KeyE'); let inside = await until(() => !!__dbg.me.veh, 15000);
    if (!inside) { await api.key('KeyE'); inside = await until(() => !!__dbg.me.veh, 15000); }
    if (inside) { got++; await ev(() => __dbg.keys.add('KeyW')); await wait(5000); await ev(() => __dbg.keys.delete('KeyW')); await ev(() => __dbg.keys.add('Space')); await wait(2000); await ev(() => __dbg.keys.delete('Space')); await api.key('KeyE'); const out = await until(() => !__dbg.me.veh, 10000); if (!out) flag('stuck in car (E does not get out)', JSON.stringify(c)); await wait(1000); const mv = await canMove(); if (mv < 1.5) flag('cannot move after exit', JSON.stringify(c)); }
    else log('not in', c, w, await ev(() => ({ enter: __ev('me.enter && me.enter.phase'), d: Math.hypot(__dbg.me.x - __pv.x, __dbg.me.z - __pv.z), stars: __dbg.wanted.stars })));
    await ev(() => { __ev('resetWanted()'); }); await alive();
  }
  log('parked', { tried, got });
  }
  if (SECT.includes('B')) {

  // ---- B: fights ----
  for (const [tn, wpn] of [['Davenport', 0], ['Rock Island', 1], ['Moline', 2], ['Bettendorf', 4]]) {
    await tag('fight ' + tn + ' w' + wpn);
    await tp(T(tn).x, T(tn).z, false); await wait(5000);
    await ev((w) => { __ev('me.owned.add(' + w + '); selectWeapon(' + w + '); ammoOf(' + w + ').mag = 30; ammoOf(' + w + ').res = 300; me.hp = 100; me.shield = 0; locked = true'); }, wpn);
    const t0 = Date.now(); let hits = 0;
    while (Date.now() - t0 < 75000) {
      const tg = await ev(() => { const D = __dbg, me = D.me; const l = D.walkers.filter((w) => !w.dead && w.mode !== 'net' && Math.hypot(w.x - me.x, w.z - me.z) < 70).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z)); const w = l[0]; if (!w) return null; window.__tw = w; return { x: w.x, z: w.z, d: Math.hypot(w.x - me.x, w.z - me.z), mode: w.mode }; });
      if (!tg) { await wait(2000); continue; }
      if (wpn < 2) { // melee: run up and swing
        if (tg.d > 1.6) { await ev(([x, z]) => __bot.walkTo(x, z, true, 1.3), [tg.x, tg.z]); await wait(1200); }
        await ev(() => { __bot.stop(); const me = __dbg.me; __dbg.cam(Math.atan2(__tw.x - me.x, __tw.z - me.z), 0.1); __ev('mouseDown = true; clicked = true; clickAt = performance.now()'); }); await wait(350); await ev(() => __ev('mouseDown = false')); hits++;
      } else { // guns: face and fire
        await ev(() => { const me = __dbg.me; __dbg.cam(Math.atan2(__tw.x - me.x, __tw.z - me.z), 0.05); __ev('aiming = true; mouseDown = true; clicked = true; clickAt = performance.now()'); }); await wait(500); await ev(() => __ev('mouseDown = false; aiming = false')); hits++;
      }
      if (await ev(() => __dbg.me.dead)) { log('died in fight'); await alive(); break; }
    }
    log('fight', tn, { hits }, await ev(() => ({ hp: Math.round(__dbg.me.hp), stars: __dbg.wanted.stars, walkers: __dbg.walkers.length, dead: __dbg.walkers.filter((w) => w.dead).length, cops: __dbg.police.cops.size })));
    await ev(() => __ev('mouseDown = false; aiming = false; locked = false'));
  }

  }
  if (SECT.includes('C')) {
  // ---- C: wanted levels on foot: 1 star standing still = busted; 2..5 = run, then die ----
  await tag('busted at 1 star');
  await ev(() => __ev('resetWanted()')); await alive();
  await tp(T('Davenport').x, T('Davenport').z, false); await wait(3000);
  await ev(() => { __ev('selectWeapon(0)'); __dbg.wanted.stars = 1; __dbg.wanted.lk = { x: __dbg.me.x, z: __dbg.me.z }; __dbg.wanted.search = true; });
  const busted = await until(() => __ev('!!me.busted') || __ev('respawning'), 150000);
  log('busted?', busted, await ev(() => ({ stars: __dbg.wanted.stars, cops: __dbg.police.cops.size, hp: __dbg.me.hp })));
  if (busted) { const ok = await until(() => !__ev('respawning') && document.getElementById('loader').hidden && !__ev('me.busted'), 60000); if (!ok) flag('bust never finished', await ev(() => JSON.stringify({ resp: __ev('respawning'), busted: __ev('me.busted'), loader: document.getElementById('loader').hidden }))); await wait(3000); const mv = await canMove(); if (mv < 1.5) flag('cannot move after bust', '' + mv); }
  for (const stars of [2, 3, 4, 5]) {
    await tag('on foot ' + stars + ' stars');
    await ev(() => __ev('resetWanted()')); await alive();
    const tn = ['Moline', 'Rock Island', 'Bettendorf', 'Davenport'][stars - 2];
    await tp(T(tn).x, T(tn).z, false); await wait(3000);
    await ev((s) => { __ev('me.hp = 100; me.armor = 100; me.shield = 0; selectWeapon(2); ammoOf(2).res = 300; locked = true'); __dbg.wanted.stars = s; __dbg.wanted.lk = { x: __dbg.me.x, z: __dbg.me.z }; __dbg.wanted.search = true; }, stars);
    // run round the block for 50 s keeping the stars, shooting at cops now and then
    const t0 = Date.now(); let peak = 0;
    while (Date.now() - t0 < 60000 && !(await ev(() => __dbg.me.dead || __ev('respawning')))) {
      const p = await ev(() => { const me = __dbg.me, rs = __dbg.W.sidewalkSpot({ x: me.x, z: me.z, r: 60 }); return rs ? [rs.x, rs.z] : [me.x + 20, me.z]; });
      await ev(([x, z]) => __bot.walkTo(x, z, true, 2), p); await wait(4500);
      await ev(() => { __bot.stop(); const me = __dbg.me; let best = null, bd = 60; for (const u of __dbg.police.cops.values()) { const P = __dbg.police.posOf(u); const d = Math.hypot(P.x - me.x, P.z - me.z); if (d < bd && !__dbg.police.isDown(u)) { bd = d; best = P; } } if (best) { __dbg.cam(Math.atan2(best.x - me.x, best.z - me.z), 0.02); __ev('aiming = true; mouseDown = true; clicked = true; clickAt = performance.now() - 300'); } }); await wait(1500); await ev(() => __ev('mouseDown = false; aiming = false'));
      peak = Math.max(peak, await ev((s) => { if (__dbg.wanted.stars < s) { __dbg.wanted.stars = s; } __dbg.wanted.searchT = 0; return __dbg.police.cops.size; }, stars));
    }
    await ev(() => { __bot.stop(); __ev('locked = false'); });
    const died = await until(() => __dbg.me.dead || __ev('respawning') || __ev('!!me.busted'), 90000); // stand there: they shoot / arrest
    log('stars', stars, { peak, died }, await ev(() => ({ hp: Math.round(__dbg.me.hp), cops: __dbg.police.cops.size, busted: __ev('!!me.busted') })));
    await alive(); await wait(2000);
    const mv = await canMove(); if (mv < 1.5) flag('cannot move after respawn', stars + ' ' + mv);
    log('after respawn', await ev(() => ({ stars: __dbg.wanted.stars, cops: __dbg.police.cops.size, open: __sample().open })));
    await wait(20000);
    log('cops 20 s later', await ev(() => __dbg.police.cops.size));
  }

  }
  if (SECT.includes('D')) {
  // ---- D: driving chases
  for (const [stars, ti, a, b] of [[2, 0, 'Davenport', 'Bettendorf'], [3, 1, 'Moline', 'East Moline'], [4, 4, 'Rock Island', 'Milan'], [5, 32, 'Bettendorf', 'Davenport']]) {
    await tag('chase ' + stars + ' stars in ' + ti);
    await ev(() => __ev('resetWanted()')); await alive();
    await tp(T(a).x, T(a).z, false); await wait(3000);
    await ev(([ti, s]) => { const rs = __dbg.W.roadSpot(__dbg.me.x, __dbg.me.z, 5, 60); if (rs) { __dbg.me.x = rs.x; __dbg.me.z = rs.z; } const v = __h.car(ti); __h.seat(v); __ev('me.hp = 100; me.armor = 100'); __dbg.wanted.stars = s; __dbg.wanted.lk = { x: __dbg.me.x, z: __dbg.me.z }; __dbg.wanted.search = false; }, [ti, stars]);
    await ev(([x, z]) => __bot.driveTo(x, z, { speed: 30, reach: 40 }), [T(b).x, T(b).z]);
    const t0 = Date.now(); let peak = 0;
    while (Date.now() - t0 < 100000 && !(await ev(() => __dbg.me.dead || __ev('respawning') || !__dbg.me.veh || __bot.arrived))) { await wait(4000); peak = Math.max(peak, await ev((s) => { if (__dbg.wanted.stars < s) __dbg.wanted.stars = s; return __dbg.police.cops.size; }, stars)); }
    log('chase', stars, { peak }, await ev(() => ({ dead: __dbg.me.dead, inVeh: !!__dbg.me.veh, vhp: __dbg.me.veh && Math.round(__dbg.me.veh.hp), cops: __dbg.police.cops.size, stars: __dbg.wanted.stars, bot: __bot.notes.splice(0) })));
    // now lose them: keep driving without topping the stars up (up to 3 min)
    if (await ev(() => !__dbg.me.dead && !!__dbg.me.veh)) { await ev(([x, z]) => __bot.driveTo(x, z, { speed: 34, reach: 40 }), [T(a).x, T(a).z]); const lost = await until(() => __dbg.wanted.stars === 0 || __dbg.me.dead || __ev('respawning'), 200000); log('lost them?', lost, await ev(() => ({ stars: __dbg.wanted.stars, dead: __dbg.me.dead, searchT: __dbg.wanted.searchT, cops: __dbg.police.cops.size }))); }
    await ev(() => __bot.stop()); await alive();
    await ev(() => __ev('resetWanted(); if (me.veh) ejectMe()'));
    await wait(30000);
    log('cops 30 s after', await ev(() => ({ cops: __dbg.police.cops.size, kinds: [...__dbg.police.cops.values()].map((u) => u.kind + (u.state ? ':' + u.state : '')).join(' ') })));
  }
  }
  await wait(5000);
};
