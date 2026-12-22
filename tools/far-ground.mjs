// Bakes data/far.webp: the whole map's ground cover as one small picture (17 m a pixel, 12 x 12 pixels a tile), in the
// colours the detailed ground has. src/city/farground.js drapes it over the coarse heights wherever a tile isn't built
// yet, so there's never a bare or missing patch of ground. Run it after a map rebuild or a change to the ground colours:
//   node --max-old-space-size=2048 tools/far-ground.mjs      (needs python3 with Pillow for the webp)
import { ROOT } from './headless.mjs';
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const D0 = await import(ROOT + 'src/city/data.js'), { GROUND } = await import(ROOT + 'src/city/tile.js'), { TERR_COL } = await import(ROOT + 'src/city/ground.js'), { coreAt } = await import(ROOT + 'src/city/areas.js');
await D0.loadData();
const { D, C, TILE } = D0, I = D.index, W = I.tx1 - I.tx0 + 1, H = I.tz1 - I.tz0 + 1, N = 12, G = 50 / 12, out = Buffer.alloc(W * N * H * N * 3);
const col = GROUND.map((g) => g && [0, 1, 2].map((k) => { let s = 0; for (let l = 0; l < 8; l++) s += g[l] * TERR_COL[l][k]; return s * g[8 + k]; }));
col[C.water] = [0.047, 0.07, 0.052]; col[C.road] = [0.072, 0.07, 0.067]; col[C.walk] = [0.2, 0.19, 0.165]; col[C.pond] = [0.05, 0.075, 0.056]; col[C.creek] = [0.09, 0.085, 0.05];
const URB = [0, 1, 2].map((k) => (TERR_COL[6][k] + TERR_COL[4][k] + TERR_COL[7][k]) / 3), LAWN = col[C.lawn];
const s8 = (v) => Math.round(255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
const cells = (j) => { const u = Buffer.from(j.cr || j.c, 'base64'); if (!j.cr) return u; const o = new Uint8Array(2500); for (let p = 0, k = 0; p < u.length; p += 2) { o.fill(u[p], k, k + u[p + 1]); k += u[p + 1]; } return o; };
for (let tz = I.tz0; tz <= I.tz1; tz++) for (let tx = I.tx0; tx <= I.tx1; tx++) {
  const f = `${ROOT}data/tiles/${tx}_${tz}.json`, T = D.tileSet.has(`${tx}_${tz}`) && fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null, c = T && cells(T), dim = 1 - 0.2 * Math.min(1, (T?.b?.length || 0) / 40), /* (a built-up block seen from the air is darker than its lawns: trees, walls, shadows) */ urban = coreAt(tx * TILE + 100, tz * TILE + 100);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const s = [0, 0, 0]; let n = 0;
    if (c) for (let b = Math.floor(j * G); b < Math.ceil((j + 1) * G); b++) for (let a = Math.floor(i * G); a < Math.ceil((i + 1) * G); a++) { const k = c[Math.min(49, b) * 50 + Math.min(49, a)], q = urban && (k === C.lawn || k === C.farm) ? URB : col[k] || LAWN; s[0] += q[0]; s[1] += q[1]; s[2] += q[2]; n++; }
    else { s[0] = col[C.water][0]; s[1] = col[C.water][1]; s[2] = col[C.water][2]; n = 1; }
    const o = (((tz - I.tz0) * N + j) * W * N + (tx - I.tx0) * N + i) * 3; for (let k = 0; k < 3; k++) out[o + k] = s8(s[k] / n * dim);
  }
}
const tmp = ROOT + 'data/far.rgb'; fs.writeFileSync(tmp, out);
execFileSync('python3', ['-c', `from PIL import Image; Image.frombytes('RGB', (${W * N}, ${H * N}), open(${JSON.stringify(tmp)}, 'rb').read()).save(${JSON.stringify(ROOT + 'data/far.webp')}, quality=82, method=6)`]); fs.unlinkSync(tmp);
console.log(W * N, 'x', H * N, fs.statSync(ROOT + 'data/far.webp').size >> 10, 'KB');
