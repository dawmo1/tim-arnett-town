# Geneseo (IL) east and west sides (z 7500-8500; west x 33350-34600, east x 35700-37750): the non-house buildings,
# basic but recognisable, one GLB per small cluster -> assets/models/regions/geneseo/ew-<name>.glb.
# Records and sources: docs/geneseo-eastwest.md. Background only:
#   TAT_ROOT=$PWD/ blender -b --factory-startup -P assets/src/regions/geneseo/eastwest.py -- all      (or: -- ew-elevator ...)
# Footprints come straight from the map tiles (data/tiles, OSM / Microsoft outlines): each building is picked by the
# centre of its outline, so a model fits the box it replaces. Every building sits at its own footprint's ground height
# (the tile's y), relative to the cluster's anchor building, so a cluster on a slope doesn't float; the region entry
# uses `y` (not `ground`). Walls run 3 m below that so slopes never show a gap.
# Blender X = game x - anchor x, Blender Y = -(game z - anchor z), Z up.
import sys, math, json, os
ROOT = os.environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/')
exec(open(ROOT + 'assets/src/landmarks.py').read(), globals())
from mathutils import Vector
LOUT = OUT + 'regions/geneseo/'
SRC = os.environ.get('TAT_BLEND', '/tmp/tat-eastwest-blend/')  # .blend copies are throwaway: this file is the source
ENTRIES = os.environ.get('TAT_ENTRIES', '')  # where the region entries are written (json), when set

# ---------------------------------------------------------------- footprints from the tiles
_tiles = {}


def tile(tx, tz):
    k = (tx, tz)
    if k not in _tiles:
        p = ROOT + 'data/tiles/%d_%d.json' % k
        _tiles[k] = json.load(open(p)) if os.path.exists(p) else {'b': []}
    return _tiles[k]


