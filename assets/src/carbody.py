# The car body builder (2026-12-22, "every car rebuilt"): cars.py runs this file and builds every road car with it.
#
# A body is four smooth surfaces, each a plain function of two numbers, so any point on it and its true normal can be
# worked out exactly:
#   wrap   the bumpers, wings and doors: round the car from the middle of the nose (s = 0) to the middle of the tail,
#          and up a section profile (chin, rocker, lower door sculpt, shoulder line, the roll onto the hood / belt)
#   top    the hood, cowl, belt shelf and deck: a height over (x, y)
#   green  the glasshouse: from the belt outline up to the roof outline (windshield, pillars, side glass, back glass)
#   roof   a height over (x, y) inside the roof outline
# Every panel edge, lamp, grille, window and wheel arch is an outline drawn on one of them. A surface is meshed in one go
# with those outlines as edges (constrained Delaunay), each triangle belongs to the first outline it's in, and where two
# neighbours are different parts there's a real gap: a rounded edge, a return into the body and a dark strip behind.
# Lamps and grilles are sunk into the body the same way, so nothing is drawn over anything else (that flickered).
# Corner normals come from the surfaces themselves, not from the triangles, so reflections run smoothly over any mesh.
# Only the left half is worked out; the right half is its mirror image.
#
# A spec (cars.py) is read as before; its optional `st` dict holds the styling (see DEF below).
import numpy as np
from mathutils.geometry import delaunay_2d_cdt

CREASE = 0.024  # how far a pressed line takes to step in
GAP, EDGE, RET = 0.005, 0.003, 0.012  # half a panel gap (wide enough to read as one line from 60 ft), the edge's radius, how deep the return goes


def smooth(a, b, x):
    u = clamp((x - a) / (b - a), 0.0, 1.0) if b != a else float(x >= a)
    return u * u * (3 - 2 * u)


_PC = {}
_SM = {}


def soft(keys, sig=0.018):
    """the line through the keys with its bends eased (over about 2% of the length), so light runs along it without a break"""
    if not isinstance(keys, (list, tuple)):
        return lambda t: keys
    k = (tuple(keys), sig)
    f = _SM.get(k)
    if f is None:
        n, pad = 2000, 300
        g = np.arange(-pad, n + pad + 1) / n
        y = np.array([curve(keys, t) for t in g])
        a, b = (y[pad + 40] - y[pad]) / 40, (y[pad + n] - y[pad + n - 40]) / 40  # carry the ends' slopes on, so the ends stay put
        y[:pad] = y[pad] + a * np.arange(-pad, 0)
        y[pad + n + 1:] = y[pad + n] + b * np.arange(1, pad + 1)
        w = np.exp(-0.5 * (np.arange(-pad + 1, pad) / n / sig) ** 2)
        y2 = np.convolve(np.pad(y, pad, 'reflect', reflect_type='odd'), w / w.sum(), 'same')[pad:-pad]
        f = _SM[k] = lambda t: float(np.interp(t, g, y2))
    return f


def pchip(xs, ys):
    """slopes of the monotone cubic through the points (no overshoot: a belt line never dips between its keys)"""
    n = len(xs)
    h = [xs[i + 1] - xs[i] for i in range(n - 1)]
    d = [(ys[i + 1] - ys[i]) / h[i] for i in range(n - 1)]
    if n == 2:
        return [d[0], d[0]]
    m = [0.0] * n
    for i in range(1, n - 1):
        if d[i - 1] * d[i] > 0:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    def end(h0, h1, d0, d1):
        s = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1)
        if s * d0 <= 0:
            return 0.0
        return 3 * d0 if d0 * d1 < 0 and abs(s) > 3 * abs(d0) else s
    m[0], m[-1] = end(h[0], h[1], d[0], d[1]), end(h[-1], h[-2], d[-1], d[-2])
    return m


def hermite(xs, ys, ms, x):
    n = len(xs)
    if x <= xs[0]:
        return ys[0]
    if x >= xs[-1]:
        return ys[-1]
    i = 0
    while i < n - 2 and x > xs[i + 1]:
        i += 1
    h = xs[i + 1] - xs[i]
    u = (x - xs[i]) / h
    u2, u3 = u * u, u * u * u
    return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * ms[i] + (3 * u2 - 2 * u3) * ys[i + 1] + (u3 - u2) * h * ms[i + 1]


def curve(keys, t):
    """a smooth line through (t, value) keys"""
    if not isinstance(keys, (list, tuple)):
        return keys
    k = tuple(keys)
    c = _PC.get(k)
    if c is None:
        xs, ys = [float(a) for a, _ in k], [float(b) for _, b in k]
        c = _PC[k] = (xs, ys, pchip(xs, ys) if len(xs) > 1 else [0.0])
    return hermite(*c, t) if len(c[0]) > 1 else c[1][0]


# ---------------------------------------------------------------- outlines in a surface's own plane
def rounded(pts, r, n=4, closed=True):
    """a polygon with its corners rounded; r: one radius or one per corner"""
    N, out = len(pts), []
    for i, p in enumerate(pts):
        rr = r[i] if isinstance(r, (list, tuple)) else r
        if rr <= 0 or (not closed and i in (0, N - 1)):
            out.append(tuple(p))
            continue
        a, b = pts[i - 1], pts[(i + 1) % N]
        da, db = (a[0] - p[0], a[1] - p[1]), (b[0] - p[0], b[1] - p[1])
        la, lb = math.hypot(*da), math.hypot(*db)
        q = min(rr, la * 0.45, lb * 0.45)
        A, B = (p[0] + da[0] / la * q, p[1] + da[1] / la * q), (p[0] + db[0] / lb * q, p[1] + db[1] / lb * q)
        for k in range(n + 1):
            u = k / n
            out.append(((1 - u) ** 2 * A[0] + 2 * u * (1 - u) * p[0] + u * u * B[0], (1 - u) ** 2 * A[1] + 2 * u * (1 - u) * p[1] + u * u * B[1]))
    return out


def grow(poly, d):
    """a closed outline moved out by d (in for a negative d)"""
    n = len(poly)
    ar = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n))
    sg = 1 if ar > 0 else -1
    out = []
    for i in range(n):
        a, p, b = poly[i - 1], poly[i], poly[(i + 1) % n]
        n1, n2 = (p[1] - a[1], a[0] - p[0]), (b[1] - p[1], p[0] - b[0])
        l1, l2 = math.hypot(*n1) or 1, math.hypot(*n2) or 1
        nx, ny = n1[0] / l1 + n2[0] / l2, n1[1] / l1 + n2[1] / l2
        l = math.hypot(nx, ny) or 1
        c = max(0.5, l / 2)
        out.append((p[0] + sg * nx / l * d / c, p[1] + sg * ny / l * d / c))
    return out


def dense(pts, step, closed=False):
    """the same line with a point at least every `step`"""
    out, N = [], len(pts)
    for i in range(N if closed else N - 1):
        a, b = pts[i], pts[(i + 1) % N]
        n = max(1, int(math.ceil(math.hypot(b[0] - a[0], b[1] - a[1]) / step)))
        out += [(lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)) for k in range(n)]
    return out if closed else out + [tuple(pts[-1])]


def inside(poly, x, y):
    c, j = False, len(poly) - 1
    for i in range(len(poly)):
        (xi, yi), (xj, yj) = poly[i], poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


class Sheet:
    """one surface: pos(u, v) -> Vector. at() adds the outward normal (from the surface, by small steps)"""
    def __init__(s, pos, flip=False, e=0.003):
        s.f, s.sg, s.e, s.c, s.fix = pos, -1 if flip else 1, e, {}, {}

    def at(s, u, v):
        k = (round(u, 5), round(v, 5))
        r = s.c.get(k)
        if r is None:
            e = s.e
            n = (s.f(u + e, v) - s.f(u - e, v)).cross(s.f(u, v + e) - s.f(u, v - e)) * s.sg
            r = s.c[k] = (s.f(u, v), s.fix.get(k) or (n.normalized() if n.length > 1e-12 else Vector((0, 0, 1))))
        return r


class Cls:
    """what a stretch of surface is: part, material, how far off the surface it lies, what its own sunk walls are made of"""
    def __init__(s, part, mat, lift=0.0, wall='trim', gap=True):
        s.part, s.mat, s.lift, s.wall, s.gap = part, mat, lift, wall, gap


class Hole:
    """no surface here; the panel round it gets a return this deep (0: another surface carries on from the edge)"""
    def __init__(s, depth=0.0, mat=None):
        s.depth, s.mat = depth, mat


SWAP = {'doorL': 'doorR', 'doorL2': 'doorR2'}
flipx = lambda p: Vector((-p[0], p[1], p[2]))


class Emit:
    """collects faces, sharing corners; both: the other side of the car has it too (Mesh.tw)"""
    def __init__(s, M):
        s.M, s.ix = M, {}

    def v(s, k, p, n):
        i = s.ix.get(k)
        if i is None:
            i = s.ix[k] = s.M.vert(p)
            s.M.vn[i] = Vector(n)
        return i

    def face(s, vs, mat, part, both=True, uv=None):
        """vs: (key, position, normal) round the face, turned to face the way its normals do"""
        a, b, c = vs[0][1], vs[1][1], vs[-1][1]
        g = (b - a).cross(c - a)
        if g.length < 1e-10 and len(vs) > 3:
            g = (vs[2][1] - vs[1][1]).cross(vs[3][1] - vs[1][1])
        if g.dot(sum((Vector(x[2]) for x in vs), Vector())) < 0:
            vs = vs[::-1]
            uv = uv[::-1] if uv else None
        q = s.M.sym
        s.M.sym = q or both
        s.M.face([s.v(k, p, n) for k, p, n in vs], mat, part, uv)
        s.M.sym = q


def mesh_sheet(M, sh, name, outline, us, vs, lines, classify, join, lo=False, keep=0.3, inner=None):
    """mesh one surface. outline: its domain (closed); us, vs: grid lines; lines: [(points, closed)] every edge on it;
    classify(u, v) -> Cls or Hole; join(u, v): is this bit of the domain's edge where another surface carries on"""
    em = Emit(M)
    o2 = []
    for i, a in enumerate(outline):  # the sides (the car's middle line) get their grid points too
        b = outline[(i + 1) % len(outline)]
        o2.append(a)
        if abs(a[0] - b[0]) < 1e-7:
            q = [v for v in vs if min(a[1], b[1]) + 1e-3 < v < max(a[1], b[1]) - 1e-3]
            o2 += [(a[0], v) for v in (q if b[1] > a[1] else q[::-1])]
    outline = o2
    # heights in true lengths: the wrap's own v is squeezed near the top edge, and flat, squeezed triangles make the shine jagged
    sv = [vs[0] - 1.0, *vs, vs[-1] + 1.0]
    su = [us[0] + (us[-1] - us[0]) * (k + 0.5) / 12 for k in range(12)]
    sd = [0.0]
    for a, b in zip(vs, vs[1:]):
        sd.append(sd[-1] + (max(0.004, sum((sh.f(u, b) - sh.f(u, a)).length for u in su) / 12) if name in 'wg' else b - a))
    sd = [sd[0] - 1.0, *sd, sd[-1] + 1.0]
    fwd, inv = (lambda v: float(np.interp(v, sv, sd))), (lambda v: float(np.interp(v, sd, sv)))
    P, E = [], []
    def add(pts, closed):
        i0 = len(P)
        P.extend((q[0], fwd(q[1])) for q in pts)
        E.extend((i0 + k, i0 + k + 1) for k in range(len(pts) - 1))
        if closed:
            E.append((len(P) - 1, i0))
    add(outline, True)
    def align(pts, closed):
        """the line cut where the grid crosses it, its other points dropped where it's straight, so the faces along it stay
        square (loose points fan out and the shine goes jagged)"""
        o, N = [], len(pts)
        for i in range(N if closed else N - 1):
            a, b = pts[i], pts[(i + 1) % N]
            k = 0 if abs(b[0] - a[0]) >= abs(b[1] - a[1]) else 1
            o.append((a, False))
            if abs(b[k] - a[k]) < 1e-6:
                continue
            t = sorted((g - a[k]) / (b[k] - a[k]) for g in (us, vs)[k])
            o += [((lerp(a[0], b[0], f), lerp(a[1], b[1], f)), True) for f in t if 1e-4 < f < 1 - 1e-4]
        if not closed:
            o.append((tuple(pts[-1]), False))
        i = 0
        while i < len(o) and len(o) > 4:
            if not o[i][1] and (closed or 0 < i < len(o) - 1):
                (px, py), (ax, ay), (bx, by) = [(q[0], fwd(q[1])) for q, _ in (o[i], o[i - 1], o[(i + 1) % len(o)])]
                l = math.hypot(bx - ax, by - ay)
                if l < 1e-9 or (abs((px - ax) * (by - ay) - (py - ay) * (bx - ax)) / l < 0.0004 and (px - ax) * (bx - ax) + (py - ay) * (by - ay) > 0 and l < 0.3):
                    del o[i]
                    continue
            i += 1
        # a crossing right beside a corner: one of them is enough
        q = [o[0]]
        for x in o[1:]:
            if x[1] != q[-1][1] and math.dist((x[0][0], fwd(x[0][1])), (q[-1][0][0], fwd(q[-1][0][1]))) < 0.006:
                if x[1]:
                    continue
                q[-1] = x
            else:
                q.append(x)
        return [x[0] for x in q]
    for pts, closed in lines:
        add(align(pts, closed) if name in 'wg' else pts, closed)
    a = np.array([P[i] for i, _ in E])
    d = np.array([P[j] for _, j in E]) - a
    dd = np.maximum((d * d).sum(1), 1e-12)
    for iu, u in enumerate(us):
        hu = min([abs(us[k] - u) for k in (iu - 1, iu + 1) if 0 <= k < len(us)])
        for iv, v in enumerate(vs):
            if not inside(outline, u, v):
                continue
            hv = min([abs(fwd(vs[k]) - fwd(v)) for k in (iv - 1, iv + 1) if 0 <= k < len(vs)])
            w = np.array([u, fwd(v)]) - a
            t = np.clip((w * d).sum(1) / dd, 0, 1)[:, None]
            if np.sqrt(((w - d * t) ** 2).sum(1)).min() > keep * min(hu, hv):
                P.append((u, fwd(v)))
    if os.environ.get('CDT'):
        print('CDT', name, lo, len(P), len(E), flush=True)
    vo, eo, fo = delaunay_2d_cdt([Vector(p) for p in P], E, [], 0, 1e-5)[:3]
    vo = [(p.x, inv(p.y)) for p in vo]
    tri = []
    for f in fo:
        c = [sum(vo[i][k] for i in f) / len(f) for k in (0, 1)]
        if not inside(outline, *c):
            continue
        q = classify(*c)
        if isinstance(q, Hole):
            tri.append((f, q))
        elif q is not None:
            tri.append((f, q))
    A = {i: sh.at(*vo[i]) for f, _ in tri for i in f}
    edges = {}
    for k, (f, q) in enumerate(tri):
        for i in range(len(f)):
            x, y = f[i], f[(i + 1) % len(f)]
            edges.setdefault((min(x, y), max(x, y)), []).append(k)
    rid = lambda q: (q.part, q.lift)
    out = {}  # (region, corner) -> directions out of the region across its gap edges
    walls, gaps, steps = [], [], []
    for (x, y), ks in edges.items():
        qs = [tri[k][1] for k in ks]
        def outward(k):
            (p0, n0), (p1, n1) = A[x], A[y]
            f = tri[k][0]
            mid, cen = (p0 + p1) / 2, sum((A[i][0] for i in f), Vector()) / len(f)
            o = (p1 - p0).cross(n0 + n1)
            if o.length < 1e-12:
                return None
            o.normalize()
            return o if o.dot(mid - cen) > 0 else -o
        if len(ks) == 2:
            q0, q1 = qs
            if isinstance(q0, Hole) and isinstance(q1, Hole):
                continue
            if isinstance(q0, Hole) or isinstance(q1, Hole):
                h, k = (q0, 1) if isinstance(q0, Hole) else (q1, 0)
                if h.depth and not lo:
                    o = outward(ks[k])
                    if o:
                        walls.append((x, y, qs[k], o, 0.0, h.depth, h.mat))
                continue
            if rid(q0) == rid(q1):
                continue
            if q0.part == q1.part or not (q0.gap and q1.gap):
                if not lo and abs(q0.lift - q1.lift) > 1e-6:
                    k = 0 if q0.lift > q1.lift else 1
                    o = outward(ks[k])
                    if o:
                        steps.append((x, y, qs[k], qs[1 - k], o))
                continue
            if lo:
                continue
            for k in (0, 1):
                o = outward(ks[k])
                if o:
                    walls.append((x, y, qs[k], o, GAP, RET, 'trim'))  # dark sides: a groove, whatever way it's seen
            gaps.append((x, y))
        elif len(ks) == 1 and not isinstance(qs[0], Hole) and not lo:
            m = ((vo[x][0] + vo[y][0]) / 2, (vo[x][1] + vo[y][1]) / 2)
            if not join(*m):
                o = outward(ks[0])
                if o:
                    walls.append((x, y, qs[0], o, 0.0, 0.03, None))
    for x, y, q, o, g, dep, mt in walls:
        for i in (x, y):
            out.setdefault((rid(q), i), []).append((o, g))
    off = {}
    for k, L in out.items():
        d = sum((o for o, _ in L), Vector())
        l = d.length
        d = d / l if l > 0.3 else L[0][0]
        c = max(0.55, min(d.dot(o) for o, _ in L))
        off[k] = (d, max(g for _, g in L) / c, EDGE / c)
    for f, q in tri:
        if isinstance(q, Hole):
            continue
        vv = []
        for i in f:
            p, n = A[i]
            p = p + n * q.lift
            o = off.get((rid(q), i))
            if o:
                p = p - o[0] * (o[1] + o[2])
            vv.append(((name, rid(q), i), p, n))
        em.face(vv, q.mat, q.part)
        if inner and not lo and q.mat != 'glass' and inner(q):
            em.face([((name, 'in', rid(q), i), A[i][0] - A[i][1] * 0.02, -A[i][1]) for i in f], 'interior', q.part)
    for x, y, q, o, g, dep, mt in walls:
        ring = []
        for i in (x, y):
            p, n = A[i]
            p = p + n * q.lift
            d, gg, ee = off[rid(q), i]
            k = (name, rid(q), i)
            p1 = p - d * gg - n * EDGE
            ring.append(((k, p - d * (gg + ee), n), ((k, 'b'), p1, d), ((k, 'c'), p1 - n * dep, d)))
        em.face([ring[0][0], ring[1][0], ring[1][1], ring[0][1]], q.mat, q.part)
        em.face([ring[0][1], ring[1][1], ring[1][2], ring[0][2]] if not mt else [((name, 'm', rid(q), x), *ring[0][1][1:]), ((name, 'm', rid(q), y), *ring[1][1][1:]), ((name, 'n', rid(q), y), *ring[1][2][1:]), ((name, 'n', rid(q), x), *ring[0][2][1:])], mt or q.mat, q.part)
    for x, y in gaps:  # the dark strip behind a gap
        (p0, n0), (p1, n1) = A[x], A[y]
        o = (p1 - p0).cross(n0 + n1)
        if o.length < 1e-12:
            continue
        o = o.normalized() * 0.011
        em.face([((name, 'g', x, y, k), p - n * (RET * 0.75) + o * sg, n) for k, (p, n, sg) in enumerate(((p0, n0, -1), (p1, n1, -1), (p1, n1, 1), (p0, n0, 1)))], 'trim', 'body')
    for x, y, hi, lw, o in steps:  # a sunk or raised patch's walls: from the high side down to the low one
        L = []
        for i in (x, y):
            p, n = A[i]
            L.append((p + n * hi.lift, p + n * lw.lift))
        k = (name, 's', x, y)
        em.face([((k, 0), L[0][0], o), ((k, 1), L[1][0], o), ((k, 2), L[1][1], o), ((k, 3), L[0][1], o)], lw.wall if lw.lift < 0 else hi.wall, lw.part if lw.lift < 0 else hi.part)
    return em


