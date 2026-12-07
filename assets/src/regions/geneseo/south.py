# Geneseo (IL), district "South side and I-80": the non-house buildings of the south side (the Oakwood Ave / IL 82
# and US 6 corridors down to I-80 exit 19, S Chicago St, the schools and the industrial west side), basic but
# recognisable: real footprint (from the map data), height, roof shape, colours and signs.
# Writes assets/models/regions/geneseo/south-<group>.glb (one file per cluster of buildings; meshopt-packed afterwards
# with tools/pack-glb.mjs). Background only:
#   TAT_ROOT=$PWD/ blender -b --factory-startup -P assets/src/regions/geneseo/south.py -- south-oakwood-n ...
#   (no group names = every group).  Add `--shots <dir>` for preview renders.
# Every building, its address and sources: docs/geneseo-south.md. Footprints are read from data/tiles by OSM way id
# (or by the nearest footprint centre for Microsoft outlines), so the models sit exactly where the map's boxes were.
# Each building is set on its own ground (the lowest terrain under its outline), walls carried 2.5 m below it.
import sys, math, json, os, base64, struct, glob
ROOT = os.environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/')
exec(open(ROOT + 'assets/src/landmarks.py').read(), globals())
SRC = ROOT + 'assets/src/regions/geneseo/'
LOUT = OUT + 'regions/geneseo/'

# ---------------------------------------------------------------- map data: footprints, ground, roads
_tiles = {}


def tile(tx, tz):
    k = (tx, tz)
    if k not in _tiles:
        f = ROOT + 'data/tiles/%d_%d.json' % (tx, tz)
        _tiles[k] = json.load(open(f)) if os.path.exists(f) else None
        t = _tiles[k]
        if t is not None:
            H = [0.0] * 676
            if isinstance(t.get('h'), (int, float)):
                H = [t['h'] / 100] * 676
            elif not t.get('hd'):
                u = base64.b64decode(t['h'])
                H = [struct.unpack_from('<h', u, i * 2)[0] / 100 for i in range(676)]
            else:
                u = base64.b64decode(t['hd'])
                i16 = lambda p: struct.unpack_from('<h', u, p)[0]
                q = i16(0); p = 2; H[0] = q / 50
                for i in range(1, 676):
                    dd = u[p]; p += 1
                    if dd == 128:
                        q = i16(p); p += 2
                    else:
                        q += dd - 256 if dd > 127 else dd
                    H[i] = q / 50
            t['_H'] = H
    return _tiles[k]


def ground(x, z):
    tx, tz = math.floor(x / 200), math.floor(z / 200)
    t = tile(tx, tz)
    H = t['_H']
    fx, fz = (x - tx * 200) / 8, (z - tz * 200) / 8
    i, j = min(24, math.floor(fx)), min(24, math.floor(fz))
    ax, az = fx - i, fz - j
    return (H[j * 26 + i] * (1 - ax) + H[j * 26 + i + 1] * ax) * (1 - az) + (H[j * 26 + 26 + i] * (1 - ax) + H[j * 26 + 27 + i] * ax) * az


_blds = None


def buildings():
    global _blds
    if _blds is None:
        _blds = []
        for tx in range(160, 195):
            for tz in range(20, 58):
                t = tile(tx, tz)
                if not t:
                    continue
                for b in t['b']:
                    p = b[0]
                    pts = [(p[i] + tx * 200, p[i + 1] + tz * 200) for i in range(0, len(p), 2)]
                    cx = sum(q[0] for q in pts) / len(pts)
                    cz = sum(q[1] for q in pts) / len(pts)
                    ex = b[7] if len(b) > 7 else {}
                    _blds.append({'pts': pts, 'cx': cx, 'cz': cz, 'y': b[1], 'h': b[2], 'id': ex.get('id'), 'name': b[5]})
    return _blds


def find(key):
    B = buildings()
    if isinstance(key, tuple):
        b = min(B, key=lambda b: math.hypot(b['cx'] - key[0], b['cz'] - key[1]))
        assert math.hypot(b['cx'] - key[0], b['cz'] - key[1]) < 4, ('no footprint at', key)
        return b
    for b in B:
        if b['id'] == key:
            return b
    raise KeyError(key)


