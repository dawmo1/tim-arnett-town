// in-page bot helpers for the soak scenarios
exports.install = async (api) => {
  await api.ev(() => {
    const D = __dbg, me = D.me, K = D.keys, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const B = window.__bot = { mode: null, stuck: 0, unstuck: 0, arrived: false, rev: 0, still: 0, notes: [], maxSp: 14,
      stop() { B.mode = null; for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'Space']) K.delete(k); },
      driveTo(x, z, o = {}) { B.stop(); B.tx = x; B.tz = z; B.arrived = false; B.direct = !!o.direct; B.maxSp = o.speed || 16; B.route = null; B.i = 0; B.mode = 'drive'; B.still = 0; B.rev = 0; B.reach = o.reach || 14;
        if (!B.direct) { try { B.route = D.W.route(me.x, me.z, x, z); } catch (e) { B.notes.push('route threw ' + e.message); } if (!B.route || B.route.length < 2) { B.route = [[x, z]]; } } else B.route = [[x, z]]; },
      walkTo(x, z, run = true, reach = 1.5) { B.stop(); B.tx = x; B.tz = z; B.run = run; B.arrived = false; B.mode = 'walk'; B.still = 0; B.reach = reach; B.lastP = [me.x, me.z]; },
      flyTo(x, z, alt = 60) { B.stop(); B.tx = x; B.tz = z; B.alt = alt; B.arrived = false; B.mode = 'heli'; },
      planeTo(x, z, alt = 120) { B.stop(); B.tx = x; B.tz = z; B.alt = alt; B.arrived = false; B.mode = 'plane'; },
      tick() {
        if (!B.mode || me.dead) return;
        const v = me.veh;
        if (B.mode === 'walk') {
          if (v) return;
          const dx = B.tx - me.x, dz = B.tz - me.z, d = Math.hypot(dx, dz);
          if (d < B.reach) { B.arrived = true; B.stop(); return; }
          D.cam(Math.atan2(dx, dz), 0.2); K.add('KeyW'); if (B.run) K.add('ShiftLeft');
          const mv = Math.hypot(me.x - B.lastP[0], me.z - B.lastP[1]); B.lastP = [me.x, me.z];
          B.still = mv < 0.01 ? B.still + 1 : 0; if (B.still > 80) { B.stuck++; B.still = 0; B.notes.push('walk stuck at ' + me.x.toFixed(0) + ',' + me.z.toFixed(0)); B.arrived = true; B.stop(); }
          return;
        }
        if (!v) { B.stop(); return; }
        if (B.mode === 'heli') {
          const dx = B.tx - v.x, dz = B.tz - v.z, d = Math.hypot(dx, dz), err = wrap(Math.atan2(dx, dz) - v.h);
          const gy = D.W.isLand(v.x, v.z) ? D.W.groundHeight(v.x, v.z) : D.W.WATER_Y, alt = v.y - gy;
          K.delete('KeyA'); K.delete('KeyD'); K.delete('KeyW'); K.delete('Space'); K.delete('ShiftLeft'); K.delete('KeyS');
          if (d < 40) { B.arrived = true; if (alt > 1.5) K.add('ShiftLeft'); else B.stop(); return; }
          if (alt < B.alt - 5) K.add('Space'); else if (alt > B.alt + 10) K.add('ShiftLeft');
          if (alt > 15) { if (err > 0.1) K.add('KeyA'); else if (err < -0.1) K.add('KeyD'); if (Math.abs(err) < 0.6) K.add('KeyW'); }
          return;
        }
        if (B.mode === 'plane') {
          const dx = B.tx - v.x, dz = B.tz - v.z, d = Math.hypot(dx, dz), err = wrap(Math.atan2(dx, dz) - v.h);
          const gy = D.W.isLand(v.x, v.z) ? D.W.groundHeight(v.x, v.z) : D.W.WATER_Y, alt = v.y - gy;
          K.delete('KeyA'); K.delete('KeyD'); K.delete('Space'); K.delete('ShiftLeft'); K.add('KeyW');
          if (d < 150) { B.arrived = true; }
          if ((v.speed || 0) > 30 && alt < B.alt - 10) K.add('Space'); else if (alt > B.alt + 20) K.add('ShiftLeft');
          if (alt > 30) { if (err > 0.15) K.add('KeyA'); else if (err < -0.15) K.add('KeyD'); }
          return;
        }
        // drive
        let wp = B.route[B.i];
        const sp = v.speed || 0, look = Math.max(7, Math.abs(sp) * 0.7);
        while (B.i < B.route.length - 1 && Math.hypot(wp[0] - v.x, wp[1] - v.z) < look) wp = B.route[++B.i];
        const dEnd = Math.hypot(B.tx - v.x, B.tz - v.z);
        if (dEnd < B.reach || (B.i >= B.route.length - 1 && Math.hypot(wp[0] - v.x, wp[1] - v.z) < B.reach)) { B.arrived = true; B.stop(); K.add('Space'); setTimeout(() => K.delete('Space'), 1500); return; }
        const err = wrap(Math.atan2(wp[0] - v.x, wp[1] - v.z) - v.h);
        K.delete('KeyA'); K.delete('KeyD'); K.delete('KeyW'); K.delete('KeyS');
        if (B.rev > 0) { B.rev--; K.add('KeyS'); if (err > 0) K.add('KeyD'); else K.add('KeyA'); return; }
        if (err > 0.06) K.add('KeyA'); else if (err < -0.06) K.add('KeyD');
        const want = Math.abs(err) > 1.2 ? 4 : Math.abs(err) > 0.5 ? 7 : Math.abs(err) > 0.2 ? Math.min(B.maxSp, 12) : B.maxSp;
        if (sp < want) K.add('KeyW'); else if (sp > want + 4) K.add('KeyS');
        B.still = Math.abs(sp) < 0.6 ? B.still + 1 : 0;
        if (B.still > 60) { B.still = 0; B.rev = 30; B.unstuck++; if (B.unstuck % 6 === 0) { B.stuck++; B.notes.push('drive stuck ' + v.T.name + ' at ' + v.x.toFixed(0) + ',' + v.z.toFixed(0)); if (!B.direct) { try { B.route = D.W.route(v.x, v.z, B.tx, B.tz) || B.route; B.i = 0; } catch {} } } }
      } };
    setInterval(() => { try { B.tick(); } catch (e) { B.notes.push('bot err ' + e.message); } }, 50);
    setInterval(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F13', key: 'F13' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'F13', key: 'F13' })); }, 20000); // not idle
    // helpers
    window.__h = {
      car(ti) { D.spawnCar(ti); return D.vehicles[D.vehicles.length - 1]; },
      // put me in the driver's seat of v at once
      seat(v) { __ev('if (me.veh) ejectMe()'); me.x = v.x + Math.cos(v.h) * (v.T.wid / 2 + 0.8); me.z = v.z - Math.sin(v.h) * (v.T.wid / 2 + 0.8); me.y = v.y; window.__sv = v; __ev("me.enter = { v: __sv, phase: \"in\", t: 0, seat: 0 }; __sv.locked = false; finishEnter(__sv)"); },
      near(list, r, f) { return list.filter((o) => Math.hypot(o.x - me.x, o.z - me.z) < r && (!f || f(o))); },
      inWall() { const gy = D.W.groundHeight(me.x, me.z), w = D.W.walledAt(me.x, me.z); return !D.interior.room && !me.veh && w > gy + 1 && me.y < w - 0.5; },
    };
  });
  api.arrive = async (ms = 120000) => { const ok = await api.until(() => __bot.arrived || __dbg.me.dead, ms); const st = await api.ev(() => { const B = __bot, r = { arrived: B.arrived, stuck: B.stuck, unstuck: B.unstuck, notes: B.notes.splice(0), at: [Math.round(__dbg.me.x), Math.round(__dbg.me.z)], sp: __dbg.me.veh ? +(__dbg.me.veh.speed || 0).toFixed(1) : 0 }; B.stuck = 0; B.unstuck = 0; return r; }); if (!ok) await api.ev(() => __bot.stop()); return st; };
  api.tp = async (x, z, exact = true) => { await api.ev(([x, z, e]) => __dbg.teleport(x, z, e), [x, z, exact]); await api.until(() => document.getElementById('loader').hidden || getComputedStyle(document.getElementById('loader')).opacity === '0', 60000); await api.wait(1500); };
};