def ribbon(M, sh, pts, w, hi, lo_, mat, part, closed=False, both=True, taper=False):
    """a strip along a line on a surface: w wide, its top `hi` off the surface and its sides down to `lo_`"""
    em, n = Emit(M), len(pts)
    R = []
    for i, p in enumerate(pts):
        a, b = pts[i - 1] if closed or i else pts[i], pts[(i + 1) % n] if closed or i < n - 1 else pts[i]
        (P, N), Pa, Pb = sh.at(*p), sh.at(*a)[0], sh.at(*b)[0]
        t = (Pb - Pa).normalized()
        s = N.cross(t).normalized()
        k = w / 2 * (0.25 if taper and i in (0, n - 1) else 1)
        e = min(0.003, k * 0.5, (hi - lo_) * 0.5)
        R.append([(P + s * k + N * lo_, s), (P + s * k + N * (hi - e), s), (P + s * (k - e) + N * hi, (N * 2 + s).normalized()), (P - s * (k - e) + N * hi, (N * 2 - s).normalized()), (P - s * k + N * (hi - e), -s), (P - s * k + N * lo_, -s)])
    ky = id(R)
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for c in range(5):
            em.face([((ky, i, c), *R[i][c]), ((ky, j, c), *R[j][c]), ((ky, j, c + 1), *R[j][c + 1]), ((ky, i, c + 1), *R[i][c + 1])], mat, part, both)
    if not closed:
        for i in (0, n - 1):
            t = (R[i][2][0] + R[i][3][0]) / 2 - (R[abs(i - 1)][2][0] + R[abs(i - 1)][3][0]) / 2
            em.face([((ky, 'e', i, c), R[i][c][0], t.normalized()) for c in (0, 1, 4, 5)], mat, part, both)
    return R


# ---------------------------------------------------------------- the body's shape
DEF = dict(
    lean=None, rrf=0.05, rrr=0.03, low=0.014, scoop=0.02, crease=0.7, drop=0.035, taper=0.03, liph=0.012, bulge=0.017, duck=0.0,
    df=None, nf=None, dr=None, nr=None, da=0.2, dc=0.13, na=2.3, nc=2.6, bend=(0.035, 0.022, 0.03), roofdrop=(0.028, 0.045), apw=0.075, dlo_top=0.86,
    chrome=False, chin=None, bumper='cover', shelf=0.012, frame='trim', cuts=None, hoodedge=0.05)


class Body:
    def __init__(s, S):
        s.S, s.L, s.W = S, S['L'], S['W']
        st = s.st = dict(DEF, **(dict(dc=0.09, nc=3.3, da=0.18) if S.get('gate') or S.get('cargo') else {}), **(dict(dr=0.075, nr=3.0) if S.get('bed') else dict(dr=0.12, nr=2.4) if S.get('cargo_rear') else {}))
        st.update(S.get('st') or {})
        s.C = S['cabin']
        s.F = {k: soft(S.get(k, d)) for k, d in (('belt', 1), ('sill', 0.2), ('plan', 1), ('shdrop', 0.1), ('tumble', 0.05))}
        p0, p1 = S['plan'][0][1], S['plan'][-1][1]
        s.df = st['df'] or clamp(0.22 + (1 - p0) * 2.2, 0.2, 0.75)
        s.nf = st['nf'] or clamp(2.5 + (p0 - 0.8) * 9, 2.2, 4.2)
        s.dr = st['dr'] or clamp(0.16 + (1 - p1) * 2.0, 0.14, 0.6)
        s.nr = st['nr'] or clamp(2.7 + (p1 - 0.84) * 9, 2.4, 4.5)
        s.lean = st['lean'] if st['lean'] is not None else clamp(0.05 + S.get('lean_f', 0.12) * 0.42, 0.02, 0.3)
        s.leanr = clamp(0.03 + S.get('lean_r', 0.1) * 0.35, 0.015, 0.12)
        s._outline()
        s.Ra = S['r'] + S.get('arch_gap', 0.055)
        s.cuts = s._cuts()
        s.humps, s.humpl = [], 0.85
        for ta in axles(S):
            ya = y_of(S, ta)
            up = 2 * S['r'] + S.get('arch_gap', 0.055) + st.get('overarch', 0.08) - s.belt(ya)
            if up > 0 and not S.get('bed'):
                s.humps.append((ya, up))
        s.wrap = Sheet(lambda u, v: s.wpos(u, v))
        s.top = Sheet(lambda x, y: Vector((x, y, s.H(x, y))))
        s._green()
        s.V0 = [0, 0.1, 0.16, 0.24, 0.35, 0.5, 0.68, 0.74, 0.8, 0.85, 0.9]  # the profile's knots along v (about metres)
        z0, z1 = s.F['sill'](0.5), s.F['belt'](0.5)
        zs = [k[1] for k in s.side(0.5, z0, z1)]
        os_ = [k[0] for k in s.side(0.5, z0, z1)]
        v, s.V0 = 0.0, [0.0]
        for i in range(10):
            v += max(0.02, math.hypot(zs[i + 1] - zs[i], os_[i + 1] - os_[i]))
            s.V0.append(v)

    # ---- plan
    def hw(s, y):
        S = s.S
        t = t_of(S, y)
        w = S['W'] / 2 * s.F['plan'](clamp(t, 0.15, 0.87))
        w *= 1 - s.st['taper'] * (max(0, 0.22 - t) / 0.22) ** 2 - s.st['taper'] * 0.8 * (max(0, t - 0.8) / 0.2) ** 2
        for ta in axles(S):
            d = abs(y - y_of(S, ta)) / (S['r'] + 0.32)
            if d < 1:
                w += S.get('flare', 0.012) * (0.5 + 0.5 * math.cos(d * math.pi))
        return w

    def _outline(s):
        yF, yR, P = -s.L / 2, s.L / 2, []
        for k in range(161):
            a = math.pi / 2 * k / 160
            y = yF + s.df * (1 - max(0.0, math.cos(a)) ** (2 / s.nf))
            P.append((s.hw(yF + s.df) * lerp(1, s.hw(y) / s.hw(yF + s.df), smooth(0.5, 1, k / 160)) * math.sin(a) ** (2 / s.nf), y))
        y0, y1 = yF + s.df, yR - s.dr
        for k in range(1, 400):
            y = lerp(y0, y1, k / 400)
            P.append((s.hw(y), y))
        for k in range(161):
            a = math.pi / 2 * k / 160
            y = yR - s.dr * (1 - max(0.0, math.sin(a)) ** (2 / s.nr))
            P.append((s.hw(yR - s.dr) * lerp(1, s.hw(y) / s.hw(yR - s.dr), 1 - smooth(0, 0.5, k / 160)) * max(0.0, math.cos(a)) ** (2 / s.nr), y))
        P = np.array(P)
        d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))])
        s.ST = float(d[-1])
        n = int(s.ST / 0.005)
        s.ds = s.ST / n
        g = np.linspace(0, s.ST, n + 1)
        X, Y = np.interp(g, d, P[:, 0]), np.interp(g, d, P[:, 1])
        # normals, softened over about 10 cm (mirrored past the centre line)
        pad = 60
        X2 = np.concatenate([-X[pad:0:-1], X, -X[-2:-pad - 2:-1]])
        Y2 = np.concatenate([Y[pad:0:-1], Y, Y[-2:-pad - 2:-1]])
        k = np.hanning(23)
        k /= k.sum()
        tx, ty = np.convolve(np.gradient(X2), k, 'same')[pad:-pad], np.convolve(np.gradient(Y2), k, 'same')[pad:-pad]
        l = np.hypot(tx, ty)
        s.g, s.X, s.Y, s.NX, s.NY = g, X, Y, ty / l, -tx / l
        s.iside = (int(np.argmax(X > s.hw(yF + s.df) * 0.985)), n - int(np.argmax(X[::-1] > s.hw(yR - s.dr) * 0.985)))

    def ref(s, u):
        m = u < 0
        if m:
            u = -u
        e = u > s.ST
        if e:
            u = 2 * s.ST - u
        i = min(int(u / s.ds), len(s.g) - 2)
        f = u / s.ds - i
        q = [a[i] + (a[i + 1] - a[i]) * f for a in (s.X, s.Y, s.NX, s.NY)]
        return (-q[0], q[1], -q[2], q[3]) if m or e else q

    def xo(s, y):
        """the outline's half width at a place on the length, its rounded ends included"""
        return float(np.interp(y, s.Y, s.X))

    def s_of_y(s, y):
        """where along the flank a place on the length is"""
        return float(np.interp(y, s.Y, s.g))

    def s_of_x(s, x, rear=False):
        """distance round from the middle of the nose (or, for the tail, from the middle of the tail) to a half width x"""
        i = s.iside[0] if not rear else s.iside[1]
        if not rear:
            return float(np.interp(x, s.X[:i], s.g[:i]))
        return s.ST - float(np.interp(x, s.X[:i:-1], s.g[:i:-1]))

    # ---- the top: hood, belt, deck
    def belt(s, y):
        S, t = s.S, t_of(s.S, y)
        a, b = 0.06, 0.955
        B, curve = 0, lambda _, x: s.F['belt'](x)
        if t < a:
            k = (curve(B, a + 0.06) - curve(B, a)) / 0.06
            return curve(B, a) + k * (t - a) - s.st['drop'] * ((a - t) / a) ** 2
        if t > b:
            k = (curve(B, b) - curve(B, b - 0.06)) / 0.06
            return curve(B, b) + k * (t - b) * 0.5 - s.st['drop'] * 0.35 * ((t - b) / (1 - b)) ** 2 + s.st['duck'] * smooth(b - 0.01, 0.99, t)
        return curve(B, t) + s.st['duck'] * smooth(b - 0.01, 0.99, t)

    def s_belt(s, y):
        """the shoulder line's height"""
        t = clamp(t_of(s.S, y), 0, 1)
        return s.belt(y) - s.F['shdrop'](t)

    def edge(s, y):
        """half width of the top surface"""
        S, t = s.S, clamp(t_of(s.S, y), 0, 1)
        return s.hw(y) - s.F['tumble'](t) - s.rr(t)

    def rr(s, t):
        return min(s.S.get('rr', 0.06), s.F['shdrop'](t) * 0.6)

    def H(s, x, y):
        S, st = s.S, s.st
        w = max(0.3, s.edge(y))
        f = min(1.0, abs(x) / w)
        cr = max(S.get('crown', 0.025), S.get('crown_min', 0.042))
        z = s.belt(y) + cr * (1 - f ** 2.3)
        for ya, up in s.humps:
            d = abs(y - ya) / s.humpl
            if d < 1:
                z += up * (0.5 + 0.5 * math.cos(math.pi * d)) * smooth(0.25, 0.92, f)
        if st['bulge']:  # a raised middle to the hood, its edges running in towards the nose
            t = t_of(S, y)
            h0, h1 = S['hood']
            if t < h1 + 0.03:
                u = clamp((t - h0) / max(1e-3, h1 - h0), 0, 1)
                xr = w * lerp(0.5, 0.74, u)
                z += st['bulge'] * (1 - clamp((abs(x) - xr + st['hoodedge']) / st['hoodedge'], 0, 1)) * smooth(0.0, 0.3, u)
        return z

    # ---- the wrap: section profiles
    def side(s, t, z0, zt):
        S, st = s.S, s.st
        tb, r = s.F['tumble'](t), s.rr(t)
        sh = zt - s.F['shdrop'](t)
        zk = z0 + min(0.24, (sh - z0) * 0.42)
        return [(-0.13, z0 + 0.012), (-0.045, z0), (-0.022, z0 + 0.03), (-0.016, z0 + min(0.115, (sh - z0) * 0.2)), (-st['low'], zk), (-st['scoop'], lerp(zk, sh, 0.6)), (0.0, sh),
                (-tb * 0.42, lerp(sh, zt - r, 0.5)), (-tb * 0.92, zt - r), (-tb - r * 0.32, zt - r * 0.28), (-tb - r, zt)]

    def front(s, z0, zt):
        l, r, h = s.lean, s.st['rrf'], zt - z0
        return [(-0.16, z0 + 0.012), (-0.05, z0), (-0.014, z0 + 0.03), (-0.002, z0 + 0.1), (0.0, z0 + max(0.17, h * 0.36)), (-l * 0.1, z0 + h * 0.6), (-l * 0.3, z0 + h * 0.76),
                (-l * 0.55, z0 + h * 0.87), (-l * 0.9, zt - r * 0.75), (-l - r * 0.35, zt - r * 0.24), (-l - r, zt)]

    def back(s, z0, zt):
        l, r, h = s.leanr, s.st['rrr'], zt - z0
        return [(-0.14, z0 + 0.02), (-0.05, z0), (-0.018, z0 + 0.03), (-0.002, z0 + 0.12), (0.0, z0 + h * 0.36), (-0.012, z0 + h * 0.52), (-0.02 - l * 0.35, z0 + h * 0.68),
                (-0.02 - l * 0.65, z0 + h * 0.85), (-0.02 - l * 0.9, zt - r), (-0.02 - l - r * 0.3, zt - r * 0.27), (-0.02 - l - r, zt)]

    def knots(s, u):
        k = round(u, 4)
        r = s._kn.get(k) if hasattr(s, '_kn') else None
        if not hasattr(s, '_kn'):
            s._kn = {}
        if r:
            return r
        S = s.S
        x, y, nx, ny = s.ref(u)
        t = clamp(t_of(S, y), 0, 1)
        wf, wb = smooth(0.12, 0.93, -ny), smooth(0.12, 0.93, ny)
        ws = 1 - wf - wb
        z0 = s.F['sill'](t)
        if s.st['chin'] is not None:
            z0 = lerp(z0, s.st['chin'], wf)
        # the top edge: where it lands, then how high the top surface is there
        tb, r_ = s.F['tumble'](t), s.rr(t)
        o = ws * (-tb - r_) + wf * (-s.lean - s.st['rrf']) + wb * (-0.02 - s.leanr - s.st['rrr'])
        zt = s.H(x + nx * o, y + ny * o)
        A, F, B = s.side(t, z0, zt), s.front(z0, zt), s.back(z0, zt)
        os_ = [ws * a[0] + wf * f[0] + wb * b[0] for a, f, b in zip(A, F, B)]
        zs = [ws * a[1] + wf * f[1] + wb * b[1] for a, f, b in zip(A, F, B)]
        # the shoulder line is a crease on the flanks: the profile is two curves meeting there at an angle
        c, V = s.st['crease'] * ws, s.V0
        mo, mz = pchip(V, os_), pchip(V, zs)
        def cut(m, q):
            a, b = pchip(V[:7], q[:7]), pchip(V[6:], q[6:])
            return [lerp(x_, y_, c) for x_, y_ in zip(m, a[:6] + [a[6]])] , [lerp(x_, y_, c) for x_, y_ in zip(m[6:], b)]
        r = s._kn[k] = (x, y, nx, ny, os_, zs, cut(mo, os_), cut(mz, zs))
        return r

    def prof(s, K, v):
        V = s.V0
        v = clamp(v, V[0], V[-1])
        if v <= V[6]:
            return hermite(V[:7], K[4][:7], K[6][0], v), hermite(V[:7], K[5][:7], K[7][0], v)
        return hermite(V[6:], K[4][6:], K[6][1], v), hermite(V[6:], K[5][6:], K[7][1], v)

    # ---- the lines pressed into the flanks
    def _cuts(s):
        """creases along the sides: (place on the length, height) at each end, how deep the metal steps in, which way it steps
        in (-1 below the line, 1 above it) and over what height it comes back out. Two on every car unless its `cuts` says
        otherwise: one under the door handles, one low on the doors where the light turns over"""
        S, st = s.S, s.st
        if st['cuts'] is not None:
            return st['cuts']
        f0, f1 = axles(S)[0] + (s.Ra - 0.05) / s.L, axles(S)[-1] - (s.Ra - 0.05) / s.L
        sh = lambda t: s.F['belt'](t) - s.F['shdrop'](t)
        z0 = s.F['sill'](0.5)
        h = sh(0.5) - z0
        c = [(f0, z0 + h * 0.34, f1 + 0.01, z0 + h * 0.45, 0.02, 1, h * 0.34)]
        if h > 0.42:
            c.append((f0 - 0.03, sh(f0) - 0.105, 0.965, sh(0.965) - 0.075, 0.013, -1, 0.17))
        return c

    def press(s, y, z, ny):
        o, t = 0.0, (y + s.L / 2) / s.L
        k = 1 - smooth(0.3, 0.65, abs(ny))
        if k <= 0:
            return 0.0
        for t0, z0, t1, z1, dep, way, fall in s.cuts:
            if t <= t0 or t >= t1:
                continue
            f = (t - t0) / (t1 - t0)
            d = (z - lerp(z0, z1, f)) * way
            if d <= 0 or d >= CREASE + fall:
                continue
            g = smooth(0.0, CREASE, d) if d < CREASE else 1 - smooth(0.0, 1.0, (d - CREASE) / fall)
            o -= dep * g * k * smooth(0, 0.16, f) * smooth(0, 0.16, 1 - f)
        if o:
            for ta in axles(s.S):
                o *= smooth(s.Ra + 0.03, s.Ra + 0.15, math.hypot(y - y_of(s.S, ta), z - s.S['r']))
        return o

    def wpos(s, u, v):
        K = s.knots(u)
        o, z = s.prof(K, v)
        x, y, nx, ny = K[:4]
        if s.cuts:
            o += s.press(y, z, ny)
        # the rolled lip round a wheel arch
        lp = s.st['liph'] + s.S.get('lip', 0) * 0.5
        if lp and abs(ny) < 0.8:
            Ra = s.S['r'] + s.S.get('arch_gap', 0.055)
            for ta in axles(s.S):
                dy = y - y_of(s.S, ta)
                if abs(dy) < Ra + 0.24:
                    d = math.hypot(dy, max(0.0, z - s.S['r'])) - Ra
                    o += lp * (1 - smooth(-0.03, 0.24, d)) * (1 - smooth(0.45, 0.8, abs(ny)))
        return Vector((x + nx * o, y + ny * o, z))

    def v_of(s, u, z):
        """the profile place at a height"""
        K, a, b = s.knots(u), s.V0[1], s.V0[-1]
        for _ in range(22):
            m = (a + b) / 2
            if s.prof(K, m)[1] < z:
                a = m
            else:
                b = m
        return (a + b) / 2

    def W2(s, pts, rear=False, line=False):
        """an outline given as (distance round from the middle, height) -> the wrap's own (u, v)"""
        pts = dense([(a, min(z, 9)) for a, z in pts], 0.06, not line)
        return [((s.ST - a) if rear else a, s.V0[-1] + 0.05 if z > 8 else s.v_of(abs((s.ST - a) if rear else a), z)) for a, z in pts]

    def WY(s, pts):
        """outline points on the flank given as (y, height)"""
        return [(s.s_of_y(y), s.v_of(s.s_of_y(y), z)) for y, z in pts]

    # ---- the glasshouse
    def _green(s):
        S, C, st = s.S, s.C, s.st
        s.ya, s.y1, s.y2, s.yc = (y_of(S, C[k]) for k in ('a', 'r1', 'r2', 'c'))
        s.ya -= st['da'] * 0.35
        s.xr = min(S['W'] / 2 * C['roofw'], s.edge((s.y1 + s.y2) / 2) - st['shelf'] - 0.015)
        s.crown = C.get('crown', 0.045)
        roll = s.roll = 0.075
        def ring(q, y0, y1, X, d0, d1):
            if q <= 1:
                a = q * math.pi / 2
                return X(y0 + d0) * math.sin(a) ** (2 / st['na']), y0 + d0 * (1 - max(0.0, math.cos(a)) ** (2 / st['na']))
            if q <= 2:
                y = lerp(y0 + d0, y1 - d1, q - 1)
                return X(y), y
            a = (q - 2) * math.pi / 2
            return X(y1 - d1) * max(0.0, math.cos(a)) ** (2 / st['nc']), y1 - d1 * (1 - math.sin(a) ** (2 / st['nc']))
        ym, yl = (s.y1 + s.y2) / 2, max(0.3, (s.y2 - s.y1) / 2)
        xroof = lambda y: s.xr * (1 - 0.045 * clamp((y - ym) / yl, -1.3, 1.3) ** 2)
        s.base = lambda q: ring(q, s.ya, s.yc, lambda y: s.edge(y) - st['shelf'], st['da'], st['dc'])
        s.eave = lambda q: ring(q, s.y1, s.y2, xroof, st['da'] * 0.6, st['dc'] * 0.7)
        s.rim = lambda q: ring(q, s.y1 + roll * 1.3, s.y2 - roll * 1.3, lambda y: xroof(y) - roll, st['da'] * 0.5, st['dc'] * 0.6)
        s.gl = [0, 0, 0, 0]
        for i in range(3):
            p = [s.eave(i + k / 12) for k in range(13)]
            b = [s.base(i + k / 12) for k in range(13)]
            s.gl[i + 1] = s.gl[i] + sum((math.dist(p[k], p[k + 1]) + math.dist(b[k], b[k + 1])) / 2 for k in range(12))
        s.gh = max(0.25, C['roof'] - s.F['belt'](C['r1']))
        s.green = Sheet(lambda u, v: s.gpos(u, v))
        s.roof = Sheet(lambda x, y: Vector((x, y, s.R(x, y))))

    def R(s, x, y):
        C, st = s.C, s.st
        ym = lerp(s.y1, s.y2, 0.45)
        z = C['roof'] - (st['roofdrop'][0] * ((ym - y) / (ym - s.y1)) ** 2 if y < ym else st['roofdrop'][1] * ((y - ym) / (s.y2 - ym)) ** 2)
        return z + s.crown * (1 - min(1.2, abs(x) / s.xr) ** 2.2)

    def q_of(s, u):
        L = s.gl
        i = 0 if u < L[1] else 1 if u < L[2] else 2
        return i + (u - L[i]) / (L[i + 1] - L[i])

    def u_of(s, q):
        i = min(2, int(q))
        return s.gl[i] + (q - i) * (s.gl[i + 1] - s.gl[i])

    VR = 0.9  # up to here the glasshouse is straight (a little bowed); above it rolls over into the roof

    def gpos(s, u, v):
        m = u < 0
        u = abs(u)
        e = u > s.gl[3]
        if e:
            u = 2 * s.gl[3] - u
        q, k = s.q_of(u), clamp(v / s.gh, -0.02, 1.02)
        b, e_, r = s.base(q), s.eave(q), s.rim(q)
        B, Q, R = Vector((*b, s.H(*b))), Vector((*e_, s.R(*e_))), Vector((*r, s.R(*r)))
        c = Q - B
        h = (q % 1 if q < 3 else 1)
        bd = s.st['bend']
        bw = bd[0] if q < 0.7 else lerp(bd[0], bd[1], smooth(0.7, 1.1, q)) if q < 1.5 else lerp(bd[1], bd[2], smooth(1.8, 2.3, q))
        # out of the chord's plane: along the outline's normal and up
        q0, q1 = s.base(max(0, q - 0.02)), s.base(min(3, q + 0.02))
        t = Vector((q1[0] - q0[0], q1[1] - q0[1], 0))
        n = t.cross(c)
        n = n.normalized() if n.length > 1e-9 else Vector((0, 0, 1))
        line = lambda f: B + c * f + n * (bw * 4 * f * (1 - f))
        T = 0.93
        if k <= s.VR:
            p = line(k / s.VR * T)
        else:
            f = (k - s.VR) / (1 - s.VR)
            p = line(T) * (1 - f) ** 2 + Q * (2 * f * (1 - f)) + R * (f * f)
        return Vector((-p[0], p[1], p[2])) if m or e else p

    def u_at_y(s, y, v):
        """where on the side of the glasshouse a place on the length is, at height v"""
        a, b = s.gl[1] - 0.02, s.gl[2] + 0.02
        for _ in range(24):
            m = (a + b) / 2
            if s.gpos(m, v).y < y:
                a = m
            else:
                b = m
        return (a + b) / 2


