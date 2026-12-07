# Geneseo (IL) north side: the non-house buildings from the Hennepin Canal down to Wells / North St
# (map box x 33350-37750, z 4650-7500) -> assets/models/regions/geneseo/north-<name>.glb.
# Basic but recognisable exteriors (Dain: "dont make them super heavy detailed just basic"): the real footprint
# (OSM / Microsoft, in north_footprints.json, game x/z), height and storeys, roof shape, colours and the signature
# bits (school / hospital signs, church towers, the Casey's canopy, the apartment tower). Not enterable.
# Sources and what is unverified: docs/geneseo-north.md. Background only (one Blender at a time):
#   TAT_ROOT=$PWD/ blender -b --factory-startup -P assets/src/regions/geneseo/north.py -- all      (or names)
# Blender X = game x - anchor x, Blender Y = -(game z - anchor z), Z up; the base (0) is the entry's y.
import sys, math, json, os
ROOT = __import__('os').environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/') + ''
exec(open(ROOT + 'assets/src/landmarks.py').read(), globals())
SRC = os.environ.get('TAT_BLEND', '/tmp/tat-north-blend/')  # .blend copies are not kept in the repo (this file is the source)
LOUT = OUT + 'regions/geneseo/'
SHOTS = os.environ.get('TAT_SHOTS', '')
FP = json.load(open(ROOT + 'assets/src/regions/geneseo/north_footprints.json'))
RESULTS = {}

DIRS = {'N': (0, 1), 'S': (0, -1), 'E': (1, 0), 'W': (-1, 0)}
DARK = lin('#2a2724')
WHITE = lin('#f0ede6')
SHINGLE = lin('#4d4b48')
METAL_ROOF = lin('#8d9094')


class Site:
    """one model: an anchor (the main footprint's centre), the base height and how far the walls go down"""

    def __init__(self, key, rise=0.6):
        f = FP[key]
        self.key = key
        self.anchor = tuple(f['c'])
        g0, g1 = f['g']
        self.base = round(g0 + rise * (g1 - g0), 2)
        self.below = round(self.base - g0 + 0.6, 2)
        seed = sum(ord(c) * (i + 1) for i, c in enumerate(key))
        self.K = Kit(seed, ao=4.0)
        self.K1 = Kit(seed + 1, ao=4.0)
        self.clear = []
        self.notes = []

    def G(self, gx, gz):
        return (gx - self.anchor[0], -(gz - self.anchor[1]))

    def poly(self, key):
        p = FP[key]['pts']
        P = local([(p[i], p[i + 1]) for i in range(0, len(p), 2)], self.anchor)
        self.clear.append(clear_box(FP[key]))
        return P

    def rect(self, gx0, gx1, gz0, gz1):
        a, b = self.G(gx0, gz0), self.G(gx1, gz1)
        return rect(min(a[0], b[0]), max(a[0], b[0]), min(a[1], b[1]), max(a[1], b[1]))


def inside(pts, x, z):
    c = False
    n = len(pts)
    for i in range(n):
        (ax, az), (bx, bz) = pts[i], pts[(i + 1) % n]
        if (az > z) != (bz > z) and x < ax + (z - az) * (bx - ax) / (bz - az):
            c = not c
    return c


def clear_box(f):
    """a small box well inside the footprint: the tile drops a building when a corner or the centre of a clear box
    is inside its outline, so this takes only this one (no neighbours)"""
    p = f['pts']
    pts = [(p[i], p[i + 1]) for i in range(0, len(p), 2)]
    x0, x1 = min(q[0] for q in pts), max(q[0] for q in pts)
    z0, z1 = min(q[1] for q in pts), max(q[1] for q in pts)
    best, bd = None, -1
    for i in range(1, 30):
        for j in range(1, 30):
            x, z = x0 + (x1 - x0) * i / 30, z0 + (z1 - z0) * j / 30
            if not inside(pts, x, z):
                continue
            d = min(seg_d(x, z, pts[k], pts[(k + 1) % len(pts)]) for k in range(len(pts)))
            if d > bd:
                best, bd = (x, z), d
    h = round(max(0.5, min(3.0, bd * 0.5)), 1)
    return [round(best[0], 2), round(best[1], 2), h, h]


def seg_d(x, z, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    l2 = dx * dx + dz * dz or 1
    t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2))
    return math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)


# ---------------------------------------------------------------- pieces
def wall(K, L, Ln, z0, H, col, floors=1, fh=3.6, f0=0.0, bay=3.6, ww=1.6, wh=1.5, sill=1.0, lit=0.4,
         glass=GLASS_C, edge=1.0, skip=None, band=None):
    """one wall face with flat window panes (2 triangles each) a hair proud of it; band = (h0, h1, col) stripe"""
    K.quad(L, 0, Ln, z0, H, 0, col)
    if band:
        K.quad(L, 0, Ln, band[0], band[1], 0.02, band[2])
    if not floors or Ln < bay * 0.8 + 2 * edge * 0.5:
        return
    n = max(1, int((Ln - 2 * edge) / bay))
    span = (Ln - 2 * edge) / n
    for f in range(floors):
        b = f0 + f * fh + sill
        for i in range(n):
            c = edge + span * (i + 0.5)
            if skip and skip(c, f, Ln):
                continue
            on = K.rnd.random() < lit
            K.quad(L, c - ww / 2, c + ww / 2, b, b + wh, 0.03, LIT_C if on else glass, LIT if on else GLASS)


def walls(S, P, H, col, below=None, par=0.0, parcol=None, **kw):
    """every side of polygon P; short sides plain"""
    z0 = -(S.below if below is None else below)
    for i, L, Ln, mid in sides(P):
        if Ln < 2.5:
            S.K.quad(L, 0, Ln, z0, H + par, 0, col)
            continue
        wall(S.K, L, Ln, z0, H + par, col, **kw)
    if par:
        for i, L, Ln, mid in sides(P):
            S.K.obox(L, 0, Ln, H, H + par, -0.3, 0, parcol or col, BODY, ('h-', 'd+'))


def flat(S, P, H, col=lin('#8a8883'), junk=0):
    S.K.face([(x, y, H) for x, y in P], col)
    if junk:
        cx, cy = sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)
        for i in range(junk):
            for _ in range(20):
                x, y = cx + S.K.rnd.uniform(-20, 20), cy + S.K.rnd.uniform(-20, 20)
                if inside(P, x - 2, y - 2) and inside(P, x + 2, y + 2) and inside(P, x - 2, y + 2) and inside(P, x + 2, y - 2):
                    w, d, h = S.K.rnd.uniform(1.5, 3), S.K.rnd.uniform(1.5, 2.5), S.K.rnd.uniform(0.9, 1.6)
                    S.K.box(x - w / 2, x + w / 2, y - d / 2, y + d / 2, H, H + h, lin('#a3a39e'))
                    break


def offset(P, d):
    """polygon P moved d inward (negative: outward), mitred corners"""
    n = len(P)
    out = []
    for i in range(n):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]
        e1 = (b[0] - a[0], b[1] - a[1])
        e2 = (c[0] - b[0], c[1] - b[1])
        l1, l2 = math.hypot(*e1), math.hypot(*e2)
        n1 = (e1[1] / l1, -e1[0] / l1)
        n2 = (e2[1] / l2, -e2[0] / l2)
        m = (n1[0] + n2[0], n1[1] + n2[1])
        k = 1 + n1[0] * n2[0] + n1[1] * n2[1]
        k = max(k, 0.3)
        out.append((b[0] - d * m[0] / k, b[1] - d * m[1] / k))
    return out


def hiproof(K, P, z, rise, inset, col, eave=0.5, soffit=WHITE):
    """a hipped-looking roof on any outline: slopes from an eave ring up to a flat top inset from the walls"""
    E = offset(P, -eave) if eave else P
    Q = offset(P, inset)
    n = len(P)
    for i in range(n):
        j = (i + 1) % n
        K.face([(E[i][0], E[i][1], z), (E[j][0], E[j][1], z), (Q[j][0], Q[j][1], z + rise), (Q[i][0], Q[i][1], z + rise)], col)
        if eave:
            K.face([(P[i][0], P[i][1], z), (P[j][0], P[j][1], z), (E[j][0], E[j][1], z), (E[i][0], E[i][1], z)][::-1], soffit)
    K.face([(x, y, z + rise) for x, y in Q], col)