_roads = None


def roads():
    """named / numbered streets (no service lanes) as segments [(ax, az, bx, bz, class)]"""
    global _roads
    if _roads is None:
        _roads = []
        for f in glob.glob(ROOT + 'data/roads/*.json'):
            d = json.load(open(f))
            for e in d['e']:
                pts = e[10]
                if e[3] >= 7 or not (any(33000 < pts[i] < 38200 and 8000 < pts[i + 1] < 11300 for i in range(0, len(pts), 2))):
                    continue
                for i in range(0, len(pts) - 2, 2):
                    _roads.append((pts[i], pts[i + 1], pts[i + 2], pts[i + 3], e[3]))
    return _roads


def nearest_road(x, z):
    best = (1e9, None)
    for ax, az, bx, bz, c in roads():
        dx, dz = bx - ax, bz - az
        L2 = dx * dx + dz * dz or 1e-9
        t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / L2))
        px, pz = ax + dx * t, az + dz * t
        d = math.hypot(px - x, pz - z) + (0 if c <= 4 else 8)  # prefer the main roads a little
        if d < best[0]:
            best = (d, (px, pz))
    return best[1]


# ---------------------------------------------------------------- small helpers
def inset(P, d):
    """CCW polygon offset inward by d (mitred, miters clamped)"""
    n = len(P)
    out = []
    for i in range(n):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]
        def nrm(p, q):
            dx, dy = q[0] - p[0], q[1] - p[1]
            L = math.hypot(dx, dy) or 1e-9
            return (-dy / L, dx / L)
        n1, n2 = nrm(a, b), nrm(b, c)
        bx, by = n1[0] + n2[0], n1[1] + n2[1]
        bl = math.hypot(bx, by)
        if bl < 1e-6:
            out.append((b[0] + n1[0] * d, b[1] + n1[1] * d))
            continue
        bx, by = bx / bl, by / bl
        cosh = bx * n1[0] + by * n1[1]
        m = min(3.0, 1 / max(cosh, 0.2)) * d
        out.append((b[0] + bx * m, b[1] + by * m))
    return out


def clean(P, tol=0.6):
    """drop near-duplicate and collinear points"""
    Q = []
    for p in P:
        if not Q or math.hypot(p[0] - Q[-1][0], p[1] - Q[-1][1]) > tol:
            Q.append(p)
    if len(Q) > 3 and math.hypot(Q[0][0] - Q[-1][0], Q[0][1] - Q[-1][1]) < tol:
        Q.pop()
    changed = True
    while changed and len(Q) > 3:
        changed = False
        for i in range(len(Q)):
            a, b, c = Q[i - 1], Q[i], Q[(i + 1) % len(Q)]
            cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
            if abs(cr) / (math.hypot(c[0] - a[0], c[1] - a[1]) or 1) < 0.25:
                Q.pop(i)
                changed = True
                break
    return Q


def flatwin(K, L, u0, u1, h0, h1, bays, ww, col=GLASS_C, lit=0.4, frame=None):
    """flat window panes on a wall (d = 0.03), `bays` across u0..u1"""
    bw = (u1 - u0) / bays
    for b in range(bays):
        c = u0 + bw * (b + 0.5)
        on = K.rnd.random() < lit
        if frame:
            K.quad(L, c - ww / 2 - 0.1, c + ww / 2 + 0.1, h0 - 0.1, h1 + 0.1, 0.02, frame)
        K.quad(L, c - ww / 2, c + ww / 2, h0, h1, 0.04, LIT_C if on else col, LIT if on else GLASS)


def sign(K, L, u, h, text, size, col, board=None, maxw=None, d=0.06):
    """letters on the wall (painted-on: front faces only), optional backing board"""
    if not text:
        return
    w = len(text) * size * 0.62
    if maxw and w > maxw:
        size *= maxw / w
        w = maxw
    if board:
        K.quad(L, u - w / 2 - 0.35, u + w / 2 + 0.35, h - 0.25, h + size * 1.05 + 0.2, d, board)
    K.text(text, L, u, h, d + 0.05, size, col, NEON, 0.06, res=1, front=True)