# ---------------------------------------------------------------- building it
def spin(M, c, ax, prof, n, mats, part, both=True, up=(0, 0, 1)):
    """a turned piece: (distance along ax, radius) points round the axis ax through c, smooth between them; mats: one a segment"""
    ax = Vector(ax).normalized()
    if LIGHT[0]:
        n = max(8, round(n * 0.7))
    R = frame_from(ax, up)
    em, ky = Emit(M), object()
    def seg(i):
        (h0, r0), (h1, r1) = prof[i], prof[i + 1]
        l = math.hypot(h1 - h0, r1 - r0) or 1
        return (r0 - r1) / l, (h1 - h0) / l  # the normal: along the axis, outward
    for i in range(len(prof) - 1):
        a, r = seg(i)
        for k in range(n):
            f = []
            for j, kk in ((i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k)):
                t = 2 * math.pi * kk / n
                d = R[0] * math.cos(t) + R[1] * math.sin(t)
                # share the normal with the next segment where the bend is gentle
                nn = [(a, r)]
                o = i - 1 if j == i else i + 1
                if 0 <= o < len(prof) - 1 and mats[o] == mats[i]:
                    b = seg(o)
                    if b[0] * a + b[1] * r > 0.7:
                        nn.append(b)
                N = (ax * sum(x for x, _ in nn) + d * sum(y for _, y in nn))
                h, rr = prof[j]
                f.append(((ky, i, j, kk % n if rr > 1e-6 else -1), Vector(c) + ax * h + d * rr, N.normalized() if N.length > 1e-9 else ax))
            if prof[i][1] <= 1e-6:
                f = f[1:]
            elif prof[i + 1][1] <= 1e-6:
                f = [f[0], f[1], f[2]]
            if f[0][1] != f[1][1]:
                em.face(f, mats[i], part, both)


def grid_s(B, lo):
    """places round the wrap for its grid: every 13 cm on the flat, closer round the corners"""
    big = B.S['L'] > 5.6 or B.S.get('cargo') or B.S.get('heavy')  # (long bodies and truck cabs get by with wider steps)
    out, a, mx, da = [0.0], 0.0, (0.34 if lo else 0.32 if big else 0.14), math.radians(17 if lo else 15 if big else 9.8)
    last = 0
    ang = np.unwrap(np.arctan2(B.NY, B.NX))
    for i in range(1, len(B.g)):
        if B.g[i] - B.g[last] >= mx or abs(ang[i] - ang[last]) >= da:
            out.append(float(B.g[i]))
            last = i
    if B.ST - out[-1] < mx * 0.35 and len(out) > 2:
        out.pop()
    return out + [B.ST]


def merge(a, extra, tol):
    """grid lines a, moved onto the extra lines where they're close"""
    ex = sorted(set(round(x, 6) for x in extra))
    ex = [x for i, x in enumerate(ex) if i == 0 or x - ex[i - 1] > 1e-4]
    return sorted([x for x in a if all(abs(x - e) > tol for e in ex) or x in (a[0], a[-1])] + [e for e in ex if abs(e - a[0]) > 1e-6 and abs(e - a[-1]) > 1e-6])


def tidy_doors(S, B):
    """door cuts where the glass wants them: the first starts at the foot of the windshield pillar, the next at the
    pillar between the windows, the last ends between its window and the one behind it"""
    D, G = [list(d) for d in S['doors']], S['sideglass']
    fr = lambda q: t_of(S, B.base(q)[1])
    if not S.get('open') and abs(D[0][0] - fr(1.03)) < 0.075 and not S['st'].get('keepdoor'):
        D[0][0] = fr(1.03)
    i, j = D[-1][1], None
    for (a0, a1), (b0, b1) in zip(G, G[1:]):
        if a1 - 0.05 < i < b0 + 0.05 and abs((a1 + b0) / 2 - i) < 0.03:
            D[-1][1] = (a1 + b0) / 2
    S['doors'] = [tuple(d) for d in D]