def gable(K, x0, x1, y0, y1, eave, ridge, col, wallcol, along_x=True, over=0.5, gables=True):
    """gable roof over a rectangle, ridge along x (or y), with the two gable-end triangles"""
    if along_x:
        ym = (y0 + y1) / 2
        K.face([(x0 - over, y0 - over, eave - 0.2), (x1 + over, y0 - over, eave - 0.2), (x1 + over, ym, ridge), (x0 - over, ym, ridge)], col)
        K.face([(x1 + over, y1 + over, eave - 0.2), (x0 - over, y1 + over, eave - 0.2), (x0 - over, ym, ridge), (x1 + over, ym, ridge)], col)
        if gables:
            K.face([(x0, y1, eave), (x0, y0, eave), (x0, ym, ridge)], wallcol)
            K.face([(x1, y0, eave), (x1, y1, eave), (x1, ym, ridge)], wallcol)
    else:
        xm = (x0 + x1) / 2
        K.face([(x1 + over, y0 - over, eave - 0.2), (x1 + over, y1 + over, eave - 0.2), (xm, y1 + over, ridge), (xm, y0 - over, ridge)], col)
        K.face([(x0 - over, y1 + over, eave - 0.2), (x0 - over, y0 - over, eave - 0.2), (xm, y0 - over, ridge), (xm, y1 + over, ridge)], col)
        if gables:
            K.face([(x0, y0, eave), (x1, y0, eave), (xm, y0, ridge)], wallcol)
            K.face([(x1, y1, eave), (x0, y1, eave), (xm, y1, ridge)], wallcol)


def tower(K, cx, cy, w, z0, top, col, spire=None, spirecol=SHINGLE, trim=WHITE, louvre=True, cross=True):
    """square church tower with a belfry opening on each face and a pyramid spire (spire = its height)"""
    K.box(cx - w, cx + w, cy - w, cy + w, z0, top, col)
    if louvre:
        for i, L, Ln, mid in sides(rect(cx - w, cx + w, cy - w, cy + w)):
            K.quad(L, Ln * 0.28, Ln * 0.72, top - 3.2, top - 0.9, 0.02, lin('#2b2724'))
            K.obox(L, -0.1, Ln + 0.1, top - 0.35, top, -0.02, 0.15, trim, BODY, ('d-',))
    sp = spire or 1.5
    pyramid(K, cx, cy, w + 0.25, top, sp, spirecol)
    if cross:
        gold = lin('#d9d4c8')
        K.box(cx - 0.07, cx + 0.07, cy - 0.07, cy + 0.07, top + sp, top + sp + 1.8, gold)
        K.box(cx - 0.5, cx + 0.5, cy - 0.07, cy + 0.07, top + sp + 1.05, top + sp + 1.22, gold)


def edge_for(P, d, need=0.0):
    dv = DIRS[d] if isinstance(d, str) else d
    best, bs = None, -1
    for i, L, Ln, mid in sides(P):
        a, b = P[i], P[(i + 1) % len(P)]
        nx, ny = (b[1] - a[1]) / Ln, -(b[0] - a[0]) / Ln
        dot = nx * dv[0] + ny * dv[1]
        if dot < 0.7 or Ln < need:
            continue
        s = dot ** 4 * min(Ln, 40)
        if s > bs:
            best, bs = (i, L, Ln), s
    return best


def sign(S, P, d, text, size, h, col=WHITE, board=lin('#1f3d2b'), u=0.5, out=0.0, lod1=True, gu=None):
    """lettered sign on the wall of P facing d (N/S/E/W): a board with raised letters (glow at night); gu: centre at
    this game x (N/S walls) or z (E/W walls) instead of the fraction u"""
    e = edge_for(P, d, len(text) * size * 0.62 + 1.0)
    if not e:
        e = edge_for(P, d)
    if not e:
        print('NO EDGE for sign', text)
        return
    i, L, Ln = e
    uu = Ln * u
    if gu is not None:  # nearest point along the edge to the given game coordinate
        a = P[i]
        loc = S.G(gu, S.anchor[1]) if d in 'NS' else S.G(S.anchor[0], gu)
        k = 0 if d in 'NS' else 1
        b = P[(i + 1) % len(P)]
        t = (loc[k] - a[k]) / ((b[k] - a[k]) or 1)
        uu = max(0, min(1, t)) * Ln
    w = len(text) * size * 0.62 + 0.8
    uu = max(w / 2 + 0.2, min(Ln - w / 2 - 0.2, uu))
    if board:
        S.K.obox(L, uu - w / 2, uu + w / 2, h - 0.25, h + size + 0.25, out, out + 0.12, board, BODY, ('d-',))
    S.K.text(text, L, uu, h, out + 0.14, size, col, NEON, 0.04, res=1, front=True)
    if lod1:
        S.K1.quad(L, uu - w / 2, uu + w / 2, h - 0.25, h + size + 0.25, out + 0.1, board or col, BODY)


def door(S, P, d, u=0.5, w=2.4, h=2.5, canopy=2.2, col=lin('#3b4a55'), cancol=WHITE, gu=None):
    e = edge_for(P, d)
    if not e:
        return
    i, L, Ln = e
    uu = Ln * u
    if gu is not None:
        a, b = P[i], P[(i + 1) % len(P)]
        loc = S.G(gu, S.anchor[1]) if d in 'NS' else S.G(S.anchor[0], gu)
        k = 0 if d in 'NS' else 1
        uu = max(0, min(1, (loc[k] - a[k]) / ((b[k] - a[k]) or 1))) * Ln
    S.K.quad(L, uu - w / 2, uu + w / 2, 0, h, 0.04, col, GLASS)
    if canopy:
        S.K.obox(L, uu - w / 2 - 0.8, uu + w / 2 + 0.8, h + 0.3, h + 0.7, 0, canopy, cancol, BODY, ())
    return L, uu


def lod1(S, P, H, col, floors=1, fh=3.6, f0=0.0, roofcol=ROOF, top=True):
    S.K1.prism(P, -S.below, H, col, top=top, topcol=roofcol)
    for i, L, Ln, mid in sides(P):
        if Ln < 6:
            continue
        for f in range(floors):
            b = f0 + f * fh + 1.0
            on = S.K1.rnd.random() < 0.4
            S.K1.quad(L, 1.0, Ln - 1.0, b, b + 1.4, 0.04, LIT_C if on else GLASS_C, LIT if on else GLASS)


def done(S, name, load=600, view=None):
    lod0 = S.K.obj('north-%s_lod0' % name)
    lod1o = S.K1.obj('north-%s_lod1' % name)
    res = finish('north-' + name, [lod0, lod1o], S.anchor)
    res.update({'x': S.anchor[0], 'z': S.anchor[1], 'y': S.base, 'clear': S.clear, 'load': load})
    if SHOTS and view:
        tgt, dist, views = view
        res['png'] = []
        lod1o.hide_render = True
        for k, (yaw, pitch) in enumerate(views):
            p = SHOTS + 'north-%s_%d.png' % (name, k)
            lm_preview(p, tgt, dist, yaw, pitch, (900, 600), 35)
            bpy.ops.render.render(write_still=True)
            res['png'].append(p)
    RESULTS[name] = res
    return res