def pylon(K, x, y, z, text, size, col, board, hgt=6.0, w=None, facing=0.0):
    """free-standing pole sign at (x, y) (local), board facing the heading `facing` (radians, Blender xy)"""
    w = w or max(2.4, len(text) * size * 0.62 + 0.8)
    ca, sa = math.cos(facing), math.sin(facing)
    # frame: u along the board (perpendicular to facing), d toward the facing direction
    ux, uy = -sa, ca  # u direction (reads left to right seen from the front)
    dx, dy = ca, sa
    L = lambda u, h, d: (x + ux * (u - w / 2) + dx * d, y + uy * (u - w / 2) + dy * d, z + h)
    K.obox(L, w / 2 - 0.15, w / 2 + 0.15, -0.5, hgt - size * 1.6, -0.15, 0.15, lin('#5c5f63'))
    K.obox(L, 0, w, hgt - size * 1.6 - 0.2, hgt, -0.25, 0.25, board, BODY, ())
    K.text(text, L, w / 2, hgt - size * 1.2, 0.3, size, col, NEON, 0.06, res=1, front=True)
    Lb = lambda u, h, d: L(w - u, h, -d)
    K.text(text, Lb, w / 2, hgt - size * 1.2, 0.3, size, col, NEON, 0.06, res=1, front=True)


# ---------------------------------------------------------------- one building
SIDING, BRICK, TAN, WHITE, BEIGE = lin('#c9c2b0'), lin('#8a4b3a'), lin('#c2ad8a'), lin('#e6e3da'), lin('#d3c7ad')
GREY, DGREY, MET, SHINGLE, RED = lin('#9b9c98'), lin('#55575a'), lin('#b8bcbd'), lin('#4c4a48'), lin('#a8322c')


def facing_score(L, Ln, tgt):
    """how much this wall faces the target point (outward normal . direction), long walls preferred"""
    mid = L(Ln / 2, 0, 0)
    out = L(Ln / 2, 0, 1)
    nx, ny = out[0] - mid[0], out[1] - mid[1]
    dx, dy = tgt[0] - mid[0], tgt[1] - mid[1]
    dl = math.hypot(dx, dy) or 1
    return (nx * dx + ny * dy) / dl, min(1.0, Ln / 10)


DIRS = {'N': (0, 1), 'S': (0, -1), 'E': (1, 0), 'W': (-1, 0), 'NE': (0.7, 0.7), 'NW': (-0.7, 0.7), 'SE': (0.7, -0.7), 'SW': (-0.7, -0.7)}


