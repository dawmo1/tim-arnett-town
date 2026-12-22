# The leaf atlas for trees, shrubs and grass (assets/textures/leaves.webp, src/city/trees.js): 4 x 3 cells of 512 px, made from
# CC0 leaf and bark scans (ambientCG, downloaded into CACHE) laid on drawn twigs. Leaves are stored pale and nearly neutral, so the
# game tints them (species, season). Run: python3 tools/tree-atlas.py [cache dir]
import io, math, os, random, sys, urllib.request, zipfile
import numpy as np
from scipy import ndimage
from PIL import Image, ImageDraw, ImageFilter
CACHE = sys.argv[1] if len(sys.argv) > 1 else 'tools/cache/leaf'; os.makedirs(CACHE, exist_ok=True)
C = 1024; R = random.Random(7)
def z(a):
    p = f'{CACHE}/{a}.zip'
    if not os.path.exists(p): open(p, 'wb').write(urllib.request.urlopen(urllib.request.Request(f'https://ambientcg.com/get?file={a}_1K-JPG.zip', headers={'User-Agent': 'texture-fetch'}), timeout=120).read())
    return zipfile.ZipFile(p)
def pic(a, k): f = z(a); return Image.open(io.BytesIO(f.read(next(n for n in f.namelist() if n.endswith(f'_{k}.jpg')))))
def leaves(a, neutral=0.72):  # cut a leaf set into single leaves, upright (stem down), pale
    col = np.asarray(pic(a, 'Color').convert('RGB'), float) / 255; op = np.asarray(pic(a, 'Opacity').convert('L'), float) / 255
    lab, n = ndimage.label(op > 0.5); out = []
    for i, s in enumerate(ndimage.find_objects(lab)):
        if (s[0].stop - s[0].start) < 60: continue
        m = np.where(lab[s] == i + 1, op[s], 0); c = col[s]; lum = c @ np.array([0.3, 0.59, 0.11]); w = m > 0.5; mean = lum[w].mean()
        hue = c / np.maximum(lum[..., None], 0.02); hue = np.clip(1 + (hue / hue[w].mean(0) - 1) * 0.22, 0.85, 1.15)
        v = np.clip((lum / mean - 1) * 1.25 + 1, 0.3, 1.5) * neutral
        out.append(Image.fromarray((np.dstack([np.clip(v[..., None] * hue, 0, 1), m]) * 255).astype('uint8'), 'RGBA'))
    return out
def shade(im, k): a = np.asarray(im, float).copy(); a[..., :3] = np.clip(a[..., :3] * k, 0, 255); return Image.fromarray(a.astype('uint8'), 'RGBA')
def put(cell, leaf, x, y, ang, size, k):  # leaf's stem at (x, y), pointing along ang (0 = up, clockwise)
    s = size / leaf.height; im = shade(leaf.resize((max(2, int(leaf.width * s * R.uniform(0.75, 1.05))), max(2, int(size)))), k)
    pad = Image.new('RGBA', (im.width * 2 + int(size) * 2,) * 2); c = pad.width // 2; pad.paste(im, (c - im.width // 2, c - im.height)); pad = pad.rotate(-ang, Image.BICUBIC)
    cell.alpha_composite(pad, (int(x) - c, int(y) - c)) if 0 <= int(x) - c and 0 <= int(y) - c and int(x) + c < cell.width and int(y) + c < cell.height else None
def twigs(d, x, y, ang, L, w, depth, pts, col, wob=16, n=6, fork=0.55):
    for i in range(n):
        x2 = x + math.sin(math.radians(ang)) * L / n; y2 = y - math.cos(math.radians(ang)) * L / n
        ww = w * (1 - 0.6 * i / n); d.line([x, y, x2, y2], fill=col, width=max(5, round(ww))); x, y = x2, y2; pts.append((x, y, ang, depth, i / n))
        if depth > 0 and (i >= 1 or depth > 1): twigs(d, x, y, ang + (1 if i % 2 else -1) * R.uniform(32, 58), L * fork * (1.15 - i / n * 0.6), ww * 0.6, depth - 1, pts, col, wob, max(3, n - 1), fork)
        ang += R.uniform(-wob, wob)
