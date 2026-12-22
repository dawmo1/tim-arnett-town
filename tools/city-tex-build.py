#!/usr/bin/env python3
# The city's surfaces (src/city/surfaces.js): walls, roofs, ground and paving, 24 of them in two sheets of 6 x 4 cells.
# city_col: colour (walls and roofs stored as they are; the shader takes the mean out when a building has its own tint).
# city_nr: R, G = normal x, y; B = roughness. 512 px cells for High and Ultra, _s: 256 px for Low and Medium. Most are
# photo-scanned CC0 materials from ambientCG; lap siding, ribbed metal, standing seam and shingles are drawn here.
# Writes src/city/surf-table.js (size in metres, mean colour). New surfaces go at the END of S (the order is the layer).
#   python3 -I tools/city-tex-build.py <download folder>
import io, json, os, sys, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); DL = sys.argv[1]; os.makedirs(DL, exist_ok=True)
C, COLS, ROWS = 512, 6, 4
# name, ambientCG asset (or a function below), metres one tile covers (the ground ones divide 400 m: surfaces.js cyOrg), bump strength
S = [('brick', 'Bricks059', 1.6, 1), ('brickOld', 'Bricks085', 1.6, 1), ('brickDark', 'Bricks054', 1.6, 1), ('brickTan', 'Bricks053', 1.6, 1), ('brickOrange', 'Bricks101', 1.6, 1),
     ('stone', 'Bricks093', 3.2, 1), ('rubble', 'Bricks102', 2.4, 1), ('siding', 'lap', 1.28, 1), ('stucco', 'PaintedPlaster017', 2.4, 1), ('concrete', 'Concrete047A', 3.6, 1),
     ('block', 'PaintedBricks003', 1.6, 1), ('metal', 'ribs', 1.2, 1), ('shingle', 'shingles', 3.0, 1), ('membrane', 'Gravel040', 2.4, 0.6), ('seam', 'seams', 1.8, 1),
     ('grass', 'Grass004', 2.5, 1), ('meadow', 'Ground037', 3.125, 1), ('leaves', 'ScatteredLeaves009', 2.5, 1), ('dirt', 'Ground103', 3.125, 1), ('gravel', 'Gravel041', 2.0, 1),
     ('rock', 'Rocks007', 3.2, 1), ('asphalt', 'Asphalt031', 2.5, 1), ('asphaltOld', 'Asphalt026C', 4.0, 1), ('walk', 'Concrete036', 3.125, 1)]
rs = np.random.RandomState(7)
def fetch(a):
    p = os.path.join(DL, a + '.zip')
    if not os.path.exists(p):
        d = urllib.request.urlopen(urllib.request.Request(f'https://ambientcg.com/get?file={a}_1K-JPG.zip', headers={'User-Agent': 'texture-fetch'}), timeout=120).read(); open(p, 'wb').write(d)
def load(a, kind, mode):
    z = zipfile.ZipFile(os.path.join(DL, a + '.zip')); n = [x for x in z.namelist() if x.endswith('_' + kind + '.jpg')]
    return Image.open(io.BytesIO(z.read(n[0]))).convert(mode) if n else None
def noise(cells, n=C): # tileable value noise, 0-1
    g = rs.rand(cells, cells); t = np.arange(n) * cells / n; i = t.astype(int); f = t - i; f = f * f * (3 - 2 * f); j = (i + 1) % cells
    a = g[i][:, i] * (1 - f)[None] + g[i][:, j] * f[None]; b = g[j][:, i] * (1 - f)[None] + g[j][:, j] * f[None]; return a * (1 - f)[:, None] + b * f[:, None]
def drawn(col, h, rough, k): # colour 0-1 (grey or rgb), height in px, roughness
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k / 2; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k / 2; l = np.sqrt(dx * dx + dy * dy + 1)
    c = col if col.ndim == 3 else np.repeat(col[..., None], 3, 2)
    f = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    return f(c), f(np.stack([(-dx / l) * .5 + .5, (dy / l) * .5 + .5, rough], 2))
def lap(): # painted lap siding: 8 boards of 6.3 in, each leaning out to a shadowed lower edge, faint grain
    y = np.arange(C)[:, None] * 8 / C; f = y % 1; b = y.astype(int) % 8; g = noise(8) * .4 + np.repeat(noise(128)[:, :1], C, 1) * 0
    grain = np.stack([np.interp(np.arange(C), np.arange(0, C + 1, 32), np.append(v := rs.rand(16), v[0])) for _ in range(C)]) * .5 + noise(64) * .5
    h = np.where(f < .93, f * 6, 6 * (1 - f) / .07) + grain * .5; shade = np.where(f > .95, .55, 1) * np.where(f < .07, .72 + f * 4, 1)
    return drawn(np.clip(.84 + (grain - .5) * .05 + (noise(16) - .5) * .05 + (rs.rand(8)[b] - .5) * .035, 0, 1) * shade * np.ones((C, C)), h * np.ones((C, C)), np.full((C, C), .72) + (grain - .5) * .1, .55)