def build_shell(M, S, lo):
    B = S.get('_B')
    if B is None:
        S.setdefault('st', {})
        B = S['_B'] = Body(S)
        tidy_doors(S, B)
    st, C = B.st, S['cabin']
    L, V0, VT = S['L'], B.V0, B.V0[-1]
    tf, tr = axles(S)
    yaf, yar = y_of(S, tf), y_of(S, tr)
    Ra = S['r'] + S.get('arch_gap', 0.055)
    r = S['r']
    out = {}
    sill = lambda s: B.knots(s)[5][1]
    ztop = lambda s: B.knots(s)[5][10]
    sc = 0.05 if not lo else 0.16  # how finely outlines are drawn
    lines, cls = [], []  # the wrap's outlines, and (outline, what's in it), first match wins
    def region(poly, q, ls=lines, cs=cls, step=None):
        ls.append((list(poly) if ls is lines else dense(poly, step or sc, True), True))
        cs.append((poly, q))
    lift = (lambda x: 0.0) if lo else (lambda x: x)

    # ---- wheel arches
    def arch(ya):
        n = 9 if lo else 26
        a = [math.radians(-104 + 208 * k / n) for k in range(n + 1)]
        P = [(ya + math.sin(x) * Ra, r + math.cos(x) * Ra) for x in a]
        P = [(y, z) for y, z in P if z > sill(B.s_of_y(y)) + 0.004]
        return [(P[0][0] + 0.004, -1)] + P + [(P[-1][0] - 0.004, -1)]
    for ya in (yaf, yar):
        P = arch(ya)
        W = [(B.s_of_y(y), B.v_of(B.s_of_y(y), z) if z > 0 else V0[0] - 0.05) for y, z in P]
        lines.append((W, True))
        cls.append((W, Hole(0.035)))

    lipw = S.get('lip', 0)
    if lipw and not lo:  # a moulding round each arch
        lm = S.get('lip_m', 'trim')
        for ya in (yaf, yar):
            q = []
            R1 = Ra + 0.045 + lipw * 0.7
            for k in range(31):
                x = math.radians(-112 + 224 * k / 30)
                y, z = ya + math.sin(x) * R1, r + math.cos(x) * R1
                q.append((y, max(z, -1) if z > sill(B.s_of_y(y)) + 0.004 else -1))
            region([(B.s_of_y(y), B.v_of(B.s_of_y(y), z) if z > 0 else V0[0] - 0.05) for y, z in q], ('clad', Cls('body', lm, 0.007, wall=lm), Cls('bumpF' if ya < 0 else 'bumpR', lm, 0.007, wall=lm)), step=0.12)

    # ---- front: lamps, grille, intake, plate recess
    zt0 = ztop(0)
    H_, hp = S.get('head') or {}, (S.get('head') or {}).get('part', 'body')
    lamps, extras = [], []  # extras run once the surface is there (hi only)
    bmF = S.get('bumper_m')
    zbF, zbR = S['bumpers'][0][1], S['bumpers'][1][1]
    cover = st['bumper'] == 'cover' and not bmF
    fpart = 'bumpF' if cover else 'body'
    lampP = None
    if H_.get('round'):
        for x, z, rr in H_['round']:
            s0, z = B.s_of_x(x), min(z, ztop(B.s_of_x(x)) - rr - 0.03)
            n = 10 if lo else 24
            poly = B.W2([(s0 + math.cos(2 * math.pi * k / n) * (rr + 0.012), z + math.sin(2 * math.pi * k / n) * (rr + 0.012)) for k in range(n)])
            region(poly, Cls('body', 'lamp_head' if lo else 'chrome', lift(-0.03), wall='chrome'), step=1)
            lamps.append((s0, z))
            extras.append(('round', s0, z, rr))
    elif H_:
        if st.get('lampF'):
            pts = st['lampF']
        else:
            s0, s1 = B.s_of_x(H_['x0']), B.s_of_x(min(H_['x1'], B.X.max() * 0.97)) + H_.get('wrap', 0.25) * 0.42
            z0, z1, sl = H_['z0'], H_['z1'], H_.get('slant', 0.0)
            dz = max(0, z1 + sl * 0.6 - (ztop(s0) - 0.035), z1 - (ztop(s1) - 0.045))
            z0, z1 = z0 - dz, z1 - dz
            pts = [(s0, z0 + sl), (s1, z0 + (z1 - z0) * 0.25), (s1, z1), (s0, z1 + sl * 0.6)]
        lampP = pts
        pl = B.W2(rounded(pts, st.get('lampr', 0.022), 3))
        kind = 'sealed' if H_.get('housing') == 'chrome' and not H_.get('proj', 2) else 'unit'
        region(pl, Cls(hp, 'lamp_head' if lo else 'chrome' if kind == 'sealed' else 'trim', lift(-0.028 if kind == 'sealed' else -0.05)))
        cx, cz = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
        lamps.append((cx, cz))
        extras.append((kind, pts, pl))
    G, I = S.get('grille'), S.get('intake')
    def opening(P, g, kind):
        """a sunk grille / intake symmetrical about the nose's middle; P: half its outline, from the bottom middle round to the top"""
        full = P + [(-a, z) for a, z in P[::-1]] if kind == 'G' or not st.get('split') else P
        poly = B.W2(rounded(full, st.get('gr', 0.03), 3))
        part = 'bumpF' if kind == 'I' or cover else 'body'
        region(poly, Cls(part, 'trim', lift(-g.get('deep', 0.05))))
        extras.append((kind, P, poly, g, part))
    if G:
        gw = B.s_of_x(min(G['w'], B.X.max() * 0.9))
        if lampP and min(p[1] for p in lampP) < G['z1'] - 0.01 and max(p[1] for p in lampP) > G['z0']:
            gw = min(gw, min(p[0] for p in lampP) - 0.03)
        S['_gw'] = gw
        gz1 = min(G['z1'], zt0 - 0.045)
        gz0 = min(G['z0'], gz1 - 0.06)
        if I and I['z0'] < gz1 and I['z1'] > gz0:  # one opening for both
            I = dict(I, z1=max(I['z1'], gz1), w=max(I['w'], G['w']))
        else:
            opening(st.get('grilleP') or [(gw - G.get('taper', 0) * 0.3, gz0), (gw, lerp(gz0, gz1, 0.55)), (gw - G.get('taper', 0), gz1)], G, 'G')
    if I:
        iw = B.s_of_x(min(I['w'], B.X.max() * 0.86))
        iz0, iz1 = max(I['z0'], sill(0) + 0.055), I['z1']
        if iz1 - iz0 > 0.03:
            opening(st.get('intakeP') or [(iw * 0.94, iz0), (iw, lerp(iz0, iz1, 0.5)), (iw - 0.05, iz1)], I, 'I')
    if I and I.get('fog') and not lo:
        fx, fz = B.s_of_x(I['fog'][0]), max(I['fog'][1], sill(B.s_of_x(I['fog'][0])) + 0.09)
        if fx > iw + 0.06 or fz < iz0 - 0.05:
            region(B.W2(rounded([(fx - 0.075, fz - 0.045), (fx + 0.09, fz - 0.045), (fx + 0.06, fz + 0.05), (fx - 0.075, fz + 0.035)], 0.02, 3)), Cls('bumpF', 'trim', -0.03))
            extras.append(('fog', fx, fz))

    # ---- tail
    T = S.get('tail') or {}
    sST = lambda x: B.s_of_x(min(x, B.X.max() * 0.985), True)
    gate, tg, trk = S.get('gate'), S.get('tg'), S.get('trunk')
    tl, TP = None, st.get('tailpanel')
    if TP:  # a dark recessed panel across the tail: slats, round lamps sunk in it, the number plate
        rl = [(sST(x), z, rr) for x, z, rr in TP.get('rounds') or []]
        for s_, z, rr in rl:
            if lo:
                region(B.W2([(s_ + math.cos(2 * math.pi * k / 8) * rr, z + math.sin(2 * math.pi * k / 8) * rr) for k in range(8)], True), Cls(TP['part'], 'lamp_tail'), step=1)
        half = [(sST(x), z) for x, z in TP['P']]
        region(B.W2(rounded(half + [(-a, z) for a, z in half[::-1]], TP.get('r', 0.03), 3), True), Cls(TP['part'], 'trim', lift(-0.028)))
        extras.append(('panel', TP, half, rl))
        if rl:
            T = None
            s_, z = sum(q[0] for q in rl) / len(rl), sum(q[1] for q in rl) / len(rl)
            p, n = B.wrap.at(B.ST - s_, B.v_of(B.ST - s_, z))
            out['lamp_tail_L'], out['lamp_tail_R'] = p + n * 0.02, flipx(p + n * 0.02)
    if T:
        if st.get('lampR'):
            tl = st['lampR']
        else:
            s0, s1 = (sST(T['x0']) if T['x0'] > 0.02 else 0.0), sST(T['x1']) + clamp(T.get('wrap', 0.35), 0, 0.9) * 0.34
            z0, z1 = T['z0'], T['z1']
            dz = max(0, z1 - (min(ztop(B.ST - lerp(s0, s1, k / 8)) for k in range(9)) - 0.05))
            z0, z1 = z0 - dz, z1 - dz
            tl = [(s0, z0), (s1, z0 + T.get('slant', 0) + (z1 - z0) * 0.12), (s1, z1), (s0, z1)]
    # the lid's / tailgate's share of the tail
    wt = None
    if (trk or tg) and not S.get('cargo_rear') or S.get('cargo_rear'):
        hwr = B.X[B.iside[1]]
        wt = sST(hwr * (st.get('lidw') or (0.8 if S.get('cargo_rear') else 0.86 if gate or tg else 0.68)))
        if tl and tl[0][0] > sST(hwr * (0.42 if not gate else 0.8)):
            wt = tl[0][0] - 0.014
        S['_wt'] = wt
        zl = zbR + 0.015
        if st.get('lidz'):
            zl = st['lidz']
        lid = B.W2(rounded([(-wt, zl), (wt, zl), (wt, 9), (-wt, 9)], [0.05, 0.05, 0, 0], 3), True)
    if tl:
        poly = B.W2(rounded(tl, st.get('lampRr', 0.02), 3), True)
        lpart = 'body'
        inlid = wt is not None and tl[0][0] < wt
        lens = lambda p: Cls(p, 'lamp_tail' if lo else 'trim', lift(-0.024))
        if inlid:
            region(poly, ('lid', lens('trunk'), lens('body')))
        else:
            region(poly, lens('body'))
        extras.append(('tail', tl, poly, inlid))
        tc = (sum(p[0] for p in tl) / 4, sum(p[1] for p in tl) / 4)
        p, n = B.wrap.at(B.ST - tc[0], B.v_of(B.ST - tc[0], tc[1]))
        out['lamp_tail_L'], out['lamp_tail_R'] = p + n * 0.02, flipx(p + n * 0.02)
        if (T.get('bar') or T.get('centre')) and tl[0][0] > 0.04:
            zm = lerp(tl[0][1], tl[3][1], 0.62)
            h = 0.016 if T.get('bar') else min(0.03, (tl[3][1] - tl[0][1]) * 0.4)
            region(B.W2([(-tl[0][0] + 0.004, zm - h), (tl[0][0] - 0.004, zm - h), (tl[0][0] - 0.004, zm + h), (-tl[0][0] + 0.004, zm + h)], True), Cls('trunk' if wt else 'body', 'lamp_tail', lift(-0.004)))
    for P, front in ((S.get('plateF'), True), (S.get('plateR'), False)):
        if P and not front and not lo and not tg and st.get('plateRec', True):  # the number plate's recess
            pz = P[0]
            region(B.W2(rounded([(-0.27, pz - 0.095), (0.27, pz - 0.095), (0.24, pz + 0.1), (-0.24, pz + 0.1)], 0.03, 3), True), Cls(P[1], 'paint' if P[1] == 'trunk' or not S.get('bumper_m') else S['bumper_m'], -0.012, wall='paint'))

    for P, part, m_ in st.get('patches') or []:  # a patch of another colour (outline: place on the length, height)
        region(B.WY([(y_of(S, a), z) for a, z in P]), Cls(part, m_, lift(0.0), gap=False))
    for P, part in st.get('vents') or []:  # air intakes / outlets on the flanks: outlines given as (place on the length, height)
        W_ = B.WY([(y_of(S, a), z) for a, z in P])
        region(W_ if lo else rounded(W_, 0.03, 3), Cls(part, 'trim', lift(-0.045)))
        if not lo:
            extras.append(('vent', P, part))
    # ---- doors on the flank
    dlines, DR = [], []
    zsl = lambda y: sill(B.s_of_y(y)) + st.get('sillh', 0.12)
    for i, (d0, d1) in enumerate(S['doors']):
        y0, y1 = y_of(S, d0), y_of(S, d1)
        R2 = Ra + 0.045
        def cut(y, ya, sg):
            """from the belt down to the sill, going round the wheel arch where it's in the way (sg: the side of it the door is on)"""
            dy = (y - ya) * sg
            P = [(y, 9.0)]
            z = zsl(y)
            if dy < R2:
                a0 = math.acos(clamp(max(dy, 0.02) / R2, -1, 1))
                zz = r + math.sin(a0) * R2
                if zz > z:
                    P.append((y, zz))
                    for k in range(1, 9):
                        a = lerp(a0, -0.7, k / 8)
                        q = (ya + sg * math.cos(a) * R2, r + math.sin(a) * R2)
                        if q[1] <= zsl(q[0]) + 0.02:
                            P.append((ya + sg * math.cos(math.asin(clamp((zsl(q[0]) - r) / R2, -1, 1))) * R2, zsl(q[0])))
                            break
                        P.append(q)
                    return P
            return P + [(y, z)]
        A, Z = cut(y0, yaf, 1), cut(y1, yar, -1)
        P = A[::-1] + Z
        P = [P[-1]] + [(lerp(P[-1][0], P[0][0], k / 8), zsl(lerp(P[-1][0], P[0][0], k / 8))) for k in range(1, 8)] + P[:-1]
        poly = [(B.s_of_y(y), VT + 0.05 if z > 8 else B.v_of(B.s_of_y(y), z)) for y, z in P]
        part = 'doorL' if i == 0 else 'doorL2'
        DR.append((y0, y1, part, poly))
        dlines += [B.s_of_y(y0), B.s_of_y(y1)]
    dm = 'paint2' if S.get('two_tone') else 'paint'
    hz = []
    if not lo:
        for y0, y1, part, poly in DR:  # the cup behind each handle
            yh = y1 - 0.17 if not (S.get('slide') and part == 'doorL2') else y0 + 0.17
            s = B.s_of_y(yh)
            zh = B.knots(s)[5][6] + st.get('handle_dz', -S.get('handle_dz', 0.04))
            region(B.WY([(yh + math.cos(a) * 0.075, zh + math.sin(a) * 0.03) for a in [2 * math.pi * k / 14 for k in range(14)]]), Cls(part, 'trim', -0.014), step=1)
            hz.append((yh, zh, part))
    for y0, y1, part, poly in DR:
        lines.append((list(poly), True))
        cls.append((poly, ('low', part, dm)))
    # ---- bumpers
    sAF, sAR = B.s_of_y(yaf - Ra) + 0.03, B.s_of_y(yar + Ra) - 0.03
    if cover:
        if lampP:
            sc0, sc1 = min(p[0] for p in lampP), max(p[0] for p in lampP)
            zlo = min(p[1] for p in lampP if p[0] > (sc0 + sc1) / 2)
            zhi = max(p[1] for p in lampP if p[0] < (sc0 + sc1) / 2)
            # the seam up to the hood starts inside the lamp, a little in from its inner end
            xs = min(sc0 + 0.06, lerp(sc0, sc1, 0.2))
            zz = [lerp(p[1], q[1], (xs - p[0]) / (q[0] - p[0])) for p, q in zip(lampP, lampP[1:] + lampP[:1]) if min(p[0], q[0]) <= xs <= max(p[0], q[0]) and abs(p[0] - q[0]) > 1e-6]
            zin = (min(zz) + max(zz)) / 2
            P = [(-0.1, -9), (sAF, -9), (sAF, lerp(zlo, r, 0.25)), (sc1 - 0.012, zlo + 0.02), (xs, zin), (xs, 9), (-0.1, 9)]
        else:
            P = [(-0.1, -9), (sAF, -9), (sAF, zbF), (-0.1, zbF)]
    else:
        P = [(-0.1, -9), (sAF, -9), (sAF, zbF), (-0.1, zbF)]
    pF = [(a, V0[0] - 0.05 if z < -8 else VT + 0.05 if z > 8 else B.v_of(abs(a), z)) for a, z in P]
    region(pF, ('bumpF', 'bumpF'), step=0.08 if not lo else 0.17)
    zq = zbR
    pR = [(B.ST - a, V0[0] - 0.05 if z < -8 else B.v_of(B.ST - abs(a), z)) for a, z in [(-0.1, -9), (B.ST - sAR, -9), (B.ST - sAR, zq + 0.03), (B.ST - sAR - 0.12, zq + 0.02), (-0.1, zq)]]
    region(pR, ('bumpR', 'bumpR'), step=0.08 if not lo else 0.17)
    if wt is not None:
        lidc = 'trunk'
        region(lid, Cls('trunk', 'paint'), step=0.08 if not lo else 0.17)
    # level lines: the rocker panel's top, cladding, the dark lower edges
    gs = merge(grid_s(B, lo), dlines + ([B.ST - wt] if wt else []) + ([pF[-2][0]] if cover and lampP else []), 0.03 if not lo else 0.07)
    clad = S.get('clad')
    lowF, lowR = st.get('lowF', 0.055), st.get('lowR', 0.12)
    # (the doors' lower edges run along the same line: it's only drawn between them, or the two would cross in slivers)
    q, dsp = [], [(min(p[0] for p in P) - 0.012, max(p[0] for p in P) + 0.012) for _, _, _, P in DR]
    for s in [g for g in gs if sAF < g < sAR] + [None]:
        if s is None or any(a < s < b for a, b in dsp):
            if len(q) > 1:
                lines.append((q, False))
            q = []
        else:
            q.append((s, B.v_of(s, sill(s) + st.get('sillh', 0.12))))
    lines.append(([(s, B.v_of(s, sill(s) + lowF)) for s in gs if s < sAF], False))
    lines.append(([(s, B.v_of(s, sill(s) + lowR)) for s in gs if s > sAR], False))
    if clad:
        lines.append(([(s, B.v_of(s, clad)) for s in gs], False))
    if not lo:
        for t0, z0, t1, z1, dep, way, fall in B.cuts:  # the pressed lines get their own edges, so they stay crisp
            for d in (0, CREASE * 0.5, CREASE, CREASE + fall * 0.3, CREASE + fall * 0.65, CREASE + fall):
                q = [(s, B.v_of(s, lerp(z0, z1, (t_of(S, B.ref(s)[1]) - t0) / (t1 - t0)) + d * way)) for s in gs if t0 < t_of(S, B.ref(s)[1]) < t1 and 0.02 < s < B.ST - 0.02]
                if len(q) > 1:
                    lines.append((q, False))
    rock = S.get('rocker', 'paint')
    def lowmat(u, v, m, h):
        z = B.prof(B.knots(clamp(u, 0, B.ST)), v)[1]
        if clad and z < clad:
            return 'trim'
        if h and z < sill(clamp(u, 0, B.ST)) + abs(h):
            return rock if h < 0 else 'trim'
        return m
    memo = {}
    def mk(p, m, l=0.0, wall='trim'):
        k = (p, m, l, wall)
        if k not in memo:
            memo[k] = Cls(p, m, l, wall)
        return memo[k]
    ya0 = lambda u: u < B.ST / 2
    def wcls(u, v):
        for poly, q in cls:
            if inside(poly, u, v):
                if isinstance(q, tuple):
                    if q[0] == 'lid':
                        return q[1] if inside(lid, u, v) else q[2]
                    if q[0] == 'clad':
                        return q[2] if (u < sAF if ya0(u) else u > sAR) else q[1]
                    if q[0] == 'low':
                        return mk(q[1], lowmat(u, v, q[2], 0))
                    if q[0] == 'bumpF':
                        return mk('bumpF', lowmat(u, v, bmF or 'paint', lowF))
                    return mk('bumpR', lowmat(u, v, S.get('bumper_m') or 'paint', lowR))
                return q
        return mk('body', lowmat(u, v, 'paint', -st.get('sillh', 0.12) if sAF < u < sAR else 0))

    # where the surfaces meet: shared points, shared normals along the wrap's top
    ring = [B.wpos(s, VT) for s in gs]
    ring = [Vector((0.0, p.y, p.z)) if i in (0, len(gs) - 1) else p for i, p in enumerate(ring)]
    for s, p in zip(gs, ring):
        n = (B.wrap.at(s, VT)[1] + B.top.at(p.x, p.y)[1]).normalized()
        B.wrap.fix[round(s, 5), round(VT, 5)] = B.top.fix[round(p.x, 5), round(p.y, 5)] = n
    B.wrap.c.clear()
    B.top.c.clear()
    dom = [(s, V0[0]) for s in gs] + [(s, VT) for s in gs[::-1]]
    if lo:
        vs = [V0[0], V0[1], V0[2], V0[4], V0[5], V0[6], V0[7], V0[8], VT]
    else:
        vs = [V0[0], V0[1], V0[2], V0[3], V0[4], lerp(V0[4], V0[5], 0.5), V0[5], lerp(V0[5], V0[6], 0.35), lerp(V0[5], V0[6], 0.7), V0[6] - 0.016, V0[6], V0[6] + 0.016, V0[7], lerp(V0[7], V0[8], 0.5), V0[8], lerp(V0[8], V0[9], 0.5), V0[9], lerp(V0[9], V0[10], 0.5), VT]
    mesh_sheet(M, B.wrap, 'w', dom, gs, vs, lines, wcls, lambda u, v: v > VT - 1e-4 or u < 1e-4 or u > B.ST - 1e-4, lo)

    # ---- the glasshouse's outlines
    gl, gh = B.gl, B.gh
    opn = S.get('open')
    glines, gcls = [], []
    kv = lambda k: k * gh
    apw = st['apw']
    ks = lambda y, k: B.u_at_y(y, kv(k))
    umax = gl[1] + 0.05 if opn else gl[3]
    ug = gl[1] - apw * 0.8
    sg = 0.07 if not lo else 0.3
    def greg(poly, q, step=None):
        region(poly, q, glines, gcls, step or sg)
    wtop = st.get('wtop', 0.875)
    glines.append(([(0, kv(0.03)), (gl[1] - 0.02, kv(0.03)), (gl[1] - 0.02, 0)], False))
    def pane(poly, part):
        """a window: glass, set in a dark band that's a little proud of it"""
        if lo:
            greg(poly, Cls(part, 'glass'))
        else:
            greg(grow(poly, -0.016), Cls(part, 'glass', -0.0045))
            greg(poly, Cls(part, 'trim', -0.002))
    pane(rounded([(-ug, kv(0.03)), (ug, kv(0.03)), (ug, kv(wtop)), (-ug, kv(wtop))], [0.02, 0.02, 0.07, 0.07], 4), 'cabin')
    # the tailgate's glass, or the back window
    qw = None
    if wt is not None and gate:
        pj = B.wpos(B.ST - wt, VT)
        a, b = 1.9, 3.0
        for _ in range(24):
            m = (a + b) / 2
            if B.base(m)[0] > pj.x * 0.985:
                a = m
            else:
                b = m
        qw = max(1.97, (a + b) / 2)
        ugt = B.u_of(qw)
    if not S.get('cargo_rear') and not opn:
        rb = gl[2] + apw * st.get('cpw', 1.2) if not gate else max(gl[2] + 0.03, ugt + 0.05)
        pane(rounded([(rb, kv(0.05)), (2 * gl[3] - rb, kv(0.05)), (2 * gl[3] - rb, kv(0.86)), (rb, kv(0.86))], 0.06, 4), 'trunk' if gate else 'cabin')
    k0, k1 = 0.045, st['dlo_top']
    ivs = [(y_of(S, a), y_of(S, b)) for a, b in S['sideglass']]
    panes, dedge = [], []
    for i, (a, b) in enumerate(ivs):
        lft = [(gl[1] + apw * 0.62, k0), (gl[1] + apw * 0.62, k1)] if i == 0 else [(ks(a, k0), k0), (ks(a, k1), k1)]
        lastq = i == len(ivs) - 1 and not S.get('cargo')
        if lastq:
            ub = ks(b, k0)
            ub = min(ub, gl[2] - 0.02)
            ut = ub - st.get('quarter', 0.0)
            rgt = [(ub, k0), (max(ut, lft[1][0] + 0.03), k1)]
        else:
            rgt = [(ks(b, k0), k0), (max(ks(b, k1), lft[1][0] + 0.03), k1)]
        panes.append((a, b, lft, rgt))
    if panes:
        for i, (a, b, lft, rgt) in enumerate(panes):
            ym = (a + b) / 2
            part = next((p for y0, y1, p, _ in DR if y0 - 0.1 < ym < y1 + 0.02), 'cabin')
            P = [(u, kv(k)) for u, k in (lft[0], rgt[0], rgt[1], lft[1])]
            P = rounded(P, [0.03, 0.03 if i < len(panes) - 1 else 0.05, 0.03 if i < len(panes) - 1 else 0.07, 0.03 if i else 0.07], 4)
            if lo:
                greg(P, Cls(part, 'glass'))
            else:
                greg(P, Cls(part, 'glass', -0.0045))
        # the dark surround of all the side windows together
        (f0, f1), (r0, r1) = panes[0][2], panes[-1][3]
        e = 0.014
        U = rounded([(f0[0] - e, kv(k0 - 0.018)), (r0[0] + e * 1.3, kv(k0 - 0.018)), (r1[0] + e * 1.3, kv(k1 + 0.022)), (f1[0] - e, kv(k1 + 0.022))], [0.03, 0.05, 0.08, 0.08], 4)
        S['_dlo'] = U
        glines.append((dense(U, sg, True), True))
    else:
        U = None
    for y0, y1, part, _ in DR:
        if opn:
            continue
        i = part == 'doorL2'
        kt = 0.892
        P = [(gl[1] + apw * 0.34, 0)] + [(gl[1] + apw * 0.34, kv(kt))] if not i else [(ks(y0, 0), 0), (ks(y0, 0.4), kv(0.4)), (ks(y0, kt), kv(kt))]
        P += [(ks(y1, kt), kv(kt)), (ks(y1, 0.4), kv(0.4)), (ks(y1, 0), 0)]
        P = [P[0]] + [P[0]] * 0 + P[1:]
        P = [(P[0][0], -0.05)] + P + [(P[-1][0], -0.05)]
        glines.append((dense(P, 0.2, True), True))
        gcls.append((P, ('door', part)))
        dedge += [P[1][0], P[-2][0]]
    if qw is not None:
        P = [(ugt, -0.05), (ugt, 0.0), (ugt, kv(0.895)), (2 * gl[3] - ugt, kv(0.895)), (2 * gl[3] - ugt, -0.05)]
        greg(P, ('gate',))
        dedge.append(ugt)
    rm = S.get('roof_m', 'paint')
    fm = st['frame']
    cp = S.get('cpillar')
    ulast = panes[-1][3][0][0] + 0.02 if panes else gl[2]
    carg = S.get('cargo')
    if cp == 'trim' and U:
        glines.append(([(gl[2] + apw * 0.5, 0), (gl[2] + apw * 0.5, kv(0.9))], False))
    pm = S.get('pillar_m')
    def gc(u, v):
        for poly, q in gcls:
            if inside(poly, u, v):
                part = q[1] if isinstance(q, tuple) and q[0] == 'door' else 'trunk' if isinstance(q, tuple) else None
                if part is None:
                    return q
                if U and q[0] == 'door' and inside(U, u, v):
                    return mk(part, fm)
                return mk(part, 'paint' if q[0] == 'door' or cp != 'trim' or gate else 'trim')
        if opn and u > umax - 1e-3:
            return None
        if U and inside(U, u, v):
            y = B.gpos(u, v).y
            return mk('cabin', 'paint' if carg and y > DR[0][1] + 0.03 else fm)
        if v < kv(0.03) and u < gl[1] - 0.02:
            return mk('cabin', 'trim')
        if v > kv(0.9):
            return mk('cabin', rm if gl[1] - 0.05 < u else rm)
        if cp and cp != 'paint' and u > ulast - 0.02 and u < gl[2] + apw * 0.5:
            return mk('cabin', cp)
        return mk('cabin', S.get('apillar', 'paint') if u < gl[1] + 0.2 else rm if rm != 'glass' and rm != 'trim' else 'paint')
    # places round the glasshouse
    gu, u = [0.0], 0.0
    stepu = 0.14 if not lo else 0.5
    for i in range(3):
        n = max(3 if lo else 6, int(math.ceil((gl[i + 1] - gl[i]) / stepu)))
        gu += [lerp(gl[i], gl[i + 1], k / n) for k in range(1, n + 1)]
    if opn:
        gu = [u for u in gu if u < umax - 0.02] + [umax]
    gu = merge(gu, dedge, 0.035 if not lo else 0.1)
    glines.append(([(u, kv(0.9)) for u in gu], False))
    bq = [B.base(B.q_of(u)) for u in gu]
    bq = [(0.0, y) if u < 1e-9 or u > gl[3] - 1e-9 else (x, y) for u, (x, y) in zip(gu, bq)]
    gd = [(u, 0.0) for u in gu] + [(u, gh) for u in gu[::-1]]
    gv = [kv(k) for k in ((0, 0.2, 0.45, 0.68, 0.9, 0.93, 0.965, 1) if not lo else (0, 0.45, 0.9, 1))]
    if not opn:
        rq = [B.rim(B.q_of(u)) for u in gu]
        rq = [(0.0, y) if u < 1e-9 or u > gl[3] - 1e-9 else (x, y) for u, (x, y) in zip(gu, rq)]
        for u, (x, y) in zip(gu, rq):
            n = (B.green.at(u, gh)[1] + B.roof.at(x, y)[1] * 1.5).normalized()
            B.green.fix[round(u, 5), round(gh, 5)] = B.roof.fix[round(x, 5), round(y, 5)] = n
        B.green.c.clear()
        B.roof.c.clear()
    ghi = 'interior'
    mesh_sheet(M, B.green, 'g', gd, gu, gv, glines, gc, lambda u, v: v < 1e-4 or v > gh - 1e-4 or u < 1e-4 or u > gl[3] - 1e-4, lo, inner=lambda q: True)
    if not opn:
        xs = [0, 0.18, 0.36, 0.5, 0.64, 0.8] if not lo else [0, 0.4]
        ys = [lerp(B.y1, B.y2, k / 10) for k in range(11)] if not lo else [lerp(B.y1, B.y2, k / 3) for k in range(4)]
        rl, rc = [], []
        if st.get('sunroof') and not lo:
            a, b = st['sunroof']
            region(rounded([(-0.36, y_of(S, a)), (0.36, y_of(S, a)), (0.36, y_of(S, b)), (-0.36, y_of(S, b))], 0.05, 3), Cls('cabin', 'glass', -0.003), rl, rc, 0.1)
        if S.get('stripes'):
            region([(0.08, -9), (0.33, -9), (0.33, 9), (0.08, 9)], mk('cabin', 'paint2'), rl, rc, 0.3)
        mesh_sheet(M, B.roof, 'r', rq, xs, ys, rl, lambda x, y: next((q for p, q in rc if inside(p, x, y)), None) or mk('cabin', rm), lambda x, y: True, lo, inner=lambda q: True)

    # ---- the top: hood, cowl, belt shelf, deck
    tl_, tc_ = [], []
    treg = lambda poly, q, step=None: region(poly, q, tl_, tc_, step or (0.09 if not lo else 0.35))
    cock = [Vector(p) for p in bq]
    if opn:  # an open car's cockpit runs back to where the glasshouse would have ended
        q1 = B.q_of(gu[-1])
        ck = bq + [B.base(q1 + (3 - q1) * k / 24) for k in range(1, 25)]
        ck[-1] = (0.0, ck[-1][1])
    else:
        ck = bq
    ckp = ck + [(-x, y) for x, y in ck[::-1]]
    tl_.append((ck, False))
    tc_.append((ckp, Hole(0.05 if opn else 0.0, 'trim')))
    bed = S.get('bed')
    if bed:
        yb0, yb1 = y_of(S, bed[0]) + 0.02, L / 2 - 0.075
        xb = B.edge((yb0 + yb1) / 2) - 0.012
        while B.xo(yb1) < xb + 0.02 and yb1 > L / 2 - 0.2:
            yb1 -= 0.005
        B.bedx = lambda y: min(xb, B.edge(y) - 0.012, B.xo(y) - 0.02)
        rail = [(B.bedx(y), y) for y in np.linspace(yb0, yb1, 14)]
        rail = [p for i, p in enumerate(rail) if i in (0, 13) or abs(rail[i - 1][0] - 2 * p[0] + rail[i + 1][0]) > 1e-3]
        bp = rounded(rail + [(-x, y) for x, y in rail[::-1]], [0.03] + [0] * (len(rail) - 2) + [0.03] * 2 + [0] * (len(rail) - 2) + [0.03], 2)
        treg(bp, Hole(0.06, 'trim'))
        B.bed = (xb, yb0, yb1)
    h0, h1 = S['hood']
    hd = 0.05 if h0 > 0.03 else 0.03
    front = []
    sm = B.s_of_x(B.X.max() * 0.985)
    yk = y_of(S, h1)
    xh = lambda y: B.edge(y) - st.get('hoodin', 0.075)
    fpts = []
    for s, p in zip(gs, ring):
        x, y, nx, ny = B.ref(s)
        q = (p.x - nx * hd, p.y - ny * hd)
        if s <= sm and q[0] < xh(q[1]) - 0.01:
            fpts.append(q)
    side = [(xh(lerp(fpts[-1][1], yk, k / 6)), lerp(fpts[-1][1], yk, k / 6)) for k in range(1, 7)]
    cowl = [(x, y - 0.075) for x, y in [B.base(q) for q in (0.88, 0.78, 0.66, 0.5, 0.33, 0.16, 0)]]
    cowl = [(x, y) for x, y in cowl if x < side[-1][0] - 0.02]
    side = [p for p in side if p[1] < cowl[0][1] - 0.03]
    half = fpts + side + cowl
    half[0] = (0.0, half[0][1])
    if h1 > h0 + 0.01:
        hood = half + [(-x, y) for x, y in half[::-1] if x > 1e-6]
        hood = [p for i, p in enumerate(hood)]
        if S.get('stripes'):
            treg([(0.08, -9), (0.33, -9), (0.33, 9), (0.08, 9)], ('stripe',), 0.4)
        tl_.append((dense(half, 0.09 if not lo else 0.4), False))
        if st['bulge'] and not lo:  # the raised middle's two edges
            for o in (0.0, st['hoodedge']):
                q = []
                for k in range(9):
                    t = lerp(h0 + (h1 - h0) * 0.1, h1 - 0.012, k / 8)
                    y = y_of(S, t)
                    q.append((max(0.3, B.edge(y)) * lerp(0.5, 0.74, clamp((t - h0) / (h1 - h0), 0, 1)) - o, y))
                tl_.append((q, False))
        tc_.append((hood, ('part', 'hood')))
    # the cowl: dark plastic at the foot of the windshield
    cw = [(x, y - 0.075) for x, y in [B.base(q) for q in (0, 0.16, 0.33, 0.5, 0.66, 0.78, 0.88)]]
    cwp = [p for p in cw] + [B.base(1.0)] + [(x * 0.99, y + 0.02) for x, y in [B.base(q) for q in (0.88, 0.66, 0.33, 0)]]
    cwp = cwp + [(-x, y) for x, y in cwp[::-1]]
    if not lo:
        tl_.append((cw + [B.base(1.0)], False))
        tc_.append((cwp, mk('body', 'trim')))
    for y0, y1, part, _ in DR:
        q = []
        for y in (y0, y1):
            pj = B.wpos(B.s_of_y(y), VT)
            if opn:
                xb_ = float(np.interp(y, [p[1] for p in ck if p[0] > 0.3], [p[0] for p in ck if p[0] > 0.3]))
                pb = (xb_, y)
            else:
                pb = (B.gpos(ks(y, 0), 0).x, B.gpos(ks(y, 0), 0).y)
                if part == 'doorL' and y == y0:
                    pb = B.base(B.q_of(gl[1] + apw * 0.34))
            q.append(((pj.x, pj.y), pb))
        for a, b in q:
            tl_.append(([a, b], False))
        P = [q[0][1], q[0][0], (q[0][0][0] + 0.05, q[0][0][1]), (q[1][0][0] + 0.05, q[1][0][1]), q[1][0], q[1][1]]
        # (the shelf's inner side is the cockpit's edge, which comes first)
        tc_.append(([(P[0][0] - 0.1, P[0][1])] + P + [(P[-1][0] - 0.1, P[-1][1])], ('part', part)))
    if wt is not None and not opn or opn and trk:
        pj = B.wpos(B.ST - wt, VT)
        if gate:
            bw = B.base(qw)
            tl_.append(([bw, (pj.x, pj.y)], False))
            P = [(0, bw[1] - 0.3), (bw[0], bw[1] - 0.3), bw, (pj.x, pj.y), (pj.x, 9), (0, 9)]
        elif tg or S.get('cargo_rear'):
            y = yb1 if bed else y_of(S, 1) - 0.02
            tl_.append(([(0, y), (pj.x, y), (pj.x, pj.y)], False))
            P = [(0, y), (pj.x, y), (pj.x, 9), (0, 9)]
        else:
            yt = max(y_of(S, trk[0]), B.yc + 0.045)
            xt = min(B.edge(yt) - st.get('lidin', 0.09), max(pj.x, B.edge(yt) * 0.8))
            hl = rounded([(0, yt), (xt, yt), (max(xt - 0.02, pj.x), pj.y - 0.12), (pj.x, pj.y)], [0, 0.1, 0.06, 0], 4)
            hl[-1] = (pj.x, pj.y)
            tl_.append((dense(hl, 0.09 if not lo else 0.4), False))
            P = hl + [(pj.x, 9), (0, 9)]
        tc_.append((P + [(-x, y) for x, y in P[::-1]], ('part', 'trunk')))
    def tcl(x, y):
        stripe = False
        for poly, q in tc_:
            if inside(poly, x, y):
                if isinstance(q, tuple):
                    if q[0] == 'stripe':
                        stripe = True
                        continue
                    return mk(q[1], 'paint2' if stripe and q[1] in ('hood', 'trunk') else dm if q[1].startswith('door') else 'paint')
                return q
        if cover and y < y_of(S, 0.12) and lampP:  # the strip ahead of the hood goes with the bumper as far as the lamps
            if x < cutx or inside(poly0, x, y):
                return mk('bumpF', 'paint')
        return mk('body', 'paint')
    cutx, poly0 = 0, [(0, 0), (0, 1), (1, 1)]
    if cover and lampP and h1 > h0:
        i = min(range(len(gs)), key=lambda k: abs(gs[k] - pF[-2][0]))
        a, b = ring[i], min(half, key=lambda p: math.dist(p, (ring[i].x, ring[i].y)))
        x, y, nx, ny = B.ref(gs[i])
        b = (a.x - nx * (hd + 0.004), a.y - ny * (hd + 0.004))
        tl_.append(([(a.x, a.y), b], False))
        poly0 = [(0, a.y - 1), (a.x, a.y - 1), (a.x, a.y), b, (0, b[1] + 0.02)]
    dm2 = [(p.x, p.y) for p in ring]
    if not lo:  # two rows of points close behind the edge, so the light turns evenly over it
        for d in (0.010, 0.021):
            row = [(p.x - B.ref(s)[2] * d, p.y - B.ref(s)[3] * d) for s, p in zip(gs, ring)]
            keep = [(0.0, row[0][1])]
            for x, y in row[1:-1]:
                if x > 0.01 and math.dist((x, y), keep[-1]) > 0.012:
                    keep.append((x, y))
            tl_.append((keep + [(0.0, row[-1][1])], False))
    xs = [0, 0.13, 0.26, 0.39, 0.52, 0.65, 0.78, 0.9] if not lo else [0, 0.45]
    ny = 10 if lo else 46
    ys = [y_of(S, k / ny) for k in range(ny + 1)]
    if not lo:
        ys = merge(ys, [sg_ * (L / 2 - d) for d in (0.065, 0.095, 0.125, 0.165, 0.21, 0.26) for sg_ in (1, -1)], 0.022)
    mesh_sheet(M, B.top, 't', dm2, xs, ys, tl_, tcl, lambda x, y: True, lo)

    # ---- the floor's edge: from the bottom of the wrap in to the undertray
    xw = min(S['track'] / 2 - 0.15, well_x(S, tf) - 0.01)
    zu = min(curve(S['sill'], t) for t in (0.3, 0.5, 0.7)) + 0.015
    em = Emit(M)
    for a, b in zip(gs, gs[1:]):
        m = (a + b) / 2
        ym = B.ref(m)[1]
        if min(abs(ym - yaf), abs(ym - yar)) < Ra - 0.02:
            continue
        q = []
        for s in (a, b):
            p = B.wpos(s, V0[0])
            p.x = 0.0 if s in (0, B.ST) else p.x
            q.append((s, p, Vector((min(p.x, xw), clamp(p.y, y_of(S, 0.06), y_of(S, 0.94)), zu))))
        dn = Vector((0, 0, -1))
        em.face([(('f', q[0][0], 0), q[0][1], dn), (('f', q[1][0], 0), q[1][1], dn), (('f', q[1][0], 1), q[1][2], dn), (('f', q[0][0], 1), q[0][2], dn)], 'trim', 'body')

    if S.get('_dlo') and not lo and (st['chrome'] or S.get('belt_m')):
        U = grow(S['_dlo'], 0.002)
        cm = S.get('belt_m') or 'chrome'
        half = [p for p in dense(U, 0.13, True) if st['chrome'] != 'belt' and not (S.get('belt_m')) or p[1] < kv(0.1)]
        half.sort(key=lambda p: p[0]) if (st['chrome'] == 'belt' or S.get('belt_m')) else None
        ribbon(M, B.green, half, 0.012, 0.004, -0.006, cm, 'cabin', closed=not (st['chrome'] == 'belt' or S.get('belt_m')))
    if lamps:
        p = sum((B.wrap.at(s, B.v_of(s, z))[0] for s, z in lamps), Vector()) / len(lamps)
        n = B.wrap.at(lamps[0][0], B.v_of(*lamps[0]))[1]
        out['lamp_head_L'], out['lamp_head_R'] = p + n * 0.02, flipx(p + n * 0.02)
    if not lo:
        for x in extras:
            fit(M, S, B, x, out)
        S['_handles'] = hz
    S['_DR'] = DR
    return out