def cluster(sets, size, count, depth=2, spread=70, L=0.62, droop=0):
    P = 300; im = Image.new('RGBA', (C + 2 * P,) * 2); d = ImageDraw.Draw(im); pts = []
    twigs(d, P + C / 2, P + C * 0.98, R.uniform(-5, 5), C * L, 13, depth, pts, (92, 74, 58, 255), n=7, fork=0.72)
    pts = [p for p in pts if p[3] < depth or p[4] > 0.2]
    m = size * 0.95; pts = [p for p in pts if P + m < p[0] < P + C - m and P + m < p[1] < P + C - m * 0.5]
    # (evenly spread, so the card fills: each leaf goes on the emptiest of a few twig points)
    used = []
    for i in range(count):
        x, y, a, dp, t = max((R.choice(pts) for _ in range(5)), key=lambda q: min([(q[0] - u) ** 2 + (q[1] - v) ** 2 for u, v in used[-60:]] or [1e9])); used.append((x, y)); f = i / count
        put(im, R.choice(sets), x + R.uniform(-14, 14), y + R.uniform(-14, 14), a + R.uniform(-spread, spread) + droop * R.uniform(0.3, 1) * (1 if math.sin(math.radians(a)) >= 0 else -1), size * R.uniform(0.7, 1.15), 0.55 + 0.5 * f + R.uniform(-0.08, 0.08))
    return im.crop((P, P, P + C, P + C))
def bare(depth, w, n, fork, L, wob):
    im = Image.new('RGBA', (C, C)); pts = []; twigs(ImageDraw.Draw(im), C / 2, C * 0.99, 0, C * L, w, depth, pts, (150, 136, 122, 255), wob, n, fork); return im
def pinnate(leaf):  # honey locust: a stem of small leaflets
    im = Image.new('RGBA', (400, 700)); d = ImageDraw.Draw(im); d.line([200, 690, 200, 60], fill=(130, 130, 90, 255), width=5)
    for i in range(12):
        for s in (-1, 1): put(im, R.choice(leaf), 200, 640 - i * 50, s * R.uniform(60, 78), 120 * (1 - i * 0.025), R.uniform(0.85, 1.1))
    return im
def pine():  # white pine: tufts of long needles along a twig
    im = Image.new('RGBA', (C, C)); d = ImageDraw.Draw(im); pts = []; twigs(d, C / 2, C * 0.99, 0, C * 0.62, 12, 1, pts, (96, 78, 60, 255), 8, 7, 0.75)
    for k in range(2600):
        x, y, a, dp, t = R.choice(pts); b = math.radians(a + R.uniform(-62, 62)); l = R.uniform(90, 190); v = int(255 * (0.4 + 0.5 * k / 2600) * R.uniform(0.85, 1.1))
        d.line([x, y, x + math.sin(b) * l, y - math.cos(b) * l], fill=(int(v * 0.88), v, int(v * 0.86), 255), width=R.choice([3, 4, 4, 5]))
    return im
def spruce():
    sets = [l.rotate(90, expand=True) for l in leaves('LeafSet019', 0.7)]; sets = [s if s.height > s.width else s.rotate(90, expand=True) for s in sets]; sets = sets[1:]
    P = 300; im = Image.new('RGBA', (C + 2 * P,) * 2); d = ImageDraw.Draw(im); d.line([P + C / 2, P + C, P + C / 2, P + 120], fill=(92, 74, 58, 255), width=12)
    for i in range(13):
        y = P + C * 0.9 - i * C * 0.062
        for s in (-1, 1): put(im, R.choice(sets), P + C / 2, y, s * R.uniform(48, 64), C * 0.5 * (1.05 - i * 0.05), 0.7 + 0.3 * R.random())
    put(im, sets[-1], P + C / 2, P + C * 0.35, 0, C * 0.32, 1); return im.crop((P, P, P + C, P + C))
