// getting out of a car jammed against a wall: you must never be stood inside the car's own body
const lib = require('./lib.cjs');
module.exports = async (api) => {
  await lib.install(api);
  const { ev, log, wait, tp, flag } = api;
  let n = 0, bad = 0, stuck = 0;
  const one = async (x, z, h, what) => {
    const r = await ev(async ([x, z, h]) => {
      const me = __dbg.me, W = __dbg.W; __ev('if (me.veh) ejectMe()');
      const v = __h.car(0); v.x = x; v.z = z; v.h = h; v.y = W.groundHeight(x, z); v.vx = v.vz = v.speed = 0; __h.seat(v);
      await new Promise((r) => setTimeout(r, 400));
      __ev('ejectMe()');
      const loc = () => { const dx = me.x - v.x, dz = me.z - v.z; return [Math.abs(dx * Math.cos(v.h) - dz * Math.sin(v.h)), Math.abs(dx * Math.sin(v.h) + dz * Math.cos(v.h))]; };
      const l0 = loc(), inCar = l0[0] < v.T.wid / 2 && l0[1] < v.T.len / 2;
      await new Promise((r) => setTimeout(r, 1200));
      const p0 = [me.x, me.z]; let best = 0;
      for (let i = 0; i < 8 && best < 2; i++) { __dbg.cam(i * Math.PI / 4, 0.2); __dbg.keys.add('KeyW'); await new Promise((r) => setTimeout(r, 800)); best = Math.max(best, Math.hypot(me.x - p0[0], me.z - p0[1])); }
      __dbg.keys.delete('KeyW');
      const res = { inCar, l0: l0.map((a) => +a.toFixed(2)), moved: +best.toFixed(1), wall: __h.inWall() };
      __ev('window.__cv = vehicles[vehicles.length - 1]; 0'); window.__cv = v; __ev('(() => { const i = vehicles.indexOf(__cv); if (i >= 0) { vehicles.splice(i, 1); vehById.delete(__cv.id); scene.remove(__cv.mesh); } })()');
      return res;
    }, [x, z, h]);
    n++; if (r.inCar) bad++; if (r.moved < 2) stuck++;
    if (r.inCar || r.moved < 2 || r.wall) { log('BAD', what, [x, z, h], r); flag(r.moved < 2 ? 'stuck after getting out' : r.inCar ? 'stood inside the car' : 'in a wall'); }
  };
  await tp(163, 125, false); await wait(2500);
  await one(116.1, 107.75, -0.09, 'the soak case');
  await tp(-1010, -2310, false); await wait(2500); await one(-987.2733856062878, -2352.65176930698, 2.736240292458075, 'the second case');
  for (const [sx, sz] of [[163, 125], [1800, -2100], [-1010, -2310], [2400, 900]]) {
    await tp(sx, sz, false); await wait(2500);
    // cars jammed nose-in, side-on and in corners against whatever is solid round here
    const spots = await ev(() => {
      const me = __dbg.me, W = __dbg.W, out = [];
      for (let a = 0; a < 400 && out.length < 30; a++) {
        const ang = Math.random() * 6.283, d = 6 + Math.random() * 80, x = me.x + Math.sin(ang) * d, z = me.z + Math.cos(ang) * d, gy = W.groundHeight(x, z);
        const solid = (px, pz) => W.walledAt(px, pz) > gy + 1 || W.pushOutCircle(px, pz, 0.3, gy + 0.5).hit;
        if (solid(x, z) || !W.isLand(x, z)) continue;
        let near = false; for (let k = 0; k < 8; k++) { const h = k * Math.PI / 4; if (solid(x + Math.sin(h) * 2.4, z + Math.cos(h) * 2.4)) near = true; }
        if (near) out.push([x, z, Math.random() * 6.283]);
      }
      return out;
    });
    for (const [x, z, h] of spots) await one(x, z, h, 'random');
    log('so far', { n, bad, stuck });
  }
  log('TOTAL', { n, bad, stuck });
};