# ================================================================ GENESEO HIGH SCHOOL, 700 N State St
# OSM r20810336 (main building, single storey brick with taller blocks), the Ted McAvoy Career and Technical
# Education Center (OSM 1500639863, on the State St side of the campus) and the concession stand at Bob Reade Field
# (OSM kiosk 1511784914). Maple Leafs: kelly green and white.
def highschool():
    S = Site('highschool')
    K = S.K
    brick, green, cream = lin('#b28763'), lin('#1d6b3c'), lin('#e8dfc9')
    P = S.poly('highschool')
    H = 5.6
    walls(S, P, H, brick, par=0.6, parcol=cream, floors=1, bay=4.2, ww=2.4, wh=1.6, sill=1.1,
          band=(H - 0.9, H + 0.6, green))
    flat(S, P, H + 0.1, junk=10)
    lod1(S, P, H + 0.6, brick)
    # gym / auditorium block over the wide middle of the building (taller box)
    gx0, gy0 = S.G(35212.3, 6640)
    gx1, gy1 = S.G(35262, 6595)
    gym = rect(min(gx0, gx1), max(gx0, gx1), min(gy0, gy1), max(gy0, gy1))
    walls(S, gym, 9.5, brick, below=-H, floors=0, band=(8.6, 9.5, green))
    flat(S, gym, 9.5, lin('#6a6864'))
    S.K1.prism(gym, H, 9.5, brick, topcol=ROOF)
    # main entrance + sign on the State St (west) front
    door(S, P, 'W', gu=6640, w=4.0, canopy=3.0, cancol=green)
    sign(S, P, 'W', 'GENESEO HIGH SCHOOL', 0.75, 3.4, col=WHITE, board=green, gu=6640, out=0.05)
    sign(S, P, 'N', 'HOME OF THE MAPLE LEAFS', 0.55, 3.4, col=WHITE, board=green)
    # Ted McAvoy CTE center: newer metal-panel shop building with a brick base, roll-up doors
    C = S.poly('mccavoy')
    grey = lin('#9aa0a3')
    for i, L, Ln, mid in sides(C):
        K.quad(L, 0, Ln, -S.below - 0.5, 1.2, 0, brick)
        wall(K, L, Ln, 1.2, 7.0, grey, floors=1, bay=6.0, ww=3.0, wh=0.9, sill=2.6, band=(6.4, 7.0, green))
        if mid[1] < -100:  # the south side: two roll-up shop doors
            for u in (Ln * 0.3, Ln * 0.7):
                K.quad(L, u - 2.0, u + 2.0, 0, 4.0, 0.05, lin('#c8ccce'))
    hiproof(K, C, 7.0, 0.8, 4.0, METAL_ROOF, eave=0.4, soffit=grey)
    lod1(S, C, 7.0, grey)
    sign(S, C, 'W', 'TED McAVOY CTE CENTER', 0.5, 4.6, board=green)
    # concession stand / press kiosk by Bob Reade Field
    Q = S.poly('kiosk')
    walls(S, Q, 3.2, cream, floors=1, bay=3.0, ww=2.2, wh=1.0, sill=1.2, band=(2.6, 3.2, green))
    hiproof(K, Q, 3.2, 1.0, 2.5, green, eave=0.5)
    lod1(S, Q, 3.6, cream)
    return done(S, 'highschool', 800, ((0, 0, 4), 170, ((240, 25), (60, 30))))


# ================================================================ HAMMOND-HENRY HOSPITAL, 600 N College Ave
# OSM r21752070: the district hospital (critical access, long-term care, clinics). Tan brick, two- and
# three-storey wings, flat roofs, the entrance canopy on the College Ave (west) side.
def hospital():
    S = Site('hospital')
    K = S.K
    brick, trim = lin('#c09f78'), lin('#e9e3d6')
    P = S.poly('hospital')
    H = 12.4
    walls(S, P, H, brick, par=0.6, parcol=trim, floors=3, fh=4.0, bay=3.2, ww=1.5, wh=1.6, sill=1.2,
          band=(4.0, 4.3, trim))
    flat(S, P, H + 0.1, junk=10)
    lod1(S, P, H + 0.6, brick, floors=3, fh=4.0)
    L, u = door(S, P, 'W', gu=7100, w=5.0, canopy=5.0, col=lin('#30414d'))
    for uu in (u - 3.2, u + 3.2):  # canopy posts
        K.obox(L, uu - 0.2, uu + 0.2, 0, 2.8, 4.4, 4.8, trim, BODY, ('h-',))
    sign(S, P, 'W', 'HAMMOND-HENRY HOSPITAL', 0.8, 9.2, col=lin('#1e4f86'), board=trim, gu=7100, out=0.05)
    sign(S, P, 'N', 'EMERGENCY', 0.7, 3.3, col=WHITE, board=lin('#b3262d'))
    return done(S, 'hospital', 800, ((0, 0, 6), 150, ((250, 22), (70, 30))))


# ================================================================ GENESEO MIDDLE SCHOOL, 333 E Ogden Ave
def middle():
    S = Site('middle')
    K = S.K
    brick, green, cream = lin('#9c5a43'), lin('#1d6b3c'), lin('#e8dfc9')
    P = S.poly('middle')
    H = 5.4
    walls(S, P, H, brick, par=0.6, parcol=cream, floors=1, bay=4.0, ww=2.4, wh=1.5, sill=1.1, band=(H - 0.7, H + 0.6, cream))
    flat(S, P, H + 0.1, junk=6)
    lod1(S, P, H + 0.6, brick)
    gx0, gy0 = S.G(35607, 6586)
    gx1, gy1 = S.G(35650, 6620)
    gym = rect(min(gx0, gx1), max(gx0, gx1), min(gy0, gy1), max(gy0, gy1))
    walls(S, gym, 9.0, brick, below=-H, floors=0, band=(8.3, 9.0, cream))
    flat(S, gym, 9.0, lin('#6a6864'))
    S.K1.prism(gym, H, 9.0, brick, topcol=ROOF)
    door(S, P, 'S', u=0.5, w=3.6, canopy=2.6, cancol=green)
    sign(S, P, 'S', 'GENESEO MIDDLE SCHOOL', 0.65, 3.3, board=green)
    sign(S, P, 'N', 'GENESEO MIDDLE SCHOOL', 0.65, 3.3, board=green)
    return done(S, 'middle', 700, ((0, 0, 3), 120, ((160, 25), (330, 30))))


# ================================================================ NORTHSIDE ELEMENTARY, 415 N Russell Ave
# OSM 707233511 (school, unnamed in OSM; Geneseo CUSD 228). One storey brick.
def northside():
    S = Site('northside')
    K = S.K
    brick, cream, blue = lin('#a5634a'), lin('#ece4d2'), lin('#24508f')
    P = S.poly('northside')
    H = 4.8
    walls(S, P, H, brick, par=0.5, parcol=cream, floors=1, bay=3.8, ww=2.2, wh=1.4, sill=1.0)
    flat(S, P, H + 0.1, junk=4)
    lod1(S, P, H + 0.5, brick)
    gx0, gy0 = S.G(35356.5, 7278)
    gx1, gy1 = S.G(35380.4, 7300)
    gym = rect(min(gx0, gx1), max(gx0, gx1), min(gy0, gy1), max(gy0, gy1))
    walls(S, gym, 7.6, brick, below=-H, floors=0, band=(7.0, 7.6, cream))
    flat(S, gym, 7.6, lin('#6a6864'))
    S.K1.prism(gym, H, 7.6, brick, topcol=ROOF)
    door(S, P, 'E', gu=7310, w=3.0, canopy=2.4, cancol=blue)
    sign(S, P, 'E', 'NORTHSIDE ELEMENTARY', 0.55, 2.9, board=blue, gu=7330)
    return done(S, 'northside', 600, ((0, 0, 3), 90, ((70, 25), (230, 30))))