def building(K, K1, s, anchor, report):
    b = find(s['k'])
    P = clean(local(b['pts'], anchor))
    if s.get('inset'):  # pull the walls in (an outline drawn a little over the kerb)
        P = inset(P, s['inset'])
    zg = min([ground(x, z) for x, z in b['pts']] + [b['y']]) - ground(*anchor)
    if 'dz' in s:
        zg += s['dz']
    H = s.get('h', b['h'])
    t = s.get('t', 'shop')
    wall = s.get('wall', BEIGE)
    trim = s.get('trim', scale(wall, 0.8))
    roofc = s.get('roof', lin('#6d6c68'))
    es = list(sides(P))
    # the front: the wall that faces the street (or a compass direction given as `front`)
    cx = sum(p[0] for p in P) / len(P)
    cy = sum(p[1] for p in P) / len(P)
    if s.get('front') in DIRS:
        dx, dy = DIRS[s['front']]
        tgt = (cx + dx * 500, cy + dy * 500)
    else:
        rx, rz = nearest_road(b['cx'], b['cz'])
        tgt = (rx - anchor[0], -(rz - anchor[1]))
    sc = [(facing_score(L, Ln, tgt), i) for i, L, Ln, mid in es]
    fi = max(sc, key=lambda q: q[0][0] * q[0][1])[1]
    fronts = {fi} | {i for (f, w), i in sc if f > 0.8 and w >= 0.8 and s.get('allfront')}
    z0 = zg
    sfh = s.get('sfh', min(3.4, H - 1.0))
    par = s.get('par', 0.8 if t in ('shop', 'office', 'strip', 'school') else 0)
    flat = t in ('shop', 'office', 'strip', 'school', 'metalflat') and s.get('rt', 'flat') == 'flat'
    rt = s.get('rt', 'flat' if flat else 'gable')
    if s.get('bare'):  # a canopy or other structure drawn only by its extras
        for extra in s.get('extra', ()):
            extra(K, K1, P, es, fi, z0, H, anchor)
        return finish_b(s, b, report, es[fi], z0, H, cx, cy)
    # ---- walls
    for i, L, Ln, mid in es:
        K.quad(L, 0, Ln, z0 - 2.5, z0, 0, scale(trim, 0.7))
        if t in ('metal', 'metalflat'):
            K.quad(L, 0, Ln, z0, z0 + H, 0, wall)
            if s.get('wainscot'):
                K.quad(L, 0, Ln, z0, z0 + 1.2, 0.02, s['wainscot'])
            if i in fronts:
                nd = s.get('doors', max(1, int(Ln / 14)))
                for k in range(nd):
                    u = Ln * (k + 0.5) / nd
                    K.quad(L, u - 2.0, u + 2.0, z0, z0 + min(4.2, H - 0.8), 0.03, lin('#d9d9d4'))
                    for r in range(1, 6):
                        K.quad(L, u - 2.0, u + 2.0, z0 + r * 0.7, z0 + r * 0.7 + 0.04, 0.04, lin('#a9a9a4'))
                if s.get('office'):
                    u = s['office']
                    K.quad(L, u - 1.5, u + 1.5, z0, z0 + 2.2, 0.03, GLASS_C, GLASS)
            continue
        if i in fronts and t in ('shop', 'strip'):
            m = 0.5
            units = s.get('units')
            if units and i == fi:
                n = len(units)
                for k, un in enumerate(units):
                    a, z = Ln * k / n, Ln * (k + 1) / n
                    storefront(K, L, a + m, z - m, z0, z0 + sfh, s.get('sf', lin('#3c3f42')), max(1, round((z - a) / 4.5)), rec=0.2, lit=0.75)
                    K.quad(L, a, a + m, z0, z0 + sfh, 0, wall)
                    K.quad(L, z - m, z, z0, z0 + sfh, 0, wall)
            else:
                bays = s.get('bays', max(1, round(Ln * s.get('glass', 0.5) / 4.0)))
                gw = Ln * s.get('glass', 0.5)
                g0 = (Ln - gw) / 2 if s.get('gpos') is None else s['gpos'] * (Ln - gw)
                storefront(K, L, g0, g0 + gw, z0, z0 + sfh, s.get('sf', lin('#3c3f42')), bays, rec=0.2, lit=0.75)
                K.quad(L, 0, g0, z0, z0 + sfh, 0, wall)
                K.quad(L, g0 + gw, Ln, z0, z0 + sfh, 0, wall)
            K.quad(L, 0, Ln, z0 + sfh, z0 + H, 0, wall)
            if s.get('band'):
                K.obox(L, 0, Ln, z0 + sfh, z0 + H + par, 0, 0.12, s['band'], BODY, ('d-', 'h-'))
            if s.get('awning'):
                K.obox(L, 0.3, Ln - 0.3, z0 + sfh - 0.05, z0 + sfh + 0.25, 0, 1.4, s['awning'], BODY, ('d-',))
        elif t in ('office', 'school', 'apts', 'hotel', 'house') or (t == 'shop' and Ln > 6 and s.get('sidewin', True) and t != 'strip'):
            K.quad(L, 0, Ln, z0, z0 + H, 0, wall)
            nfl = s.get('nfl', 1)
            fh = (H - (0.4 if flat else 0)) / nfl if t != 'shop' else H
            if t == 'shop':
                if i not in fronts and Ln > 10 and s.get('sidewin'):
                    flatwin(K, L, 2, Ln - 2, z0 + 0.9, z0 + 2.4, max(1, int(Ln / 6)), 1.6)
                if i in fronts:
                    pass
                continue
            bay = s.get('bay', 3.2)
            nb = max(1, int((Ln - 1.0) / bay))
            for f in range(nfl):
                h0 = z0 + f * fh + fh * 0.3
                if Ln > 3:
                    flatwin(K, L, 0.6, Ln - 0.6, h0, h0 + fh * s.get('wh', 0.45), nb, bay * s.get('ww', 0.45), frame=s.get('wframe'))
            if i == fi and t != 'apts':  # entrance
                u = s.get('door', Ln / 2)
                K.quad(L, u - 1.2, u + 1.2, z0, z0 + 2.4, 0.05, LIT_C if t == 'hotel' else GLASS_C, LIT if t == 'hotel' else GLASS)
                if s.get('porch', t in ('school', 'hotel', 'office')):
                    pc = s.get('porchc', trim)
                    K.obox(L, u - 2.6, u + 2.6, z0 + 2.9, z0 + 3.4, 0, 3.4, pc, BODY, ('d-',))
                    for uu in (u - 2.4, u + 2.4):
                        K.obox(L, uu - 0.15, uu + 0.15, z0, z0 + 2.9, 3.0, 3.3, pc, BODY, ('h-', 'h+'))
        else:
            K.quad(L, 0, Ln, z0, z0 + H, 0, wall)
            if i in fronts:
                u = Ln / 2
                K.quad(L, u - 1.0, u + 1.0, z0, z0 + 2.3, 0.04, GLASS_C, GLASS)
    # ---- roof
    top = z0 + H
    if rt == 'flat':
        roof(K, P, top, roofc, par=trim if par else None, parh=par)
        if s.get('junk', True) and len(P) >= 4:
            ar = abs(sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P)))) / 2
            rooftop_junk(K, cx, cy, top, K.rnd, n=min(4, int(ar / 300) + 1), spread=min(6, math.sqrt(ar) / 5))
    elif rt in ('gable', 'hip') and len(P) == 4:
        pitch_roof(K, P, top, s.get('rise', 2.5), roofc, rt == 'hip', wall, s.get('ridge_long', True), s.get('eave', 0.4))
    else:  # mansard / hipped look on any outline
        md = s.get('md', 2.5)
        rise = s.get('rise', 2.0)
        if rt == 'mansard' and s.get('mwall', 0) > 0:
            K.prism(P, top, top + s['mwall'], wall, top=False)
            top += s['mwall']
        E = inset(P, -s.get('eave', 0.5))
        I = inset(P, md)
        n = len(P)
        ctr = Vector((cx, cy, top - 5))
        for i in range(n):
            j = (i + 1) % n
            K.oface([Vector((E[i][0], E[i][1], top)), Vector((E[j][0], E[j][1], top)), Vector((I[j][0], I[j][1], top + rise)), Vector((I[i][0], I[i][1], top + rise))], ctr, roofc)
        K.face([(x, y, top + rise) for x, y in I], s.get('roof_top', roofc))
        K.face([(x, y, top) for x, y in E][::-1], scale(wall, 0.6))
    # ---- signs on the front
    i, L, Ln, mid = es[fi]
    tx = s.get('sign')
    if tx:
        if t in ('shop', 'strip') and not s.get('units'):
            hs = z0 + sfh + 0.25
            hmax = (z0 + H + par - 0.25) if rt in ('flat',) else z0 + H - 0.2
            size = s.get('ss', min(1.3, max(0.45, (hmax - hs) / 1.15)))
            sign(K, L, s.get('su', Ln / 2), hs, tx, size, s.get('sc', lin('#ffffff')), s.get('sb'), maxw=Ln * 0.8)
        elif t in ('metal', 'metalflat', 'office', 'school', 'apts', 'hotel', 'house'):
            hs = s.get('sh', z0 + H - 1.6 if t in ('metal', 'metalflat') else z0 + 2.9)
            if t in ('school', 'office', 'hotel') and s.get('porch', t in ('school', 'hotel', 'office')):
                u = s.get('door', Ln / 2)
                Lp = lambda uu, h, d: L(uu, h, d + 3.4)
                sign(K, Lp, u, z0 + 2.95, tx, s.get('ss', 0.38), s.get('sc', lin('#ffffff')), None, maxw=5.0, d=0.01)
            else:
                sign(K, L, s.get('su', Ln / 2), hs, tx, s.get('ss', 0.8), s.get('sc', lin('#1d2b52')), s.get('sb'), maxw=Ln * 0.8)
    if s.get('units'):
        n = len(s['units'])
        hs = z0 + sfh + 0.2
        size = s.get('ss', min(0.9, max(0.4, (z0 + H + par - 0.3 - hs) / 1.15)))
        for k, un in enumerate(s['units']):
            if un:
                a, z = Ln * k / n, Ln * (k + 1) / n
                sign(K, L, (a + z) / 2, hs, un, size, s.get('sc', lin('#ffffff')) if k not in s.get('ucol', {}) else s['ucol'][k],
                     s.get('sb'), maxw=(z - a) * 0.85)
    for extra in s.get('extra', ()):
        extra(K, K1, P, es, fi, z0, H, anchor)
    # ---- LOD1: the block with its roof and a front window band
    if rt == 'flat' or rt not in ('gable', 'hip') or len(P) != 4:
        K1.prism(P, z0 - 2.5, z0 + H + par, wall, topcol=roofc)
        if rt != 'flat':
            K1.face([(x, y, z0 + H + par + s.get('rise', 2.0) * 0.6) for x, y in inset(P, s.get('md', 2.5) * 0.6)], roofc)
            K1.prism(inset(P, s.get('md', 2.5) * 0.6), z0 + H + par, z0 + H + par + s.get('rise', 2.0) * 0.6, roofc, top=False)
    else:
        K1.prism(P, z0 - 2.5, z0 + H, wall, top=False)
        pitch_roof(K1, P, z0 + H, s.get('rise', 2.5), roofc, rt == 'hip', wall, s.get('ridge_long', True), 0.2)
    if t not in ('metal', 'metalflat'):
        K1.quad(L, 0.5, Ln - 0.5, z0 + 0.6, z0 + min(H - 0.5, 2.8), 0.05, LIT_C, LIT)
    return finish_b(s, b, report, es[fi], z0, H, cx, cy)