def fp(x, z, r=4.0):
    """the tile building whose outline centre is nearest (x, z): {'pts': game [(x, z)], 'y', 'h', 'x'}"""
    best, bd = None, r
    tx0, tz0 = int(x // 200), int(z // 200)
    for tx in (tx0 - 1, tx0, tx0 + 1):
        for tz in (tz0 - 1, tz0, tz0 + 1):
            for b in tile(tx, tz)['b']:
                p = b[0]
                pts = [(p[i] + tx * 200, p[i + 1] + tz * 200) for i in range(0, len(p), 2)]
                cx = sum(a for a, _ in pts) / len(pts)
                cz = sum(c for _, c in pts) / len(pts)
                d = math.hypot(cx - x, cz - z)
                if d < bd:
                    bd, best = d, {'pts': pts, 'y': b[1], 'h': b[2], 'x': b[7] if len(b) > 7 else {}, 'c': (cx, cz)}
    if not best:
        raise RuntimeError('no footprint near %s, %s' % (x, z))
    return best


def inside_pt(pts):
    """a point well inside a game polygon (for the clear box): the centre if it's inside, else the best grid point"""
    def inpoly(x, z):
        c = False
        for i in range(len(pts)):
            (x1, z1), (x2, z2) = pts[i], pts[i - 1]
            if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1:
                c = not c
        return c
    cx = sum(a for a, _ in pts) / len(pts)
    cz = sum(c for _, c in pts) / len(pts)
    def margin(x, z):
        m = 1e9
        for i in range(len(pts)):
            (x1, z1), (x2, z2) = pts[i - 1], pts[i]
            dx, dz = x2 - x1, z2 - z1
            t = max(0, min(1, ((x - x1) * dx + (z - z1) * dz) / max(1e-9, dx * dx + dz * dz)))
            m = min(m, math.hypot(x - x1 - t * dx, z - z1 - t * dz))
        return m
    if inpoly(cx, cz) and margin(cx, cz) > 1.6:
        return cx, cz
    xs, zs = [a for a, _ in pts], [c for _, c in pts]
    best, bm = (cx, cz), -1
    for i in range(1, 20):
        for j in range(1, 20):
            x = min(xs) + (max(xs) - min(xs)) * i / 20
            z = min(zs) + (max(zs) - min(zs)) * j / 20
            if inpoly(x, z):
                m = margin(x, z)
                if m > bm:
                    bm, best = m, (x, z)
    return best


# ---------------------------------------------------------------- geometry helpers
def V2(a):
    return Vector((a[0], a[1]))


def oriented(P):
    """for a 4-point outline: the corners rotated so P[0]->P[1] is a long side"""
    P = list(P)
    if (V2(P[1]) - V2(P[0])).length < (V2(P[2]) - V2(P[1])).length:
        P = P[1:] + P[:1]
    return P


def obb(P):
    """the outline's bounding rectangle along its longest edge (4 points, CCW)"""
    n = len(P)
    i = max(range(n), key=lambda k: (V2(P[(k + 1) % n]) - V2(P[k])).length)
    u = (V2(P[(i + 1) % n]) - V2(P[i])).normalized()
    v = Vector((-u.y, u.x))
    us, vs = [V2(p).dot(u) for p in P], [V2(p).dot(v) for p in P]
    return ccw([tuple(u * a + v * b) for a, b in ((min(us), min(vs)), (max(us), min(vs)), (max(us), max(vs)), (min(us), max(vs)))])


def inset(P, d):
    """polygon P (CCW) moved inward by d (mitred corners, clamped)"""
    n = len(P)
    out = []
    for i in range(n):
        a, b, c = V2(P[i - 1]), V2(P[i]), V2(P[(i + 1) % n])
        e1, e2 = (b - a).normalized(), (c - b).normalized()
        n1, n2 = Vector((-e1.y, e1.x)), Vector((-e2.y, e2.x))  # inward normals (CCW)
        m = (n1 + n2)
        if m.length < 1e-6:
            m = n1
        m.normalize()
        k = d / max(0.35, m.dot(n1))
        out.append(tuple(b + m * k))
    return out


def edge_to(P, target):
    """index of the outline edge facing a local point the most (long edges preferred)"""
    best, bs = 0, -1e9
    for i, L, Ln, mid in sides(P):
        nrm = Vector(L(0, 0, 1)) - Vector(L(0, 0, 0))
        to = Vector((target[0] - mid[0], target[1] - mid[1], 0))
        if to.length < 1e-6:
            continue
        s = nrm.dot(to.normalized()) * min(1.0, Ln / 8)
        if s > bs:
            bs, best = s, i
    return best


def gable(K, P, H, rh, col, over=0.4, hip=False):
    """pitched roof over a 4-point outline, ridge along the long side; returns the gable-end edge ids (for the wall)"""
    Q = oriented(P)
    p0, p1, p2, p3 = [V2(q) for q in Q]
    u, v = (p1 - p0).normalized(), (p3 - p0).normalized()
    hw = (p3 - p0).length / 2
    q0, q1, q2, q3 = p0 - u * over - v * over, p1 + u * over - v * over, p2 + u * over + v * over, p3 - u * over + v * over
    ze = H - over * rh / max(hw, 0.5)
    ctr = Vector(((p0 + p2) / 2).to_tuple() + (H,))
    if hip:
        a = min(hw, (p1 - p0).length / 2 - 0.1)
        r0, r1 = (q0 + q3) / 2 + u * (a + over), (q1 + q2) / 2 - u * (a + over)
    else:
        r0, r1 = (q0 + q3) / 2, (q1 + q2) / 2
    W3 = lambda p, z: Vector((p.x, p.y, z))
    K.oface([W3(q0, ze), W3(q1, ze), W3(r1, H + rh), W3(r0, H + rh)], ctr, col)
    K.oface([W3(q2, ze), W3(q3, ze), W3(r0, H + rh), W3(r1, H + rh)], ctr, col)
    if hip:
        K.oface([W3(q1, ze), W3(q2, ze), W3(r1, H + rh)], ctr, col)
        K.oface([W3(q3, ze), W3(q0, ze), W3(r0, H + rh)], ctr, col)
    else:  # a thin barge board so the gable overhang has an edge
        pass
    return Q


def mansard(K, P, H, rh, d, col, topcol):
    """sloped band (a hipped look) for any outline: from the eaves in by d, up rh, flat top"""
    I = inset(P, d)
    n = len(P)
    ctr = Vector((sum(p[0] for p in P) / n, sum(p[1] for p in P) / n, H - 5))
    for i in range(n):
        a, b = P[i], P[(i + 1) % n]
        c, e = I[(i + 1) % n], I[i]
        K.oface([Vector((a[0], a[1], H)), Vector((b[0], b[1], H)), Vector((c[0], c[1], H + rh)), Vector((e[0], e[1], H + rh))], ctr, col)
    K.face([(p[0], p[1], H + rh) for p in I], topcol)


def fit(text, w, size):
    return min(size, (w - 0.4) / max(1, len(text) * 0.66))


def sign(K, L, u, h, w, text, size=0.7, col=lin('#ffffff'), bg=lin('#20242a'), d=0.0, lit=True, depth=0.18):
    """a panel on a wall (frame L) centred at u, bottom at h, with letters on it"""
    s = fit(text, w, size)
    hh = s * 1.7
    if bg is not None:
        K.obox(L, u - w / 2, u + w / 2, h, h + hh, d, d + depth, bg, BODY, ('d-', 'h-'))
    K.text(text, L, u, h + hh * 0.5 - s * 0.36, d + depth + 0.02, s, col, NEON if lit else BODY, 0.04, res=1, front=True)


def pole_sign(K, x, y, z0, hgt, w, text, rot, col=lin('#ffffff'), bg=lin('#20242a'), size=0.9, post=lin('#6d6f72')):
    """a road sign on one or two posts: panel w wide, its face turned to heading rot (radians, Blender xy)"""
    c, s = math.cos(rot), math.sin(rot)
    L = lambda u, h, d: (x + c * u - s * d, y + s * u + c * d, h)
    for uu in ((-w / 2 + 0.3, w / 2 - 0.3) if w > 2.5 else (0,)):
        K.obox(L, uu - 0.12, uu + 0.12, z0 - 1, z0 + hgt, -0.12, 0.12, post)
    hh = fit(text, w, size) * 1.7 + 0.3
    K.obox(L, -w / 2, w / 2, z0 + hgt, z0 + hgt + hh, -0.2, 0.2, bg, BODY, ())
    for side in (1, -1):
        Ls = (lambda u, h, d: L(u, h, d)) if side > 0 else (lambda u, h, d: L(-u, h, -d))
        K.text(text, Ls, 0, z0 + hgt + hh / 2 - fit(text, w, size) * 0.36, 0.22, fit(text, w, size), col, NEON, 0.04, res=1, front=True)


DOOR = lin('#3c3f43')


def facade(K, L, Ln, H, style, s, wall, trim):
    """one wall from 0 to H in a given style"""
    if Ln < 2.5 or style == 'plain':
        K.quad(L, 0, Ln, 0, H, 0, wall)
        return
    if style == 'shop':  # shop windows (and doors) across the middle, wall above
        a, b = (0.6, Ln - 0.6) if 'shopw' not in s else (max(0.4, Ln / 2 - s['shopw'] / 2), min(Ln - 0.4, Ln / 2 + s['shopw'] / 2))
        hs = min(3.2, H - 0.6)
        K.quad(L, 0, a, 0, hs, 0, wall)
        K.quad(L, b, Ln, 0, hs, 0, wall)
        storefront(K, L, a, b, 0, hs, trim, max(1, round((b - a) / 3.2)), rec=0.25, transom=False)
        K.quad(L, 0, Ln, hs, H, 0, wall)
        return
    if style == 'garage':  # overhead doors, set 0.12 m into the wall (one surface: the collision stays a solid wall)
        n = s.get('doors') or max(1, int((Ln - 2) / 6))
        dw, dh = min(4.2, (Ln - 1) / n - 0.8), min(4.3, H - 0.6)
        dc = s.get('doorc', lin('#e8e6e0'))
        u = 0
        for k in range(n):
            c = Ln * (k + 0.5) / n
            a, b = c - dw / 2, c + dw / 2
            K.quad(L, u, a, 0, dh, 0, wall)
            K.quad(L, a, b, 0, dh, -0.12, dc)
            for j in range(1, 5):
                K.quad(L, a, b, dh * j / 5 - 0.03, dh * j / 5 + 0.03, -0.1, scale(dc, 0.8))
            K.face([L(a, 0, 0), L(a, 0, -0.12), L(a, dh, -0.12), L(a, dh, 0)], scale(wall, 0.7))
            K.face([L(b, 0, 0), L(b, dh, 0), L(b, dh, -0.12), L(b, 0, -0.12)], scale(wall, 0.7))
            K.face([L(a, dh, 0), L(a, dh, -0.12), L(b, dh, -0.12), L(b, dh, 0)], scale(wall, 0.5))
            u = b
        K.quad(L, u, Ln, 0, dh, 0, wall)
        K.quad(L, 0, Ln, dh, H, 0, wall)
        return
    if style in ('win', 'office'):
        nfl = s.get('fl', 1)
        fh = H / nfl if style == 'office' else min(H, 3.6)
        if style == 'win':
            nfl = 1
        bays = max(1, round((Ln - 1.6) / s.get('bay', 3.6)))
        windows(K, L, 0.8, Ln - 0.8, 0, fh, nfl, bays, wall, wf=s.get('wf', 0.42), hf=s.get('hf', 0.45), rec=0.15,
                lit=0.35, glass=lin('#2d3a44'), edge=0.8)
        if H > nfl * fh + 0.01:
            K.quad(L, 0, Ln, nfl * fh, H, 0, wall)
        return
    if style == 'motel':  # rooms on two floors: door + window each, an open walkway on posts along the front
        nfl = s.get('fl', 2)
        fh = H / nfl
        K.quad(L, 0, Ln, 0, H, 0, wall)
        n = max(1, int(Ln / 4.2))
        for f in range(nfl):
            for k in range(n):
                c = Ln * (k + 0.5) / n
                K.quad(L, c - 1.6, c - 0.7, f * fh, f * fh + 2.1, 0.03, s.get('doorc', lin('#7a4b32')))
                K.quad(L, c - 0.3, c + 1.4, f * fh + 0.9, f * fh + 2.1, 0.03, lin('#2d3a44'), GLASS)
        for f in range(1, nfl):
            K.obox(L, 0, Ln, f * fh - 0.25, f * fh, 0, 1.8, lin('#bdb8ad'), BODY, ())
            K.obox(L, 0, Ln, f * fh + 0.95, f * fh + 1.05, 1.7, 1.8, trim, BODY, ())
            for k in range(int(Ln / 4) + 1):
                u = min(Ln - 0.1, 0.1 + k * 4)
                K.obox(L, u - 0.1, u + 0.1, 0, f * fh + 1.05, 1.6, 1.8, trim, BODY, ('h-',))
        return
    K.quad(L, 0, Ln, 0, H, 0, wall)


def building(K, K1, P, s, ctr2):
    """a whole building: walls (with its front styled), roof, sign; LOD1 massing. P local CCW"""
    H = s['H']
    wall, trim = lin(s.get('wall', '#bdb5a6')), lin(s.get('trim', '#e3ded3'))
    roofc = lin(s.get('roofc', '#55534f'))
    rt = s.get('roof', 'flat')
    if rt in ('gable', 'hip') and len(P) != 4:
        rt = 'mansard'
    fronts = {}
    for k, tgt in enumerate(s.get('front', [])):
        fronts[edge_to(P, tgt)] = (s.get('face', 'shop'), k)
    gends = []
    if rt == 'gable':
        Q = oriented(P)
        gends = [(V2(Q[1]), V2(Q[2])), (V2(Q[3]), V2(Q[0]))]
    for i, L, Ln, mid in sides(P):
        K.quad(L, 0, Ln, -3, 0, 0, scale(wall, 0.7))
        st = fronts[i][0] if i in fronts else s.get('side', 'plain')
        facade(K, L, Ln, H, st, s, wall, trim)
        a, b = V2(P[i]), V2(P[(i + 1) % len(P)])
        for g0, g1 in gends:
            if ((a - g0).length < 0.05 and (b - g1).length < 0.05):
                K.face([L(0, H, 0), L(Ln, H, 0), L(Ln / 2, H + s.get('rh', 1.5), 0)], wall)
        if s.get('cap'):  # a trim band at the eaves
            K.obox(L, 0, Ln, H - 0.35, H, 0, 0.08, trim, BODY, ('d-', 'h-'))
    if rt == 'flat':
        par = s.get('par', 0.5)
        roof(K, P, H, roofc, par=wall if par else None, parh=par or 1.0)
        if s.get('junk'):
            c = (sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P))
            rooftop_junk(K, c[0], c[1], H, K.rnd, n=s['junk'], spread=min(8, math.sqrt(abs(area(P))) / 4))
    elif rt in ('gable', 'hip'):
        gable(K, P, H, s.get('rh', 1.5), roofc, over=s.get('over', 0.4), hip=(rt == 'hip'))
    elif rt == 'mansard':
        mansard(K, P, H, s.get('rh', 1.5), s.get('md', 3.0), roofc, scale(roofc, 0.9))
    # signs
    for i, (st, k) in fronts.items():
        if 'sign' not in s or k > 0 and not s.get('sign2'):
            continue
        text = s['sign'] if k == 0 else s['sign2']
        L, Ln = frame(P[i], P[(i + 1) % len(P)])
        sh = min(H - 0.2, s.get('signh', 3.4 if st == 'shop' else H * 0.6))
        sign(K, L, Ln / 2 + s.get('signu', 0), sh, min(Ln - 1, s.get('signw', Ln * 0.7)), text, s.get('signs', 0.75),
             lin(s.get('signc', '#ffffff')), None if s.get('signbg') is False else lin(s.get('signbg', '#20242a')), 0.0, s.get('signlit', True))
    # LOD1
    K1.prism(P, -3, H, wall, topcol=roofc)
    if rt == 'gable' or rt == 'hip':
        gable(K1, P, H, s.get('rh', 1.5), roofc, over=s.get('over', 0.4), hip=(rt == 'hip'))
        if rt == 'gable':
            for g0, g1 in gends:
                K1.face([(g0.x, g0.y, H), (g1.x, g1.y, H), ((g0.x + g1.x) / 2, (g0.y + g1.y) / 2, H + s.get('rh', 1.5))], wall)
    elif rt == 'mansard':
        mansard(K1, P, H, s.get('rh', 1.5), s.get('md', 3.0), roofc, scale(roofc, 0.9))
    for i, (st, k) in fronts.items():
        L, Ln = frame(P[i], P[(i + 1) % len(P)])
        if st in ('shop', 'win', 'office', 'motel') and Ln > 3:
            K1.quad(L, 0.6, Ln - 0.6, 0.6, min(H - 0.5, 2.8), 0.03, LIT_C, LIT)