# ---------------------------------------------------------------- mirrors, handles, plates, wipers...
def plate(M, S, B, front):
    """a number plate: flat, in a dark frame, square to the car (UV on the decal atlas)"""
    P = S.get('plateF' if front else 'plateR')
    if not P:
        return
    s, n = (0.0, Vector((0, -1, 0))) if front else (B.ST, Vector((0, 1, 0)))
    pts = [B.wpos(q, B.v_of(abs(q), P[0] + dz)).y for q in (s, s + 0.14, s - 0.14) for dz in (-0.07, 0, 0.07)]
    y = min(pts) - 0.008 if front else max(pts) + 0.008
    if not front and B.st.get('plateRec', True) and not S.get('tg'):
        y -= 0.01
    a, b = B.wpos(s, B.v_of(s, P[0] - 0.07)), B.wpos(s, B.v_of(s, P[0] + 0.07))
    tilt = (b - a).normalized()
    R = (Vector((1, 0, 0)) if front else Vector((-1, 0, 0)), tilt if tilt.z > 0.6 and not front else Vector((0, 0, 1)), None)
    N = R[0].cross(R[1]).normalized()
    c = Vector((0, y, P[0]))
    R = (R[0], R[1], N)
    if M.lo:
        c = c + N * 0.012  # (no frame far off, and well clear of the simple body: it can't cut through)
    else:
        rbox(M, c - N * 0.004, (0.322, 0.168, 0.014), R, 'trim', P[1], seg=(4, 2), e=0.18)
    if front and not M.lo and abs(b.y - a.y) > 0.012:  # it stands upright: a bracket fills in where the bumper falls away behind it
        chamfer(M, c - N * (0.01 + abs(b.y - a.y) * 0.5), (0.2, 0.12, abs(b.y - a.y) + 0.01), R, 'trim', P[1], 0.004)
    nx, nz = (1, 1) if M.lo else (4, 2)  # (a few cells, so it bends with its frame in a crash)
    at = lambda i, k: (2 * i / nx - 1, 2 * k / nz - 1)
    vs = {(i, k): M.vert(c + N * 0.0065 + R[0] * at(i, k)[0] * 0.1525 + R[1] * at(i, k)[1] * 0.076) for i in range(nx + 1) for k in range(nz + 1)}
    for i in range(nx):
        for k in range(nz):
            q = [(i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1)]
            M.face([vs[p] for p in q], 'plate', P[1], [(0.5 * (0.5 + 0.5 * at(*p)[0]), 0.25 * (0.5 + 0.5 * at(*p)[1])) for p in q])


def nose(B, z, x=0.0, rear=False):
    """y of the body's front (or back) at a height and a place across it"""
    s = B.s_of_x(abs(x), rear)
    if rear:
        s = B.ST - s
    lo_, hi_ = B.V0[0] + 1e-3, B.V0[-1]
    return B.wpos(s, clamp(B.v_of(s, z), lo_, hi_)).y


def girdle(M, B, x1, z, sec, mat, part, rear=False, n=11, sm=True):
    """a bar round the nose or tail that follows its curve: sec = its outline as (out from the body, height), x1 = half its width"""
    em, ky = Emit(M), object()
    R = []
    for i in range(n):
        x = x1 * math.sin(math.pi / 2 * i / (n - 1))
        s = B.s_of_x(x, rear)
        s = B.ST - s if rear else s
        p, nn = B.wrap.at(s, clamp(B.v_of(s, z), B.V0[0] + 0.02, B.V0[-1] - 0.05))
        h = Vector((nn.x, nn.y, 0)).normalized()
        if i == 0:
            p, h = Vector((0, p.y, p.z)), Vector((0, 1 if rear else -1, 0))
        R.append([(Vector((p.x, p.y, 0)) + h * o + Vector((0, 0, zz)), h) for o, zz in sec])
    m = len(sec)
    def nrm(i, k):
        a, b = sec[k], sec[(k + 1) % m]
        l = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
        # the outline runs anticlockwise seen with "out" to the right and up
        return (R[i][k][1] * ((b[1] - a[1]) / l) + Vector((0, 0, -(b[0] - a[0]) / l))).normalized()
    for i in range(n - 1):
        for k in range(m):
            j = (k + 1) % m
            em.face([((ky, i, k, 0), R[i][k][0], nrm(i, k)), ((ky, i + 1, k, 0), R[i + 1][k][0], nrm(i + 1, k)), ((ky, i + 1, k, 1), R[i + 1][j][0], nrm(i + 1, k)), ((ky, i, k, 1), R[i][j][0], nrm(i, k))], mat, part)
    t = (R[-1][0][0] - R[-2][0][0]).normalized()
    em.face([((ky, 'e', k), R[-1][k][0], t) for k in range(m)], mat, part)
    return R