# ================================================================ ST. MALACHY CHURCH AND SCHOOL, 595 E Ogden Ave
# OSM 435653817 (parish founded 1866; school connected to the church, 100 years in 2023-24; parish centre 2010).
# The fan-shaped south part is the church (here a raised sanctuary with a pyramid roof, cross on top); the
# rectangular north part the school and parish centre. Buff brick. The pavilion (OSM 707248319) beside it.
def malachy():
    S = Site('malachy')
    K = S.K
    brick, trim, roofc = lin('#c4a882'), lin('#efe9dc'), lin('#5e4a3c')
    P = S.poly('malachy')
    H = 6.4
    walls(S, P, H, brick, par=0.5, parcol=trim, floors=1, bay=3.6, ww=1.8, wh=1.6, sill=1.1)
    flat(S, P, H + 0.1, junk=3)
    lod1(S, P, H + 0.5, brick)
    # the sanctuary: an octagonal drum over the fan, pyramid roof, cross
    cx, cy = S.G(35918, 6722)
    R = 15.0
    O = [(cx + math.cos(math.pi / 8 + k * math.pi / 4) * R, cy + math.sin(math.pi / 8 + k * math.pi / 4) * R) for k in range(8)]
    for i, L, Ln, mid in sides(O):
        wall(K, L, Ln, H - 0.5, 10.5, brick, floors=1, f0=H, bay=2.5, ww=0.9, wh=2.8, sill=0.6,
             glass=lin('#3b3352'), lit=0.6)
    for i in range(8):
        a, b = O[i], O[(i + 1) % 8]
        f = [(a[0] * 1.05 - cx * 0.05, a[1] * 1.05 - cy * 0.05, 10.3), (b[0] * 1.05 - cx * 0.05, b[1] * 1.05 - cy * 0.05, 10.3), (cx, cy, 17.0)]
        K.face(f, roofc)
        S.K1.face(f, roofc)
    S.K1.prism(O, H, 10.5, brick, top=False)
    gold = lin('#e0dccf')
    K.box(cx - 0.1, cx + 0.1, cy - 0.1, cy + 0.1, 17.0, 19.6, gold)
    K.box(cx - 0.8, cx + 0.8, cy - 0.1, cy + 0.1, 18.4, 18.65, gold)
    door(S, P, 'S', gu=35918, w=3.2, canopy=2.4, cancol=trim)
    sign(S, P, 'S', 'ST. MALACHY CATHOLIC CHURCH', 0.5, 3.3, col=lin('#5a2e1e'), board=trim, gu=35940)
    sign(S, P, 'N', 'ST. MALACHY SCHOOL', 0.5, 3.3, col=lin('#5a2e1e'), board=trim)
    # pavilion: open shelter on posts
    Q = S.poly('pavilion')
    x0, x1 = min(q[0] for q in Q), max(q[0] for q in Q)
    y0, y1 = min(q[1] for q in Q), max(q[1] for q in Q)
    for x in (x0 + 0.3, x1 - 0.3):
        for y in (y0 + 0.3, (y0 + y1) / 2, y1 - 0.3):
            K.box(x - 0.12, x + 0.12, y - 0.12, y + 0.12, -0.3, 3.0, trim)
    gable(K, x0, x1, y0, y1, 3.0, 4.6, lin('#3f5446'), trim, along_x=(x1 - x0) > (y1 - y0), gables=False)
    gable(S.K1, x0, x1, y0, y1, 3.0, 4.6, lin('#3f5446'), trim, along_x=(x1 - x0) > (y1 - y0), gables=False)
    return done(S, 'malachy', 800, ((0, 0, 6), 110, ((200, 20), (20, 30))))


# ================================================================ KINGSWOOD CHURCH, 300-302 N State St
# OSM 707265911 (a United Methodist congregation; the old First Methodist site on the State St boulevard).
# Red brick, gabled sanctuary facing State St, a square corner tower, flat-roofed education wing behind.
def kingswood():
    S = Site('kingswood')
    K = S.K
    brick, stone, slate = lin('#8b4535'), lin('#ddd3bf'), lin('#4a4b4f')
    P = S.poly('kingswood')
    H = 7.0
    walls(S, P, H, brick, par=0.4, parcol=stone, floors=2, fh=3.3, bay=3.4, ww=1.3, wh=1.6, sill=1.0)
    flat(S, P, H + 0.1)
    lod1(S, P, H + 0.4, brick, floors=2, fh=3.3)
    # sanctuary: gable along x (front gable on State St, west)
    x0, y0 = S.G(35174.5, 7444)
    x1, y1 = S.G(35203.5, 7470)
    xa, xb, ya, yb = min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1)
    nave = rect(xa, xb, ya, yb)
    for i, L, Ln, mid in sides(nave):
        if Ln > 24:  # long sides: tall pointed windows
            wall(K, L, Ln, H, 10.0, brick, floors=1, f0=H - 4.5, bay=4.2, ww=1.4, wh=5.0, sill=0.6,
                 glass=lin('#3b3352'), lit=0.6, edge=1.5)
        else:
            K.quad(L, 0, Ln, H, 10.0, 0, brick)
    gable(K, xa, xb, ya, yb, 10.0, 16.0, slate, brick, along_x=True)
    gable(S.K1, xa, xb, ya, yb, 10.0, 16.0, slate, brick, along_x=True)
    S.K1.prism(nave, H, 10.0, brick, top=False)
    # rose window in the west gable
    ym = (ya + yb) / 2
    for k in range(10):
        a, b = 2 * math.pi * k / 10, 2 * math.pi * (k + 1) / 10
        K.face([(xa - 0.05, ym, 11.5), (xa - 0.05, ym + math.cos(b) * 2.0, 11.5 + math.sin(b) * 2.0),
                (xa - 0.05, ym + math.cos(a) * 2.0, 11.5 + math.sin(a) * 2.0)], lin('#3b3352'), GLASS)
    # corner tower at the north-west (State St) corner
    tx, ty = xa + 3.2, yb - 3.2
    tower(K, tx, ty, 3.2, -S.below, 21.0, brick, spire=6.0, spirecol=slate, trim=stone)
    S.K1.box(tx - 3.2, tx + 3.2, ty - 3.2, ty + 3.2, -S.below, 21.0, brick)
    pyramid(S.K1, tx, ty, 3.4, 21.0, 6.0, slate)
    door(S, nave, 'W', u=0.45, w=2.6, canopy=0, col=lin('#5a2e1e'))
    sign(S, P, 'W', 'KINGSWOOD CHURCH', 0.5, 3.0, col=WHITE, board=lin('#2c3e50'), gu=7480)
    return done(S, 'kingswood', 800, ((0, 0, 8), 90, ((250, 15), (40, 30))))


# ================================================================ GRACE UNITED METHODIST CHURCH, 318 N Center St
def grace():
    S = Site('grace')
    K = S.K
    brick, trim, roofc = lin('#b07858'), lin('#efe9dc'), lin('#4d4b48')
    P = S.poly('grace')
    H = 4.2
    walls(S, P, H, brick, par=0.3, parcol=trim, floors=1, bay=3.4, ww=1.3, wh=1.6, sill=1.0)
    flat(S, P, H + 0.1)
    lod1(S, P, H + 0.3, brick)
    x0, y0 = S.G(35068.1, 7374.6)
    x1, y1 = S.G(35096.2, 7400)
    xa, xb, ya, yb = min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1)
    nave = rect(xa, xb, ya, yb)
    for i, L, Ln, mid in sides(nave):
        K.quad(L, 0, Ln, H, 5.4, 0, brick)
    gable(K, xa, xb, ya, yb, 5.4, 10.4, roofc, brick, along_x=True)
    gable(S.K1, xa, xb, ya, yb, 5.4, 10.4, roofc, brick, along_x=True)
    S.K1.prism(nave, H, 5.4, brick, top=False)
    tx, ty = xa + 2.4, ya + 2.4
    tower(K, tx, ty, 1.8, H, 9.0, trim, spire=6.0, spirecol=roofc, trim=trim)
    pyramid(S.K1, tx, ty, 2.0, 9.0, 6.0, roofc)
    door(S, P, 'W', u=0.5, w=2.4, canopy=1.6, cancol=trim)
    sign(S, P, 'W', 'GRACE UNITED METHODIST', 0.4, 2.6, col=lin('#3a2a20'), board=trim)
    return done(S, 'grace', 600, ((0, 0, 5), 60, ((70, 15), (230, 30))))


# ================================================================ GENESEO EVANGELICAL FREE CHURCH, 914 N Chicago St
# OSM 1507583051 (brick, colour a38153 in OSM). Tall gabled sanctuary + steeple, low wing.
def efree():
    S = Site('efree')
    K = S.K
    brick, trim, roofc = lin('#a38153'), lin('#f1ece2'), lin('#55524c')
    P = S.poly('efree')
    H = 4.4
    walls(S, P, H, brick, par=0.3, parcol=trim, floors=1, bay=3.4, ww=1.5, wh=1.5, sill=1.0)
    flat(S, P, H + 0.1)
    lod1(S, P, H + 0.3, brick)
    x0, y0 = S.G(36199.3, 6364.3)
    x1, y1 = S.G(36224.5, 6390)
    xa, xb, ya, yb = min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1)
    nave = rect(xa, xb, ya, yb)
    for i, L, Ln, mid in sides(nave):
        K.quad(L, 0, Ln, H, 7.0, 0, brick)
    gable(K, xa, xb, ya, yb, 7.0, 14.0, roofc, brick, along_x=False)
    gable(S.K1, xa, xb, ya, yb, 7.0, 14.0, roofc, brick, along_x=False)
    S.K1.prism(nave, H, 7.0, brick, top=False)
    xm = (xa + xb) / 2
    # tall glass slot in the north gable and a slim spire on the ridge
    K.quad(lambda u, h, d: (xb - u, yb + d, h), (xb - xa) / 2 - 1.0, (xb - xa) / 2 + 1.0, 2.0, 11.0, 0.05, lin('#3b3352'), GLASS)
    K.box(xm - 0.6, xm + 0.6, yb - 2.5, yb - 1.3, 13.0, 16.5, trim)
    pyramid(K, xm, yb - 1.9, 0.7, 16.5, 4.0, trim)
    door(S, P, 'W', u=0.5, w=2.4, canopy=2.4, cancol=trim)
    sign(S, P, 'W', 'GENESEO EVANGELICAL FREE CHURCH', 0.4, 2.7, col=lin('#3a2a20'), board=trim)
    return done(S, 'efree', 600, ((0, 0, 6), 70, ((290, 15), (120, 30))))