def finish_b(s, b, report, fe, z0, H, cx, cy):
    i, L, Ln, mid = fe
    fm, fo = L(Ln / 2, 0, 0), L(Ln / 2, 0, 1)
    report.append((s.get('sign') or s.get('label') or str(s['k']), round(b['cx'], 1), round(b['cz'], 1),
                   (fm[0], fm[1], z0 + H / 2), math.degrees(math.atan2(fo[0] - fm[0], -(fo[1] - fm[1]))), max(Ln, H * 2)))
    # clear box: a small box well inside the outline (clearLots drops a footprint when the box's centre lies inside it or
    # one of its corners / edge middles lies in the box), so neighbouring buildings are never caught
    x, z, r = interior(b['pts'])
    hb = round(max(0.3, min(2.0, r * 0.5)), 2)
    return [round(x, 2), round(z, 2), hb, hb]


def inpoly(x, z, P):
    c = False
    for i in range(len(P)):
        (ax, az), (bx, bz) = P[i - 1], P[i]
        if (az > z) != (bz > z) and x < ax + (z - az) * (bx - ax) / (bz - az):
            c = not c
    return c


def edge_dist(x, z, P):
    d = 1e9
    for i in range(len(P)):
        (ax, az), (bx, bz) = P[i - 1], P[i]
        dx, dz = bx - ax, bz - az
        t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / ((dx * dx + dz * dz) or 1e-9)))
        d = min(d, math.hypot(ax + dx * t - x, az + dz * t - z))
    return d