def area(P):
    return sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P))) / 2


# ---------------------------------------------------------------- props
def canopy(K, K1, P, z, h, fascia, stripe, text=None, textc='#ffffff', pumps=2, deck=lin('#f2f2ef')):
    """a fuel canopy over outline P (local, 4 points): deck, fascia band (with the brand), posts, pump islands"""
    Q = oriented(P if len(P) == 4 else obb(P))
    p0, p1, p2, p3 = [V2(q) for q in Q]
    u, v = (p1 - p0).normalized(), (p3 - p0).normalized()
    Lw, Dw = (p1 - p0).length, (p3 - p0).length
    O = p0
    F = lambda a, b, hh: (O.x + u.x * a + v.x * b, O.y + u.y * a + v.y * b, hh)
    # deck slab with a lit underside
    K.face([F(0, 0, z + h), F(0, Dw, z + h), F(Lw, Dw, z + h), F(Lw, 0, z + h)], scale(deck, 0.95), LIT)
    K.face([F(0, 0, z + h + 0.9), F(Lw, 0, z + h + 0.9), F(Lw, Dw, z + h + 0.9), F(0, Dw, z + h + 0.9)], lin('#cfcfcb'))
    PP = [Q[0], Q[1], Q[2], Q[3]]
    PP = ccw(PP)
    for i, L, Ln, mid in sides(PP):
        K.quad(L, 0, Ln, z + h, z + h + 0.9, 0, fascia)
        K.quad(L, 0, Ln, z + h + 0.1, z + h + 0.3, 0.01, stripe)
        if text and Ln > 5:
            K.text(text, L, Ln / 2, z + h + 0.32, 0.03, fit(text, Ln * 0.6, 0.5), lin(textc), NEON, 0.04, res=1, front=True)
    K1.prism(PP, z + h, z + h + 0.9, fascia)
    np_ = max(1, int(Lw / 7))
    for k in range(np_):
        a = Lw * (k + 0.5) / np_
        for b in (Dw * 0.5,):
            c = F(a, b, 0)
            K.box(c[0] - 0.2, c[0] + 0.2, c[1] - 0.2, c[1] + 0.2, z - 1, z + h, lin('#d8d8d4'))
            K1.box(c[0] - 0.2, c[0] + 0.2, c[1] - 0.2, c[1] + 0.2, z - 1, z + h, lin('#d8d8d4'))
            for side in (-1.6, 1.6):  # pump islands either side of the post line
                e = F(a, b + side, 0)
                K.box(e[0] - 1.2, e[0] + 1.2, e[1] - 0.45, e[1] + 0.45, z - 0.5, z + 0.18, lin('#c9c7c0'))
                if pumps:
                    K.box(e[0] - 0.4, e[0] + 0.4, e[1] - 0.25, e[1] + 0.25, z + 0.18, z + 1.75, lin('#e9e9e6'))
                    K.box(e[0] - 0.42, e[0] + 0.42, e[1] - 0.27, e[1] + 0.27, z + 1.45, z + 1.75, stripe)


