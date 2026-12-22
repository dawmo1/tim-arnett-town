// The factory weapon pictures (assets/pics/weapons/<model>.webp, 640 x 320, clear background), shot from weapons.glb in the
// game's own studio (src/weaponstudio.js). Run it after every re-export of the guns, with tools/serve.py up:
//   NODE_PATH=$(npm root -g) node tools/weapon-pics.cjs [port 8765] [name,name]
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const [port = '8765', only = ''] = process.argv.slice(2), out = path.join(__dirname, '../assets/pics/weapons'); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 600)); });
  await p.goto(`http://localhost:${port}/tools/weapon-pics.html`); await p.waitForFunction('window.__shoot', null, { timeout: 90000 });
  let kb = 0; for (const n of await p.evaluate('window.__names')) { if (only && !only.split(',').includes(n)) continue; const d = Buffer.from((await p.evaluate((k) => window.__shoot(k), n)).split(',')[1], 'base64'); fs.writeFileSync(path.join(out, n + '.webp'), d); kb += d.length / 1024; }
  console.log('weapon pictures:', Math.round(kb), 'KB'); await b.close();
})();
