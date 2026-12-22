#!/usr/bin/env node
// The clean-model checker (Phase 11.a): builds every kind of room in the real game page (no network, nobody playing) and
// looks for flicker, doubled, floating, sticking-out and overlapping things (tools/lookcheck.js), and runs every model
// file that changed since it was last clean through fix-zfight's flicker search. Also: triangles and draws against the
// budgets in docs/look-budgets.md. tools/look-known.json holds what's known (counts a room, hashes of clean files): the
// check fails on anything NEW; --save accepts what's there now (only after looking at it), --all lists everything.
//   NODE_PATH=$(npm root -g) node tools/look-check.cjs [--only text] [--all] [--save] [--rooms | --models] [--shot dir]
// (URL= to use a running server instead of its own.) PAGES= browser pages at once (3).
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFile } = require('child_process');
const ROOT = path.join(__dirname, '..'), arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] || true : null; }, has = (k) => process.argv.includes(k);
const KF = path.join(__dirname, 'look-known.json'), K = fs.existsSync(KF) ? JSON.parse(fs.readFileSync(KF, 'utf8')) : { rooms: {}, models: {} }, TYPE = { js: 'text/javascript', html: 'text/html', css: 'text/css', json: 'application/json', wasm: 'application/wasm', jpg: 'image/jpeg', webp: 'image/webp', png: 'image/png' };
let URL_ = process.env.URL, server = null;
// (its own little file server, so nothing else has to be running)
const serve = () => new Promise((r) => { server = require('http').createServer((q, a) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; const p = path.join(ROOT, f); if (!p.startsWith(ROOT)) { a.writeHead(403); return a.end(); } fs.readFile(p, (e, d) => { a.writeHead(e ? 404 : 200, { 'content-type': TYPE[p.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store' }); a.end(d); }); }).listen(0, '127.0.0.1', () => { URL_ = `http://127.0.0.1:${server.address().port}/`; r(); }); });
const ONLY = arg('--only'), PAGES = +(process.env.PAGES || 3); let bad = 0;
const BUDGET = { roomTris: 150000, roomDraws: 60 };

async function rooms() {
  if (!URL_) await serve();
  const { chromium } = require('playwright'), b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async () => {
    const p = await b.newPage({ viewport: { width: 900, height: 560 } });
    await p.route(/vendor\/firebase|gstatic\.com|firebaseio|firebasedatabase|firebaseapp|googleapis\.com/, (r) => r.abort());
    await p.addInitScript((q) => { localStorage.setItem('tat-name', 'Tester'); localStorage.setItem('tat-settings', JSON.stringify({ quality: q, autoQ: false })); }, process.env.QUALITY || 'medium');
    p.on('pageerror', (e) => { console.log('PAGE ERROR ' + e.message); bad++; });
    await p.goto(URL_); await p.waitForFunction(() => { const m = document.getElementById('menu'); return m && !m.hidden; }, null, { timeout: 180000 });
    await p.evaluate(async () => {
      const u = (f) => import(new URL(f, location.href).href), I = await u('src/interiors.js'), P = await u('src/property.js'), E = await u('src/economy.js'), Z = await u('src/biz.js'), L = await u('tools/lookcheck.js'), G = await u('src/hub/graphics.js'), T = await import('three');
      const HB = await u('src/heistbank.js'), HC = await u('src/heistcasino.js'), BH = await u('src/bankhall.js'), BW = await u('src/activities/bowling.js'), PH = await u('src/activities/poolhall.js'), HF = await u('src/activities/highfive.js'), W = await u('src/walkin.js'), DN = await u('src/daynight.js');
      P.ready(); const J = window.__rooms = {}, big = {};
      for (const p of P.list) for (const part of ['home', 'garage']) { if (part === 'home' ? !P.hasHome(p) : !P.hasGarage(p)) continue; const k = `${part} ${p.tier}${part === 'garage' ? ' ' + p.slots : ''}`; (big[k] ||= []).push(p); }
      for (const k in big) { const l = big[k], part = k.split(' ')[0]; for (const p of [l[0]]) J[k] = () => { const R = P.photoRoom(p, part); return { R, free: () => P.freePhoto(R) }; }; }
      const st = (s, n) => { J[n] = () => { I.enter({ progress: 0, cooldown: 0, face: 0, name: n, ...s, x: 0, z: 0 }, 400); const R = I.room; return { R, free: () => I.leave() }; }; };
      for (const k of ['rob', 'guns', 'clothes', 'bar', 'furniture', 'casino']) st({ kind: k, ...(E.WALK_IN[k] ? { w: E.WALK_IN[k][0], d: E.WALK_IN[k][1] } : {}) }, 'store ' + k);
      await u('src/casinorhythm.js'); st({ kind: 'casino', layout: 'rhythm' }, 'casino rhythm'); // (the Rhythm Ditty's own floor)
      await u('src/casinobalmys.js'); st({ kind: 'casino', layout: 'balmys' }, "casino Balmy's");
      for (const k of ['barber', 'tattoo', 'cologne']) st({ kind: k }, 'store ' + k);
      { const RB = await u('src/robbery.js'); for (const sub of ['jewel', 'pawn', 'fuel']) J['held-up ' + sub] = () => { I.enter({ progress: 0, cooldown: 0, face: 0, name: 'ARNETT', kind: 'rob', sub, x: 0, z: 0, ...(sub === 'fuel' ? { w: E.WALK_IN.rob[0], d: E.WALK_IN.rob[1] } : {}) }, 400); const R = I.room; RB.lookDress(R); return { R, free: () => I.leave() }; }; }
      for (let i = 0; i < 150 && !['barber', 'tattoo'].every((k) => E.stores.some((s) => s.under && s.kind === k)); i++) await new Promise((r) => setTimeout(r, 100)); // (every page lists the same rooms)
      const done = new Set(); for (const s of E.stores) if (s.under && s.kind !== 'casino' && !done.has(s.kind)) { done.add(s.kind); J['shop ' + s.kind] = () => { I.enter({ ...s, x: 0, z: 0 }, 400); const R = I.room; return { R, free: () => I.leave() }; }; }
      for (const k of ['barber', 'tattoo']) J['shop ' + k] ||= J['store ' + k]; // (a page that started far from one: the same room without its street front)
      for (const t in Z.TYPES) st({ ...Z.crewRoomStore({ id: 'c', type: t, name: Z.TYPES[t].name, x: 0, z: 0, h: 0 }) }, 'business ' + t);
      st({ ...Z.crewRoomStore({ id: 'c', type: 'hq', name: 'hq', x: 0, z: 0, h: 0, hqU: 15, tag: 'QC' }) }, 'crew hangout');
      const own = (n, f, x, z) => { J[n] = () => { const R = f(); return { R, free: () => { R.group.parent?.remove(R.group); } }; }; };
      own('bank vault', () => HB.buildVault(G.scene)); own('casino back of house', () => HC.buildBack(G.scene)); { const MS = await u('src/modshop.js'), VH = await u('src/vehicles.js'); MS.initModshop(G.scene, {}); J['mod shop workshop'] = () => { const R = MS.lookRoom(VH.TYPES[VH.V.MUSCLE]); return { R, free: () => { R.free(); R.group.parent?.remove(R.group); } }; }; } own('bowling', () => { const r = BW.build(); return r?.group ? r : I.room; }); { const AR = await u('src/activities/arcade.js'); own('arcade', () => AR.buildRoom(AR.ARCADES[0], G.scene)); } { const AX = await u('src/activities/axes.js'); own('axe throwing', () => AX.buildRoom(G.scene)); } own('pool hall', () => PH.build()); own('high five lanes', () => HF.lookRoom()); own('bank hall', () => { BH.build(G.scene); const h = BH.built(); (h.g || h.group).visible = true; return { group: h.g || h.group }; });
      { const st = (await u('src/regions/geneseo.js')).default.stores, big = {}; for (const s of st) if (s.room?.h) { const k = s.kind + (/liquor/i.test(s.name) ? ' liquor' : ''), a = s.room.w * s.room.d; if (!big[k] || a > big[k].room.w * big[k].room.d) big[k] = s; } for (const k in big) own('walk-in ' + k, () => { const s = big[k], r = W.buildShop(G.scene, { name: s.name }, s); return { ...r, lx: s.room.x, lz: s.room.z, ly: s.room.h - 0.25 }; }); }
      window.__names = Object.keys(J);
      window.__check = (n, shot, old) => {
        let o; try { o = J[n](); } catch (e) { return { err: String(e.stack || e).slice(0, 300) }; }
        const R = o.R, g = R.group, c = new T.Box3(); let draws = 0; g.updateMatrixWorld(true); g.traverse((m) => { if (m.isLOD && m.update) m.update(G.camera || new T.PerspectiveCamera()); }); g.traverseVisible((m) => { if (m.isMesh) draws += Array.isArray(m.material) ? m.geometry.groups.length : 1; }); // (parked cars as the game draws them)
        const sol = (R.boxes || []).filter((b) => Math.abs(b.ux * b.uz) < 1e-6 && Math.max(b.hu, b.hv) < 3).map((b) => { const ex = Math.abs(b.ux) > 0.5 ? b.hu : b.hv, ez = Math.abs(b.ux) > 0.5 ? b.hv : b.hu, X = b.cx - g.position.x, Z = b.cz - g.position.z; return [X - ex, Z - ez, X + ex, Z + ez, b.y0 - g.position.y, b.y0 + b.h - g.position.y]; });
        
        // (a room built exactly as when it last passed isn't gone through again: its shapes' hash)
        let h = 2166136261; { const e = new T.Vector3(), mix = (v) => { h = Math.imul(h ^ (Math.round(v * 2000) | 0), 16777619); }; g.traverseVisible((m) => { if (!m.isMesh) return; const p = m.geometry.attributes.position, s = Math.max(1, Math.floor(p.count / 6000)); mix(p.count); mix(m.geometry.index?.count || 0); for (let i = 0; i < p.count; i += s) { e.fromBufferAttribute(p, i); mix(e.x); mix(e.y); mix(e.z); } if (m.isInstancedMesh) for (const v of m.instanceMatrix.array) mix(v); m.getWorldPosition(e).sub(g.position); mix(e.x); mix(e.y); mix(e.z); }); for (const b of sol) for (const k in b) if (typeof b[k] === 'number') mix(b[k]); h = (h >>> 0).toString(36); }
        if (!shot && h === old) { o.free(); return { same: true, h }; }
        const r = L.check(g, { solids: sol });
        let pic = null; if (shot && r.room) { const S = new T.Scene(), cam = new T.PerspectiveCamera(78, 900 / 560, 0.1, 200), par = g.parent; const pl = new T.PointLight(0xfff4e0, 12, 40, 1.6), RR = o.R, bp = g.position; S.add(g, new T.HemisphereLight(0xfff2e0, 0x6a5d50, 0.8), pl); S.environment = DN.roomEnv(G.renderer); pl.position.set(RR.lx ?? bp.x, bp.y + (RR.ly ?? 3.8), RR.lz ?? bp.z); if (RR.light) { pl.color.setHex(RR.light[0]); pl.intensity = RR.light[1]; } else if (RR.kind === 'casino') { pl.color.setHex(0xffc27a); pl.intensity = 30; } else if (RR.kind === 'bar') { pl.color.setHex(0xffc48a); pl.intensity = 9; } // (as daynight.js and interiors.js light a room)
          const f = r.room, w = f.x1 - f.x0, d = f.z1 - f.z0, q = g.localToWorld(new T.Vector3((f.x0 + f.x1) / 2, f.y, (f.z0 + f.z1) / 2)); pic = []; cam.layers.enableAll();
          for (const [a, bb] of RR.views || [[-1, -1], [1, 1]]) { const at = (kx, kz, up) => g.localToWorld(new T.Vector3((f.x0 + f.x1) / 2 + kx * w, f.y + up, (f.z0 + f.z1) / 2 + kz * d)); const V = RR.views; if (V) { const v = V[pic.length]; cam.position.copy(g.localToWorld(new T.Vector3(v[0], 1.9, v[1]))); cam.lookAt(g.localToWorld(new T.Vector3(v[2], 1.2, v[3]))); } else { cam.position.copy(at(a * 0.42, bb * 0.42, 2)); cam.lookAt(at(-a * 0.2, -bb * 0.2, 0.9)); } G.renderer.setRenderTarget(null); G.renderer.setPixelRatio(1); G.renderer.setSize(900, 560, false); G.renderer.render(S, cam); pic.push(G.renderer.domElement.toDataURL('image/jpeg', 0.85)); } if (par) par.add(g); }
        o.free(); return { ...r, draws, pic, h };
      };
    });
    return p;
  };
  const pages = await Promise.all(Array.from({ length: PAGES }, open)); let names = await pages[0].evaluate(() => window.__names); if (ONLY) names = names.filter((n) => ONLY.split(",").some((k) => n.includes(k)));
  const res = {}, q = [...names]; let same = 0;
  await Promise.all(pages.map(async (p) => { for (let n; (n = q.shift());) res[n] = await p.evaluate(([a, s, h]) => window.__check(a, s, h), [n, has('--shot'), ONLY || has('--all') ? '' : K.seen?.[n]]); })); await b.close();
  for (const n of names) {
    const r = res[n]; if (r.err) { console.log(`FAIL  ${n}: ${r.err}`); bad++; continue; }
    if (r.pic) r.pic.forEach((d, i) => fs.writeFileSync(path.join(arg('--shot'), `${n.replace(/\W+/g, '-')}-${i}.jpg`), Buffer.from(d.split(',')[1], 'base64')));
    if (r.same) { same++; continue; }
    const c = {}; for (const f of r.found) c[f.kind] = (c[f.kind] || 0) + 1; const was = K.rooms[n] || {}, more = Object.keys(c).filter((k) => c[k] > (was[k] || 0)), heavy = r.tris > BUDGET.roomTris || r.draws > BUDGET.roomDraws;
    if (more.length) bad++; if (!more.length || has('--save')) (K.seen ||= {})[n] = r.h; else delete K.seen?.[n];
    console.log(`${more.length ? 'FAIL ' : r.found.length ? 'known' : 'ok   '} ${n}: ${r.tris} triangles, ${r.draws} draws${heavy ? ' (OVER BUDGET)' : ''}${r.found.length ? ' · ' + Object.entries(c).map(([k, x]) => `${x} ${k}`).join(', ') : ''}`);
    for (const f of has('--all') || ONLY ? r.found : r.found.filter((x) => more.includes(x.kind)).slice(0, 6)) console.log(`        ${f.kind} at ${f.at.join(', ')} (${f.big}): ${f.what}`);
    if (has('--save')) { if (r.found.length) K.rooms[n] = c; else delete K.rooms[n]; }
  }
  if (same) console.log(`${same} rooms exactly as when they last passed`);
}
async function models() {
  const L = []; const walk = (d) => { for (const f of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) f.isDirectory() ? walk(d + '/' + f.name) : f.name.endsWith('.glb') && L.push(d + '/' + f.name); }; walk('assets/models');
  const todo = L.map((f) => [f, crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, f))).digest('hex').slice(0, 12)]).filter(([f, h]) => (!ONLY || ONLY.split(",").some((k) => f.includes(k))) && K.models[f]?.h !== h); let n = 0;
  for (const f of Object.keys(K.models)) if (!L.includes(f)) delete K.models[f];
  await Promise.all(Array.from({ length: Math.max(2, require('os').cpus().length - 1) }, async () => {
    for (let t; (t = todo.shift());) {
      const [f, h] = t, out = await new Promise((r) => execFile('node', ['--max-old-space-size=1536', 'tools/fix-zfight.mjs', '--dry', f], { cwd: ROOT }, (e, so, se) => r(e ? 'ERROR ' + se.slice(0, 200) : so.trim())));
      const pairs = /: clean/.test(out) ? 0 : +(/(\d+) overlapping/.exec(out)?.[1] ?? -1), was = K.models[f]?.n ?? 0; n++;
      if (pairs < 0 || pairs > was) { if (!has('--save')) { bad++; console.log(`FAIL  ${out.slice(0, 220)}`); } }
      if (pairs >= 0 && (has('--save') || pairs <= was)) K.models[f] = { h, n: pairs };
    }
  }));
  console.log(`models: ${L.length} files, ${n} new or changed checked`);
}
(async () => {
  const t = Date.now(); await Promise.all([has('--models') ? 0 : rooms(), has('--rooms') ? 0 : models()]);
  fs.writeFileSync(KF, JSON.stringify({ seen: Object.fromEntries(Object.entries(K.seen || {}).sort()), rooms: Object.fromEntries(Object.entries(K.rooms).sort()), models: Object.fromEntries(Object.entries(K.models).sort()) }, null, 1) + '\n');
  console.log(`${bad ? bad + ' to look at' : 'clean'} · ${Math.round((Date.now() - t) / 1000)} s`); process.exit(bad && !has('--save') ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
