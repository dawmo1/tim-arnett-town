# Aircraft shapes for planes.py and military.py: fuselages, aerofoil surfaces with real sections, control surface lines,
# oleo legs and wheels. Those two files run cars.py's toolkit (Mesh, skin, pod, spin, tube...) up to its build section
# and then this. Their objects aren't mirrored by the game, so whole() writes both halves out.
import bmesh
_ROOT = os.environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/')


def whole(M):
    """write the mirrored half out (the cars' files store one half; these models are cloned as they are)"""
    for i in [k for k, t in enumerate(M.tw) if t]:
        f = []
        for q in M.f[i][::-1]:
            x, y, z = M.v[q]
            j = M.vert((-x, y, z))
            if q in M.vn:
                n = M.vn[q]
                M.vn[j] = Vector((-n[0], n[1], n[2]))
            f.append(j)
        M.f.append(f)
        M.m.append(M.m[i])
        M.p.append(M.p[i])
        M.uv.append(M.uv[i][::-1] if M.uv[i] else None)
        M.tw.append(False)
        M.tw[i] = False
    return M


def out_obj(M, name, part='body', origin=(0, 0, 0), parent=None, at=None, sharp=35):
    """the finished object: its origin at `origin` (model space), placed there under `parent`"""
    whole(M)
    o = M.build(name, part, pivot=origin, sharp=sharp)
    bm = bmesh.new()  # corners split only by the mirroring are one again
    bm.from_mesh(o.data)
    bm.to_mesh(o.data)
    bm.free()
    if parent:
        o.parent = parent
    o.location = at if at is not None else origin
    return o


FOIL = [(1.0, 0.0), (0.82, 0.32), (0.6, 0.72), (0.4, 0.98), (0.25, 1.0), (0.13, 0.82), (0.05, 0.52), (0.012, 0.25), (0.0, 0.0),
        (0.012, -0.2), (0.05, -0.36), (0.13, -0.52), (0.25, -0.62), (0.4, -0.6), (0.6, -0.42), (0.82, -0.18)]
FOIL_LO = [(1.0, 0.0), (0.4, 0.95), (0.05, 0.5), (0.0, 0.0), (0.05, -0.35), (0.4, -0.55)]