# ================================================================ MAPLE CITY APARTMENTS, 624 E Wells St
# OSM 1499749139: seven storeys, 63 units (senior apartments); the tallest building in north Geneseo.
def maplecity():
    S = Site('maplecity')
    K = S.K
    brick, trim = lin('#9a5a45'), lin('#e6dfcf')
    P = S.poly('maplecity')
    H = 23.4
    walls(S, P, H, brick, par=0.8, parcol=trim, floors=7, fh=3.2, f0=0.6, bay=3.0, ww=1.5, wh=1.5, sill=0.9,
          band=(0, 0.6, trim), edge=0.8)
    flat(S, P, H + 0.1)
    lod1(S, P, H + 0.8, brick, floors=7, fh=3.2, f0=0.6)
    K.box(-3, 3, -2, 2, H, H + 3.0, trim)  # lift / stair penthouse
    door(S, P, 'N', u=0.5, w=2.4, canopy=3.0, cancol=trim)
    sign(S, P, 'N', 'MAPLE CITY APARTMENTS', 0.45, 3.1, col=lin('#3a2a20'), board=trim)
    return done(S, 'maplecity', 1000, ((0, 0, 12), 80, ((20, 15), (200, 25))))


# ================================================================ GENESEO PUBLIC LIBRARY, 805 N Chicago St
def library():
    S = Site('library')
    K = S.K
    brick, trim = lin('#a0624a'), lin('#ece5d5')
    P = S.poly('library')
    H = 5.0
    walls(S, P, H, brick, floors=1, bay=3.0, ww=2.2, wh=2.2, sill=0.6, lit=0.6)
    hiproof(K, P, H, 1.8, 6.0, lin('#4f4d4a'), eave=0.8, soffit=trim)
    lod1(S, P, H, brick, top=False)
    hiproof(S.K1, P, H, 1.8, 6.0, lin('#4f4d4a'), eave=0.8, soffit=trim)
    door(S, P, 'E', u=0.5, w=3.0, canopy=2.4, cancol=trim)
    sign(S, P, 'E', 'GENESEO PUBLIC LIBRARY', 0.45, 3.4, col=lin('#3a2a20'), board=trim, u=0.5, out=0.9)
    return done(S, 'library', 600, ((0, 0, 3), 60, ((70, 18), (250, 30))))


# ================================================================ WOODRIDGE SUPPORTIVE LIVING, 620 Olivia Dr
def woodridge():
    S = Site('woodridge')
    K = S.K
    siding, trim, roofc = lin('#d9ccb1'), lin('#f4f0e6'), lin('#5b5752')
    P = S.poly('woodridge')
    H = 6.6
    walls(S, P, H, siding, floors=2, fh=3.1, bay=3.4, ww=1.3, wh=1.4, sill=1.0, band=(0, 0.8, lin('#a68c6e')))
    hiproof(K, P, H, 2.6, 7.5, roofc, eave=0.6, soffit=trim)
    lod1(S, P, H, siding, floors=2, fh=3.1, top=False)
    hiproof(S.K1, P, H, 2.6, 7.5, roofc, eave=0.6, soffit=trim)
    L, u = door(S, P, 'N', u=0.5, w=2.6, canopy=4.0, cancol=trim)
    sign(S, P, 'N', 'WOODRIDGE SUPPORTIVE LIVING', 0.4, 3.6, col=lin('#2e4a3a'), board=trim, out=0.3)
    return done(S, 'woodridge', 600, ((0, 0, 4), 90, ((30, 20), (210, 30))))


# ================================================================ GENESEO FOUNDATION ACTIVITY CENTER (GFAC)
# OSM 435459483, by the high school on N State St: a gym / fieldhouse. Tall metal-sided hall, brick base.
def gfac():
    S = Site('gfac')
    K = S.K
    brick, metal, green = lin('#a66a50'), lin('#d3cfc4'), lin('#1d6b3c')
    P = S.poly('gfac')
    for i, L, Ln, mid in sides(P):
        K.quad(L, 0, Ln, -S.below, 3.0, 0, brick)
        wall(K, L, Ln, 3.0, 10.5, metal, floors=1, f0=7.0, bay=5.0, ww=3.0, wh=1.2, sill=0.6, band=(9.8, 10.5, green))
    hiproof(K, P, 10.5, 1.4, 12.0, METAL_ROOF, eave=0.4, soffit=metal)
    lod1(S, P, 10.5, metal, top=False)
    hiproof(S.K1, P, 10.5, 1.4, 12.0, METAL_ROOF, eave=0.4, soffit=metal)
    door(S, P, 'W', u=0.5, w=3.0, canopy=2.4, cancol=green)
    sign(S, P, 'W', 'GENESEO FOUNDATION ACTIVITY CENTER', 0.55, 5.0, board=green)
    return done(S, 'gfac', 700, ((0, 0, 5), 90, ((250, 15), (60, 30))))


# ================================================================ GENESEO CUSD 228 DISTRICT OFFICE, N Chicago St
def d228():
    S = Site('d228')
    K = S.K
    brick, trim = lin('#a66b4f'), lin('#ece5d5')
    P = S.poly('d228')
    H = 4.4
    walls(S, P, H, brick, floors=1, bay=3.2, ww=1.6, wh=1.5, sill=1.0)
    hiproof(K, P, H, 1.6, 4.0, lin('#4f4d4a'), eave=0.6, soffit=trim)
    lod1(S, P, H, brick, top=False)
    hiproof(S.K1, P, H, 1.6, 4.0, lin('#4f4d4a'), eave=0.6, soffit=trim)
    door(S, P, 'W', u=0.5, w=2.4, canopy=2.0, cancol=trim)
    sign(S, P, 'W', 'GENESEO CUSD 228', 0.45, 2.8, board=lin('#1d6b3c'))
    return done(S, 'd228', 500, ((0, 0, 3), 50, ((290, 18), (100, 30))))


# ================================================================ VANDEMORE FUNERAL HOME, 580 E Ogden Ave
def vandemore():
    S = Site('vandemore')
    K = S.K
    brick, trim, roofc = lin('#9b5d45'), lin('#f3efe6'), lin('#3e3f42')
    P = S.poly('vandemore')
    H = 3.6
    walls(S, P, H, brick, floors=1, bay=3.0, ww=1.2, wh=1.6, sill=0.9)
    hiproof(K, P, H, 2.4, 4.5, roofc, eave=0.6, soffit=trim)
    lod1(S, P, H, brick, top=False)
    hiproof(S.K1, P, H, 2.4, 4.5, roofc, eave=0.6, soffit=trim)
    L, u = door(S, P, 'N', u=0.5, w=2.2, canopy=0, col=lin('#3b2a22'))
    # white columned portico at the front door
    K.obox(L, u - 3.2, u + 3.2, 3.4, 3.9, 0, 1.9, trim, BODY, ())
    for uu in (u - 2.8, u - 1.2, u + 1.2, u + 2.8):
        K.obox(L, uu - 0.17, uu + 0.17, 0, 3.4, 1.4, 1.75, trim, BODY, ('h-',))
    K.face([L(u - 3.2, 3.9, 1.9), L(u + 3.2, 3.9, 1.9), L(u, 5.0, 1.9)], trim)
    sign(S, P, 'N', 'VANDEMORE FUNERAL HOME', 0.35, 2.75, col=lin('#3a2a20'), board=trim, u=0.2)
    return done(S, 'vandemore', 500, ((0, 0, 3), 55, ((160, 15), (340, 30))))


