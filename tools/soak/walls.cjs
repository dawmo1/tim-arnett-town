// ragdolls, windshield launches and blasts right next to walls: do you ever end up somewhere you can't walk out of?
const lib = require('./lib.cjs');
module.exports = async (api) => {
  await lib.install(api);
  const { ev, log, wait, tp, until, flag } = api;
  const CR = !!process.env.CRASH; const sites = process.env.SITES ? JSON.parse(process.env.SITES) : [[163, 125], [1800, -2100], [-920, -2288], [5600, -200], [-3300, 1500], [36300, 6340], [2400, 900], [-5200, 3300]];
  const tot = { n: 0, stuck: 0, inWall: 0, under: 0 };
  // can I walk away? try 8 headings for 1 s each; also reports where I am
  const check = async (what) => {
    await until(() => !__dbg.me.ch.rag && !__dbg.me.rag && !__dbg.me.dead, 9000);
    await ev(() => { __dbg.me.hp = 100; });
    const st = await ev(async () => {
      const me = __dbg.me, W = __dbg.W; const p0 = [me.x, me.z]; let best = 0;
      const wall = __h.inWall(), under = me.y < W.terrainHeight(me.x, me.z) - 0.5, top = W.solidTopAt ? W.solidTopAt(me.x, me.z, me.y + 3) : null;
      for (let i = 0; i < 8 && best < 2; i++) {
        __dbg.cam(i * Math.PI / 4, 0.2); __dbg.keys.add('KeyW');
        await new Promise((r) => setTimeout(r, 900));
        best = Math.max(best, Math.hypot(me.x - p0[0], me.z - p0[1]));
      }
      __dbg.keys.delete('KeyW');
      return { wall, wallAfter: __h.inWall(), under, moved: +best.toFixed(1), p: [+me.x.toFixed(1), +me.y.toFixed(1), +me.z.toFixed(1)], gy: +W.groundHeight(me.x, me.z).toFixed(1), top, dead: me.dead, room: !!__dbg.interior.room };
    });
    tot.n++;
    if (st.wall) tot.inWall++; if (st.wallAfter) { tot.stayIn = (tot.stayIn || 0) + 1; flag('still inside a building after ' + what); } if (st.under) tot.under++;
    if (st.moved < 2 && !st.dead) { tot.stuck++; flag('stuck after ' + what); log('STUCK', what, st, await ev(() => { const me = __dbg.me; return { rag: !!me.rag, chrag: !!me.ch.rag, move: !!me.move, enter: !!me.enter, exitStep: !!me.exitStep, grounded: me.grounded, veh: !!me.veh, swim: me.swim, hp: me.hp, misc: __ev('({ shopOpen: !!shopOpen, paused, locked, wheelOpen: !!wheelOpen, myAct: myAct && myAct.n, passed: typeof passedOut === "undefined" ? null : passedOut })'), near: __dbg.vehicles.filter((v) => Math.hypot(v.x - me.x, v.z - me.z) < 7).map((v) => [v.T.name, +(v.x - me.x).toFixed(2), +(v.z - me.z).toFixed(2), +v.h.toFixed(2), v.T.len, v.T.wid, v.exploded ? 'X' : '']), push: (() => { const q = __dbg.W.pushOutCircle(me.x, me.z, 0.4, me.y + 0.5); return q && [+(q.x - me.x).toFixed(2), +(q.z - me.z).toFixed(2)]; })() }; })); await api.shot('stuck' + tot.stuck); }
    else if (st.wall || st.under) log('odd', what, st);
    return st;
  };
  for (const [sx, sz] of sites) {
    await tp(sx, sz, false); await wait(2500);
    api.tag('walls ' + sx + ',' + sz);
    // wall spots: points just outside something solid, with the direction into it
    const spots = await ev((CR) => {
      const me = __dbg.me, W = __dbg.W, out = [];
      for (let a = 0; a < 200 && out.length < (CR ? 14 : 6); a++) {
        const ang = Math.random() * 6.283, d = 8 + Math.random() * 70, x = me.x + Math.sin(ang) * d, z = me.z + Math.cos(ang) * d, gy = W.groundHeight(x, z);
        const solid = (px, pz) => W.walledAt(px, pz) > gy + 1 || (() => { const q = W.pushOutCircle(px, pz, 0.3, gy + 0.5); return q && Math.hypot(q.x - px, q.z - pz) > 0.05; })();
        if (solid(x, z) || !W.isLand(x, z)) continue;
        for (let k = 0; k < 8; k++) { const h = k * Math.PI / 4; if (solid(x + Math.sin(h) * 2.2, z + Math.cos(h) * 2.2) && !solid(x + Math.sin(h) * 0.8, z + Math.cos(h) * 0.8)) { out.push([x, z, h, W.walledAt(x + Math.sin(h) * 2.2, z + Math.cos(h) * 2.2) > gy + 1 ? 'osm' : 'box']); break; } }
      }
      return out;
    }, CR);
    log('spots', spots.length, spots.map((s) => s[3]).join(''));
    for (const [x, z, h, kind] of spots) {
      const put = (dx = 0) => ev(([x, z, h, dx]) => { const me = __dbg.me; __ev('if (me.veh) ejectMe(); if (me.ch.rag) release(me.ch); me.rag = null; 0'); me.x = x - Math.sin(h) * dx; me.z = z - Math.cos(h) * dx; me.y = __dbg.W.groundHeight(me.x, me.z); me.vy = 0; me.hp = 100; }, [x, z, h, dx]);
      // a: knocked into the wall at three speeds
      for (const sp of CR ? [] : [6, 14, 30]) {
        await put(); await wait(300);
        await ev(([h, sp]) => { window.__kv = { x: Math.sin(h) * sp, y: 3, z: Math.cos(h) * sp }; __ev('knockMe(__kv)'); }, [h, sp]);
        await wait(1200); await check(`knock ${sp} m/s into ${kind} wall`);
      }
      // b: a blast on the open side
      if (!CR) { await put(); await wait(300);
      await ev(([x, z, h]) => { const me = __dbg.me; me.hp = 100000; window.__bx = [x - Math.sin(h) * 2.5, me.y + 0.5, z - Math.cos(h) * 2.5]; __ev('boom(__bx[0], __bx[1], __bx[2], "", "")'); }, [x, z, h]);
      await wait(1500); await check(`blast beside ${kind} wall`); }
      // c: through the windshield into the wall
      for (const sp of CR ? [14, 22, 30] : [22, 40]) {
        await put(9); await wait(300);
        const ok = await ev(([x, z, h, sp]) => { const me = __dbg.me; __dbg.cam(h, 0.2); const v = __h.car(0); v.x = x - Math.sin(h) * 9; v.z = z - Math.cos(h) * 9; v.h = h; v.y = __dbg.W.groundHeight(v.x, v.z); __h.seat(v); v.vx = Math.sin(h) * sp; v.vz = Math.cos(h) * sp; v.speed = sp; __dbg.keys.add('KeyW'); window.__cv = v; return !!me.veh; }, [x, z, h, sp]);
        await wait(2500);
        await ev(() => { __dbg.keys.delete('KeyW'); __dbg.me.hp = Math.max(__dbg.me.hp, 50); });
        const out = await ev(() => !__dbg.me.veh);
        if (!out) { await ev(() => __ev('ejectMe()')); await wait(1500); }
        await check(`${out ? 'windshield' : 'crash + exit'} ${sp} m/s at ${kind} wall`);
        // the car: is it inside the wall and can't back out?
        await ev(() => { const v = __cv; __ev('window.__rm = (v) => { const i = vehicles.indexOf(v); if (i >= 0) { vehicles.splice(i, 1); vehById.delete(v.id); scene.remove(v.mesh); } }; __rm(__cv)'); });
      }
    }
    log('so far', tot);
  }
  log('TOTAL', tot);
};