def tuft(kind):
    s = 512; im = Image.new('RGBA', (s, s)); d = ImageDraw.Draw(im); n = {'lawn': 80, 'tall': 100, 'weed': 34, 'reed': 26}[kind]
    for k in range(n):
        x = s / 2 + R.gauss(0, 60 if kind != 'reed' else 80); a = (x - s / 2) / 170 + R.uniform(-0.35, 0.35); h = s * R.uniform(0.45, 0.93) * (0.75 if kind == 'lawn' else 1); w = R.uniform(5, 10) if kind != 'reed' else R.uniform(8, 14); v = 0.45 + 0.5 * k / n * R.uniform(0.8, 1.1)
        L, Q = [], []
        for i in range(9):
            t = i / 8; px = x + math.sin(a * (0.4 + t)) * h * t * (0.75 if kind != 'reed' else 0.35); py = s - 2 - h * t * (1 - 0.15 * abs(a) * t); ww = w * (1 - t) ** 0.7 + 0.8; L.append((px - ww, py)); Q.append((px + ww, py))
        g = int(255 * v); d.polygon(L + Q[::-1], fill=(int(g * 0.9), g, int(g * 0.72), 255)); tip = L[-1]
        if kind == 'tall' and k % 3 == 0:
            for j in range(9): q = tip[0] + R.uniform(-7, 7); d.ellipse([q - 6, tip[1] + j * 9 - 6, q + 6, tip[1] + j * 9 + 6], fill=(226, 206, 160, 255))
        if kind == 'reed' and k % 4 == 0: d.rounded_rectangle([tip[0] - 9, tip[1] - 6, tip[0] + 9, tip[1] + 74], 9, fill=(120, 84, 52, 255))
        if kind == 'weed' and k % 4 == 0:
            for j in range(8): b = j * 0.785; d.ellipse([tip[0] + math.cos(b) * 13 - 8, tip[1] + math.sin(b) * 13 - 8, tip[0] + math.cos(b) * 13 + 8, tip[1] + math.sin(b) * 13 + 8], fill=(255, 250, 235, 255))
            d.ellipse([tip[0] - 9, tip[1] - 9, tip[0] + 9, tip[1] + 9], fill=(240, 200, 60, 255))
    return im
def bark(a, v):
    im = pic(a, 'Color').convert('RGB'); g = np.asarray(im, float) / 255; g = g / g.mean() * v; g = g.mean(2, keepdims=True) * 0.5 + g * 0.5; g = np.clip((g - v) * 0.62 + v, 0, 1) * np.array([1.04, 0.98, 0.9])
    h = Image.fromarray((g * 255).astype('uint8')).resize((512, C)); return h.crop((0, 0, 256, C)).convert('RGBA')
oak, maple, oval, small, heart = leaves('LeafSet016'), leaves('LeafSet010'), leaves('LeafSet014'), leaves('LeafSet001', 0.76), leaves('LeafSet004', 0.74)
box = leaves('LeafSet002', 0.7)
gr = Image.new('RGBA', (C, C)); [gr.paste(tuft(k), ((i % 2) * 512, (i // 2) * 512)) for i, k in enumerate(['lawn', 'tall', 'weed', 'reed'])]
bk = Image.new('RGBA', (C, C)); [bk.paste(bark(a, v), (i * 256, 0)) for i, (a, v) in enumerate([('Bark001', 0.42), ('Bark006', 0.5), ('Bark007', 0.55), ('Bark014', 0.42)])]
cells = [cluster(oak, 165, 170), cluster(maple, 165, 170), cluster(oval, 135, 230), cluster([pinnate(small) for _ in range(5)], 250, 130, spread=60, droop=20),
         cluster(heart, 140, 210, droop=25), spruce(), pine(), cluster(box, 190, 260, spread=55, L=0.72),
         bare(4, 12, 6, 0.62, 0.66, 14), bare(4, 9, 7, 0.55, 0.7, 9), bk, gr]
A = Image.new('RGBA', (4 * C, 3 * C)); [A.paste(c, ((i % 4) * C, (i // 4) * C)) for i, c in enumerate(cells)]
A = A.resize((2048, 1536), Image.LANCZOS); a = np.asarray(A, float).copy()
# colour bleeds out under the transparent parts, so no dark fringe
rgb, al = a[..., :3], a[..., 3:] / 255; acc, w = rgb * al, al.copy()
for r in (2, 6, 18, 50):
    f = lambda q: ndimage.uniform_filter(q, (r * 2 + 1, r * 2 + 1, 0))
    ba, bw = f(rgb * al), f(al); fill = ba / np.maximum(bw, 1e-4); need = (w < 0.02) & (bw > 1e-3); acc = np.where(need, fill, acc); w = np.where(need, 1, w)
out = np.dstack([np.clip(np.where(al > 0.02, rgb, acc), 0, 255), a[..., 3]]).astype('uint8')
Image.fromarray(out, 'RGBA').save('assets/textures/leaves.webp', quality=82, alpha_quality=80, method=6, exact=True); print(os.path.getsize('assets/textures/leaves.webp'))