def bin_(K, K1, cx, cy, r, z, h, roofh, col=lin('#b9bec4'), seg=20):
    """a corrugated steel grain bin: wall, cone roof, eave ring, top vent, a ladder"""
    K.cyl(cx, cy, r, z - 2, z + h, col, BODY, seg, top=False)
    for k in range(int(h / 2.5)):  # stiffener rings read as corrugation from afar
        zz = z + 1.2 + k * 2.5
        K.cyl(cx, cy, r + 0.05, zz, zz + 0.12, scale(col, 0.8), BODY, seg, top=False)
    K.cyl(cx, cy, r + 0.25, z + h, z + h + 0.25, scale(col, 0.9), BODY, seg, top=False)
    K.cyl(cx, cy, r + 0.25, z + h + 0.25, z + h + roofh, scale(col, 1.08), BODY, seg, r1=1.0, top=False)
    K.cyl(cx, cy, 1.0, z + h + roofh, z + h + roofh + 0.8, scale(col, 0.95), BODY, 8, r1=0.5)
    K.box(cx + r + 0.05, cx + r + 0.45, cy - 0.3, cy + 0.3, z, z + h + 0.2, lin('#8a8d90'), BODY, ('h-', 'h+'))
    K1.cyl(cx, cy, r, z - 2, z + h, col, BODY, 10, top=False)
    K1.cyl(cx, cy, r + 0.25, z + h, z + h + roofh, scale(col, 1.08), BODY, 10, r1=0.8, top=False)


def tank(K, K1, cx, cy, r, z, h, col, roofc, roofh=1.5, seg=24):
    K.cyl(cx, cy, r, z - 2, z + h, col, BODY, seg, top=False)
    K.cyl(cx, cy, r, z + h, z + h + roofh, roofc, BODY, seg, r1=r * 0.25, top=True)
    K1.cyl(cx, cy, r, z - 2, z + h, col, BODY, 12, top=False)
    K1.cyl(cx, cy, r, z + h, z + h + roofh, roofc, BODY, 12, r1=r * 0.25, top=True)


def htank(K, K1, cx, cy, L_, r, z, rot, col=lin('#f1f1ee')):
    """a horizontal propane tank on two saddles"""
    c, s = math.cos(rot), math.sin(rot)
    a = Vector((cx - c * L_ / 2, cy - s * L_ / 2, z + r + 0.5))
    b = Vector((cx + c * L_ / 2, cy + s * L_ / 2, z + r + 0.5))
    for KK, sg in ((K, 10), (K1, 6)):
        KK.rod(a, b, r, col, BODY, sg)
    for t in (0.2, 0.8):
        p = a.lerp(b, t)
        K.box(p.x - 0.4, p.x + 0.4, p.y - 0.4, p.y + 0.4, z - 0.5, z + 0.6, lin('#9a9893'))


# ---------------------------------------------------------------- clusters
# Each cluster: buildings picked by footprint centre (game x, z) with a spec; 'extra' adds props in local coordinates.
# Spec keys: H (eave m), roof flat|gable|hip|mansard (rh rise, md mansard depth, par parapet), wall / trim / roofc colours,
# front [(game x, z) of the street or lot it faces], face (its style: shop|win|office|garage|motel|plain), side (the
# other walls), sign / sign2 text (sign2 on the second front), signc / signbg colours, fl floors, cap eave band.
BRICK, TAN, BUFF, METAL, WHITEM = '#9a5a44', '#c2a888', '#cdb895', '#c9c9c4', '#e6e5e0'
CL = {}

CL['ew-community-center'] = dict(note='Geneseo Community Center, indoor pool and Growth Inc Child Care, 541 E North St', b=[
    ((35926.8, 8006.8), dict(H=8.5, wall='#a9876b', trim='#e2d7c4', roofc='#3c3e42', par=0.6, front=[(35930, 8075)], face='win',
                             side='plain', door=True, sign='GENESEO COMMUNITY CENTER', signc='#ffffff', signbg='#1f5a3a', signh=5.2, signw=14)),
    ((35891.9, 7968.7), dict(H=7.0, wall='#a9876b', roofc='#36383c', par=0.5, front=[(35840, 7960)], face='win', side='plain', bay=4.5, hf=0.35)),
    ((35983.3, 7993.8), dict(H=4.6, wall='#b59a7e', trim='#efe8da', roofc='#3c3e42', par=0.4, front=[(35985, 8075)], face='win', side='win',
                             sign='GROWTH INC CHILD CARE CENTER', signc='#2a4f8a', signbg='#f3efe6', signh=3.1, signw=11, signlit=False)),
])

CL['ew-aquatic'] = dict(note='John & Carla Edwards Aquatic Center buildings (bathhouse, pool office), off E North St', b=[
    # this outline is the fenced pool deck with both pools (NAIP), not a building: drawn flat (gaps pass, see docs/geneseo-gaps.md)
    ((35818.7, 8043.3), dict(H=0.12, deck=[((35806, 8028, 35821, 8044), '#3fb3d4'), ((35826, 8023, 35843, 8044), '#5cc6de')])),
    ((35853.8, 8036.0), dict(H=5.5, wall='#d7c6a3', trim='#2f6fb3', roofc='#4a4c50', par=0.4, front=[(35900, 8040)], face='win', side='plain', cap=True)),
    ((35810.1, 8015.4), dict(H=4.2, wall='#d7c6a3', trim='#2f6fb3', roofc='#5a5c60', par=0.3, front=[(35780, 8015)], face='garage', side='plain', doors=1)),
])

CL['ew-power-plant'] = dict(note='Geneseo municipal power plant (oil/gas, 1957), E North St', b=[
    ((35763.8, 7979.2), dict(H=9.5, wall='#b9a27f', trim='#d9ccb2', roofc='#8f8b84', par=0.6, front=[(35763, 8040)], face='win', side='win',
                             bay=5.0, wf=0.3, hf=0.5, cap=True, roofstacks=True)),
    ((35818.8, 7975.4), dict(H=6.5, wall=METAL, roofc='#bdbdb8', roof='gable', rh=1.0, front=[(35818, 8020)], face='garage', side='plain', doors=1)),
])