def ribs(): # ribbed steel cladding: ribs every 30 cm, two small stiffeners between
    x = (np.arange(C)[None] * 4 / C) % 1; h = np.clip(np.minimum((x - .02) / .07, (.26 - x) / .07), 0, 1) * 9
    for c0 in (.5, .76): h = h + np.clip(1 - np.abs(x - c0) / .035, 0, 1) * 2.2
    h = np.repeat(h, C, 0) + noise(6) * 1.2; st = np.repeat(noise(64)[:1], C, 0); return drawn(.8 + (st - .5) * .07 + (noise(5) - .5) * .06, h, .42 + noise(12) * .18, .5)
def seams(): # standing seam roof: a raised seam every 45 cm
    x = (np.arange(C)[None] * 4 / C) % 1; h = np.repeat(np.clip(1 - np.abs(x - .5) / .035, 0, 1) * 9, C, 0) + noise(5) * 2; return drawn(.78 + (noise(6) - .5) * .06 - np.repeat(np.clip(1 - np.abs(x - .56) / .03, 0, 1), C, 0) * .2, h, .38 + noise(10) * .16, .5)
def shingles(): # laminated asphalt shingles: 14 cm courses, tabs of mixed width and shade, mineral grit
    n = 22; y = np.arange(C) * n / C; cr = y.astype(int); f = y % 1; col = np.zeros((C, C)); h = np.zeros((C, C)); grit = rs.rand(C, C); grit = (grit + np.roll(grit, 1, 0) + np.roll(grit, 1, 1)) / 3
    for r in range(n):
        x = 0; ed = []; off = rs.randint(C)
        while x < C: w = rs.randint(16, 40); ed.append((x, min(C, x + w))); x += w
        t = np.zeros(C); th = np.zeros(C)
        for a, b in ed: t[a:b] = rs.rand(); th[a:b] = rs.rand() < .55
        t, th = np.roll(t, off), np.roll(th, off); m = cr == r; edge = np.abs(np.diff(np.append(th, th[0]))) > 0
        col[m] = (.5 + (t - .5) * .15)[None] * np.where(edge, .7, 1)[None]; h[m] = th[None] * 2 + f[m][:, None] * 3
    col *= np.where(f > .9, .5, np.where(f < .12, .8, 1))[:, None]; col = col * (.8 + grit * .4) * (.94 + noise(5) * .12); return drawn(col, h + grit * 1.6, .86 + grit * .12, .7)
with ThreadPoolExecutor(6) as ex: list(ex.map(fetch, [s[1] for s in S if s[1] not in globals()]))
col = Image.new('RGB', (C * COLS, C * ROWS)); nr = Image.new('RGB', (C * COLS, C * ROWS), (128, 128, 200)); T = []
for i, (name, a, m, bump) in enumerate(S):
    if a in globals(): c, n = globals()[a]()
    else:
        c = load(a, 'Color', 'RGB').resize((C, C), Image.BOX); g = load(a, 'NormalGL', 'RGB').resize((C, C), Image.BOX).split(); r = load(a, 'Roughness', 'L')
        n = Image.merge('RGB', (g[0], g[1], r.resize((C, C), Image.BOX) if r else Image.new('L', (C, C), 200)))
    if name == 'block': v = np.asarray(c.convert('L')).astype(float); v = v / v.mean() * 190; c = Image.fromarray(np.clip(v, 0, 255).astype(np.uint8)).convert('RGB')
    x, y = (i % COLS) * C, (i // COLS) * C; col.paste(c, (x, y)); nr.paste(n, (x, y)); v = np.asarray(c) / 255
    T.append([name, m, bump, [round(float(k), 3) for k in np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4).reshape(-1, 3).mean(0)]])
out = os.path.join(ROOT, 'assets/textures')
def shrink(im, s): # a cell at a time, wrapped (no seams)
    if s == 1: return im
    o = Image.new('RGB', (im.width // s, im.height // s)); c = C // s
    for i in range(COLS * ROWS):
        x, y = i % COLS, i // COLS; a = np.pad(np.asarray(im.crop((x * C, y * C, x * C + C, y * C + C))), ((16, 16), (16, 16), (0, 0)), mode='wrap')
        o.paste(Image.fromarray(a).resize((c + 32 // s, c + 32 // s), Image.LANCZOS).crop((16 // s, 16 // s, 16 // s + c, 16 // s + c)), (x * c, y * c))
    return o
for s, suf in ((1, ''), (2, '_s')):
    shrink(col, s).save(f'{out}/city_col{suf}.webp', quality=80, method=6); shrink(nr, s).save(f'{out}/city_nr{suf}.jpg', quality=84, subsampling=0, optimize=True)
open(os.path.join(ROOT, 'src/city/surf-table.js'), 'w').write('// Written by tools/city-tex-build.py: [name, metres a tile covers, bump, mean colour (linear)], in layer order.\nexport const CITY_SURF = [\n' + ''.join('  ' + json.dumps(t) + ',\n' for t in T) + '];\n')
print({x: os.path.getsize(f'{out}/{x}') // 1024 for x in sorted(os.listdir(out)) if x.startswith('city')})