# ================================================================ HENRY COUNTY HUMANE SOCIETY, 14606 Roos Hill Rd
def humane():
    S = Site('humane')
    K = S.K
    siding, trim = lin('#c9b89a'), lin('#f1ece2')
    P = S.poly('humane')
    H = 3.6
    walls(S, P, H, siding, floors=1, bay=3.0, ww=1.2, wh=1.0, sill=1.4)
    hiproof(K, P, H, 1.8, 4.0, lin('#6b3a2e'), eave=0.5, soffit=trim)
    lod1(S, P, H, siding, top=False)
    hiproof(S.K1, P, H, 1.8, 4.0, lin('#6b3a2e'), eave=0.5, soffit=trim)
    door(S, P, 'W', u=0.5, w=2.0, canopy=1.6, cancol=trim)
    sign(S, P, 'W', 'HENRY COUNTY HUMANE SOCIETY', 0.32, 2.7, col=lin('#2b4a6b'), board=trim)
    return done(S, 'humane', 450, ((0, 0, 3), 50, ((250, 18), (60, 30))))


# ================================================================ SPRINGFIELD ARMORY, N 2250th Ave (Weber Rd)
# OSM 1495379392 "Springfield Armory", 650 N 2250th Ave: the firearms maker's ~200,000 sq ft manufacturing plant and
# headquarters on the north-west edge of town (groundbreaking 2021). Big light-grey insulated-panel box, dark band
# and offices with a glass front on the road (north) side, the company name in big letters.
def armory():
    S = Site('armory')
    K = S.K
    panel, dark, glass = lin('#d7d9d8'), lin('#2f3337'), lin('#35485a')
    P = S.poly('armory')
    H = 11.0
    walls(S, P, H, panel, par=0.6, parcol=panel, floors=1, f0=7.0, bay=12.0, ww=6.0, wh=1.4, sill=0.6,
          band=(0, 1.2, dark))
    flat(S, P, H + 0.1, lin('#e2e2df'), junk=14)
    lod1(S, P, H + 0.6, panel, f0=6.6)
    # office front on the south side (toward the road): two-storey glass block
    e = edge_for(P, 'N')
    i, L, Ln = e
    K.obox(L, Ln * 0.55, Ln * 0.9, -S.below, 9.0, 0, 1.2, dark, BODY, ('h-',))
    K.quad(L, Ln * 0.55 + 1, Ln * 0.9 - 1, 0.6, 8.0, 1.25, glass, GLASS)
    sign(S, P, 'N', 'SPRINGFIELD ARMORY', 1.6, 7.6, col=lin('#202326'), board=None, u=0.3)
    sign(S, P, 'E', 'SPRINGFIELD ARMORY', 1.4, 7.6, col=lin('#202326'), board=None, u=0.5)
    # loading docks on the south side
    e = edge_for(P, 'S')
    i, L, Ln = e
    for k in range(8):
        u = Ln * 0.2 + k * 5.0
        K.quad(L, u, u + 3.2, 0, 3.4, 0.05, lin('#9da3a7'))
    return done(S, 'armory', 1000, ((0, 0, 5), 260, ((200, 20), (30, 25))))


# ================================================================ CASEY'S GENERAL STORE, 837 N College Ave (IL 82)
# OSM 1515076801 (convenience store) + the fuel canopy (OSM roof 1515076800). Casey's #2313 in the Illinois UST
# register. National chain: the game's parody name is "Cassie's" (src/city/names.js). Red and white.
def caseys():
    S = Site('caseys')
    K = S.K
    stucco, red, cream = lin('#c9ae8a'), lin('#c8102e'), lin('#f3efe4')
    P = S.poly('caseys')
    H = 4.6
    for i, L, Ln, mid in sides(P):
        if mid[0] > 3:  # the store front faces the pumps and College Ave (east)
            K.quad(L, 0, Ln, -S.below, H + 0.8, 0, stucco)
            K.quad(L, 1.0, Ln - 1.0, 0.4, 2.6, 0.04, LIT_C, LIT)
            K.quad(L, Ln / 2 - 1.0, Ln / 2 + 1.0, 0, 2.5, 0.05, lin('#30414d'), GLASS)
            K.quad(L, 0, Ln, H - 0.4, H + 0.8, 0.05, red)
        else:
            wall(K, L, Ln, -S.below, H + 0.8, stucco, floors=0, band=(H - 0.4, H + 0.8, red))
    flat(S, P, H + 0.8)
    lod1(S, P, H + 0.8, stucco)
    sign(S, P, 'E', "CASSIE'S", 0.9, H - 0.25, col=cream, board=None, out=0.1)
    # fuel canopy over 3 pump islands
    C = S.poly('canopy')
    x0, x1 = min(q[0] for q in C), max(q[0] for q in C)
    y0, y1 = min(q[1] for q in C), max(q[1] for q in C)
    xm = (x0 + x1) / 2
    for y in (y0 + 4.5, (y0 + y1) / 2, y1 - 4.5):
        K.box(xm - 0.6, xm + 0.6, y - 2.2, y + 2.2, 0, 0.2, lin('#bdbdb8'))
        for dy in (-1.2, 1.2):
            K.box(xm - 0.35, xm + 0.35, y + dy - 0.3, y + dy + 0.3, 0.2, 1.9, cream)
            K.box(xm - 0.37, xm + 0.37, y + dy - 0.32, y + dy + 0.32, 1.5, 1.9, red)
        K.box(xm - 0.18, xm + 0.18, y - 0.18, y + 0.18, 0, 4.6, cream)
    K.box(x0 - 0.5, x1 + 0.5, y0 - 0.5, y1 + 0.5, 4.6, 5.5, cream, BODY, ())
    for i, L, Ln, mid in sides(rect(x0 - 0.5, x1 + 0.5, y0 - 0.5, y1 + 0.5)):
        K.quad(L, 0, Ln, 4.9, 5.2, 0.02, red)
    K.face([(x0 - 0.45, y0 - 0.45, 4.59), (x0 - 0.45, y1 + 0.45, 4.59), (x1 + 0.45, y1 + 0.45, 4.59), (x1 + 0.45, y0 - 0.45, 4.59)], lin('#fff6dc'), LIT)
    S.K1.box(x0 - 0.5, x1 + 0.5, y0 - 0.5, y1 + 0.5, 4.6, 5.5, cream, BODY, ())
    # the round, cone-roofed steel building just north-east (OSM 1532942215, roof:shape cone)
    return done(S, 'caseys', 500, ((10, 0, 3), 55, ((70, 15), (220, 30))))


def roundbin(key, name, H, roofh, col=lin('#b9bcbd'), roofcol=lin('#a9acad'), load=600):
    """corrugated steel round building / grain bin with a cone roof"""
    S = Site(key)
    K = S.K
    P = S.poly(key)
    r = sum(math.hypot(x, y) for x, y in P) / len(P)
    seg = 24
    K.cyl(0, 0, r, -S.below, H, col, BODY, seg, top=False)
    for k in range(1, int(H / 0.9)):
        K.cyl(0, 0, r + 0.03, k * 0.9 - 0.06, k * 0.9, scale(col, 0.85), BODY, seg, top=False)
    K.cyl(0, 0, r + 0.3, H, H + roofh, roofcol, BODY, seg, r1=0.9)
    K.cyl(0, 0, 0.9, H + roofh, H + roofh + 0.6, roofcol, BODY, 8, r1=0.5)
    K.quad(lambda u, h, d: (r + 0.06 + d, -1.2 + u, h), 0, 2.4, 0, 2.4, 0, lin('#7b7f82'))
    S.K1.cyl(0, 0, r, -S.below, H, col, BODY, 12, top=False)
    S.K1.cyl(0, 0, r + 0.3, H, H + roofh, roofcol, BODY, 12, r1=0.9)
    return done(S, name, load, ((0, 0, 4), 3.2 * r + 10, ((40, 15),)))


def bin_():
    return roundbin('bin', 'college-bin', 6.0, 3.2)


def tank():
    return roundbin('tank', 'wells-bin', 7.6, 3.4, load=500)