def interior(P):
    """the point inside polygon P farthest from its edges (grid search), and that distance"""
    xs, zs = [p[0] for p in P], [p[1] for p in P]
    best = (-1, 0, 0)
    n = 24
    for i in range(n + 1):
        for j in range(n + 1):
            x = min(xs) + (max(xs) - min(xs)) * i / n
            z = min(zs) + (max(zs) - min(zs)) * j / n
            if inpoly(x, z, P):
                d = edge_dist(x, z, P)
                if d > best[0]:
                    best = (d, x, z)
    return best[1], best[2], best[0]


def pitch_roof(K, P, z, rise, col, hip, wall, long=True, eave=0.4):
    """gable / hip roof over a 4-sided outline: the ridge joins the middles of the two shorter (or longer) sides"""
    l = [math.hypot(P[(i + 1) % 4][0] - P[i][0], P[(i + 1) % 4][1] - P[i][1]) for i in range(4)]
    a = 0 if (l[0] + l[2] < l[1] + l[3]) == long else 1  # sides a and a+2 are the gable ends
    E = inset(P, -eave)
    m1 = ((E[a][0] + E[a + 1][0]) / 2, (E[a][1] + E[a + 1][1]) / 2)
    m2 = ((E[(a + 2) % 4][0] + E[(a + 3) % 4][0]) / 2, (E[(a + 2) % 4][1] + E[(a + 3) % 4][1]) / 2)
    if hip:
        w = (l[a] + l[(a + 2) % 4]) / 4
        dx, dy = m2[0] - m1[0], m2[1] - m1[1]
        dl = math.hypot(dx, dy) or 1
        k = min(w, dl * 0.45) / dl
        m1, m2 = (m1[0] + dx * k, m1[1] + dy * k), (m2[0] - dx * k, m2[1] - dy * k)
    r1, r2 = (m1[0], m1[1], z + rise), (m2[0], m2[1], z + rise)
    ctr = Vector(((P[0][0] + P[2][0]) / 2, (P[0][1] + P[2][1]) / 2, z - 3))
    p = [(x, y, z) for x, y in E]
    A, B, C, D = p[a], p[(a + 1) % 4], p[(a + 2) % 4], p[(a + 3) % 4]
    K.oface([Vector(B), Vector(C), Vector(r2), Vector(r1)], ctr, col)
    K.oface([Vector(D), Vector(A), Vector(r1), Vector(r2)], ctr, col)
    K.oface([Vector(A), Vector(B), Vector(r1)], ctr, col if hip else wall)
    K.oface([Vector(C), Vector(D), Vector(r2)], ctr, col if hip else wall)
    K.face([(x, y, z) for x, y in E][::-1], scale(wall, 0.6))