CL['ew-chicago-strip'] = dict(note='S Chicago St west side, Exchange to the railroad: Erdman Construction (101), 105 S Chicago, Carquest', b=[
    ((36103.2, 7799.6), dict(H=4.6, wall='#cfc6b2', trim='#5d5348', roofc='#e7e6e1', roof='gable', rh=1.1, front=[(36150, 7800)], face='shop', side='garage', doors=3,
                             shopw=8, sign='ERDMAN CONSTRUCTION', signc='#ffffff', signbg='#7a2b22', signh=3.3, signw=9)),
    ((36101.9, 7857.0), dict(H=4.2, wall='#a3765c', trim='#3a3632', roofc='#e4e3de', roof='gable', rh=1.1, front=[(36150, 7857)], face='shop', side='plain',
                             sign='CHICAGO STREET SUNSHINE', signc='#ffd34a', signbg='#2a2522', signh=3.0, signw=8, signu=4)),
    ((36111.1, 7881.0), dict(H=5.0, wall='#dad6cc', trim='#1f3f8a', roofc='#e9e8e3', par=0.6, front=[(36150, 7881)], face='shop', side='plain', shopw=9,
                             sign='CARQUESS AUTO PARTS', signc='#ffd400', signbg='#1c3d8f', signh=3.6, signw=12)),
    ((36053.9, 7833.7), dict(H=3.0, wall=WHITEM, roofc='#e9e9e4', roof='gable', rh=0.6, side='garage', doorc=lin('#b7462f'), front=[])),
    ((36064.7, 7826.4), dict(H=3.0, wall=WHITEM, roofc='#e9e9e4', roof='gable', rh=0.6, side='garage', doorc=lin('#b7462f'), front=[])),
])

CL['ew-hometown-express'] = dict(note='Hometown Express (Amoco fuel, Champs Chicken), 106 S Chicago St', b=[
    ((36189.2, 7845.1), dict(H=4.6, wall='#b9a487', trim='#2e2f33', roofc='#2f3034', par=0.7, front=[(36189, 7900)], face='shop', side='plain',
                             sign='HOMETOWN EXPRESS', signc='#ffffff', signbg='#a5241f', signh=3.5, signw=10, sign2='CHOMPS CHICKEN')),
], extra='hometown', clear=[(36187.3, 7872.6), (36214.2, 7873.2), (36194.7, 7935.1), (36198.9, 7935.3)])

CL['ew-edwards'] = dict(note='S Chicago St south of the tracks: Edwards Ready Mix (210 S Chicago), JF Edwards Construction, Elite Engine', b=[
    ((36185.7, 8047.4), dict(H=6.0, wall='#d6d3cb', roofc='#a9a7a1', par=0.3, front=[(36140, 8047)], face='win', side='plain',
                             sign='EDWARDS READY MIX', signc='#ffffff', signbg='#1d4f8c', signh=3.4, signw=9)),
    ((36203.1, 8083.3), dict(H=5.5, wall=WHITEM, roofc='#e6e5e0', roof='gable', rh=1.2, front=[(36140, 8083)], face='garage', side='plain', doors=3)),
    ((36196.1, 8124.7), dict(H=5.8, wall='#c9c9c4', roofc='#c3c3be', roof='gable', rh=1.2, front=[(36140, 8124)], face='garage', side='plain', doors=3,
                             sign='J.F. EDWARDS CONSTRUCTION', signc='#ffffff', signbg='#1e5a33', signh=4.6, signw=12, signu=0)),
    ((36177.3, 8141.2), dict(H=3.6, wall='#c8b79c', trim='#5a4433', roofc='#6a4a38', roof='hip', rh=2.2, front=[(36140, 8150)], face='win', side='win')),
    ((36236.1, 8140.9), dict(H=6.5, wall='#9ea6ae', roofc='#8f9aa4', roof='gable', rh=1.2, front=[(36236, 8100)], face='garage', side='plain', doors=2)),
    ((36111.5, 8040.2), dict(H=5.5, wall='#8d99a6', roofc='#9aa6b2', roof='gable', rh=1.2, front=[(36150, 8040)], face='garage', side='plain', doors=2)),
    ((36118.3, 8049.1), dict(H=5.0, wall='#8d99a6', roofc='#7f8da0', roof='gable', rh=1.0, front=[(36150, 8049)], face='shop', side='plain', shopw=5,
                             sign='ELITE ENGINE', signc='#ffffff', signbg='#b3221c', signh=3.4, signw=6)),
], extra='readymix')

CL['ew-elevator'] = dict(note='grain bins and leg off S Chicago St by the railroad, east side', b=[
    ((36560.6, 8037.1), dict(H=24.0, wall='#dcdad3', roofc='#c7c5be', par=0.4, front=[(36600, 8037)], face='plain', side='plain')),
    ((36534.5, 8048.6), dict(H=6.0, wall=METAL, roofc='#bdbcb7', roof='gable', rh=1.0, front=[], side='plain')),
    ((36545.7, 7941.4), dict(H=4.5, wall='#d0cec7', roofc='#bbb9b2', roof='gable', rh=0.8, front=[(36560, 7920)], face='garage', side='plain', doors=1)),
], extra='elevator', clear=[(36511.7, 7939.2), (36512.5, 7967.0), (36510.5, 8012.8), (36511.0, 8039.6), (36559.3, 8006.7), (36547.9, 8073.2), (36437.0, 8051.8)])

CL['ew-ag-yard'] = dict(note='the farm-supply yard north of the tracks east of Chicago St: warehouses and the big round tanks', b=[
    ((36435.8, 7963.2), dict(H=7.5, wall=METAL, roofc='#d7d6d0', par=0.3, front=[(36430, 8000)], face='garage', side='plain', doors=4)),
    ((36405.7, 8004.0), dict(H=5.5, wall=WHITEM, roofc='#e3e2dc', roof='gable', rh=1.2, front=[(36405, 8040)], face='garage', side='plain', doors=3)),
    ((36368.1, 7955.4), dict(H=5.5, wall=WHITEM, roofc='#f0efea', roof='gable', rh=1.2, front=[(36330, 7955)], face='garage', side='plain', doors=2)),
    ((36293.6, 7959.0), dict(H=6.5, wall='#d9d4c7', roofc='#e8e6df', roof='gable', rh=1.2, front=[(36293, 7920)], face='win', side='plain', fl=2)),
    ((36271.8, 8009.8), dict(H=5.0, wall=METAL, roofc='#9c9b96', par=0.2, front=[(36271, 8040)], face='garage', side='plain', doors=1)),
    ((36224.8, 7928.3), dict(H=5.0, wall='#a8b2b8', roofc='#9db0bc', roof='gable', rh=1.0, front=[(36190, 7928)], face='garage', side='plain', doors=2)),
    ((36240.8, 7941.4), dict(H=4.5, wall=WHITEM, roofc='#f2f1ec', roof='gable', rh=0.8, front=[(36200, 7941)], face='garage', side='plain', doors=3)),
], extra='agyard', clear=[(36256.4, 7987.6), (36298.8, 8002.1), (36222.5, 7993.9)])

CL['ew-plant'] = dict(note='the industrial plant between E Exchange St and the railroad (Division St to Olive St)', b=[
    ((35909.2, 7842.8), dict(H=9.0, wall='#d8d6cf', roofc='#e7e6e0', par=0.4, front=[(35909, 7900)], face='garage', side='plain', doors=3, junk=5)),
    ((35939.0, 7873.6), dict(H=7.0, wall='#cfcfca', roofc='#b9bcbf', roof='gable', rh=1.2, front=[(35939, 7910)], face='garage', side='plain', doors=1)),
    ((35887.2, 7901.9), dict(H=5.0, wall='#cfcfca', roofc='#c9cbcc', roof='gable', rh=1.0, front=[(35887, 7870)], face='garage', side='plain', doors=2)),
    ((35950.3, 7913.6), dict(H=8.0, wall='#d0d0cb', roofc='#c8c9c6', par=0.3, front=[(35950, 7880)], face='garage', side='plain', doors=3)),
    ((35801.6, 7840.5), dict(H=7.0, wall='#cdc9bf', roofc='#3f4146', par=0.3, front=[(35801, 7800)], face='garage', side='plain', doors=2)),
], extra='plant')