# ================================================================ small churches out west (N 2150th Ave, W Elk St)
def small_church(key, name, label, body, roofc, nave_g, along_x, H, ridge, tower_at, door_d, signs_d, sign_u=0.5):
    S = Site(key)
    K = S.K
    trim = lin('#f2eee6')
    P = S.poly(key)
    walls(S, P, H, body, floors=1, bay=3.4, ww=1.2, wh=1.7, sill=1.0)
    flat(S, P, H + 0.05)
    lod1(S, P, H, body)
    x0, y0 = S.G(nave_g[0], nave_g[2])
    x1, y1 = S.G(nave_g[1], nave_g[3])
    xa, xb, ya, yb = min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1)
    gable(K, xa, xb, ya, yb, H, ridge, roofc, body, along_x=along_x)
    gable(S.K1, xa, xb, ya, yb, H, ridge, roofc, body, along_x=along_x)
    tx, ty = S.G(*tower_at)
    tower(K, tx, ty, 1.5, H - 1, ridge + 1.0, trim, spire=5.0, spirecol=trim, trim=trim, louvre=False)
    pyramid(S.K1, tx, ty, 1.7, ridge + 1.0, 5.0, trim)
    S.K1.box(tx - 1.5, tx + 1.5, ty - 1.5, ty + 1.5, H - 1, ridge + 1, trim)
    door(S, P, door_d, u=0.5, w=2.4, canopy=1.8, cancol=trim)
    sign(S, P, signs_d, label, 0.4, 2.6, col=lin('#3a2a20'), board=trim, u=sign_u)
    return done(S, name, 500, ((0, 0, 4), 60, ((180 if signs_d == 'S' else 0, 15), (60, 30))))


def cofc():
    # Church of Christ, 13681 N 2150th Ave (OSM 707248973): road on its south side
    return small_church('cofc', 'cofc', 'CHURCH OF CHRIST', lin('#c7b9a0'), lin('#4f4d4a'),
                        (34032.6, 34059.3, 6833.8, 6849.2), True, 4.2, 9.5, (34055.5, 6841), 'N', 'N')


def newlife():
    # New Life Fellowship - Geneseo Campus (OSM 707248972), W Elk St on its south side
    return small_church('newlife', 'newlife', 'NEW LIFE FELLOWSHIP', lin('#b8a58a'), lin('#55524c'),
                        (33991.5, 34013, 6943.5, 6966.9), False, 4.4, 10.5, (34019, 6960.7), 'S', 'S')


# ================================================================ small offices on Ogden / College / Elk
def office(key, name, label, body, roofc, H, d, signcol=lin('#3a2a20'), board=lin('#f2eee6'), inset=3.0, rise=1.6):
    S = Site(key)
    K = S.K
    trim = lin('#f2eee6')
    P = S.poly(key)
    walls(S, P, H, body, floors=1, bay=3.0, ww=1.4, wh=1.4, sill=1.0)
    hiproof(K, P, H, rise, inset, roofc, eave=0.5, soffit=trim)
    lod1(S, P, H, body, top=False)
    hiproof(S.K1, P, H, rise, inset, roofc, eave=0.5, soffit=trim)
    door(S, P, d, u=0.5, w=2.0, canopy=1.6, cancol=trim)
    if label:
        sign(S, P, d, label, 0.35, 2.6, col=signcol, board=board, u=0.25)
    return done(S, name, 450, ((0, 0, 3), 45, ((0 if d == 'S' else 180 if d == 'N' else 90 if d == 'E' else 270, 15),)))


def dentist():
    # dental office on E Ogden Ave (OSM 1539364775, amenity=dentist, no name in OSM: left unlabelled)
    return office('dentist', 'dentist', '', lin('#b59b7c'), lin('#4f4d4a'), 3.4, 'N')


def social():
    # brick social hall on W Elk St (OSM 1503220019: amenity=social_centre, 2 levels, flat roof, brick; no name in OSM)
    S = Site('social')
    P = S.poly('social')
    brick = lin('#8f4f3c')
    walls(S, P, 6.6, brick, par=0.4, parcol=lin('#d6cdb8'), floors=2, fh=3.1, bay=3.2, ww=1.2, wh=1.4, sill=1.0)
    flat(S, P, 6.7)
    lod1(S, P, 7.0, brick, floors=2, fh=3.1)
    door(S, P, 'S', u=0.5, w=2.0, canopy=1.6)
    return done(S, 'social', 450, ((0, 0, 3), 45, ((0, 15),)))


# ================================================================ steel buildings: the industrial park on Gorman Dr /
# JP Edwards Rd, the yards west of W Wells St, the farm on the north edge. No names in OSM / Microsoft: plain
# metal-sided buildings (light panels, a darker wainscot, roll-up doors, low gable roofs), storage-unit rows,
# a red barn and round grain bins, each on its own footprint and ground height.
def ground_of(key):
    g0, g1 = FP[key]['g']
    return round(g0 + 0.6 * (g1 - g0), 2), round(0.6 * (g1 - g0) + 0.6, 2)


def orect(P):
    """the footprint's rectangle along its longest side: (origin, u axis, v axis, u0, u1, v0, v1, fill)"""
    n = len(P)
    best = max(range(n), key=lambda i: math.hypot(P[(i + 1) % n][0] - P[i][0], P[(i + 1) % n][1] - P[i][1]))
    a, b = P[best], P[(best + 1) % n]
    L = math.hypot(b[0] - a[0], b[1] - a[1])
    u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
    v = (-u[1], u[0])
    us = [p[0] * u[0] + p[1] * u[1] for p in P]
    vs = [p[0] * v[0] + p[1] * v[1] for p in P]
    area = abs(sum(P[i][0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * P[i][1] for i in range(n))) / 2
    fill = area / ((max(us) - min(us)) * (max(vs) - min(vs)))
    return u, v, min(us), max(us), min(vs), max(vs), fill


def steel(S, key, H, wallc=lin('#cfd1cf'), wains=lin('#6f7a80'), roofc=lin('#9ea3a6'), doors=2, pitch=0.16, gambrel=False,
          trim=None, storage=False):
    P = S.poly(key)
    base, below = ground_of(key)
    z0 = base - S.base
    K, K1 = S.K, S.K1
    u, v, u0, u1, v0, v1, fill = orect(P)
    W = (v1 - v0)
    pitched = fill > 0.86
    eave = H if not pitched else max(2.6, H - W * pitch * 0.5 - (W * 0.18 if gambrel else 0))
    for i, L, Ln, mid in sides(P):
        K.quad(L, 0, Ln, z0 - below, z0 + eave, 0, wallc)
        K.quad(L, 0, Ln, z0 - below, z0 + 1.0, 0.02, wains)
        if trim:
            for uu in (0.15, Ln - 0.15):
                K.quad(L, uu - 0.15, uu + 0.15, z0, z0 + eave, 0.03, trim)
            K.quad(L, 0, Ln, z0 + eave - 0.3, z0 + eave, 0.03, trim)
        long = Ln > (u1 - u0) * 0.7
        if storage and long:  # a row of unit doors
            n = max(1, int(Ln / 3.3))
            for k in range(n):
                c = (k + 0.5) * Ln / n
                K.quad(L, c - 1.25, c + 1.25, z0, z0 + 2.3, 0.04, lin('#e8e6df') if k % 2 else lin('#d9dcd7'))
        elif long and doors and Ln > 12:
            for k in range(doors):
                c = Ln * (k + 1) / (doors + 1)
                K.quad(L, c - 2.0, c + 2.0, z0, z0 + min(4.2, eave - 0.6), 0.04, lin('#e4e2da'))
        elif Ln > 6:
            K.quad(L, Ln / 2 - 0.5, Ln / 2 + 0.5, z0, z0 + 2.1, 0.04, lin('#5c646a'))
    if pitched:
        R = lambda uu, vv, z: (u[0] * uu + v[0] * vv, u[1] * uu + v[1] * vv, z)
        vm = (v0 + v1) / 2
        o = 0.3
        if gambrel:  # barn: steep lower slopes, shallow upper ones
            k1, z1 = W * 0.22, z0 + eave + W * 0.32
            zr = z1 + W * 0.12
            for s, ve, vk in ((1, v0 - o, v0 + k1), (-1, v1 + o, v1 - k1)):
                f1 = [R(u0 - o, ve, z0 + eave), R(u1 + o, ve, z0 + eave), R(u1 + o, vk, z1), R(u0 - o, vk, z1)]
                f2 = [R(u0 - o, vk, z1), R(u1 + o, vk, z1), R(u1 + o, vm, zr), R(u0 - o, vm, zr)]
                for f in (f1, f2):
                    f = f if s > 0 else f[::-1]
                    K.face(f, roofc)
                    K1.face(f, roofc)
            for uu, s in ((u0, -1), (u1, 1)):
                g = [R(uu, v0, z0 + eave), R(uu, v0 + k1, z1), R(uu, vm, zr), R(uu, v1 - k1, z1), R(uu, v1, z0 + eave)]
                K.face(g if s > 0 else g[::-1], wallc)
                K1.face(g if s > 0 else g[::-1], wallc)
        else:
            zr = z0 + eave + W * pitch * 0.5
            f1 = [R(u0 - o, v0 - o, z0 + eave - 0.05), R(u1 + o, v0 - o, z0 + eave - 0.05), R(u1 + o, vm, zr), R(u0 - o, vm, zr)]
            f2 = [R(u1 + o, v1 + o, z0 + eave - 0.05), R(u0 - o, v1 + o, z0 + eave - 0.05), R(u0 - o, vm, zr), R(u1 + o, vm, zr)]
            for f in (f1, f2):
                K.face(f, roofc)
                K1.face(f, roofc)
            for uu, s in ((u0, -1), (u1, 1)):
                g = [R(uu, v0, z0 + eave), R(uu, vm, zr), R(uu, v1, z0 + eave)]
                g = g[::-1] if s > 0 else g
                K.face(g, wallc)
                K1.face(g, wallc)
    else:
        for i, L, Ln, mid in sides(P):
            K.obox(L, 0, Ln, z0 + eave, z0 + eave + 0.4, -0.25, 0, wallc, BODY, ('h-', 'd+'))
            K.quad(L, 0, Ln, z0 + eave, z0 + eave + 0.4, 0, wallc)
        K.face([(x, y, z0 + eave) for x, y in P], roofc)
        K1.face([(x, y, z0 + eave + 0.4) for x, y in P], roofc)
    K1.prism(P, z0 - below, z0 + eave, wallc, top=False)


def grainbin(S, key, H=None, col=lin('#c3c6c7')):
    P = S.poly(key)
    base, below = ground_of(key)
    z0 = base - S.base
    cx, cy = sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)
    r = sum(math.hypot(x - cx, y - cy) for x, y in P) / len(P)
    H = H or FP[key]['h'] - r * 0.35
    K = S.K
    K.cyl(cx, cy, r, z0 - below, z0 + H, col, BODY, 16, top=False)
    for k in range(1, int(H / 1.0)):
        K.cyl(cx, cy, r + 0.03, z0 + k - 0.08, z0 + k, scale(col, 0.85), BODY, 16, top=False)
    K.cyl(cx, cy, r + 0.2, z0 + H, z0 + H + r * 0.35, col, BODY, 16, r1=0.5)
    K.cyl(cx, cy, 0.5, z0 + H + r * 0.35, z0 + H + r * 0.35 + 0.4, col, BODY, 6, r1=0.3)
    S.K1.cyl(cx, cy, r, z0 - below, z0 + H, col, BODY, 8, top=False)
    S.K1.cyl(cx, cy, r + 0.2, z0 + H, z0 + H + r * 0.35, col, BODY, 8, r1=0.5)