# ---------------------------------------------------------------- extras (canopies, pumps, silos, pylons)
def canopy(brand, stripe, under=lin('#f2f0ea'), h=5.0, th=0.9, pumps=True, text=None, tc=lin('#ffffff')):
    """gas station canopy over its own footprint (map 'roof' outline): fascia with the brand colours, lit underside,
    posts and pump islands along the long axis"""
    def f(K, K1, P, es, fi, z0, H, anchor):
        n = len(P)
        cx = sum(p[0] for p in P) / n
        cy = sum(p[1] for p in P) / n
        K.prism(P, z0 + h, z0 + h + th, brand, top=False)
        K.face([(x, y, z0 + h + th) for x, y in P], lin('#bdbdb8'))
        K.face([(x, y, z0 + h) for x, y in P][::-1], under, LIT)
        for i, L, Ln, mid in es:
            K.quad(L, 0, Ln, z0 + h + 0.2, z0 + h + 0.45, 0.02, stripe)
            if text and Ln > 12:
                K.text(text, L, Ln / 2, z0 + h + 0.5, 0.05, 0.36, tc, NEON, 0.05, res=1, front=True)
        # the long axis
        i, L, Ln, mid = max(es, key=lambda e: e[2])
        w = min(e[2] for e in es)
        np_ = max(2, round(Ln / 9))
        for row in ((w / 2,) if w < 14 else (w * 0.28, w * 0.72)):
            for k in range(np_):
                u = Ln * (k + 0.5) / np_
                p = L(u, 0, -row)
                K.box(p[0] - 0.25, p[0] + 0.25, p[1] - 0.25, p[1] + 0.25, z0 - 0.5, z0 + h, lin('#dcdcd8'))
                if pumps:
                    q0 = L(u - 0.55, 0, -row - 0.45)
                    K.obox(lambda uu, hh, dd, row=row: L(uu, hh, -row + dd), u - 1.6, u - 0.6, z0, z0 + 1.8, -0.35, 0.35, lin('#e8e8e4'), BODY, ('h-',))
                    K.obox(lambda uu, hh, dd, row=row: L(uu, hh, -row + dd), u - 1.6, u - 0.6, z0 + 1.2, z0 + 1.65, -0.36, 0.36, brand, BODY, ('h-',))
                    K.obox(lambda uu, hh, dd, row=row: L(uu, hh, -row + dd), u - 2.3, u + 0.4, z0, z0 + 0.2, -0.7, 0.7, lin('#c9c6be'), BODY, ('h-',))
        K1.prism(P, z0 + h, z0 + h + th, brand, topcol=lin('#bdbdb8'))
        K1.face([(x, y, z0 + h) for x, y in P][::-1], under, LIT)
    return f