CL['ew-first-baptist'] = dict(note='First Baptist Church, Ford Rd (15300 Ford Rd per directories, unverified)', b=[
    ((36642.1, 8346.9), dict(H=5.2, wall='#bfa486', trim='#f0ebe1', roofc='#4b4e53', roof='mansard', rh=4.0, md=8.0, front=[(36642, 8420)], face='win', side='win',
                             bay=4.0, wf=0.3, hf=0.55, cap=True)),
], extra='baptist')

CL['ew-wyffels'] = dict(note='Wyffels Hybrids headquarters, 13344 US Highway 6', b=[
    ((33521.4, 8326.4), dict(H=7.0, wall='#c5b49b', trim='#f0ebe2', roofc='#383a3f', roof='hip', rh=2.4, front=[(33580, 8326)], face='office', side='office', fl=2,
                             sign='WYFFELS HYBRIDS', signc='#d0202a', signbg='#f4f2ee', signh=3.2, signw=9, signlit=True)),
    ((33514.7, 8294.1), dict(H=6.5, wall='#f2f1ee', roofc='#a9c8c0', roof='gable', rh=1.6, front=[(33560, 8294)], face='garage', side='plain', doors=3)),
], extra='wyffels')

CL['ew-kingdom-hall'] = dict(note="Kingdom Hall of Jehovah's Witnesses, 960 Hanford St", b=[
    ((33808.4, 8458.4), dict(H=4.0, wall='#c9ae8c', trim='#f2ede3', roofc='#6b5848', roof='mansard', rh=2.2, md=4.0, front=[(33849, 8450)], face='win', side='win',
                             sign="KINGDOM HALL OF JEHOVAH'S WITNESSES", signc='#3a3226', signbg='#efe9dc', signh=2.6, signw=9, signlit=False)),
])

CL['ew-regency-inn'] = dict(note='motel, 765 W Main St (listed as Regency Inn / Americas Best Value Inn)', b=[
    ((34211.7, 8347.7), dict(H=6.0, wall='#d6c6a6', trim='#f2ece0', roofc='#3c3e43', par=0.5, front=[(34260, 8347)], face='motel', side='win', fl=2, doorc=lin('#8b3a2a'))),
], extra='regency')

CL['ew-phillips'] = dict(note='Mini Mart and Phillips 66 fuel, 525 / 563 W Main St', b=[
    ((34418.4, 8331.1), dict(H=4.4, wall='#c9c2b4', trim='#c8102e', roofc='#56585c', par=0.6, front=[(34425, 8360)], face='shop', side='plain',
                             sign='MINI MART', signc='#ffffff', signbg='#c8102e', signh=3.3, signw=6)),
], extra='phillips', clear=[(34425.4, 8359.3)])

CL['ew-w-main-north'] = dict(note='W Main St north side: C & S Antique Mall (705) and its neighbours', b=[
    ((34291.8, 8364.8), dict(H=5.0, wall='#8c6b52', trim='#e8e0cf', roofc='#3e4045', roof='gable', rh=1.4, front=[(34291, 8400)], face='shop', side='plain',
                             sign='C & S ANTIQUE MALL', signc='#f6e7b8', signbg='#5a2b22', signh=3.4, signw=8)),
    ((34313.7, 8348.8), dict(H=5.5, wall=WHITEM, roofc='#f1f0eb', roof='gable', rh=1.2, front=[(34313, 8400)], face='garage', side='plain', doors=1)),
    ((34370.1, 8353.0), dict(H=4.2, wall='#b8b6b0', roofc='#4e5055', roof='gable', rh=1.0, front=[(34370, 8400)], face='win', side='plain')),
    ((34374.3, 8333.0), dict(H=4.2, wall='#b8b6b0', roofc='#5a5c60', roof='gable', rh=1.0, front=[(34340, 8333)], face='garage', side='plain', doors=1)),
    ((34388.3, 8349.0), dict(H=4.6, wall='#c2bdb2', roofc='#6a6c70', roof='gable', rh=1.0, front=[(34388, 8400)], face='win', side='plain')),
])

CL['ew-w-main-south'] = dict(note='W Main St south side: Geneseo-Atkinson Food Pantry (620), RTE 6 Laundry and Dog Wash (730)', b=[
    ((34343.8, 8448.2), dict(H=4.6, wall='#c7b393', trim='#f0e9da', roofc='#7a5b43', roof='mansard', rh=1.6, md=3.0, front=[(34343, 8410)], face='win', side='plain',
                             sign='GENESEO-ATKINSON FOOD PANTRY', signc='#2c4a2a', signbg='#f2eee2', signh=2.9, signw=10, signlit=False)),
    ((34253.8, 8476.7), dict(H=4.4, wall='#bfc4c8', trim='#1f5aa6', roofc='#5d6064', par=0.5, front=[(34253, 8420)], face='shop', side='plain',
                             sign='RTE 6 LAUNDRY & DOG WASH', signc='#ffffff', signbg='#1f5aa6', signh=3.3, signw=10)),
])

CL['ew-w-main-west'] = dict(note="W Main St west end: Danny Boy's Pizza (830), Army of the Kind (1000), Hodgson Auto Body, Pro/Tech Auto Body, 896 W Main", b=[
    ((34118.1, 8451.8), dict(H=4.2, wall='#b04a32', trim='#f2e6c9', roofc='#5e5a55', roof='gable', rh=1.2, front=[(34118, 8410)], face='shop', side='plain', shopw=5,
                             sign="DANNY BOY'S PIZZA", signc='#ffffff', signbg='#1d6b39', signh=3.0, signw=7)),
    ((34006.6, 8457.6), dict(H=4.6, wall='#cdc7bb', trim='#3a3a3a', roofc='#9b9b96', par=0.5, front=[(34006, 8410)], face='shop', side='plain', shopw=10,
                             sign='ARMY OF THE KIND', signc='#ffffff', signbg='#2c3b2a', signh=3.4, signw=9)),
    ((33960.1, 8450.8), dict(H=5.5, wall='#c8ccce', roofc='#a2a6a8', roof='gable', rh=1.1, front=[(33960, 8410)], face='garage', side='plain', doors=2,
                             sign='HODGSON AUTO BODY', signc='#ffffff', signbg='#9b1c1c', signh=4.6, signw=9)),
    ((33925.4, 8449.8), dict(H=5.5, wall=WHITEM, roofc='#e9e8e3', roof='gable', rh=1.1, front=[(33925, 8410)], face='garage', side='plain', doors=2)),
    ((33890.3, 8458.0), dict(H=5.2, wall=WHITEM, roofc='#efeee9', roof='gable', rh=1.0, front=[(33890, 8410)], face='garage', side='plain', doors=2,
                             sign='PRO/TECH AUTO BODY', signc='#ffffff', signbg='#1f3f8a', signh=4.3, signw=9)),
])

