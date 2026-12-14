const lib = require('./lib.cjs');
module.exports = async (api) => {
  await lib.install(api);
  const { ev, E, log, wait, tag, until, arrive, tp, flag, key } = api;
  const alive = async () => { if (await ev(() => __dbg.me.dead || __ev('respawning'))) { const ok = await until(() => !__dbg.me.dead && !__ev('respawning') && document.getElementById('loader').hidden, 60000); if (!ok) flag('respawn never finished'); await wait(2500); } };
  const canMove = async () => { let best = 0; for (const a of [0, 1.57, 3.14, 4.71]) { const p0 = await ev((a) => { __dbg.cam(a, 0.2); __dbg.keys.add('KeyW'); return [__dbg.me.x, __dbg.me.z]; }, a); await wait(1200); const p1 = await ev(() => { __dbg.keys.delete('KeyW'); return [__dbg.me.x, __dbg.me.z]; }); best = Math.max(best, Math.hypot(p1[0] - p0[0], p1[1] - p0[1])); if (best > 1.5) break; } return +best.toFixed(1); };
  const state = () => ev(() => { const me = __dbg.me, R = __dbg.interior.room; return { p: [+me.x.toFixed(1), +me.y.toFixed(1), +me.z.toFixed(1)], gy: +__dbg.W.groundHeight(me.x, me.z).toFixed(1), room: R ? R.kind || R.part || 'room' : '', shop: __ev('shopOpen'), paused: __ev('paused'), open: __sample().open, fade: document.getElementById('fade')?.style.opacity }; });
  await ev(() => __ev('eco.cash = 5e6; me.shield = 0'));

  // ---- phone: every app, keys only ----
  await tag('phone');
  for (let round = 0; round < (process.env.SKIP ? 0 : 3); round++) for (let app = 0; app < 8; app++) {
    await key('ArrowUp'); await wait(500);
    if (!(await ev(() => __ev('phone.isOpen()')))) { flag('phone did not open', JSON.stringify(await state())); continue; }
    // home grid: go to top-left then step to the app
    await key('ArrowUp'); await key('ArrowLeft'); await key('ArrowLeft'); await key('ArrowLeft');
    for (let k = 0; k < app % 4; k++) await key('ArrowRight');
    if (app >= 4) await key('ArrowDown');
    await key('Enter'); await wait(700);
    for (let k = 0; k < 2 + round; k++) { await key(k % 2 ? 'Enter' : 'ArrowDown'); await wait(350); }
    await wait(400);
    // back out: Escape until everything is shut
    for (let k = 0; k < 10 && (await ev(() => __ev('phone.isOpen()') || __ev('paused') || __ev('shopOpen'))); k++) { await key('Escape'); await wait(350); if (await ev(() => __ev('paused') && !__ev('phone.isOpen()'))) { await ev(() => __ev('closePause()')); } }
    const s = await state();
    if (await ev(() => __ev('phone.isOpen()'))) { flag('phone stuck open', 'app ' + app + ' ' + JSON.stringify(s)); await api.shot('phone_stuck' + app); await ev(() => { for (let i = 0; i < 12; i++) __ev('phone.key({ key: "Backspace" })'); }); }
    if (s.open.length || s.paused) { flag('something left open after phone app ' + app, JSON.stringify(s)); await ev(() => __ev('closePause()')); }
    await ev(() => __ev('if (wanted.stars) resetWanted()'));
    if (await ev(() => !!__dbg.me.veh)) await ev(() => __ev('ejectMe()'));
  }
  const mvp = await canMove(); if (mvp < 1.5) flag('cannot move after phone', '' + mvp);

  // ---- walk-in stores ----
  const stores = await ev(() => __ev('stores').map((s, i) => ({ i, kind: s.kind, name: s.name, x: s.x, z: s.z, cx: s.cx, cz: s.cz, face: s.face, w: !!s.w, hall: !!s.hall, counter: !!s.counter })));
  log('stores', stores.length, JSON.stringify(stores.reduce((m, s) => { const k = s.kind + (s.w ? ':w' : s.hall ? ':hall' : s.counter ? ':ctr' : ''); m[k] = (m[k] || 0) + 1; return m; }, {})));
  const pickN = (kind, n) => { const l = stores.filter((s) => s.kind === kind && s.w); const out = []; for (let i = 0; i < n && l.length; i++) out.push(l.splice(Math.floor(l.length * (i + 0.37) / n) % l.length, 1)[0]); return out; };
  for (const s of process.env.SKIP ? [] : [...pickN('rob', 5), ...pickN('bar', 4), ...pickN('guns', 3), ...pickN('clothes', 3), ...pickN('furniture', 2)]) {
    await tag('store ' + s.kind + ' ' + s.name);
    await alive();
    const ox = s.x - Math.sin(s.face) * 3, oz = s.z - Math.cos(s.face) * 3;
    await tp(ox, oz, true);
    await until((i) => !!__ev('stores')[i].room, 20000, s.i);
    await ev(([x, z]) => __bot.walkTo(x, z, false, 1.5), [s.cx, s.cz]);
    const w = await arrive(25000);
    let st = await state();
    if (!st.room) { flag('walked at a store but never got inside', JSON.stringify({ s: s.name, kind: s.kind, w, st })); await api.shot('store_noentry_' + s.i); continue; }
    // to the counter and E
    const c = await ev(() => { const R = __dbg.interior.room, c = R.counter; if (!c) return null; if (c.seg) { const lx = (c.seg[0] + c.seg[1]) / 2, lz = c.seg[2]; return { x: R.x + lx * R.cs + lz * R.sn, z: R.z - lx * R.sn + lz * R.cs }; } return { x: c.x, z: c.z }; });
    if (c) { await ev(([x, z]) => __bot.walkTo(x, z, false, 1.6), [c.x, c.z]); await arrive(15000); }
    await ev(() => __ev('selectWeapon(0)'));
    await key('KeyE'); await wait(900);
    st = await state();
    const menuOpened = st.shop || st.open.length > 0;
    if (!menuOpened && s.kind !== 'bar') log('no counter menu', s.name, st, await ev(() => ({ near: __ev('interior.nearCounter(me.x, me.z)'), clerk: !!__dbg.interior.room?.clerk })));
    if (st.shop) { await key('ArrowDown'); await key('Enter'); await wait(1500); await key('Escape'); await wait(600); }
    for (let k = 0; k < 6 && (await ev(() => __ev('shopOpen') || __ev('paused') || __ev('minigames.isOpen()'))); k++) { await key('Escape'); await wait(500); }
    st = await state(); if (st.shop || st.paused) { flag('store menu would not close', JSON.stringify({ s: s.name, st })); await ev(() => __ev('closeShop(); closePause()')); }
    // rob the first two corner stores and a bar: pistol out, E at the counter
    if ((s.kind === 'rob' || s.kind === 'bar') && s.i % 2 === 0) {
      await ev(() => __ev('selectWeapon(2); ammoOf(2).mag = 12')); await key('KeyE'); await wait(1000);
      const robbed = await until(() => __ev('eco.robbed') > (window.__rob || 0) || !__dbg.interior.room, 45000);
      log('robbery', s.name, robbed, await ev(() => { const r = __ev('eco.robbed'); window.__rob = r; return { robbed: r, stars: __dbg.wanted.stars, prog: __dbg.interior.room?.store.progress }; }));
      await ev(() => __ev('selectWeapon(0)'));
    }
    // walk back out of the door
    await ev(([x, z]) => __bot.walkTo(x, z, false, 1.2), [ox, oz]);
    const w2 = await arrive(30000);
    st = await state();
    if (st.room) { flag('could not walk out of a store', JSON.stringify({ s: s.name, kind: s.kind, w2, st })); await api.shot('store_noexit_' + s.i); }
    await ev(() => __ev('resetWanted()'));
  }

  // ---- bar: drink until passing out ----
  // ---- casino ----
  const cas = stores.filter((s) => s.kind === 'casino');
  log('casinos', cas.map((c) => c.name + (c.hall ? ' hall' : '')));
  for (const s of cas.filter((c) => !c.hall).slice(0, 2)) {
    await tag('casino ' + s.name);
    await tp(s.x, s.z, true); await wait(1500);
    await key('KeyE'); const inn = await until(() => !!__dbg.interior.room, 8000);
    let st = await state();
    if (!inn) { flag('casino E did nothing', JSON.stringify({ s, st })); continue; }
    // every spot in the room: walk to it, E, play a bit, Esc
    const spots = await ev(() => (__dbg.interior.room.spots || []).map((p) => ({ x: p.x, z: p.z, act: p.act })));
    log('casino spots', spots.length, [...new Set(spots.map((p) => p.act))]);
    const seen = new Set();
    for (const p of spots) { if (seen.has(p.act)) continue; seen.add(p.act);
      await ev(([x, z]) => __bot.walkTo(x, z, false, 1.0), [p.x, p.z]); await arrive(15000);
      await key('KeyE'); await wait(1200);
      const mg = await ev(() => __ev('minigames.isOpen()'));
      for (let k = 0; k < 4; k++) { await key(k % 2 ? 'Space' : 'Enter'); await wait(800); }
      await wait(1500);
      for (let k = 0; k < 6 && (await ev(() => __ev('minigames.isOpen()') || __ev('shopOpen') || __ev('paused'))); k++) { await key('Escape'); await wait(600); }
      st = await state(); log('casino', p.act, { mg }, st.open);
      if (await ev(() => __ev('minigames.isOpen()'))) { flag('minigame would not close ' + p.act, JSON.stringify(st)); await ev(() => __ev('minigames.close()')); }
      if (st.paused) await ev(() => __ev('closePause()'));
      await ev(() => __ev('if (me.sitAt) standUp_()'));
    }
    const ex = await ev(() => __dbg.interior.room?.exit);
    if (ex) { await ev(([x, z]) => __bot.walkTo(x, z, false, 1.2), [ex.x, ex.z]); await arrive(20000); await key('KeyE'); }
    const out = await until(() => !__dbg.interior.room, 8000); await wait(800);
    st = await state(); if (!out) flag('could not leave the casino', JSON.stringify(st)); else { const mv = await canMove(); if (mv < 1.5 || Math.abs(st.p[1] - st.gy) > 1.5) flag('stuck after leaving the casino', JSON.stringify({ st, mv })); }
  }

  // ---- property: buy, walk in, wander, garage, store a car, drive out ----
  const props = await ev(() => { const P = __ev('property'); return P.list.map((p) => ({ id: p.id, tier: p.tier, x: p.x, z: p.z, slots: p.slots, price: p.price, town: p.town })); });
  log('props', props.length, JSON.stringify(props.reduce((m, p) => { m[p.tier] = (m[p.tier] || 0) + 1; return m; }, {})));
  const tiers = [...new Set(props.map((p) => p.tier))];
  for (const tier of tiers) for (const p of props.filter((q) => q.tier === tier).filter((q, i, l) => i === 0 || i === Math.floor(l.length / 2))) {
    await tag('property ' + tier + ' ' + p.id);
    await alive();
    await tp(p.x, p.z, false); await wait(2500);
    const b = await ev((id) => { const P = __ev('property'), p = P.byId.get(id); window.__p = p; __ev('eco.cash = 5e6'); const ok = P.isOwned(id) || P.buy(p, (n) => __ev('spend(' + n + ')')); const o = P.doorOut(p); __dbg.me.x = o.x; __dbg.me.z = o.z; __dbg.me.y = o.y; return { ok, home: P.hasHome(p), gar: P.hasGarage(p), hangar: P.isHangar(p), door: !!P.doorNear(o.x, o.z, 4) }; }, p.id);
    await wait(1500);
    for (const part of [b.home && 'home', b.gar && 'garage'].filter(Boolean)) {
      await ev((part) => __ev('walkIn(__p, "' + part + '")'), part);
      const inn = await until((part) => __dbg.interior.room?.prop === __p && !__ev('propcut.active()') && document.getElementById('fade').style.opacity !== '1', 25000, part);
      let st = await state();
      if (!inn) { flag('walking into my place never finished', JSON.stringify({ p, part, b, st, cut: await ev(() => __ev('propcut.active()')) })); await api.shot('prop_in_' + p.id); await ev(() => __ev('if (!interior.room) enterHome(__p, "' + 'home' + '", -1, true)')); }
      await wait(800);
      // wander inside: 6 random spots in the room; I must stay in the room and above its floor
      const R = await ev(() => { const R = __dbg.interior.room; return R ? { x: R.x, z: R.z, w: R.w, d: R.d, y: R.y, cs: R.cs, sn: R.sn } : null; });
      if (R) for (let k = 0; k < 6; k++) { const lx = (Math.random() - 0.5) * (R.w - 1.5), lz = (Math.random() - 0.5) * (R.d - 1.5); await ev(([x, z, run]) => __bot.walkTo(x, z, run, 0.8), [R.x + lx * R.cs + lz * R.sn, R.z - lx * R.sn + lz * R.cs, k % 2 === 0]); await arrive(7000); const q = await ev(() => ({ y: __dbg.me.y, room: !!__dbg.interior.room, ry: __dbg.interior.room?.y })); if (!q.room || q.y < q.ry - 1) { flag('fell out of my own place', JSON.stringify({ p, part, q })); break; } }
      await ev(() => __bot.stop());
      // the exit menu and each menu spot: E, Esc
      await key('KeyE'); await wait(700); for (let k = 0; k < 4 && (await ev(() => __ev('shopOpen') || __ev('paused'))); k++) { await key('Escape'); await wait(400); }
      await ev(() => __ev('if (shopOpen) closeShop(); if (paused) closePause()'));
      await ev(() => __ev('leaveHome()'));
      const out = await until(() => !__dbg.interior.room && !__ev('propcut.active()') && document.getElementById('fade').style.opacity !== '1', 25000);
      await wait(800); st = await state();
      const mv = out ? await canMove() : 0;
      if (!out || mv < 1.5 || Math.abs(st.p[1] - st.gy) > 2 || await ev(() => __h.inWall())) { flag('leaving my place went wrong', JSON.stringify({ p, part, out, mv, st, inWall: await ev(() => __h.inWall()) })); await api.shot('prop_out_' + p.id); await ev(() => __ev('outOfRoom()')); await tp(p.x, p.z, false); }
    }
    // store a car and drive it out
    if (b.gar && !b.hangar) {
      const pad = await ev(() => { const P = __ev('property'), a = P.apron(__p); const v = __h.car(1); v.x = a.x; v.z = a.z; v.h = a.h; v.y = __dbg.W.groundHeight(a.x, a.z); __h.seat(v); window.__gv = v; __ev('garage.claim?.(__gv)'); return { pad: !!P.padNear(v.x, v.z), storable: P.storable(v), personal: v.personal }; });
      await wait(1200);
      await key('KeyE'); await wait(800);
      const menu = await ev(() => __ev('shopOpen'));
      if (menu) { await key('Enter'); }
      const inn = await until(() => __dbg.interior.room?.prop === __p && !__ev('propcut.active()') && document.getElementById('fade').style.opacity !== '1', 30000);
      let st = await state();
      log('store car', p.id, pad, { menu, inn }, st.room, await ev(() => ({ veh: !!__dbg.me.veh, cars: __ev('garage.carsAt(__p.id).length') })));
      if (inn) {
        await wait(1000);
        const slot = await ev(() => __ev('garage.carsAt(__p.id)[0]?.i'));
        if (slot !== undefined && slot !== null) { await ev((s) => __ev('driveOut(__p, ' + s + ')'), slot); const out = await until(() => !__dbg.interior.room && !!__dbg.me.veh && !__ev('propcut.active()') && document.getElementById('fade').style.opacity !== '1', 30000); await wait(1000); st = await state(); const vs = await ev(() => { const v = __dbg.me.veh; return v ? { y: +(v.y - __dbg.W.groundHeight(v.x, v.z)).toFixed(1), wall: __dbg.W.walledAt(v.x, v.z) > v.y + 1 } : null; }); if (!out || !vs || Math.abs(vs.y) > 1.5 || vs.wall) { flag('driving out of my garage went wrong', JSON.stringify({ p, out, st, vs })); await api.shot('garage_out_' + p.id); } else { await ev(() => __dbg.keys.add('KeyW')); await wait(2500); await ev(() => __dbg.keys.delete('KeyW')); const sp = await ev(() => __dbg.me.veh ? Math.abs(__dbg.me.veh.speed) : -1); if (sp < 1) flag('car will not move after garage drive-out', JSON.stringify({ p, sp })); } }
      } else if (pad.pad && pad.storable) { flag('storing a car in my garage never finished', JSON.stringify({ p, pad, menu, st })); await api.shot('garage_in_' + p.id); }
      await ev(() => __ev('if (shopOpen) closeShop(); if (interior.room) outOfRoom(); if (me.veh) ejectMe()'));
    }
  }

  // ---- drive-in mod shops ----
  const shops = await ev(() => __ev('modshop.shops').map((s) => ({ i: s.i, name: s.name, x: s.x, z: s.z, nx: s.nx, nz: s.nz })));
  log('modshops', shops.length);
  let msOk = 0;
  for (const s of shops.filter((q, i) => i % 3 === 0)) {
    await tag('modshop ' + s.i + ' ' + s.name);
    await alive(); await ev(() => __ev('resetWanted()'));
    await tp(s.x + s.nx * 9, s.z + s.nz * 9, true);
    const built = await until((i) => !!__ev('modshop.shops')[i].door, 20000, s.i);
    const ti = [1, 11, 12, 0, 4][s.i % 5];
    await ev(([s, ti]) => { const v = __h.car(ti); const L = v.T.len / 2; v.x = s.x + s.nx * (L + 5); v.z = s.z + s.nz * (L + 5); v.h = Math.atan2(-s.nx, -s.nz); v.y = __dbg.W.groundHeight(v.x, v.z); __h.seat(v); window.__mv = v; __ev('garage.claim?.(__mv)'); }, [s, ti]);
    await wait(1000);
    await ev(() => __dbg.keys.add('KeyW')); await wait(700); await ev(() => __dbg.keys.delete('KeyW'));
    const began = await until(() => __ev('modshop.active()'), 8000);
    if (!began) { log('modshop did not take the car', s.name, { built }, await ev(() => ({ sp: __mv.speed, d: Math.hypot(__mv.x - __dbg.me.x, __mv.z - __dbg.me.z), inV: !!__dbg.me.veh }))); await ev(() => __ev('if (me.veh) ejectMe()')); continue; }
    const inShop = await until(() => __ev('shopOpen') || !__ev('modshop.active()'), 30000);
    let st = await state();
    if (!(await ev(() => __ev('shopOpen')))) { flag('mod shop drive-in never reached the menu', JSON.stringify({ s: s.name, st })); await api.shot('modshop_in_' + s.i); }
    await wait(1500);
    // browse a little, buy something, then leave
    for (const k of ['ArrowDown', 'Enter', 'ArrowDown', 'Enter', 'Escape', 'ArrowDown', 'ArrowDown', 'Enter', 'Escape']) { await key(k); await wait(350); }
    for (let k = 0; k < 8 && (await ev(() => __ev('shopOpen'))); k++) { await key('Escape'); await wait(600); }
    const done = await until(() => !__ev('modshop.active()') && !__ev('shopOpen') && !__ev('paused'), 40000);
    await wait(1000); st = await state();
    const vs = await ev(() => { const v = __dbg.me.veh; return v ? { y: +(v.y - __dbg.W.groundHeight(v.x, v.z)).toFixed(1), wall: __dbg.W.walledAt(v.x, v.z) > v.y + 1, d: +Math.hypot(v.x - __mv.x, v.z - __mv.z).toFixed(1) } : null; });
    if (!done || !vs || Math.abs(vs.y) > 1.5 || vs.wall || st.room) { flag('mod shop exit went wrong', JSON.stringify({ s: s.name, done, st, vs })); await api.shot('modshop_out_' + s.i); await ev(() => __ev('if (shopOpen) closeShop()')); }
    else { await ev(() => __dbg.keys.add('KeyW')); await wait(2500); await ev(() => __dbg.keys.delete('KeyW')); const sp = await ev(() => __dbg.me.veh ? Math.abs(__dbg.me.veh.speed) : -1); if (sp < 1) flag('car will not move after the mod shop', JSON.stringify({ s: s.name, sp, st })); else msOk++; }
    await ev(() => __ev('if (me.veh) ejectMe()')); await wait(500);
  }
  log('modshops ok', msOk);

  // ---- swimming ----
  await tag('swim');
  const D0 = { x: 163, z: 125 };
  for (let n = 0; n < 4; n++) {
    await alive();
    await tp(D0.x + n * 1400, D0.z, false);
    const shore = await ev(() => { const W = __dbg.W, me = __dbg.me; for (let r = 20; r < 2500; r += 15) for (let a = 0; a < 6.28; a += 0.3) { const x = me.x + Math.sin(a) * r, z = me.z + Math.cos(a) * r; if (!W.isLand(x, z) && !W.offMap(x, z)) { // step back to the last land point
          let lx = x, lz = z; for (let k = 0; k < 40 && !W.isLand(lx, lz); k++) { lx -= Math.sin(a) * 2; lz -= Math.cos(a) * 2; } return { wx: x + Math.sin(a) * 25, wz: z + Math.cos(a) * 25, lx: lx - Math.sin(a) * 6, lz: lz - Math.cos(a) * 6, a }; } } return null; });
    if (!shore) { log('no water found'); continue; }
    await tp(shore.wx, shore.wz, true); await wait(2500);
    let st = await ev(() => ({ swim: __dbg.me.swim, y: +__dbg.me.y.toFixed(2), land: __dbg.W.isLand(__dbg.me.x, __dbg.me.z) }));
    log('in water', st);
    if (!st.swim) { flag('in the water but not swimming', JSON.stringify(st)); continue; }
    // swim out, dive, hold it, come up, swim back to land and get out
    await ev(([x, z, a]) => __bot.walkTo(x + Math.sin(a) * 40, z + Math.cos(a) * 40, true, 3), [shore.wx, shore.wz, shore.a]); await arrive(20000);
    await ev(() => { __dbg.keys.add('KeyC'); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC', key: 'c' })); }); await wait(6000); await ev(() => { __dbg.keys.delete('KeyC'); });
    log('dived', await ev(() => ({ under: __ev('swim.under()'), breath: +__ev('swim.breath()').toFixed(2), y: +__dbg.me.y.toFixed(1), hp: __dbg.me.hp })));
    await ev(() => __dbg.keys.add('Space')); await wait(5000); await ev(() => __dbg.keys.delete('Space'));
    await ev(([x, z]) => __bot.walkTo(x, z, true, 2.5), [shore.lx, shore.lz]);
    const r = await arrive(90000);
    await wait(1500);
    st = await ev(() => ({ swim: __dbg.me.swim, y: +__dbg.me.y.toFixed(2), gy: +__dbg.W.groundHeight(__dbg.me.x, __dbg.me.z).toFixed(2), land: __dbg.W.isLand(__dbg.me.x, __dbg.me.z), hp: Math.round(__dbg.me.hp), dead: __dbg.me.dead, under: __ev('swim.under()') }));
    log('out of water?', r, st);
    if (st.swim && !st.dead) { flag('could not get out of the water', JSON.stringify({ shore, r, st })); await api.shot('swim_stuck' + n); }
  }
  await wait(4000);
};