def sec_box(o0, o1, z0, z1, b=0.02):
    """a girdle section: a box with its two outer corners cut"""
    return [(o0, z0), (o1 - b, z0), (o1, z0 + b), (o1, z1 - b), (o1 - b, z1), (o0, z1)]


def fin(M, B, S, t0, t1, x0, h, w, mat, part):
    """a tail fin: a sharp ridge rising out of the rear wing towards the tail; h: heights at places along it, x0: in from the edge"""
    em, ky = Emit(M), object()
    n, rows = 12, []
    for i in range(n + 1):
        u = i / n
        y = lerp(y_of(S, t0), y_of(S, t1), u)
        xc = B.edge(y) - x0
        hh = h * smooth(0, 1, u) ** 0.8
        q = []
        for dx, k in ((-w, 0), (-w * 0.35, 0.45), (-0.012, 0.95), (0.0, 1.0), (0.012, 0.95), (w * 0.35, 0.5), (w, 0)):
            p = B.top.at(xc + dx, y)[0]
            q.append(p + Vector((0, 0, hh * k - (0.004 if k == 0 else 0))))
        rows.append(q)
    def N(i, k):
        a, b = rows[max(0, i - 1)][k], rows[min(n, i + 1)][k]
        c, d = rows[i][max(0, k - 1)], rows[i][min(6, k + 1)]
        v = (d - c).cross(b - a)
        v = v if v.z >= 0 else -v
        return v.normalized() if v.length > 1e-9 else Vector((0, 0, 1))
    for i in range(n):
        for k in range(6):
            em.face([((ky, a, b), rows[a][b], N(a, b)) for a, b in ((i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1))], mat, part)
    em.face([((ky, 'e', k), p, Vector((0, 1, 0))) for k, p in enumerate(rows[-1])], mat, part)
    return rows[-1]


def strip(M, S, z, w, mat, t0=0.0, t1=1.0, hi=0.007, z1=None):
    """a moulding along the flank between two places on the length, cut at the doors' gaps and round the wheel arches"""
    B, z1 = S['_B'], z if z1 is None else z1
    Ra = S['r'] + S.get('arch_gap', 0.055) + 0.05 + S.get('lip', 0) * 0.7
    cuts = [(t0, t1, 'body')]
    for i, (d0, d1) in enumerate(S['doors']):
        out = []
        for a, b, p in cuts:
            if p != 'body' or d1 <= a or d0 >= b:
                out.append((a, b, p))
                continue
            out += [(a, d0, 'body')] * (d0 > a) + [(max(a, d0), min(b, d1), 'doorL' + ('2' if i else ''))] + [(d1, b, 'body')] * (b > d1)
        cuts = out
    for a, b, p in cuts:
        y0, y1 = y_of(S, a) + 0.007, y_of(S, b) - 0.007
        L_, run = [], []
        for k in range(41):
            y = lerp(y0, y1, k / 40)
            zz = lerp(z, z1, (t_of(S, y) - t0) / (t1 - t0))
            if any(math.hypot(y - y_of(S, ta), zz - S['r']) < Ra for ta in axles(S)):
                L_.append(run)
                run = []
            else:
                run.append((y, zz))
        for run in L_ + [run]:
            if len(run) > 2 and run[-1][0] - run[0][0] > 0.04:
                q = run[::4] + ([run[-1]] if (len(run) - 1) % 4 else [])
                ribbon(M, B.wrap, B.WY(q), w, hi, -0.003, mat, p, both=False)


def girt(M, S, t0, t1, out, z0, z1, mat, part='body', b=0.012):
    """a side skirt or a running board: a bar along the sills"""
    B = S['_B']
    y0, y1 = y_of(S, t0), y_of(S, t1)
    zc = (z0 + z1) / 2
    x = lambda y: B.wpos(B.s_of_y(y), clamp(B.v_of(B.s_of_y(y), zc), B.V0[0], B.V0[4])).x
    n, rows = 8, []
    for k in range(n + 1):
        y = lerp(y0, y1, k / n)
        e = 0.35 if k in (0, n) else 1
        rows.append([M.vert((x(y) + o * (e if o > 0 else 1), y, z)) for o, z in ((-0.06, z0), (out - b, z0), (out, z0 + b), (out, z1 - b), (out - b, z1), (-0.06, z1))])
    for a, c in zip(rows, rows[1:]):
        for k in range(6):
            k2 = (k + 1) % 6
            M.face([a[k], c[k], c[k2], a[k2]], mat, part)
    M.face(rows[0], mat, part)
    M.face(rows[-1][::-1], mat, part)


def swell(M, B, x1, y0, y1, h, mat, part, x0=0.0, front='trim', nose=0.0):
    """a raised piece on the hood or roof (a scoop, a bulge): the surface under it lifted by h, its edges running in; an open mouth at the front"""
    top, em, ky = B.top, Emit(M), object()
    us, vs = [0, 0.35, 0.65, 0.85, 1.0], [0, 0.04, 0.15, 0.35, 0.6, 0.85, 1.0]
    hs = [1, 1, 0.94, 0.62, 0]
    vh = [0.9, 1.0, 1.0, 0.92, 0.66, 0.24, 0]
    def P(i, j):
        w = lerp(1, 0.86, vs[j])
        x = lerp(x0, x1, us[i]) * w
        y = lerp(y0, y1, vs[j]) - (nose * (1 - us[i] ** 2) if j < 2 else 0)
        p = top.at(x, y)[0]
        return p + Vector((0, 0, h * hs[i] * vh[j] - 0.003))
    G = [[P(i, j) for j in range(len(vs))] for i in range(len(us))]
    def N(i, j):
        a, b = G[max(0, i - 1)][j], G[min(len(us) - 1, i + 1)][j]
        c, d = G[i][max(0, j - 1)], G[i][min(len(vs) - 1, j + 1)]
        n = (b - a).cross(d - c)
        n = n if n.z > 0 else -n
        if i == 0 and x0 == 0:
            n.x = 0
        return n.normalized()
    for i in range(len(us) - 1):
        for j in range(len(vs) - 1):
            em.face([((ky, a, b), G[a][b], N(a, b)) for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))], mat, part)
        q = [G[i][0], G[i + 1][0]]
        g = [top.at(p.x, p.y + 0.02)[0] - Vector((0, 0, 0.004)) for p in q]
        f = Vector((0, -1, 0))
        em.face([((ky, 'f', i, k), p, f) for k, p in enumerate((q[0], q[1], g[1], g[0]))], front, part)


def wing(M, S, y, z, w, chord=0.27, posts=0.62, mat='trim', part='trunk', ends=True, lo=False, h=None):
    """a rear wing: a curved blade with end plates, standing on two swept posts (h: how high it stands over z's surface)"""
    up = h or 0.2
    if lo:
        box(M, (0, y, z), (w * 2, chord, 0.03), RU, mat, part)
        return
    n = 9
    prof = []
    for k in range(n):
        u = k / (n - 1)
        prof.append((u, 0.10 * math.sqrt(u) * (1 - u) * 1.5 + 0.16 * u * u))
    low = [(u, 0.16 * u * u - 0.05 * math.sqrt(u) * (1 - u) * 1.5) for u, _ in prof]
    ring = prof + low[::-1][1:-1]
    xs = [-1, -0.82, -0.4, 0, 0.4, 0.82, 1]
    R = [[M.vert((x * w, y - chord / 2 + u * chord, z + v * chord - 0.022 * abs(x) ** 3)) for u, v in ring] for x in xs]
    for a, b in zip(R, R[1:]):
        for k in range(len(ring)):
            k2 = (k + 1) % len(ring)
            M.face([a[k], a[k2], b[k2], b[k]], mat, part)
    M.face(R[0][::-1], mat, part)
    M.face(R[-1], mat, part)
    for sx in M.sides():
        if ends:
            rbox(M, (sx * (w + 0.006), y + 0.01, z - 0.012), (0.014, 0.13, chord * 1.12), RF, mat, part, seg=(2, 3), e=0.3)
        for a, b in ((0, 0.4), (0.4, 0.75), (0.75, 1)):
            f = lambda q: (y + 0.1 - 0.12 * q ** 1.5, z - up - 0.02 + (up + 0.03) * q)
            (ya, za), (yb, zb) = f(a), f(b)
            vs = [M.vert((sx * posts * w + dx, yy + dy, zz)) for yy, zz in ((ya, za), (yb, zb)) for dx, dy in ((-0.011, -0.06), (0.011, -0.06), (0.011, 0.06), (-0.011, 0.06))]
            for k in range(4):
                k2 = (k + 1) % 4
                M.face([vs[k], vs[k2], vs[4 + k2], vs[4 + k]], mat, part)


def slats(M, B, S, ts, x, part='trunk', mat='trim', w=0.028):
    for t in ts:
        ribbon(M, B.top, [(x * k / 4, y_of(S, t)) for k in range(5)], w, 0.007, -0.004, mat, part)


def mirror(M, S, B, lo):
    k, C, st = S.get('mirror_k', 1.0), S['cabin'], B.st
    y0 = y_of(S, S['doors'][0][0]) + 0.1
    s = B.s_of_y(y0)
    base = B.wpos(s, B.V0[-1])
    mm = S.get('mirror_m', 'paint')
    for sx in M.sides():
        part = 'doorL' if sx > 0 else 'doorR'
        P = lambda x, y, z: Vector((sx * (base.x + x * k), base.y + y * k, base.z + z * k))
        c = P(0.12, 0.0, 0.085)
        if lo:
            box(M, c, (0.2 * k, 0.12 * k, 0.09 * k), RF, mm, part)
            continue
        # the housing: a rounded shell fuller at the front, its back cut off flat round the glass
        n, rings = 14, []
        for y, f in ((-0.058, 0.0), (-0.054, 0.42), (-0.04, 0.74), (-0.015, 0.93), (0.02, 1.0), (0.042, 0.985), (0.046, 0.93), (0.036, 0.9)):
            rg = []
            for i in range(n):
                a = 2 * math.pi * i / n
                ca, sa = math.cos(a), math.sin(a)
                e = 0.62
                x = 0.102 * f * abs(ca) ** e * (1 if ca > 0 else -1)
                z = 0.06 * f * abs(sa) ** e * (1 if sa > 0 else -1)
                rg.append(M.vert(c + Vector((sx * (x + y * 0.25) * k, (y + abs(x) * 0.12) * k, z * (1.06 - x * 1.5) * k))))
            rings.append(rg)
        for j in range(len(rings) - 1):
            for i in range(n):
                i2 = (i + 1) % n
                f = [rings[j][i], rings[j][i2], rings[j + 1][i2], rings[j + 1][i]]
                M.face(f if sx < 0 else f[::-1], ('trim' if n * 0.55 < i < n * 0.95 or j > 5 else mm), part)
        M.face(rings[-1] if sx < 0 else rings[-1][::-1], 'chrome', part)
        # its arm, off the top of the door
        tube(M, [P(-0.035, 0.015, -0.012), P(0.02, 0.012, 0.012), P(0.07, 0.008, 0.05)], 0.021 * k, 7, 'trim', part)
        ribbon_box = P(0.125, -0.052, 0.062)
        rbox(M, ribbon_box, (0.11 * k, 0.009 * k, 0.012 * k), RF, 'lamp_amber', part, seg=(3, 2), e=0.4)


def trimmings(M, S, B, Sf, lo):
    """what's fixed to the body: mirrors, door handles, plates, wipers, aerial, exhaust tips, third brake light"""
    L, C, st = S['L'], S['cabin'], B.st
    mirror(M, S, B, lo)
    plate(M, S, B, True)
    plate(M, S, B, False)
    if lo:
        return
    for yh, zh, part in S.get('_handles') or []:
        s = B.s_of_y(yh)
        p, n = B.wrap.at(s, B.v_of(s, zh))
        a = (B.wpos(s + 0.05, B.v_of(s + 0.05, zh)) - B.wpos(s - 0.05, B.v_of(s - 0.05, zh))).normalized()
        for sx in M.sides():
            q = lambda v: v if sx > 0 else flipx(v)
            R = (q(a), Vector((0, 0, 1)), q(n))
            pt = part if sx > 0 else SWAP[part]
            hm = S.get('handle_m', 'paint2' if S.get('two_tone') else 'paint')
            rbox(M, q(p + n * 0.018 + a * 0.004), (0.21, 0.03, 0.017), R, hm, pt, seg=(5, 3), e=0.35)
            for o in (-0.082, 0.082):
                rbox(M, q(p + n * 0.006 + a * o), (0.034, 0.026, 0.026), R, hm, pt, seg=(2, 2), e=0.4)
    # wipers, lying on the glass
    if S.get('wipers', True):
        for x0, sg in ((0.5, -1), (-0.06, -1)):
            pts = []
            for i in range(6):
                u = (x0 + sg * 0.095 * i) * 0.96
                p, n = B.green.at(u, B.gh * (0.055 + 0.012 * i))
                pts.append(p + n * 0.012)
            tube(M, pts, 0.006, 4, 'trim', 'cabin')
            p, n = B.green.at((x0 - 0.02) * 0.96, 0.0)
            tube(M, [p + n * 0.02 + Vector((0, -0.05, 0.0)), pts[2] + Vector((0, 0, 0.012))], 0.008, 4, 'trim', 'cabin')
    if not S.get('open') and not S.get('noantenna'):  # a shark-fin aerial
        y = y_of(S, C['r2']) - (0.16 if not S.get('gate') else 0.2)
        z = B.R(0, y)
        rows = []
        for h, l0, l1, w in ((0, -0.085, 0.075, 0.026), (0.022, -0.05, 0.072, 0.02), (0.045, 0.0, 0.07, 0.011), (0.058, 0.04, 0.068, 0.004)):
            rows.append([M.vert((x, y + yy, z + h)) for x, yy in ((0, l0), (w, lerp(l0, l1, 0.45)), (w * 0.8, l1), (-w * 0.8, l1), (-w, lerp(l0, l1, 0.45)))])
        fm = S.get('fin_m', 'paint' if S.get('roof_m', 'paint') == 'paint' else 'trim')
        for a, b in zip(rows, rows[1:]):
            for i in range(5):
                M.face([a[i], a[(i + 1) % 5], b[(i + 1) % 5], b[i]], fm, 'cabin')
        M.face(rows[-1], fm, 'cabin')
    if not S.get('open') and S.get('chmsl', True) and not S.get('cargo_rear') and not S.get('duals_chmsl'):  # third brake light
        part = 'trunk' if S.get('gate') else 'cabin'
        ub = B.gl[3]
        pts = [(ub + d, B.gh * 0.835) for d in (-0.15, -0.075, 0, 0.075, 0.15)]
        ribbon(M, B.green, pts, 0.022, 0.006, -0.006, 'lamp_tail', part, both=False)
    for x, rr in S.get('exhaust', [(-0.55, 0.035)]):
        # (Dain, 2026-12-19: "the exhausts are super weird, they hang off or are flat"): a proper pipe end, its top tucked
        # up inside the bumper's lower edge, 4 cm out past the bumper's face, with a rolled lip and a dark bore
        s = B.s_of_x(abs(x), True)
        s = B.ST - s
        zb = B.knots(s)[5][1]
        ro = rr * 1.12
        z = zb + ro * 0.1
        y = B.wpos(s, B.v_of(s, zb + 0.06)).y
        S.setdefault('_exh', []).append((x, y + 0.06, z))  # exh_<n> empties: where the game puts smoke and backfire flames
        spin(M, Vector((x, y, z)), (0, 1, 0), [(-0.2, ro), (0.022, ro), (0.03, ro * 0.96), (0.03, ro * 0.88), (0.022, ro * 0.83)], 18, ['steel'] * 4, 'bumpR', both=False)
        em, k = Emit(M), object()  # the bore, seen from behind
        for i in range(18):
            q = []
            for a, d in ((i, 0.022), (i + 1, 0.022), (i + 1, -0.07), (i, -0.07)):
                t = 2 * math.pi * a / 18
                rd = Vector((math.cos(t), 0, math.sin(t)))
                q.append(((k, a % 18, d), Vector((x, y + d, z)) + rd * ro * 0.83, -rd))
            em.face(q, 'trim', 'bumpR', False)
            em.face([((k, 'c'), Vector((x, y - 0.07, z)), Vector((0, 1, 0))), ((k, 'e', i), q[3][1], Vector((0, 1, 0))), ((k, 'e', (i + 1) % 18), q[2][1], Vector((0, 1, 0)))], 'trim', 'bumpR', False)


def sweep(M, rows, m, part, flip=False, close=False):
    """a skin over rows of points"""
    R = [[M.vert(p) for p in r] for r in rows]
    n = len(R[0])
    for a, b in zip(R, R[1:]):
        for i in range(n if close else n - 1):
            j = (i + 1) % n
            f = [a[i], a[j], b[j], b[i]]
            mm = m[i] if isinstance(m, (list, tuple)) else m
            if mm:
                M.face(f[::-1] if flip else f, mm, part)
    return R


def seat(M, x, y, z, bh, tilt, w=0.5, head=True, part='interior', bol=True):
    """a bucket seat: cushion and back with bolsters, a headrest on two posts; (x, y, z) the top of the cushion's middle"""
    sn, cs = math.sin(tilt), math.cos(tilt)
    Rb = (Vector((1, 0, 0)), Vector((0, sn, cs)), Vector((0, -cs, sn)))
    Rc = (Vector((1, 0, 0)), Vector((0, 0.09, 1)).normalized(), Vector((0, -1, 0.09)).normalized())
    m = 'interior'
    c = Vector((x, y, z))
    rbox(M, c + Vector((0, 0.0, -0.065)), (w - (0.13 if bol else 0), 0.13, 0.52), Rc, m, part, seg=(4, 3), e=0.4)
    back = Vector((x, y + 0.23, z - 0.03))
    up, out = Rb[1], Rb[2]
    rbox(M, back + up * bh * 0.5 + out * -0.01, (w - (0.1 if bol else 0), bh, 0.12), Rb, m, part, seg=(4, 4), e=0.35)
    if bol:
        for sx in (1, -1):
            rbox(M, c + Vector((sx * (w / 2 - 0.05), 0.02, -0.045)), (0.1, 0.13, 0.5), Rc, m, part, seg=(3, 3), e=0.6)
            rbox(M, back + up * bh * 0.42 + out * 0.025 + Vector((sx * (w / 2 - 0.045), 0, 0)), (0.095, bh * 0.76, 0.12), Rb, m, part, seg=(3, 3), e=0.6)
    if head:
        rbox(M, back + up * (bh + 0.105) + out * 0.012, (0.27, 0.17, 0.1), Rb, m, part, seg=(4, 3), e=0.55)
        for sx in (1, -1):
            cyl(M, back + up * (bh - 0.03) + Vector((sx * 0.055, 0, 0)), back + up * (bh + 0.06) + Vector((sx * 0.055, 0, 0)), 0.007, 5, 'chrome', part, caps=False)