def gorman_s():
    # Gorman Dr / JP Edwards Rd / N 2250th Ave, west of IL 82: steel shops and warehouses, the commercial building on the
    # IL 82 corner (OSM 743623557) and four storage-unit rows (OSM garages 1527611561-62, 743623559-60)
    S = Site('g3')
    steel(S, 'g1', 8.9, doors=3)
    steel(S, 'g2', 6.3, wallc=lin('#d8d2c4'), wains=lin('#7d5f4a'), roofc=lin('#6f6b66'), doors=2)
    steel(S, 'g3', 7.8, doors=2)
    steel(S, 'g4', 8.5, wallc=lin('#c7ccce'), doors=2)
    steel(S, 'g5', 7.9, wallc=lin('#d9d4c6'), doors=1)
    for k in ('st1', 'st2', 'st3', 'st4'):
        steel(S, k, 3.3, wallc=lin('#e9e6dd'), wains=lin('#a8a49a'), roofc=lin('#8f9396'), storage=True, pitch=0.1)
    return done(S, 'gorman-s', 700, ((0, 0, 4), 230, ((200, 30),)))


def gorman_n():
    # the north part of the park (Gorman Dr, IL 82): Microsoft footprints, steel buildings
    S = Site('g6')
    steel(S, 'g6', 8.3, doors=3)
    steel(S, 'g7', 6.7, wallc=lin('#d9d4c6'), doors=2)
    steel(S, 'g8', 8.8, wallc=lin('#c7ccce'), doors=3)
    steel(S, 'g9', 9.7, doors=3)
    steel(S, 'g10', 7.4, wallc=lin('#d8d2c4'), doors=2)
    steel(S, 'g11', 9.2, doors=3, pitch=0.2)
    steel(S, 'g12', 6.7, wallc=lin('#e2ddd0'), doors=3, pitch=0.2)
    return done(S, 'gorman-n', 700, ((0, 0, 4), 230, ((200, 30),)))


def farm():
    # the farmstead on the north edge west of IL 82 (OSM 1547005032-38): a red gambrel barn, a steel machine shed and
    # five round grain bins (the farmhouse, OSM 1547005030, is left to the houses)
    S = Site('farmaux')
    steel(S, 'farmaux', 9.1, wallc=lin('#d4d6d3'), wains=lin('#6c7376'), roofc=lin('#a8acae'), doors=2, pitch=0.25)
    steel(S, 'barn', 6.9, wallc=lin('#9c2f25'), wains=lin('#7a251e'), roofc=lin('#5a5856'), doors=1, gambrel=True, trim=lin('#f2eee6'))
    for k in ('fb1', 'fb2', 'fb3', 'fb4', 'fb5'):
        grainbin(S, k)
    return done(S, 'farm', 700, ((-40, 0, 4), 110, ((200, 25),)))


def wells_yard():
    # the yards west of W Wells St, by the round bin (OSM industrial 1547005044-46, 1547057336)
    S = Site('w2')
    steel(S, 'w1', 6.8, doors=2)
    steel(S, 'w2', 6.8, wallc=lin('#d9d4c6'), doors=2)
    steel(S, 'w3', 7.3, doors=1)
    steel(S, 'w4', 7.1, wallc=lin('#c7ccce'), doors=1)
    return done(S, 'wells-yard', 600, ((-20, 0, 4), 120, ((200, 25),)))


def roos():
    # the steel building north-east of the Humane Society on Roos Hill Rd (OSM 1505113392, no name)
    S = Site('roos')
    steel(S, 'roos', 9.6, doors=2, pitch=0.2)
    return done(S, 'roos-hill', 500, ((0, 0, 4), 60, ((200, 25),)))


B.update({'highschool': highschool, 'hospital': hospital, 'middle': middle, 'northside': northside, 'malachy': malachy,
          'kingswood': kingswood, 'grace': grace, 'efree': efree, 'maplecity': maplecity, 'library': library,
          'woodridge': woodridge, 'gfac': gfac, 'd228': d228, 'vandemore': vandemore, 'humane': humane,
          'armory': armory, 'caseys': caseys, 'college-bin': bin_, 'wells-bin': tank, 'cofc': cofc, 'newlife': newlife,
          'dentist': dentist, 'social': social, 'gorman-s': gorman_s, 'gorman-n': gorman_n, 'farm': farm,
          'wells-yard': wells_yard, 'roos-hill': roos})
NORTH = ['highschool', 'hospital', 'middle', 'northside', 'malachy', 'kingswood', 'grace', 'efree', 'maplecity', 'library',
         'woodridge', 'gfac', 'd228', 'vandemore', 'humane', 'armory', 'caseys', 'college-bin', 'wells-bin', 'cofc', 'newlife',
         'dentist', 'social', 'gorman-s', 'gorman-n', 'farm', 'wells-yard', 'roos-hill']

if __name__ == '__main__' or True:
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if argv == ['all']:
        argv = NORTH
    for n in argv:
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        r = B[n]()
        print('RESULT', n, json.dumps(r))
    if argv and os.environ.get('TAT_RESULTS'):
        old = {}
        if os.path.exists(os.environ['TAT_RESULTS']):
            old = json.load(open(os.environ['TAT_RESULTS']))
        old.update(RESULTS)
        json.dump(old, open(os.environ['TAT_RESULTS'], 'w'), indent=1)