def pole_sign(text, size, col, board, at, hgt=7.0, facing=None):
    """a pylon sign at game (x, z), facing the nearest road (or `facing` degrees, 0 = north)"""
    def f(K, K1, P, es, fi, z0, H, anchor):
        x, y = at[0] - anchor[0], -(at[1] - anchor[1])
        zz = ground(*at) - ground(*anchor)
        if facing is None:
            rx, rz = nearest_road(*at)
            a = math.atan2(-(rz - at[1]), rx - at[0])
        else:
            a = math.radians(90 - facing)
        pylon(K, x, y, zz, text, size, col, board, hgt, facing=a)
    return f


def silo(at, r, hgt, col=lin('#c8ccce'), cap=lin('#aeb3b5')):
    def f(K, K1, P, es, fi, z0, H, anchor):
        x, y = at[0] - anchor[0], -(at[1] - anchor[1])
        zz = ground(*at) - ground(*anchor)
        K.cyl(x, y, r, zz - 1, zz + hgt, col, BODY, 16, top=False)
        K.cyl(x, y, r, zz + hgt, zz + hgt + r * 0.5, cap, BODY, 16, r1=0.3)
        for k in range(1, int(hgt / 2.5)):
            K.cyl(x, y, r + 0.05, zz + k * 2.5, zz + k * 2.5 + 0.12, scale(col, 0.85), BODY, 16, top=False)
        K1.cyl(x, y, r, zz - 1, zz + hgt, col, BODY, 8, top=False)
        K1.cyl(x, y, r, zz + hgt, zz + hgt + r * 0.5, cap, BODY, 8, r1=0.3)
    return f


# ---------------------------------------------------------------- the buildings, by group
exec(open(SRC + 'south_spec.py').read(), globals())  # GROUPS: the data, in south_spec.py next to this file


def build_group(name, render_dir=None):
    g = GROUPS[name]
    anchor = g['anchor']
    K = Kit(hash(name) % 1000, ao=3.0)
    K1 = Kit(hash(name) % 1000 + 1, ao=3.0)
    report, clears = [], []
    for s in g['b']:
        clears.append(building(K, K1, s, anchor, report))
    lod0 = K.obj(name + '_lod0')
    lod1 = K1.obj(name + '_lod1')
    res = finish(name, [lod0, lod1], anchor)
    res['clear'] = clears
    res['built'] = report
    if render_dir:
        xs = [c[0] - anchor[0] for c in clears]
        zs = [-(c[1] - anchor[1]) for c in clears]
        cx, cy = (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2
        dist = max(40, (max(xs) - min(xs) + max(zs) - min(zs)) * 0.9)
        lod1.hide_render = True
        res['png'] = []
        for k, (yaw, pitch) in enumerate(g.get('views', ((30, 25), (210, 25)))):
            p = render_dir + '/%s_%d.png' % (name, k)
            lm_preview(p, (cx, cy, 3), dist, yaw, pitch, (1000, 700), 35)
            bpy.ops.render.render(write_still=True)
            res['png'].append(p)
        if EACH:
            for k, r in enumerate(report):
                p = render_dir + '/%s_b%02d.png' % (name, k)
                lm_preview(p, r[3], r[5] * 1.2 + 10, r[4] + 30, 12, (640, 420), 35)
                bpy.ops.render.render(write_still=True)
    return res


if __name__ == '__main__' or True:
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    shots_dir = None
    EACH = '--each' in argv
    argv = [a for a in argv if a != '--each']
    if '--shots' in argv:
        k = argv.index('--shots')
        shots_dir = argv[k + 1]
        argv = argv[:k] + argv[k + 2:]
    names = argv or list(GROUPS)
    out = {}
    for n in names:
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        out[n] = build_group(n, shots_dir)
        print('RESULT', n, json.dumps({k: v for k, v in out[n].items() if k != 'png'}))
    json.dump(out, open(SRC + 'south_out.json' if not shots_dir else shots_dir + '/south_out.json', 'w'), indent=1)