class Foil:
    """a wing, tail or fin: secs = [(leading edge point, trailing edge point, thickness)], root to tip. up: which way the
    thickness goes. sym: the same above and below (tails, fins). m: a material or m(t 0..1 along, x 0..1 back) -> material"""
    def __init__(s, M, secs, m, up=(0, 0, 1), part='body', sym=False, tip=0.5, steps=None):
        s.secs, s.up, s.sym = [(Vector(a), Vector(b), h) for a, b, h in secs], Vector(up), sym
        q = FOIL_LO if M.lo else FOIL
        if sym:
            q = [(x, (1 if z > 0 else -1 if z < 0 else 0) * abs(curve([(0, 0), (0.012, 0.23), (0.05, 0.46), (0.13, 0.72), (0.3, 0.9), (0.45, 0.85), (0.6, 0.62), (0.82, 0.28), (1, 0)], x))) for x, z in q]
        s.q = q
        N = len(secs) - 1
        k = 1 if M.lo else steps or 4
        ts = [i / k for i in range(N * k + 1)]
        rows = [s.row(t) for t in ts]
        if not M.lo:  # a rounded tip
            a, b, h = s.at(N)
            out = (s.at(N)[0] - s.at(N - 0.02)[0]).normalized()
            for f, r in ((0.5, 0.86), (0.85, 0.5), (1.0, 0.0)):
                rows.append([a.lerp(b, lerp(0.35, x, lerp(1, 0.9, f)) if x < 0.35 else lerp(0.35, x, lerp(1, 0.94, f))) + s.up * (z * h / 2 * r) + out * (h * tip * f) for x, z in s.q])
        ts += [N, N, N]
        n = len(s.q)
        mm = (lambda i, j: m(ts[i] / N, (s.q[j][0] + s.q[(j + 1) % n][0]) / 2)) if callable(m) else m
        skin(M, rows, mm, part, close=True, cut=(0,))
        if M.lo:
            for r in (rows[0], rows[-1]):
                M.face([M.vert(p) for p in r], m if not callable(m) else m(1, 0.5), part)

    def at(s, t):
        i = min(len(s.secs) - 2, max(0, int(t)))
        f = t - i
        A, B = s.secs[i], s.secs[i + 1]
        return A[0].lerp(B[0], f), A[1].lerp(B[1], f), lerp(A[2], B[2], f)

    def row(s, t):
        a, b, h = s.at(t)
        return [a.lerp(b, x) + s.up * (z * h / 2) for x, z in s.q]

    def P(s, t, x, side=1, d=0.0):
        """a point on the skin: t along (0..sections), x back from the leading edge, side 1 upper / -1 lower, d off it"""
        a, b, h = s.at(t)
        q = sorted([(X, abs(z)) for X, z in s.q if (z >= 0 if side > 0 else z <= 0)])
        z = 0.0
        for (x0, z0), (x1, z1) in zip(q, q[1:]):
            if x0 <= x <= x1:
                z = lerp(z0, z1, (x - x0) / max(1e-9, x1 - x0))
        return a.lerp(b, x) + s.up * (side * (z * h / 2 + d))

    def line(s, M, a, b, w=0.012, m='pl_dark', sides=(1, -1), part='body', d=0.0035):
        """a thin dark line on the skin from (t, x) to (t, x): hinge lines, panel joints"""
        if M.lo:
            return
        for sd in sides:
            n = 8
            pts = [s.P(lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n), sd, d) for k in range(n + 1)]
            c = (pts[-1] - pts[0]).cross(s.up).normalized() * (w / 2)
            for p, q in zip(pts, pts[1:]):
                M.nface([(v, s.up * sd) for v in (p - c, q - c, q + c, p + c)], m, part)


class Fuse:
    """a fuselage from stations dict(y, w half width, zb belly, zs window sill, zw window top, zt roof, e corner roundness):
    a half ring of named points, so a window is whole cells of the skin. cell(i, j) -> material; j: 0-5 belly and side up to
    the stripe, 6 stripe, 7 up to the sill, 8 the window band, 9-12 the roof"""
    def __init__(s, M, sts, m, stripe=(0.5, 0.62), part='body', steps=3, breaks=(), caps=(None, None)):
        s.sts, s.stripe = sts, stripe
        keys = ('y', 'w', 'zb', 'zs', 'zw', 'zt', 'ww', 'e')
        F = {k: [(i, q.get(k, q['w'] * 0.96 if k == 'ww' else 0.62)) for i, q in enumerate(sts)] for k in keys}
        s.g = lambda t: {k: curve(F[k], t) for k in keys}
        N = len(sts) - 1
        steps = 1 if M.lo else steps
        s.ts = [i / steps for i in range(N * steps + 1)]
        rows = [s.ring(t) for t in s.ts]
        s.rows = rows
        mm = lambda i, j: m((s.ts[i] + s.ts[min(i + 1, len(s.ts) - 1)]) / 2, j)
        for sx in M.sides():
            skin(M, rows, mm, part, out=lambda p: Vector((p.x + 1e-3, 0, p.z - s.zmid(p.y))), rcut=[k * steps for k in breaks], cut=())
        for r, sg, c in ((rows[0], -1, caps[0]), (rows[-1], 1, caps[1])):
            if c:
                M.nface([(p, (0, sg, 0)) for p in [*r, *[Vector((-p.x, p.y, p.z)) for p in r[-2:0:-1]]]], c, part)

    def zmid(s, y):
        a = s.sts
        k = min(range(len(a)), key=lambda i: abs(a[i]['y'] - y))
        return (a[k]['zb'] + a[k]['zt']) / 2

    def ring(s, t):
        g = s.g(t)
        w, zb, zs, zw, zt, ww, e, y = (g[k] for k in ('w', 'zb', 'zs', 'zw', 'zt', 'ww', 'e', 'y'))
        zm = lerp(zb, zs, 0.42)
        r = []
        for k in range(5):  # belly
            c, z = sq(-math.pi / 2 + math.pi / 2 * k / 4, e)
            r.append(Vector((c * w if k else 0, y, zm + z * (zm - zb))))
        for f in (*s.stripe, 1.0):
            r.append(Vector((w * (1 - 0.02 * f), y, lerp(zb, zs, max(0.44, f)))))
        r.append(Vector((ww, y, zw)))
        for k in range(1, 5):
            c, z = sq(math.pi / 2 * k / 4, e * 1.05)
            r.append(Vector((max(0, c) * ww if k < 4 else 0, y, zw + z * (zt - zw))))
        return r