CL['ew-steves-nursery'] = dict(note="Steve's Nursery (garden centre), N Stewart St at the 2100th Ave corner", b=[
    ((34469.9, 7565.9), dict(H=3.6, wall='#c9b28e', trim='#2f5d2f', roofc='#5a4a3c', roof='gable', rh=1.6, front=[(34490, 7565)], face='shop', side='plain', shopw=5,
                             sign="STEVE'S NURSERY", signc='#ffffff', signbg='#2f5d2f', signh=2.6, signw=6)),
    ((34462.8, 7583.2), dict(H=3.0, wall='#eef0ee', roofc='#f3f5f3', roof='hip', rh=2.2, front=[], side='plain')),
])


# ---------------------------------------------------------------- per-cluster extras (local frame of the cluster)
def extras(name, K, K1, G, Y0):
    z = lambda gx, gz: 0.0  # ground under extras: the anchor's height (they're near it)
    if name == 'ew-hometown-express':
        for (gx, gz), text in (((36187.3, 7872.6), 'AMOGO'), ((36214.2, 7873.2), 'DIESEL')):
            f = fp(gx, gz)
            canopy(K, K1, [G(*p) for p in f['pts']], f['y'] - Y0, 4.6, lin('#f4f4f1'), lin('#0d3b8c'), text, '#d01f2a', pumps=2)
        for gx in (36194.7, 36198.9):  # the two propane tanks north of the store
            f = fp(gx, 7935.2)
            c = G(*f['c'])
            htank(K, K1, c[0], c[1], 18, 1.1, f['y'] - Y0, math.pi / 2)
        p = G(36163, 7838)
        pole_sign(K, p[0], p[1], 0, 4.5, 3.6, 'AMOGO', math.pi / 2, lin('#d01f2a'), lin('#f4f4f1'), 1.0)
    if name == 'ew-ready-mix' or name == 'ew-edwards':
        # the cement silo on legs (OSM silo point, 14 m) with its batching hopper and an inclined conveyor
        c = G(36218.7, 8046.0)
        y = fp(36185.7, 8047.4)['y'] - Y0
        K.cyl(c[0], c[1], 2.6, y + 4.5, y + 14, lin('#d9d7d0'), BODY, 14, top=True)
        K.cyl(c[0], c[1], 2.6, y + 2.5, y + 4.5, lin('#c9c7c0'), BODY, 14, r1=2.6, top=False)
        K.cyl(c[0], c[1], 0.4, y + 2.0, y + 4.5, lin('#c9c7c0'), BODY, 8, r1=2.6, top=False)
        for dx in (-1.9, 1.9):
            for dy in (-1.9, 1.9):
                K.box(c[0] + dx - 0.15, c[0] + dx + 0.15, c[1] + dy - 0.15, c[1] + dy + 0.15, y - 1, y + 4.6, lin('#5e6166'))
        K.rod((c[0] - 1, c[1], y + 1), (c[0] + 22, c[1] - 14, y + 11), 0.45, lin('#6b6d70'))
        K1.cyl(c[0], c[1], 2.6, y + 2.5, y + 14, lin('#d9d7d0'), BODY, 8)
    if name == 'ew-elevator':
        # the bins (OSM, 20 m walls, 4 m cones; one taller dark bin at the north end), the leg up the headhouse with spouts
        bins = [(36511.7, 7939.2), (36512.5, 7967.0), (36510.5, 8012.8), (36511.0, 8039.6), (36559.3, 8006.7), (36547.9, 8073.2)]
        tops = []
        for gx, gz in bins:
            f = fp(gx, gz)
            r = math.sqrt(abs(area(f['pts'])) / math.pi)
            c = G(*f['c'])
            col = lin('#a9aeb3') if gz < 7960 else lin('#bfc4c8')
            bin_(K, K1, c[0], c[1], r, f['y'] - Y0, 20.0, 4.0, col)
            tops.append((c[0], c[1], f['y'] - Y0 + 24.5))
        hh = fp(36560.6, 8037.1)
        hc = G(*hh['c'])
        y = hh['y'] - Y0
        K.box(hc[0] - 2.2, hc[0] + 2.2, hc[1] - 2.2, hc[1] + 2.2, y + 24, y + 33, lin('#e4e2dc'))  # leg head house
        K.box(hc[0] - 2.6, hc[0] + 2.6, hc[1] - 2.6, hc[1] + 2.6, y + 33, y + 33.4, lin('#b7b5ae'))
        K1.box(hc[0] - 2.2, hc[0] + 2.2, hc[1] - 2.2, hc[1] + 2.2, y + 24, y + 33, lin('#e4e2dc'))
        for t in tops:
            K.rod((hc[0], hc[1], y + 30), t, 0.22, lin('#8d9094'))
        K.rod((hc[0] + 2.3, hc[1] + 1.5, y + 1.0), (hc[0] + 2.3, hc[1] + 1.5, y + 31), 0.35, lin('#9a9da1'))
        # the dome-roofed tank to the west (OSM storage tank) — a white liquid-fertiliser tank
        f = fp(36437.0, 8051.8)
        c = G(*f['c'])
        r = math.sqrt(abs(area(f['pts'])) / math.pi)
        tank(K, K1, c[0], c[1], r, f['y'] - Y0, 7.0, lin('#eeeeea'), lin('#f4f4f0'), roofh=3.0, seg=28)
    if name == 'ew-ag-yard':
        # the two big round tanks (OSM silos, 'chemicals'): low walls, dark conical roofs, and the small one by them
        for gx, gz in ((36256.4, 7987.6), (36298.8, 8002.1)):
            f = fp(gx, gz)
            c = G(*inside_pt(f['pts']))
            cc = G(*f['c'])
            r = math.sqrt(abs(area(f['pts'])) / math.pi) * 0.98
            tank(K, K1, cc[0], cc[1], r, f['y'] - Y0, 6.5, lin('#d9d8d2'), lin('#3e4045'), roofh=4.5, seg=28)
        f = fp(36222.5, 7993.9)
        cc = G(*f['c'])
        tank(K, K1, cc[0], cc[1], 8.0, f['y'] - Y0, 6.0, lin('#d9d8d2'), lin('#3e4045'), roofh=3.0, seg=20)
    if name == 'ew-power-plant':
        f = fp(35763.8, 7979.2)
        c = G(*f['c'])
        y = f['y'] - Y0
        for k in range(8):  # exhaust stacks / radiators along the roof (satellite)
            K.cyl(c[0] - 18 + k * 5.2, c[1] + 1.5, 0.7, y + 9.5, y + 13.0, lin('#6b6a66'), BODY, 8, top=False)
            K1.cyl(c[0] - 18 + k * 5.2, c[1] + 1.5, 0.7, y + 9.5, y + 13.0, lin('#6b6a66'), BODY, 4, top=False)
    if name == 'ew-plant':
        c = G(35922, 7878)  # the small mixing silos at the south-west corner of the main building (satellite)
        y = fp(35909.2, 7842.8)['y'] - Y0
        for k, (dx, dy) in enumerate(((0, 0), (3.2, -1.5), (-1.0, -4.0))):
            K.cyl(c[0] + dx, c[1] + dy, 1.4, y + 2.5, y + 10, lin('#cbb994'), BODY, 10)
            K.cyl(c[0] + dx, c[1] + dy, 0.3, y + 0.8, y + 2.5, lin('#cbb994'), BODY, 6, r1=1.4, top=False)
            for ex, ey in ((-1, -1), (1, 1)):
                K.box(c[0] + dx + ex - 0.08, c[0] + dx + ex + 0.08, c[1] + dy + ey - 0.08, c[1] + dy + ey + 0.08, y - 1, y + 2.6, lin('#555'))
    if name == 'ew-first-baptist':
        f = fp(36642.1, 8346.9)
        y = f['y'] - Y0
        # entrance canopy over the drive on the south side, a tall white cross, and the monument sign by the drive
        c = G(36642, 8382)
        K.box(c[0] - 6, c[0] + 6, c[1] - 4, c[1] + 4, y + 3.6, y + 4.4, lin('#f0ebe1'), BODY, ())
        for dx in (-5.5, 5.5):
            for dy in (-3.5, 3.5):
                K.box(c[0] + dx - 0.3, c[0] + dx + 0.3, c[1] + dy - 0.3, c[1] + dy + 0.3, y - 0.5, y + 3.6, lin('#e8e2d6'))
        K1.box(c[0] - 6, c[0] + 6, c[1] - 4, c[1] + 4, y + 3.6, y + 4.4, lin('#f0ebe1'), BODY, ())
        cx = G(36642, 8360)
        K.box(cx[0] - 0.25, cx[0] + 0.25, cx[1] - 0.25, cx[1] + 0.25, y + 9.0, y + 15.0, lin('#f6f4ef'))
        K.box(cx[0] - 1.6, cx[0] + 1.6, cx[1] - 0.25, cx[1] + 0.25, y + 13.0, y + 13.5, lin('#f6f4ef'))
        K1.box(cx[0] - 0.25, cx[0] + 0.25, cx[1] - 0.25, cx[1] + 0.25, y + 9.0, y + 15.0, lin('#f6f4ef'))
        s = G(36650, 8418)
        pole_sign(K, s[0], s[1], y, 0.3, 4.5, 'FIRST BAPTIST CHURCH', 0, lin('#ffffff'), lin('#5a3a2a'), 0.55, lin('#b8a385'))
    if name == 'ew-wyffels':
        s = G(33545, 8395)
        pole_sign(K, s[0], s[1], 0, 0.4, 5.0, 'WYFFELS HYBRIDS', 0, lin('#d0202a'), lin('#f4f2ee'), 0.7, lin('#8a8580'))
    if name == 'ew-regency-inn':
        s = G(34236, 8392)
        pole_sign(K, s[0], s[1], 0, 6.0, 4.4, 'REGENCY INN', 0, lin('#ffffff'), lin('#5b1f2b'), 1.0)
    if name == 'ew-phillips':
        f = fp(34425.4, 8359.3)
        canopy(K, K1, [G(*p) for p in f['pts']], f['y'] - Y0, 4.6, lin('#f4f4f1'), lin('#c8102e'), 'FILLIPS 66', '#c8102e', pumps=2)
        s = G(34440, 8393)
        pole_sign(K, s[0], s[1], 0, 5.0, 3.6, 'FILLIPS 66', 0, lin('#ffffff'), lin('#c8102e'), 0.9)


