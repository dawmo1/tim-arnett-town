#!/usr/bin/env python3
# The shared surface library (src/matlib.js): photo-scanned CC0 materials from ambientCG packed into two sheets, 8 x 4
# cells, one cell a surface. surf_col: colour. surf_nr: R, G = normal x, y; B = roughness. Two sizes (1x: 512 px cells for High
# and Ultra, _s: 256 px for Low and Medium), and src/matlib-table.js with each surface's size in metres, metalness and mean
# colour. Adding a surface: put it at the END of S (the order is the layer number other files bake into vertices), then
#   python3 tools/matlib-build.py <download folder>
import io, json, os, sys, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); DL = sys.argv[1]; os.makedirs(DL, exist_ok=True)
# name, ambientCG asset, metres one tile covers, metalness
S = [('brick', 'Bricks082C', 1.6, 0), ('brickOld', 'Bricks097', 1.6, 0), ('concrete', 'Concrete034', 2.5, 0), ('concreteWorn', 'Concrete042A', 2.5, 0),
     ('plaster', 'Plaster001', 1.6, 0), ('siding', 'WoodSiding009', 1.6, 0), ('woodFloor', 'WoodFloor051', 1.8, 0), ('parquet', 'WoodFloor070', 1.6, 0),
     ('planks', 'Planks037A', 1.8, 0), ('wood', 'Wood088', 1.2, 0), ('carpet', 'Carpet016', 0.8, 0), ('carpetDeep', 'Carpet012', 0.8, 0),
     ('fabric', 'Fabric085', 0.35, 0), ('leather', 'Leather026', 0.5, 0), ('marble', 'Marble012', 2.0, 0), ('marbleDark', 'Marble016', 2.0, 0),
     ('tile', 'Tiles107', 1.2, 0), ('tileSmall', 'Tiles133A', 1.0, 0), ('tileStone', 'Tiles141', 1.8, 0), ('checker', 'Tiles074', 1.2, 0),
     ('terrazzo', 'Terrazzo013', 1.2, 0), ('ceiling', 'OfficeCeiling001', 1.2, 0), ('steel', 'Metal009', 0.8, 1), ('powder', 'Metal027', 0.5, 0),
     ('corrugated', 'CorrugatedSteel005', 1.6, 0.9), ('plate', 'DiamondPlate008C', 0.8, 0.9), ('rust', 'Rust009', 1.2, 0.3), ('shingle', 'RoofingTiles013A', 1.6, 0),
     ('asphalt', 'Asphalt031', 2.5, 0), ('gravel', 'Gravel043', 1.5, 0), ('dirt', 'Ground106', 2.0, 0), ('rubber', 'Rubber004', 0.5, 0)]
def fetch(a):
    p = os.path.join(DL, a + '.zip')
    if not os.path.exists(p):
        d = urllib.request.urlopen(urllib.request.Request(f'https://ambientcg.com/get?file={a}_1K-JPG.zip', headers={'User-Agent': 'texture-fetch'}), timeout=120).read(); open(p, 'wb').write(d)
    return a
def load(a, kind, mode):
    z = zipfile.ZipFile(os.path.join(DL, a + '.zip')); n = [x for x in z.namelist() if x.endswith('_' + kind + '.jpg')]
    return Image.open(io.BytesIO(z.read(n[0]))).convert(mode) if n else None
with ThreadPoolExecutor(6) as ex: list(ex.map(fetch, [s[1] for s in S]))
C = 512; col = Image.new('RGB', (C * 8, C * 4)); nr = Image.new('RGB', (C * 8, C * 4), (128, 128, 200)); T = []
for i, (name, a, m, metal) in enumerate(S):
    c = load(a, 'Color', 'RGB').resize((C, C), Image.BOX); n = load(a, 'NormalGL', 'RGB').resize((C, C), Image.BOX); r = load(a, 'Roughness', 'L')
    r = r.resize((C, C), Image.LANCZOS) if r else Image.new('L', (C, C), 160)
    x, y = (i % 8) * C, (i // 8) * C; col.paste(c, (x, y)); g = n.split(); nr.paste(Image.merge('RGB', (g[0], g[1], r)), (x, y))
    lin = np.where((v := np.asarray(c) / 255) <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4).reshape(-1, 3).mean(0)
    T.append([name, m, metal, [round(float(k), 3) for k in lin]])
out = os.path.join(ROOT, 'assets/textures')
def shrink(im, s): # (a cell at a time, wrapped round itself: shrinking the whole sheet mixes neighbours into each cell's edge = seams)
    if s == 1: return im
    o = Image.new('RGB', (im.width // s, im.height // s)); c = C // s
    for i in range(32):
        x, y = i % 8, i // 8; a = np.pad(np.asarray(im.crop((x * C, y * C, x * C + C, y * C + C))), ((16, 16), (16, 16), (0, 0)), mode='wrap')
        o.paste(Image.fromarray(a).resize((c + 32 // s, c + 32 // s), Image.LANCZOS).crop((16 // s, 16 // s, 16 // s + c, 16 // s + c)), (x * c, y * c))
    return o
for s, suf in ((1, ''), (2, '_s')):
    shrink(col, s).save(f'{out}/surf_col{suf}.webp', quality=82, method=6)
    shrink(nr, s).save(f'{out}/surf_nr{suf}.jpg', quality=86, subsampling=0, optimize=True)
with open(os.path.join(ROOT, 'src/matlib-table.js'), 'w') as f:
    f.write('// Written by tools/matlib-build.py: [name, metres a tile covers, metalness, mean colour (linear)], in layer order.\nexport const SURF = [\n' + ''.join('  ' + json.dumps(t) + ',\n' for t in T) + '];\n')
print({x: os.path.getsize(f'{out}/{x}') // 1024 for x in sorted(os.listdir(out))})