def ring_line(M, F, t, w=0.01, m='pl_dark', j0=0, j1=12, d=0.004, part='body'):
    """a panel joint round a fuselage at station t"""
    if M.lo:
        return
    r = F.ring(t)
    L = [Vector(p) for p in r[j0:j1 + 1]]
    for sx in M.sides():
        for k in range(len(L) - 1):
            e = L[k + 1] - L[k]
            n = Vector((e.z, 0, -e.x))
            n = n.normalized() if n.length > 1e-6 else Vector((1, 0, 0))
            if n.x * (L[k].x + 1e-3) + n.z * (L[k].z - F.zmid(L[k].y)) < 0:
                n = -n
            M.nface([(L[k] + n * d + Vector((0, -w / 2, 0)), n), (L[k + 1] + n * d + Vector((0, -w / 2, 0)), n), (L[k + 1] + n * d + Vector((0, w / 2, 0)), n), (L[k] + n * d + Vector((0, w / 2, 0)), n)], m, part)


def tyre(M, c, r, w, hub, tyre_m='pl_black', part='body', both=True, n=26):
    """a wheel on an axle along X: tyre with a rounded shoulder and two grooves, a dished hub with a cap"""
    c = Vector(c)
    if M.lo:
        return cyl(M, c - Vector((w / 2, 0, 0)), c + Vector((w / 2, 0, 0)), r, 10, tyre_m, part)
    h = w / 2
    p = [(h * 0.72, r * 0.58), (h * 0.96, r * 0.66), (h, r * 0.8), (h * 0.86, r * 0.94), (h * 0.5, r), (h * 0.42, r), (h * 0.4, r * 0.975), (h * 0.28, r * 0.975), (h * 0.26, r)]
    spin(M, c, (1, 0, 0), [(-x, q) for x, q in p] + [(x, q) for x, q in p[::-1]], n, [tyre_m] * (len(p) * 2 - 1), part, both=both)
    for sd in (1, -1):
        spin(M, c, (sd, 0, 0), [(h * 0.72, r * 0.6), (h * 0.8, r * 0.57), (h * 0.62, r * 0.5), (h * 0.5, r * 0.3), (h * 0.8, r * 0.26), (h * 0.86, r * 0.2), (h * 0.86, 0)], 18, [hub] * 6, part, both=both)