def keep_in(M, B, i0, m=0.018):
    """hold what's been built since vertex i0 inside the body's skin"""
    ring = [B.base(3 * k / 60) for k in range(61)]
    ring = [(x - 0.01 if x > 0.02 else x, y) for x, y in ring]
    ring += [(-x, y) for x, y in ring[::-1]]
    v0, v1 = B.V0[0], B.V0[-1]
    for i in range(i0, len(M.v)):
        x, y, z = M.v[i]
        ax = abs(x)
        y = clamp(y, nose(B, z, min(ax, B.X.max() * 0.9)) + m, nose(B, z, min(ax, B.X.max() * 0.9), True) - m)
        s = B.s_of_y(y)
        h = B.H(min(ax, B.edge(y)), y)
        if inside(ring, ax, y) or z <= h - m or B.S.get('open') and y > B.y1:
            if z > h and not B.S.get('open'):
                v = clamp((z - h) / max(0.1, B.R(ax, y) - h), 0, 1) * B.gh
                if B.ya + 0.35 < y < B.yc - 0.25:
                    ax = min(ax, B.gpos(B.u_at_y(y, v), v).x - m)
            else:
                ax = min(ax, B.wpos(s, clamp(B.v_of(s, z), v0, v1)).x - m)
        else:
            z = h - m
        M.v[i] = (math.copysign(max(ax, 0), x), y, z)


def clear_wells(M, S, i0):
    """lift whatever was built since vertex i0 out of the wheel wells"""
    for ta in axles(S):
        yc, xi, Ra = y_of(S, ta), well_x(S, ta) - 0.004, S['r'] + S.get('arch_gap', 0.055) + 0.012
        for i in range(i0, len(M.v)):
            x, y, z = M.v[i]
            if abs(x) > xi and abs(y - yc) < Ra and z < S['r'] + math.sqrt(Ra * Ra - (y - yc) ** 2):
                M.v[i] = (x, y, S['r'] + math.sqrt(Ra * Ra - (y - yc) ** 2))


def cabin_in(M, S, B, lo):
    i0 = len(M.v)
    r = cabin_fit(M, S, B, lo)
    keep_in(M, B, i0)
    clear_wells(M, S, i0)
    return r


def cabin_fit(M, S, B, lo):
    """the inside: seats, dash, console, wheel, door cards, floor. Everything keeps under the hood line and inside the skin"""
    C, st, L = S['cabin'], B.st, S['L']
    part, seats = 'interior', {}
    zfl = S.get('floor', curve(S['sill'], 0.5) + 0.12)
    hz = S.get('hip', zfl + 0.27)
    yD = y_of(S, S.get('seat_t', (S['doors'][0][0] + S['doors'][0][1]) / 2 + 0.03))
    xs = S.get('seat_x', 0.37)
    ya, yc = y_of(S, C['a']), y_of(S, C['c'] if not S.get('cabin_end') else S['cabin_end'])
    hwi = half_w(S, 0.5) - 0.09
    yRr = None
    if len(S['doors']) > 1 or S.get('rear_seat'):
        yRr = y_of(S, S.get('rear_t', (S['doors'][1][0] + S['doors'][1][1]) / 2 + 0.03 if len(S['doors']) > 1 else 0.6))
    seats['D'], seats['P'] = (xs, yD, hz), (-xs, yD, hz)
    if yRr is not None:
        seats['RL'], seats['RR'] = (xs, yRr, hz + 0.02), (-xs, yRr, hz + 0.02)
    bh, tilt = S.get('backh', 0.6), math.radians(S.get('recline', 16))
    top = lambda x, y: B.H(min(abs(x), B.edge(y)), y)
    yb1 = yD - 0.60  # the dash's edge towards the driver
    if lo:
        for sx in M.sides():
            box(M, (sx * xs, yD + 0.27, hz + 0.28), (0.46, 0.7, 0.12), RF, 'interior', part)
        if yRr is not None:
            box(M, (0, yRr + 0.27, hz + 0.25), (hwi * 2 - 0.16, 0.55, 0.12), RF, 'interior', part)
        z = top(0, B.ya + 0.1) - 0.05
        box(M, (0, (B.ya + 0.12 + yb1) / 2, z - 0.1), (hwi * 2 - 0.12, 0.2, max(0.1, yb1 - B.ya - 0.12)), RF, 'interior', part)
        return seats
    for sx in M.sides():
        seat(M, sx * xs, yD, hz, bh, tilt, S.get('seat_w', 0.5))
    if yRr is not None:
        rw = hwi * 2 - 0.1
        Ra = S['r'] + S.get('arch_gap', 0.055)
        for ta in axles(S):
            if abs(y_of(S, ta) - yRr) < Ra + 0.4 and hz - 0.11 < S['r'] + Ra + 0.01:
                rw = min(rw, 2 * min(well_x(S, ta), hwi - 0.02) - 0.02)
        for sx in M.sides():
            seat(M, sx * rw / 4, yRr, hz + 0.02, 0.54, tilt, rw / 2 - 0.004, bol=False)
        rbox(M, (0, yRr + 0.3, hz + 0.24), (0.2, 0.3, 0.05), (Vector((1, 0, 0)), Vector((0, math.sin(tilt), math.cos(tilt))), Vector((0, -math.cos(tilt), math.sin(tilt)))), 'trim', part, seg=(3, 2), e=0.4)
    # the dash: a skin from the foot of the windshield back to the driver, following its curve
    xd = min(B.edge(yb1), B.base(0.97)[0]) - 0.035
    def y0(x):
        q0, q1 = 0.0, 1.0
        for _ in range(18):
            m = (q0 + q1) / 2
            if B.base(m)[0] < abs(x):
                q0 = m
            else:
                q1 = m
        return B.base(q0)[1] + 0.03
    zt = min(top(0, B.ya + 0.1), S.get('dash_z', 9), hz + 0.52) - 0.02
    rows = []
    for i in range(17):
        x = lerp(-xd, xd, i / 16)
        a = min(y0(x), yb1 - 0.12)
        za = min(zt, top(x, a) - 0.03)
        hood = math.exp(-((x - xs) / 0.17) ** 4) * 0.045
        e = 0.03 * (x / xd) ** 4
        rows.append([(x, a, za - 0.02), (x, lerp(a, yb1, 0.35), min(za, zt) + 0.004), (x, lerp(a, yb1, 0.72), zt + 0.006 + hood * 0.8), (x, yb1 - 0.03 + e, zt + hood), (x, yb1 + e, zt - 0.025 + hood),
                     (x, yb1 - 0.012 + e, zt - 0.05), (x, yb1 - 0.02 + e, zt - 0.075), (x, yb1 - 0.01 + e, zt - 0.09), (x, yb1 - 0.03 + e, zt - 0.2), (x, yb1 - 0.12 + e, zt - 0.32), (x, yb1 - 0.2, zt - 0.36)])
    sweep(M, rows, ['interior'] * 5 + ['trim', 'chrome'] + ['interior'] * 3, part, flip=False)
    yf = yb1 + 0.002
    # instrument cluster, centre screen, vents
    Rs = (Vector((1, 0, 0)), Vector((0, -0.25, 0.97)).normalized(), Vector((0, 0.97, 0.25)).normalized())
    Rs = (Vector((-1, 0, 0)), Rs[1], Rs[2])
    rbox(M, (xs, yf - 0.012, zt - 0.03), (0.3, 0.1, 0.03), Rs, 'trim', part, seg=(4, 2), e=0.3)
    for o in (-0.07, 0.07):
        spin(M, Vector((xs + o, yf + 0.004, zt - 0.03)), Rs[2], [(0, 0.047), (0.01, 0.047), (0.01, 0.041), (0.004, 0)], 14, ['chrome', 'chrome', 'glass'], part, both=False)
    if S.get('screen', True):
        rbox(M, (0, yf + 0.004, zt - 0.02), (0.27, 0.16, 0.02), Rs, 'trim', part, seg=(4, 2), e=0.12)
        box(M, Vector((0, yf + 0.004, zt - 0.02)) + Rs[2] * 0.0125, (0.245, 0.138, 0.003), Rs, 'glass', part)
    for x in (-xd + 0.12, xd - 0.1, 0.0):
        z = zt - 0.15 if x == 0 else zt - 0.05
        rbox(M, (x, yf - 0.005, z), (0.15 if x else 0.24, 0.05, 0.03), Rs, 'trim', part, seg=(3, 2), e=0.3)
        for o in (-0.012, 0.006):
            box(M, (x, yf + 0.012, z + o), (0.13 if x else 0.22, 0.004, 0.006), Rs, 'chrome', part)
    # centre stack and console
    yk = yD + 0.12
    cw = [(yb1 - 0.05, zt - 0.2, 0.13), (yb1 + 0.06, zt - 0.32, 0.12), (yb1 + 0.2, zfl + 0.3, 0.11), (yk - 0.25, zfl + 0.27, 0.1), (yk - 0.2, zfl + 0.34, 0.1), (yk, zfl + 0.34, 0.1), (yk + 0.02, zfl + 0.05, 0.1)]
    rows = [[(-w, y, zfl), (-w, y, z - 0.015), (-w + 0.02, y, z), (w - 0.02, y, z), (w, y, z - 0.015), (w, y, zfl)] for y, z, w in cw]
    sweep(M, rows, ['interior', 'chrome', 'trim', 'chrome', 'interior'], part)
    ys_ = yk - 0.36
    zs = zfl + 0.285
    cyl(M, (0, ys_, zs - 0.01), (0, ys_ - 0.015, zs + 0.07), 0.012, 7, 'chrome', part)
    rbox(M, (0, ys_ - 0.018, zs + 0.085), (0.045, 0.06, 0.05), RF, 'trim', part, seg=(3, 3), e=0.7)
    for sx in M.sides():
        spin(M, Vector((sx * 0.04, ys_ + 0.13, zs + 0.0)), (0, 0, 1), [(0, 0.037), (0.006, 0.037), (0.006, 0.031), (-0.03, 0)], 12, ['chrome', 'chrome', 'trim'], part, both=False)
    # steering wheel
    sc = Vector((xs, yD - S.get('wheel_dy', 0.42), hz + S.get('wheel_dz', 0.33)))
    ang = math.radians(S.get('wheel_tilt', 24))
    Rw = frame_from(-Vector((0, -math.cos(ang), math.sin(ang))), (0, 0, 1))
    rr = S.get('wheel_r', 0.185)
    ring = [tuple(sc + Rw[0] * math.cos(2 * math.pi * k / 22) * rr + Rw[1] * math.sin(2 * math.pi * k / 22) * rr) for k in range(22)]
    tube(M, ring, 0.0165, 6, 'trim', part, closed=True)
    N = Rw[2] if Rw[2].y > 0 else -Rw[2]
    rbox(M, sc - N * 0.012, (0.15, 0.12, 0.05), (Rw[0], Rw[1], N), 'interior', part, seg=(4, 3), e=0.6)
    for a, w in ((0.12, 0.04), (math.pi - 0.12, 0.04), (-math.pi / 2, 0.05)):
        d = Rw[0] * math.cos(a) + Rw[1] * math.sin(a)
        p0, p1 = sc - N * 0.014 + d * 0.05, sc + d * rr * 0.97
        rbox(M, (p0 + p1) / 2, (w, (p1 - p0).length, 0.016), (d.cross(N).normalized(), d, N), 'chrome' if a > -1 else 'trim', part, seg=(3, 2), e=0.35)
    spin(M, sc + N * 0.013, N, [(0, 0.02), (0.003, 0.018), (0.004, 0)], 10, ['chrome'] * 2, part, both=False)
    cyl(M, sc - N * 0.03, sc - N * 0.3, 0.035, 8, 'trim', part, caps=False)
    for sx in (1, -1):
        tube(M, [sc - N * 0.06, sc - N * 0.05 + Rw[0] * sx * 0.13 + Rw[1] * 0.02], 0.007, 4, 'trim', part)
    for x, w in ((xs - 0.03, 0.09), (xs - 0.17, 0.055)):  # pedals
        rbox(M, (x, yb1 - 0.12, zfl + 0.13), (w, 0.07, 0.02), (Vector((1, 0, 0)), Vector((0, -0.5, 0.86)), Vector((0, 0.86, 0.5))), 'trim', part, seg=(2, 2), e=0.3)
    # rear-view mirror
    if not S.get('cargo') or True:
        p, n = B.green.at(0.0, B.gh * 0.76)
        rbox(M, p - n * 0.075 + Vector((0, 0, -0.01)), (0.22, 0.055, 0.03), (Vector((-1, 0, 0)), Vector((0, 0, 1)), Vector((0, 1, 0))), 'trim', part, seg=(4, 2), e=0.5, front_m='chrome')
    # floor and side walls, with the wheel wells boxed in
    yb = yc - 0.05
    while B.xo(yb) < hwi + 0.06 and yb > yD:
        yb -= 0.01
    Ra = S['r'] + S.get('arch_gap', 0.055)
    zb2 = min(B.s_belt(y_of(S, t)) for t in (C['a'], 0.5, min(0.93, t_of(S, yb)))) - 0.012
    y00 = min(ya, yb1 - 0.3)
    wells = []
    for ta in axles(S):
        w0, w1, tp = y_of(S, ta) - Ra - 0.01, y_of(S, ta) + Ra + 0.01, S['r'] + Ra + 0.01
        xi = min(well_x(S, ta), hwi - 0.02)
        if w1 > y00 and w0 < yb and tp > zfl + 0.01 and xi < hwi:
            wells.append((max(y00, w0), min(yb, w1), min(tp, zb2), xi))
    cuts = sorted({y00, yb} | {y for w in wells for y in w[:2]})
    well_at = lambda y: next((w for w in wells if w[0] <= y < w[1]), None)
    V = lambda x, y, z: M.vert((x, y, z))
    for a, b in zip(cuts, cuts[1:]):
        w = well_at((a + b) / 2)
        xf_ = w[3] if w else hwi
        M.face([V(-xf_, a, zfl), V(xf_, a, zfl), V(xf_, b, zfl), V(-xf_, b, zfl)], 'interior', part)
        for sx in M.sides():
            if w:
                xi, tp = sx * w[3], w[2]
                xw = sx * (hwi - 0.015)
                for q, inn in (([V(xi, a, tp), V(xw, a, tp), V(xw, b, tp), V(xi, b, tp)], sx > 0), ([V(xi, a, zfl), V(xi, b, zfl), V(xi, b, tp), V(xi, a, tp)], sx < 0)):
                    M.face(q if inn else q[::-1], 'interior', part)
                if a > y00 + 1e-6 and a == w[0]:
                    q = [V(xi, a, zfl), V(xi, a, tp), V(xw, a, tp), V(xw, a, zfl)]
                    M.face(q if sx < 0 else q[::-1], 'interior', part)
                if b < yb - 1e-6 and b == w[1]:
                    q = [V(xi, b, zfl), V(xw, b, zfl), V(xw, b, tp), V(xi, b, tp)]
                    M.face(q if sx < 0 else q[::-1], 'interior', part)
    q = [V(hwi, y00, zfl), V(-hwi, y00, zfl), V(-hwi + 0.05, y00 + 0.04, zt - 0.1), V(hwi - 0.05, y00 + 0.04, zt - 0.1)]
    M.face(q[::-1], 'interior', part)
    if not S.get('open') and not S.get('gate'):
        w = well_at(yb - 1e-6)
        x = w[3] if w else hwi
        zb_ = min(top(0.5, yb) - 0.05, zb2 + 0.08)
        q = [V(x, yb, zfl), V(-x, yb, zfl), V(-x, yb, zb_), V(x, yb, zb_)]
        M.face(q[::-1], 'interior', part)
    # the shelf behind the back seat (or the engine cover / the load floor)
    if not S.get('open'):
        y1 = (yRr if yRr is not None else yD) + 0.32 + math.sin(tilt) * 0.5
        if S.get('gate'):
            z = min(zfl + 0.28, hz - 0.02)
            y2 = L / 2 - 0.12
            xw = min(B.edge(y2), well_x(S, axles(S)[1])) - 0.03
            q = [V(xw, y1, z), V(xw, y2, z), V(-xw, y2, z), V(-xw, y1, z)]
            M.face(q, 'interior', part)
        elif yc - y1 > 0.08:
            y2 = B.yc - 0.03
            rows = []
            for y in (y1, lerp(y1, y2, 0.5), y2):
                xw = B.edge(y) - 0.05
                rows.append([(xw * k, y, min(top(xw * k, y), top(0, y2)) - 0.035) for k in (-1, -0.8, -0.4, 0, 0.4, 0.8, 1)])
            sweep(M, rows, 'interior', part)
    return seats


def door_cards(M, S, B):
    """the inside of each door (and of the body between the doors and the back window): a padded skin a little way in,
    joined to the panel's edge all round, with an armrest, a pull and a speaker"""
    em = Emit(M)
    for y0, y1, part, poly in S['_DR']:
        P = grow([(u, min(v, B.V0[-1])) for u, v in dense(poly, 0.2, True)], -0.012)
        P = [p for i, p in enumerate(P) if math.dist(p, P[i - 1]) > 0.004]
        n = len(P)
        dep = lambda v: 0.05 if v < B.V0[-1] - 0.05 else 0.05
        E_ = [(i, (i + 1) % n) for i in range(n)]
        us, vs = [p[0] for p in P], [p[1] for p in P]
        G = [(lerp(min(us), max(us), (i + 0.5) / 6), lerp(min(vs), max(vs), (j + 0.5) / 5)) for i in range(6) for j in range(5)]
        G = [g for g in G if inside(grow(P, -0.05), *g)]
        vo, _, fo = delaunay_2d_cdt([Vector(p) for p in P + G], E_, [], 1, 1e-5)[:3]
        k = object()
        q = []
        for p in vo:
            a, nn = B.wrap.at(p.x, p.y)
            edge = any(math.dist(p, x) < 1e-4 for x in P)
            q.append((a - nn * (0.03 if edge else 0.062), -nn))
        for f in fo:
            em.face([((k, i), *q[i]) for i in f], 'interior', part)
        for i in range(n):  # its edge out to the panel
            j = (i + 1) % n
            (a, na), (b, nb) = B.wrap.at(*P[i]), B.wrap.at(*P[j])
            o = (b - a).cross(na)
            em.face([((k, 'e', i, c), p, o) for c, p in enumerate((a - na * 0.012, b - nb * 0.012, b - nb * 0.03, a - na * 0.03))], 'interior', part)
        ym = (y0 + y1) / 2
        s = B.s_of_y(ym)
        z = lerp(B.knots(s)[5][4], B.knots(s)[5][6], 0.75)
        a, nn = B.wrap.at(s, B.v_of(s, z))
        L_ = min(0.5, (y1 - y0) * 0.55)
        for sx in M.sides():
            c = a - nn * 0.09
            pt = part if sx > 0 else SWAP[part]
            c = c if sx > 0 else flipx(c)
            rbox(M, c, (0.075, 0.055, L_), RF, 'interior', pt, seg=(3, 3), e=0.5)
            rbox(M, c + Vector((sx * 0.012, -L_ * 0.3, 0.11)), (0.03, 0.022, 0.1), RF, 'chrome', pt, seg=(2, 2), e=0.5)
            sp = Vector((c.x + sx * 0.012, y0 + 0.2, c.z - 0.2))
            if y1 - y0 > 0.7:
                spin(M, sp, (-sx, 0, 0), [(-0.02, 0.075), (0.012, 0.072), (0.006, 0.0)], 14, ['trim'] * 2, pt, both=False)