B = {}


def make(name, render=False):
    cl = CL[name]
    first = fp(*cl['b'][0][0])
    Y0 = first['y']
    allpts = []
    picked = []
    for (gx, gz), spec in cl['b']:
        f = fp(gx, gz)
        picked.append((f, spec))
        allpts += f['pts']
    ax = round(sum(p[0] for p in allpts) / len(allpts), 1)
    az = round(sum(p[1] for p in allpts) / len(allpts), 1)
    anchor = (ax, az)
    G = lambda gx, gz: (gx - ax, -(gz - az))
    seed = sum(map(ord, name))
    K, K1 = Kit(seed, ao=4.0), Kit(seed + 1, ao=4.0)
    clear = []
    for f, spec in picked:
        P = ccw([G(*p) for p in f['pts']])
        s = dict(spec)
        s['front'] = [G(*t) for t in spec.get('front', [])]
        n0, n1 = len(K.faces), len(K1.faces)
        if s.get('deck'):  # a pool deck: a low concrete slab with the pools (game x0, z0, x1, z1) on top
            for KK in (K, K1):
                KK.prism(P, -0.6, s['H'], lin('#cfcbc2'), topcol=lin('#dedad2'))
                for (x0, z0, x1, z1), c in s['deck']:
                    a, b = G(x0, z0), G(x1, z1)
                    KK.box(min(a[0], b[0]), max(a[0], b[0]), min(a[1], b[1]), max(a[1], b[1]), s['H'], s['H'] + 0.02, lin(c))
        else:
            building(K, K1, P, s, None)
        dz = f['y'] - Y0
        for KK, n in ((K, n0), (K1, n1)):
            for pts, c, m in KK.faces[n:]:
                for p in pts:
                    p.z += dz
        ix, iz = inside_pt(f['pts'])
        clear.append([round(ix, 2), round(iz, 2), 1.0, 1.0])
    for gx, gz in cl.get('clear', []):  # footprints the extras replace (bins, tanks, canopies)
        f = fp(gx, gz)
        ix, iz = inside_pt(f['pts'])
        clear.append([round(ix, 2), round(iz, 2), 1.0, 1.0])
    extras(name, K, K1, G, Y0)
    lod0 = K.obj(name + '_lod0')
    lod1 = K1.obj(name + '_lod1')
    res = finish(name, [lod0, lod1], anchor)
    if os.environ.get('TAT_SHOTS'):  # workbench previews of lod0 (two views)
        xs = [p[0] for p in allpts]
        zs = [p[1] for p in allpts]
        span = max(max(xs) - min(xs), max(zs) - min(zs), 20)
        lod1.hide_render = True
        for i, (yaw, pitch) in enumerate(((200, 28), (20, 22))):
            lm_preview(os.environ['TAT_SHOTS'] + '%s_%d.png' % (name, i), (0, 0, 4), span * 1.3 + 15, yaw, pitch, (900, 600), 35)
            bpy.ops.render.render(write_still=True)
        lod1.hide_render = False
    tall = max(s.get('H', 5) for _, s in cl['b'])
    entry = {'file': name, 'x': ax, 'z': az, 'y': round(Y0 - 0.05, 2), 'load': 1200 if name == 'ew-elevator' else 700, 'clear': clear,
             'note': cl['note'], 'tris': res['tris'], 'kb': res['kb'], 'colour_ok': res['colour_ok']}
    print('RESULT', json.dumps(entry))
    for o in (lod0, lod1):
        bpy.data.objects.remove(o, do_unlink=True)
    return entry


if __name__ == '__main__' or True:
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if argv:
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        names = list(CL) if argv == ['all'] else argv
        out = {}
        for n in names:
            out[n] = make(n)
        if ENTRIES:
            old = json.load(open(ENTRIES)) if os.path.exists(ENTRIES) else {}
            old.update(out)
            json.dump(old, open(ENTRIES, 'w'), indent=1)