def prop_blades(M, n, r0, R, w, m='pl_black', tip='pl_white', part='body', th=0.03):
    """propeller blades in the XZ plane, wide past the middle and twisted, with painted tips"""
    for k in range(n):
        a = 2 * math.pi * k / n
        u, v = Vector((math.cos(a), 0, math.sin(a))), Vector((-math.sin(a), 0, math.cos(a)))
        rows, K = [], 10
        for i in range(K + 1):
            t = i / K
            r, c = lerp(r0, R, t), w * curve([(0, 0.55), (0.35, 0.95), (0.6, 1.0), (0.85, 0.85), (0.97, 0.6), (1, 0.3)], t)
            b = math.radians(lerp(48, 14, t))
            q = [(-0.4, 0), (-0.3, 0.7), (0, 1), (0.3, 0.55), (0.6, 0), (0.2, -0.25), (-0.2, -0.3)]
            h = th * (1 - 0.7 * t)
            rows.append([u * r + (v * math.cos(b) + Vector((0, 1, 0)) * math.sin(b)) * (x * c) + (Vector((0, -1, 0)) * math.cos(b) + v * math.sin(b)) * (z * h) for x, z in q])
        skin(M, rows, lambda i, j: tip if i >= K - 2 else m, part, close=True, cut=(0, 4))


def block(M, A, B, m, part='body', b=0.02, cap_m=None, caps=(True, True)):
    """an armour plate or box between two loops of corners (the same count, convex), its edges and corners taken off by b"""
    A, B = [Vector(p) for p in A], [Vector(p) for p in B]
    n, ca, cb = len(A), sum(A, Vector()) / len(A), sum(B, Vector()) / len(B)
    mid = (ca + cb) / 2
    def nrm(q):
        g = Vector()
        for i in range(1, len(q) - 1):
            g += (q[i] - q[0]).cross(q[i + 1] - q[0])
        g = g.normalized()
        return g if g.dot(sum(q, Vector()) / len(q) - mid) > 0 else -g
    N = [nrm([A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]]) for k in range(n)]
    NA, NB = nrm(A), nrm(B)
    if M.lo:
        for k in range(n):
            M.nface([(p, N[k]) for p in (A[k], A[(k + 1) % n], B[(k + 1) % n], B[k])], m, part)
        for q, nn, c in ((A, NA, caps[0]), (B, NB, caps[1])):
            if c:
                M.nface([(p, nn) for p in q], cap_m or m, part)
        return
    d = lambda p, q: (q - p).normalized() * min(b, (q - p).length * 0.4)
    # each side's own corners, set in from its edges
    S = [(A[k] + d(A[k], A[(k + 1) % n]) + d(A[k], B[k]), A[(k + 1) % n] + d(A[(k + 1) % n], A[k]) + d(A[(k + 1) % n], B[(k + 1) % n]),
          B[(k + 1) % n] + d(B[(k + 1) % n], B[k]) + d(B[(k + 1) % n], A[(k + 1) % n]), B[k] + d(B[k], B[(k + 1) % n]) + d(B[k], A[k])) for k in range(n)]
    C = [[L[k] + d(L[k], L[(k + 1) % n]) + d(L[k], L[k - 1]) for k in range(n)] for L in (A, B)]
    for k in range(n):
        j = (k + 1) % n
        M.nface([(p, N[k]) for p in S[k]], m, part)
        M.nface([(S[k][1], N[k]), (S[j][0], N[j]), (S[j][3], N[j]), (S[k][2], N[k])], m, part)
        for L, nn, c, (e, f) in ((C[0], NA, caps[0], (0, 1)), (C[1], NB, caps[1], (3, 2))):
            if c:
                M.nface([(S[k][e], N[k]), (S[k][f], N[k]), (L[j], nn), (L[k], nn)], m, part)
                M.nface([(S[k][f], N[k]), (S[j][e], N[j]), (L[j], nn)], m, part)
    for L, nn, c in ((C[0], NA, caps[0]), (C[1], NB, caps[1])):
        if c:
            M.nface([(p, nn) for p in L], cap_m or m, part)


def cuboid(M, c, size, m, part='body', b=0.012, R=None):
    """a softened box, centre and size, optionally turned (R = its x, y, z directions)"""
    c = Vector(c)
    X, Y, Z = R or (Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))
    a, d, h = X * (size[0] / 2), Y * (size[1] / 2), Z * (size[2] / 2)
    q = [c - a - d, c + a - d, c + a + d, c - a + d]
    block(M, [p - h for p in q], [p + h for p in q], m, part, b)