def liners(M, S, B, lo):
    """dark wheel wells: always a little under the skin (Dain, 2026-12-19: "the bucket around the wheel pokes through")"""
    Ra = S['r'] + S.get('arch_gap', 0.055)
    n = 6 if lo else 16
    for ta in axles(S):
        yc = y_of(S, ta)
        xi = well_x(S, ta)
        for sx in M.sides():
            o, i_ = [], []
            for k in range(n + 1):
                a = math.radians(-104 + 208 * k / n)
                y, z = yc + math.sin(a) * (Ra + 0.004), S['r'] + math.cos(a) * (Ra + 0.004)
                z = max(z, 0.12)
                w = B.wpos(B.s_of_y(y), B.v_of(B.s_of_y(y), z)).x - 0.03
                cap = lambda x: min(z, B.H(min(x, B.edge(y)), y) - 0.02 - 0.25 * max(0, x - B.edge(y)))
                o.append(M.vert((sx * w, y, cap(w))))
                i_.append(M.vert((sx * xi, y, cap(xi))))
            for k in range(n):
                f = [o[k], o[k + 1], i_[k + 1], i_[k]]
                M.face(f if sx > 0 else f[::-1], 'tire', 'body')
            c = M.vert((sx * xi, yc, S['r'] - 0.05))
            for k in range(n):
                f = [i_[k], i_[k + 1], c]
                M.face(f if sx < 0 else f[::-1], 'tire', 'body')


def fit(M, S, B, x, out):
    """what goes into the holes: lamp units, grille bars, tail lamp lenses"""
    st, W = B.st, B.wrap
    P2 = lambda pts, rear=False: B.W2(pts, rear)
    PL = lambda pts: B.W2(pts, False, True)
    k = x[0]
    if k == 'round':
        _, s, z, r = x
        p, n = W.at(s, B.v_of(s, z))
        a = (n * 0.35 + Vector((0, -1, 0))).normalized()
        spin(M, p - a * 0.012, a, [(-0.02, r * 1.12), (0.012, r * 1.12), (0.018, r * 1.06), (0.014, r * 0.98), (0.002, r * 0.95)], 24, ['chrome'] * 4, 'body')
        spin(M, p - a * 0.012, a, [(0.002, r * 0.95), (0.012, r * 0.72), (0.018, r * 0.4), (0.02, 0)], 24, ['lamp_head'] * 3, 'body')
    elif k == 'sealed':  # a rectangular glass lamp in a bright bezel
        _, pts, poly = x
        c = [sum(p[i] for p in pts) / 4 for i in (0, 1)]
        for i in range(st.get('sealn', 2)):
            u0, u1 = i / st.get('sealn', 2), (i + 1) / st.get('sealn', 2)
            q = [(lerp(lerp(pts[0][0], pts[1][0], u), lerp(pts[3][0], pts[2][0], u), v), lerp(lerp(pts[0][1], pts[1][1], u), lerp(pts[3][1], pts[2][1], u), v)) for u, v in ((u0 + 0.03, 0.08), (u1 - 0.03, 0.08), (u1 - 0.03, 0.92), (u0 + 0.03, 0.92))]
            pillow(M, B, P2(q), 'lamp_head', 'body', -0.008, 0.006)
    elif k == 'unit':
        _, pts, poly = x
        n = S['head'].get('proj', 2)
        s0, s1 = min(p[0] for p in pts), max(p[0] for p in pts)
        def mid(s):
            zz = []
            for i in range(len(pts)):
                a, b = pts[i], pts[(i + 1) % len(pts)]
                if min(a[0], b[0]) - 1e-9 <= s <= max(a[0], b[0]) + 1e-9 and abs(a[0] - b[0]) > 1e-6:
                    zz.append(lerp(a[1], b[1], (s - a[0]) / (b[0] - a[0])))
            return min(zz), max(zz)
        for i in range(n):
            s = lerp(s0, s1, st.get('pj0', 0.17) + i * st.get('pjd', 0.27))
            z0, z1 = mid(s)
            r = min(0.047, (z1 - z0) * 0.36)
            p, nn = W.at(s, B.v_of(s, lerp(z0, z1, 0.52)))
            a = (nn * 0.45 + Vector((0, -1, 0))).normalized()
            c = p - nn * 0.05
            spin(M, c, a, [(-0.01, r * 1.12), (0.03, r * 1.12), (0.034, r * 1.05), (0.032, r * 0.94), (0.016, r * 0.8)], 18, ['chrome', 'chrome', 'chrome', 'trim'], 'body')
            spin(M, c, a, [(0.014, r * 0.8), (0.026, r * 0.66), (0.034, r * 0.36), (0.037, 0)], 16, ['lamp_head'] * 3, 'body')
        # a chrome wing behind the projectors, the running light round the bottom and outer edge
        ins = grow(rounded(pts, 0.022, 3), -0.013)
        m = max(range(len(ins)), key=lambda i: ins[i][0] - abs(ins[i][1] - pts[2][1]))
        j0 = min(range(len(ins)), key=lambda i: math.dist(ins[i], pts[0]))
        j1 = min(range(len(ins)), key=lambda i: math.dist(ins[i], pts[2]))
        path = [ins[(j0 + i) % len(ins)] for i in range((j1 - j0) % len(ins) + 1)]
        if S['head'].get('drl', True) and len(path) > 2:
            ribbon(M, W, PL(dense(path, 0.05)), 0.011, -0.008, -0.05, 'lamp_drl', 'body')
        s = lerp(s0, s1, 0.86)
        z0, z1 = mid(s)
        ribbon(M, W, PL([(lerp(s0, s1, 0.72 + i * 0.05), lerp(*mid(lerp(s0, s1, 0.72 + i * 0.05)), 0.7)) for i in range(5)]), max(0.01, (z1 - z0) * 0.2), -0.02, -0.05, 'lamp_amber', 'body')
        ribbon(M, W, PL([(lerp(s0, s1, 0.08 + i * 0.1), lerp(*mid(lerp(s0, s1, 0.08 + i * 0.1)), 0.93)) for i in range(9)]), 0.012, -0.022, -0.05, 'chrome', 'body')
    elif k in 'GI':
        _, P, poly, g, part = x
        big = S['L'] > 5.6 or S.get('heavy')
        zs = [p[1] for p in P]
        z0, z1 = min(zs), max(zs)
        def wid(z):
            q = [p for p in P]
            if z <= q[0][1]:
                return q[0][0]
            for a, b in zip(q, q[1:]):
                if min(a[1], b[1]) <= z <= max(a[1], b[1]) and abs(a[1] - b[1]) > 1e-6:
                    return lerp(a[0], b[0], (z - a[1]) / (b[1] - a[1]))
            return q[-1][0]
        style = st.get('grillS' if k == 'G' else 'intakeS') or ('mesh' if k == 'I' else 'bars')
        bm = g.get('bar_m', 'chrome') if k == 'G' else 'trim'
        if style == 'bars':
            nb, dp, nq = g.get('bars', 3), -g.get('deep', 0.05), 4 if big else 6
            barx = B.s_of_x(g['barx']) if g.get('barx') else 9
            for i in range(nb):
                z = lerp(z0, z1, (i + 1) / (nb + 1))
                w = min(wid(z) - 0.004, barx)
                ribbon(M, W, PL([(lerp(-w, w, q / nq), z) for q in range(nq + 1)]), st.get('barw', 0.02), -0.01, dp, bm, part, both=False)
            nv = max(4, int(max(wid(z0), wid(z1)) / (0.1 if big else 0.06)))
            for i in range(nv):
                s = lerp(0.03, min(barx, max(p[0] for p in P) - 0.03), i / (nv - 1))
                za = z0 + 0.004
                ribbon(M, W, PL([(s, lerp(za, z1 - 0.004, q)) for q in range(2)] if big else [(s, lerp(za, z1 - 0.004, q / 2)) for q in range(3)]), 0.008, -0.026, dp, 'trim', part)
        elif style == 'vert':
            nv = g.get('slats', 11)
            for i in range(nv):
                s = max(p[0] for p in P) * (i + 0.5) / nv
                if s < max(p[0] for p in P) - 0.015:
                    ribbon(M, W, PL([(s, lerp(z0 + 0.004, z1 - 0.004, q / 3)) for q in range(4)]), 0.012, -0.008, -0.05, bm, part)
        elif style == 'mesh':  # a lattice of slanting bars, cut to the outline
            stp, sm = 0.075 if big else 0.055, max(p[0] for p in P)
            split = k == 'I' and st.get('split')
            full = grow(P if split else P + [(-a, z) for a, z in P[::-1]], -0.004)
            hgt = z1 - z0
            for dr in (1, -1):
                i = -int(sm / stp) - 8
                while i * stp < sm + hgt:
                    a = i * stp
                    q = []
                    for j in range(9):
                        z = lerp(z0 + 0.003, z1 - 0.003, j / 8)
                        s = a + dr * (z - z0) * 0.9
                        if inside(full, s, z):
                            q.append((s, z))
                    if len(q) > 1:
                        ribbon(M, W, PL([q[0], q[len(q) // 2], q[-1]] if len(q) > 2 else q), 0.007, -0.022 if dr > 0 else -0.0235, -0.034, 'trim', part, both=bool(split))
                    i += 1
        sur = g.get('surround', 'chrome') if k == 'G' else st.get('intakeR')
        if sur and st.get('ring', True):
            full = P + [(-a, z) for a, z in P[::-1]]
            ribbon(M, W, P2(dense(grow(rounded(full, st.get('gr', 0.03), 3), 0.002), 0.3 if big else 0.09, True)), st.get('ringw', 0.014), 0.005, -0.02, sur, part, closed=True, both=False)
        if k == 'G' and st.get('badge', True):
            z = st.get('badgez') or lerp(z0, z1, 0.5)
            p, n = W.at(0, B.v_of(0, z))
            emblem(M, p - n * 0.008, n, part, 1.25)
    elif k == 'vent':
        _, P, part = x
        a, b = lerp(P[0][0], P[3][0], 0.5), lerp(P[1][0], P[2][0], 0.5)
        z0, z1 = max(P[0][1], P[1][1]), min(P[3][1], P[2][1])
        for i in range(2):
            z = lerp(z0, z1, (i + 1) / 3)
            ribbon(M, W, B.WY([(y_of(S, lerp(a, b, q / 4)), z) for q in range(5)]), 0.012, -0.018, -0.05, 'trim', part)
    elif k == 'fog':
        _, s, z = x
        p, n = W.at(s, B.v_of(s, z))
        a = (n * 0.4 + Vector((0, -1, 0))).normalized()
        spin(M, p - n * 0.03, a, [(-0.005, 0.034), (0.02, 0.034), (0.022, 0.03), (0.012, 0.027)], 14, ['chrome', 'chrome', 'chrome'], 'bumpF')
        spin(M, p - n * 0.03, a, [(0.012, 0.027), (0.018, 0.016), (0.02, 0)], 14, ['lamp_head'] * 2, 'bumpF')
    elif k == 'panel':
        _, tp, half, rl = x
        part, z0, z1 = tp['part'], min(p[1] for p in half), max(p[1] for p in half)
        w = min(p[0] for p in half)
        for i in range(tp.get('slats', 0)):
            z = lerp(z0, z1, (i + 1) / (tp['slats'] + 1))
            ribbon(M, W, B.W2([(lerp(-w, w, q / 8), z) for q in range(9)], True, True), 0.012, -0.012, -0.028, 'trim', part, both=False)
        for s, z, r in rl:
            p, n = W.at(B.ST - s, B.v_of(B.ST - s, z))
            c = p - n * 0.03
            spin(M, c, n, [(0.0, r), (0.026, r), (0.031, r * 0.95), (0.026, r * 0.89), (0.012, r * 0.86)], 24, ['steel'] * 4, part)
            spin(M, c, n, [(0.012, r * 0.86), (0.022, r * 0.7), (0.027, r * 0.42)], 24, ['lamp_tail'] * 2, part)
            spin(M, c, n, [(0.027, r * 0.42), (0.021, r * 0.38), (0.024, 0)], 18, ['trim', 'lamp_tail'], part)
        for a, b, z0, z1 in tp.get('rev') or []:
            a, b = (B.s_of_x(q, True) for q in (a, b))
            pillow(M, B, B.W2(rounded([(a, z0), (b, z0), (b, z1), (a, z1)], 0.008, 2), True), 'lamp_rev', part, -0.012, 0.004)
    elif k == 'tail':
        _, pts, poly, inlid = x
        s0, s1, zz = min(p[0] for p in pts), max(p[0] for p in pts), [p[1] for p in pts]
        cut = None
        wl = None
        if inlid:
            hwr = B.X[B.iside[1]]
            wl = S['_wt']
        spans = [(s0, s1, 'body')] if not inlid else [(s0, wl - 0.006, 'trunk'), (wl + 0.006, s1, 'body')]
        def at(s):
            q = []
            for i in range(len(pts)):
                a, b = pts[i], pts[(i + 1) % len(pts)]
                if min(a[0], b[0]) - 1e-9 <= s <= max(a[0], b[0]) + 1e-9 and abs(a[0] - b[0]) > 1e-6:
                    q.append(lerp(a[1], b[1], (s - a[0]) / (b[0] - a[0])))
            return min(q), max(q)
        def pane(a, b, f0, f1, m, part, hi=-0.004, bow=0.0):
            nn = max(2, int((b - a) / 0.07))
            lo_, up = [], []
            for i in range(nn + 1):
                s = lerp(a, b, i / nn)
                z0, z1 = at(s)
                lo_.append((s, lerp(z0, z1, f0)))
                up.append((s, lerp(z0, z1, f1)))
            pillow(M, B, P2(rounded(lo_ + up[::-1], [0.012 if i in (0, nn, nn + 1, 2 * nn + 1) else 0 for i in range(2 * nn + 2)], 2), True), m, part, hi, 0.004)
        h = min(zz[2], zz[3]) - max(zz[0], zz[1])
        for a, b, part in spans:
            if b - a < 0.03:
                continue
            e = 0.008
            if h > 0.085 and b - a > 0.16:
                f = 0.42
                pane(a + e, b - e, f + 0.03, 0.95, 'lamp_tail', part)
                c = lerp(a, b, 0.4) if part == spans[0][2] else a + e
                if part == spans[0][2]:
                    d = min(c, a + e + 0.12)
                    pane(a + e, d - 0.005, 0.06, f, 'lamp_rev', part)
                    c = d
                pane(c + 0.005, b - e, 0.06, f, 'lamp_tail', part)
            elif h > 0.05 and part == spans[0][2] and b - a > 0.2:
                c = min(lerp(a, b, 0.4), a + 0.13)
                pane(a + e, c, 0.08, 0.36, 'lamp_rev', part)
                pane(a + e, c, 0.42, 0.92, 'lamp_tail', part)
                pane(c + 0.006, b - e, 0.08, 0.92, 'lamp_tail', part)
            else:
                pane(a + e, b - e, 0.1, 0.9, 'lamp_tail', part)


def emblem(M, c, n, part, k=1.0):
    """the maker's mark: a bold V, bevelled, in chrome (the game's own)"""
    R = (Vector((0, 0, 1)).cross(n).normalized(), None, n)
    R = (R[0], n.cross(R[0]).normalized(), n)
    at = lambda x, y, h: c + R[0] * (x * k) + R[1] * (y * k) + n * h
    low, up, mid = [(0.0, -0.045), (0.03, 0.0), (0.056, 0.036)], [(0.0, -0.004), (0.013, 0.015), (0.028, 0.036)], [(0.0, -0.025), (0.0215, 0.0075), (0.042, 0.036)]
    P = [None, None, low[2], up[2]]
    for sg in (1, -1):
        for q, w in ((low, -1), (up, 1)):
            for i in range(2):
                a, b, d, e = q[i], q[i + 1], mid[i + 1], mid[i]
                t = Vector((b[0] - a[0], b[1] - a[1])).normalized()
                nn = (n * 0.8 + (R[0] * (t.y * -w * sg) + R[1] * (t.x * w)) * 0.6).normalized()
                M.nface([(at(sg * x, y, h), nn) for (x, y), h in ((a, 0.012), (b, 0.012), (d, 0.021), (e, 0.021))], 'chrome', part)
                o = (nn - n * nn.dot(n)).normalized()
                M.nface([(at(sg * x, y, h), o) for (x, y), h in ((a, 0.012), (b, 0.012), (b, -0.03), (a, -0.03))], 'chrome', part)
        M.nface([(at(sg * x, y, h), R[0] * sg) for (x, y), h in ((P[2], 0.012), (P[3], 0.012), (P[3], -0.03), (P[2], -0.03))], 'chrome', part)
        M.nface([(at(sg * x, y, h), (n + R[0] * sg).normalized()) for (x, y), h in ((P[2], 0.012), (P[3], 0.012), (mid[2], 0.021))], 'chrome', part)


def pillow(M, B, poly, m, part, hi, r, both=True):
    """a lens: an outline's worth of surface at height hi, its edge rounded over and carried down into the housing"""
    W, em, ky = B.wrap, Emit(M), object()
    n = len(poly)
    inn = grow(poly, -r)
    P0, P1 = [W.at(*p) for p in poly], [W.at(*p) for p in inn]
    x0, x1, y0, y1 = min(p[0] for p in inn), max(p[0] for p in inn), min(p[1] for p in inn), max(p[1] for p in inn)
    ins = [(lerp(x0, x1, (i + 0.5) / k0), lerp(y0, y1, (j + 0.5) / k1)) for k0, k1 in [(max(1, round((x1 - x0) / 0.05)), max(1, round((y1 - y0) / 0.07)))] for i in range(k0) for j in range(k1)]
    core = grow(inn, -0.012)
    vs = delaunay_2d_cdt([Vector(p) for p in inn + [p for p in ins if inside(core, *p)]], [(i, (i + 1) % n) for i in range(n)], [], 1, 1e-6)
    pts, fs = vs[0], vs[2]
    def k(p):
        a, nn = W.at(p.x, p.y)
        return ((ky, 1, round(p.x, 4), round(p.y, 4)), a + nn * hi, nn)
    for f in fs:
        em.face([k(pts[i]) for i in f], m, part, both)
    for i in range(n):
        j = (i + 1) % n
        q = []
        for a in (i, j):
            (p0, n0), (p1, n1) = P0[a], P1[a]
            o = p0 - p1
            o = o.normalized() if o.length > 1e-7 else n0
            q.append((((ky, 1, round(inn[a][0], 4), round(inn[a][1], 4)), p1 + n1 * hi, n1), ((ky, 2, a), p0 + n0 * (hi - r), o), ((ky, 3, a), p0 + n0 * (hi - 0.02), o)))
        em.face([q[0][0], q[1][0], q[1][1], q[0][1]], m, part, both)
        em.face([q[0][1], q[1][1], q[1][2], q[0][2]], m, part, both)
