# Smooth shapes for everything that isn't a car body (run by cars.py): skins with true normals, pods (tanks, seats, cowls,
# fuselages), coach bodies with real window and door openings, bike parts.


def skin(M, P, m, part, close=False, cut=(), rcut=(), flip=False, out=None):
    """a smooth surface over a grid of points P[i][j]. m: a material or m(i, j) -> material (None leaves a hole).
    cut / rcut: columns / rows where the surface is creased. It faces away from the rows' middles, or `out` says which way"""
    P = [[Vector(p) for p in r] for r in P]
    nr, nc = len(P), len(P[0])
    J = lambda j: j % nc if close else max(0, min(nc - 1, j))
    I = lambda i: max(0, min(nr - 1, i))
    memo = {}
    def nrm(i, j, fi, fj):
        jj = J(j)
        a = (0 if fi == i else -1, 1 if fi == i else 0) if i in rcut else (-1, 1)
        b = (0 if fj == j else -1, 1 if fj == j else 0) if jj in cut or j in cut else (-1, 1)
        k = (i, jj, a, b)
        n = memo.get(k)
        if n is None:
            n = Vector()
            for q in (0, 1, -1, 2, -2):  # a tip has no width of its own: look at the row beside it
                ii = I(i + q)
                dv = P[ii][J(jj + b[1])] - P[ii][J(jj + b[0])]
                if dv.length > 1e-6:
                    du = P[I(i + a[1])][jj] - P[I(i + a[0])][jj]
                    n = du.cross(dv)
                    if n.length > 1e-12:
                        break
            n = memo[k] = n.normalized() if n.length > 1e-12 else Vector((0, 0, 1))
        return n
    mid = [sum(r, Vector()) / nc for r in P]
    s = 0.0
    for i in range(nr):
        for j in range(nc):
            s += nrm(i, j, min(i, nr - 2), j if close else min(j, nc - 2)).dot((P[i][j] - mid[i]) if out is None else Vector(out(P[i][j]) if callable(out) else out))
    sg = (1 if s > 0 else -1) * (-1 if flip else 1)
    for i in range(nr - 1):
        for j in range(nc if close else nc - 1):
            mm = m(i, j) if callable(m) else m
            if not mm:
                continue
            f = []
            for a, b in ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)):
                p = P[a][J(b)]
                if not any((p - q[0]).length < 1e-6 for q in f):
                    f.append((p, nrm(a, b, i, j) * sg))
            if len(f) > 2:
                M.nface(f, mm, part)


def sq(a, e):
    c, s = math.cos(a), math.sin(a)
    return (1 if c > 0 else -1) * abs(c) ** e, (1 if s > 0 else -1) * abs(s) ** e


def pod(M, st, m, part, n=22, steps=5, cap=(0.6, 0.6), along=False, cx=0.0, side=1):
    """a rounded solid along a spine. st: stations (y, z, half width, height above, depth below, squareness 1 = oval .. 0.3 = boxy).
    along: sections square to the spine (mudguards, shields), else upright. cap: how far each end bulges (x the half height).
    m: a material or m(t 0..1, a angle from the right, 90 up) -> material"""
    N = len(st)
    if M.lo:
        n, steps = max(6, n // 3), 1
    ks = [[(k, s[c] if c < len(s) else 0.7) for k, s in enumerate(st)] for c in range(6)]
    at = lambda t: [curve(k, t) for k in ks]
    ts = [k / steps for k in range((N - 1) * steps + 1)]
    rows, T = [], []
    def ring(t, f, push):
        y, z, w, u, d, e = at(t)
        a, b = at(max(0, t - 0.02)), at(min(N - 1, t + 0.02))
        g = Vector((0, b[0] - a[0], b[1] - a[1])).normalized()
        U = Vector((0, -g.z, g.y)) if along else Vector((0, 0, 1))
        if along and U.z < 0 and abs(U.z) > 0.999:
            U = -U
        r = []
        for k in range(n):
            q = 2 * math.pi * (k + 0.5) / n
            c, s = sq(q, e)
            r.append(Vector((cx + c * w * f * side, y, z)) + U * (s * (u if s > 0 else d) * f) + g * push)
        return r
    for end, t, sg in ((0, 0, -1), (1, N - 1, 1)):
        _, _, w, u, d, _ = at(t)
        L = cap[end] * min(w, (u + d) / 2)
        q = [(math.sin(a), math.cos(a)) for a in (math.radians(x) for x in ((90, 70, 45, 22) if not M.lo else (90,)))]
        rs = [(ring(t, max(1e-7, f), sg * L * h), t) for h, f in q]
        if end == 0:
            body = [(ring(tt, 1.0, 0.0), tt) for tt in ts]
            allr = rs + body
        else:
            allr += rs[::-1]
    rows, T = [r for r, _ in allr], [t / (N - 1) for _, t in allr]
    mm = (lambda i, j: m((T[i] + T[i + 1]) / 2, math.degrees(2 * math.pi * (j + 1) / n) % 360)) if callable(m) else m
    skin(M, rows, mm, part, close=True)


def arcband(M, c, r, w, a0, a1, th, m, part, lip=0.012, n=16):
    """a mudguard: a curved band round the wheel centre c = (x, y, z) at radius r, w wide; angles from straight up, + to the back"""
    if M.lo:
        n = 5
    P = []
    prof = [(-w / 2, -lip * 1.6), (-w / 2, -lip * 0.4), (-w * 0.42, th * 0.7), (-w * 0.2, th), (0, th * 1.1), (w * 0.2, th), (w * 0.42, th * 0.7), (w / 2, -lip * 0.4), (w / 2, -lip * 1.6)] if not M.lo else [(-w / 2, 0), (0, th), (w / 2, 0)]
    for k in range(n + 1):
        a = math.radians(lerp(a0, a1, k / n))
        P.append([Vector((c[0] + x, c[1] + math.sin(a) * (r + h), c[2] + math.cos(a) * (r + h))) for x, h in prof])
    C = Vector(c)
    skin(M, P, m, part, out=lambda p: Vector((0, p.y - C.y, p.z - C.z)))


def fins(M, a, b, r, m, part, n=6, th=0.012, sq_=0.75):
    """a finned barrel from a to b (a motorcycle cylinder)"""
    a, b = Vector(a), Vector(b)
    R = frame_from(b - a)
    L = (b - a).length
    if M.lo:
        return cyl(M, a, b, r, 6, m, part)
    cyl(M, a, b, r * 0.8, 12, 'trim', part, caps=False)
    for k in range(n):
        rbox(M, a + R[2] * (L * (k + 0.5) / n), (r * 2, r * 2, th), (R[0], R[1], R[2]), m, part, seg=(4, 3), e=0.5)


def grips(M, sx, p0, p1, part='body', lever=(0.0, -0.06, -0.01)):
    """a handlebar's end: rubber grip, switch pod, lever"""
    p0, p1 = Vector(p0), Vector(p1)
    if M.lo:
        return
    d = (p1 - p0).normalized()
    cyl(M, p0, p1, 0.018, 12, 'tire', part)
    cyl(M, p1, p1 + d * 0.012, 0.02, 12, 'chrome', part)
    q = p0 - d * 0.035
    rbox(M, q, (0.05, 0.045, 0.045), RF, 'trim', part, seg=(3, 3), e=0.6)
    L = Vector((lever[0], lever[1], lever[2]))
    tube(M, [q + L * 0.35, q + L + d * 0.03, p0 + d * 0.07 + L * 1.0, p1 - d * 0.005 + L * 0.85], 0.006, 6, 'chrome', part)


def bike_mirror(M, sx, base, tip, part='body'):
    base, tip = Vector(base), Vector(tip)
    if M.lo:
        return
    tube(M, [base, base.lerp(tip, 0.5) + Vector((sx * 0.012, 0, 0)), tip], 0.006, 7, 'trim', part)
    c = tip + Vector((sx * 0.015, 0.0, 0.035))
    spin(M, c, (0, 1, 0), [(-0.016, 0.0), (-0.014, 0.03), (-0.004, 0.047), (0.004, 0.05), (0.006, 0.046)], 18, ['trim'] * 4, part)
    spin(M, c, (0, 1, 0), [(0.0045, 0.046), (0.0045, 0.0)], 18, ['chrome'], part)


def headlight(M, c, r, part='body', shell='trim', bezel='chrome', depth=0.12):
    """a round headlamp in its shell, facing forward"""
    c = Vector(c)
    if M.lo:
        cyl(M, c + Vector((0, depth, 0)), c, r, 8, shell, part)
        return disk(M, [M.vert(c + Vector((math.cos(2 * math.pi * k / 8) * r * 0.9, -0.004, math.sin(2 * math.pi * k / 8) * r * 0.9))) for k in range(8)], tuple(c + Vector((0, -0.005, 0))), 'lamp_head', part, flip=True)
    spin(M, c, (0, -1, 0), [(-depth, 0.0), (-depth * 0.97, r * 0.35), (-depth * 0.75, r * 0.72), (-depth * 0.35, r * 0.95), (0.0, r * 1.02)], 24, [shell] * 4, part)
    spin(M, c, (0, -1, 0), [(-0.006, r * 1.03), (0.004, r * 1.05), (0.01, r * 0.99), (0.004, r * 0.92)], 24, [bezel] * 3, part)
    spin(M, c, (0, -1, 0), [(0.003, r * 0.93), (0.014, r * 0.7), (0.022, r * 0.35), (0.024, 0)], 24, ['lamp_head'] * 3, part)


def pip(M, c, d, m='lamp_amber', part='body', r=0.024):
    """a small bullet indicator on a stalk; d = which way it looks (0, +-1, 0), its stalk to the middle"""
    c, d = Vector(c), Vector(d)
    if M.lo:
        return
    spin(M, c - d * 0.012, d, [(-0.03, 0.004), (-0.022, r * 0.7), (0.0, r), (0.012, r)], 14, ['trim'] * 3, part)
    spin(M, c, d, [(0.0, r * 0.96), (0.01, r * 0.75), (0.014, 0)], 14, [m] * 2, part)
    if abs(c.x) > 0.04:
        s = 1 if c.x > 0 else -1
        cyl(M, c - d * 0.02, c - d * 0.02 - Vector((s * min(0.09, abs(c.x) - 0.02), 0, 0)), 0.007, 7, 'trim', part, caps=False)


def hang_plate(M, c, tilt=0.25, w=0.18, h=0.11, part='body', arm=None):
    """a small number plate on a bracket at the back"""
    c = Vector(c)
    if M.lo:
        return
    R = (Vector((-1, 0, 0)), Vector((0, -math.sin(tilt), math.cos(tilt))), Vector((0, math.cos(tilt), math.sin(tilt))))
    chamfer(M, c - R[2] * 0.006, (w + 0.016, h + 0.016, 0.01), R, 'trim', part, 0.004)
    panel(M, c + R[2] * 0.0025, R, w, h, 'plate', part, uv=(0.0, 0.0, 0.5, 0.25))
    if arm:
        tube(M, [arm, c + R[1] * h * 0.4 - R[2] * 0.012], 0.012, 7, 'trim', part)


# ---------------------------------------------------------------- surfaces with openings
def surf_n(S, u, v, h=0.004):
    a, b = S(u + h, v) - S(u - h, v), S(u, v + h) - S(u, v - h)
    n = a.cross(b)
    return n.normalized() if n.length > 1e-12 else Vector((0, 0, 1))


def holed(M, S, us, vs, holes, m, part, sg=1, arches=(), d=0.0):
    """mesh S(u, v) on a grid, leaving out the holes (u0, u1, v0, v1) and wheel arches (uc, vc, radius). m: a material or
    m(u, v). sg: which side of the surface is out; d: how far off it to sit"""
    U, V = set(us), set(vs)
    lo_u, hi_u, lo_v, hi_v = us[0], us[-1], vs[0], vs[-1]
    for h in holes:
        U |= {x for x in h[:2] if lo_u < x < hi_u}
        V |= {x for x in h[2:4] if lo_v < x < hi_v}
    for uc, vc, r in arches:
        k = 6 if M.lo else 16
        U |= {uc - math.cos(math.pi * i / k) * r for i in range(k + 1)}
    def tidy(q):
        o = []
        for x in sorted(q):
            if not o or x - o[-1] > 1e-4:
                o.append(x)
        return o
    U, V = tidy(U), tidy(V)
    memo = {}
    def at(u, v):
        k = (round(u, 5), round(v, 5))
        q = memo.get(k)
        if q is None:
            n = surf_n(S, u, v) * sg
            q = memo[k] = (S(u, v) + n * d, n)
        return q
    def floor_(u):
        z = lo_v
        for uc, vc, r in arches:
            if abs(u - uc) < r - 1e-6:
                z = max(z, vc + math.sqrt(r * r - (u - uc) ** 2))
        return z
    for a, b in zip(U, U[1:]):
        um = (a + b) / 2
        for c, e in zip(V, V[1:]):
            vm = (c + e) / 2
            if any(h[0] < um < h[1] and h[2] < vm < h[3] for h in holes):
                continue
            ca, cb = min(e, max(c, floor_(a))), min(e, max(c, floor_(b)))
            if ca >= e - 1e-5 and cb >= e - 1e-5:
                continue
            f = [at(a, ca), at(b, cb)] + ([at(b, e)] if cb < e - 1e-5 else []) + ([at(a, e)] if ca < e - 1e-5 else [])
            if len(f) > 2:
                M.nface(f, m(um, vm) if callable(m) else m, part)


def opening(M, S, h, us, vs, part, sg=1, r=0.07, frame='trim', w=0.03, glass='glass', proud=0.012, sink=0.008, split=0):
    """what fills a hole: the pane (following the surface), a rounded rubber frame over its edge, `split` bars across"""
    u0, u1, v0, v1 = h[:4]
    uu = sorted({u0, u1, *[x for x in us if u0 < x < u1]})
    vv = sorted({v0, v1, *[x for x in vs if v0 < x < v1]})
    if glass:
        holed(M, S, uu, vv, [], glass, part, sg, d=-sink if not M.lo else 0.0)
    if M.lo:
        return
    um, vm = (u0 + u1) / 2, (v0 + v1) / 2
    ku, kv = (S(um + 0.01, vm) - S(um - 0.01, vm)).length / 0.02, (S(um, vm + 0.01) - S(um, vm - 0.01)).length / 0.02
    A, B = (u1 - u0) * ku / 2, (v1 - v0) * kv / 2
    r = min(r, A * 0.9, B * 0.9)
    def lane(ins, rad):  # the outline `ins` metres in from the edge, corners of radius rad
        a, b, o = A - ins, B - ins, []
        rad = max(rad, 1e-4)
        for cx_, cy, a0 in ((a - rad, b - rad, 0), (-a + rad, b - rad, 90), (-a + rad, -b + rad, 180), (a - rad, -b + rad, 270)):
            for k in range(6):
                t = math.radians(a0 + 18 * k)
                o.append((cx_ + math.cos(t) * rad, cy + math.sin(t) * rad))
        return o
    L0, L1, L2 = lane(0.0, 1e-4), lane(w * 0.5, r + w * 0.3), lane(w, r)
    def lines(q):  # points along the straight runs, so the frame follows a curved surface
        o = []
        for k in range(len(q)):
            o.append(q[k])
            if k % 6 == 5:
                a, b = q[k], q[(k + 1) % len(q)]
                o += [(lerp(a[0], b[0], x / 8), lerp(a[1], b[1], x / 8)) for x in range(1, 8)]
        return o
    L0, L1, L2 = lines(L0), lines(L1), lines(L2)
    def P(q, d):
        u, v = um + q[0] / ku, vm + q[1] / kv
        n = surf_n(S, u, v) * sg
        return S(u, v) + n * d, n
    n = len(L0)
    ob = [P(q, 0.002) for q in L0]
    mb = [P(q, proud) for q in L1]
    ib = [P(q, -sink * 0.6) for q in L2]
    for k in range(n):
        j = (k + 1) % n
        for X, Y, ca, cb in ((ob, mb, 0, 0.6), (mb, ib, 0.6, 0.2)):
            f = [X[k], X[j], Y[j], Y[k]]
            f = [q for i, q in enumerate(f) if not any((q[0] - x[0]).length < 1e-5 for x in f[:i])]
            if len(f) > 2:
                M.nface(f, frame, part)
    for i in range(split):
        u = u0 + (u1 - u0) * (i + 1) / (split + 1)
        q = 0.014 / ku
        holed(M, S, [u - q, u + q], [v0 + w * 0.6 / kv, *[x for x in vs if v0 + 0.05 < x < v1 - 0.05], v1 - w * 0.6 / kv], [], frame, part, sg, d=0.004)


class Coach:
    """a bus, van or box body: a rounded rectangle in plan, straight walls, a rounded roof edge. (u, v): u runs round the outside
    in metres from the middle of the front, first to the left (+x); v runs up from the skirt and over the roof's edge."""

    def __init__(s, W, y0, y1, z0, z1, rf=0.25, rb=0.12, rr=0.2, tuck=0.03, lean=0.0, warp=None, lo=False):
        s.W, s.y0, s.y1, s.z0, s.z1, s.rr, s.tuck, s.lean, s.warp, s.lo = W, y0, y1, z0, z1, rr, tuck, lean, warp, lo
        h = W / 2
        s.f, s.af, s.l, s.ab = h - rf, rf * math.pi / 2, (y1 - y0) - rf - rb, rb * math.pi / 2
        s.b, s.rf, s.rb, s.h = W - 2 * rb, rf, rb, h
        s.uL = s.f + s.af  # where the left side starts
        s.uB = s.uL + s.l + s.ab  # the back's start (at +x)
        s.uR = s.uB + s.b + s.ab  # the right side's start (at the back)
        s.per = s.uR + s.l + s.af + s.f
        s.hw = z1 - z0 - rr  # the wall's height
        s.top = s.hw + rr * math.pi / 2
        nf, nb = (3, 2) if lo else (8, 5)
        s.us = [0.0, s.f, *[s.f + s.af * k / nf for k in range(1, nf + 1)], s.uL + s.l, *[s.uL + s.l + s.ab * k / nb for k in range(1, nb + 1)],
                s.uB + s.b, *[s.uB + s.b + s.ab * k / nb for k in range(1, nb + 1)], s.uR + s.l, *[s.uR + s.l + s.af * k / nf for k in range(1, nf + 1)], s.per]
        s.vs = [0.0, 0.1, s.hw * 0.35, s.hw, *[s.hw + rr * math.pi / 2 * k / (3 if lo else 7) for k in range(1, (3 if lo else 7) + 1)]]

    def plan(s, u):
        u %= s.per
        f, h = s.f, s.h
        if u <= f:
            return u, s.y0, 0.0, -1.0
        if u <= s.uL:
            a = (u - f) / s.rf
            return f + math.sin(a) * s.rf, s.y0 + s.rf - math.cos(a) * s.rf, math.sin(a), -math.cos(a)
        if u <= s.uL + s.l:
            return h, s.y0 + s.rf + u - s.uL, 1.0, 0.0
        if u <= s.uB:
            a = (u - s.uL - s.l) / s.rb
            return h - s.rb + math.cos(a) * s.rb, s.y1 - s.rb + math.sin(a) * s.rb, math.cos(a), math.sin(a)
        if u <= s.uB + s.b:
            return h - s.rb - (u - s.uB), s.y1, 0.0, 1.0
        if u <= s.uR:
            a = (u - s.uB - s.b) / s.rb
            return -h + s.rb - math.sin(a) * s.rb, s.y1 - s.rb + math.cos(a) * s.rb, -math.sin(a), math.cos(a)
        if u <= s.uR + s.l:
            return -h, s.y1 - s.rb - (u - s.uR), -1.0, 0.0
        if u <= s.per - f:
            a = (u - s.uR - s.l) / s.rf
            return -h + s.rf - math.cos(a) * s.rf, s.y0 + s.rf - math.sin(a) * s.rf, -math.cos(a), -math.sin(a)
        return u - s.per, s.y0, 0.0, -1.0

    def P(s, u, v):
        x, y, nx, ny = s.plan(u)
        if v > s.hw:
            a = (v - s.hw) / s.rr
            z, o = s.z1 - s.rr + math.sin(a) * s.rr, s.lean * s.hw + (1 - math.cos(a)) * s.rr
        else:
            z = s.z0 + v
            o = s.lean * v + s.tuck * max(0.0, 1 - v / 0.3) ** 2
        p = Vector((clamp(x - nx * o, o - s.h, s.h - o), clamp(y - ny * o, s.y0 + o, s.y1 - o), z))  # (a tight corner under a big roof radius comes to a point)
        return s.warp(p) if s.warp else p

    def L(s, y):  # u of a place y on the left / right side
        return s.uL + (y - s.y0 - s.rf)

    def R(s, y):
        return s.uR + (s.y1 - s.rb - y)

    def B(s, x):
        return s.uB + (s.h - s.rb - x)

    def left(s, ya, yb, za, zb):
        return (s.L(ya), s.L(yb), za - s.z0, zb - s.z0)

    def right(s, ya, yb, za, zb):
        return (s.R(yb), s.R(ya), za - s.z0, zb - s.z0)

    def back(s, xa, xb, za, zb):
        return (s.B(xb), s.B(xa), za - s.z0, zb - s.z0)

    def front(s, w, za, zb):  # w: how far round from the middle, both ways
        return (-w, w, za - s.z0, zb - s.z0)

    def split(s, holes):  # holes across the front's middle are cut where u starts again
        o = []
        for h in holes:
            if h[0] < 0:
                o += [(0.0, *h[1:]), (s.per + h[0], s.per, *h[2:])]
            else:
                o.append(h)
        return o

    def shell(s, M, holes, m, part='body', arches=(), extra_v=(), extra_u=(), roof='paint2', liner='interior', roof_part=None, lpart='interior'):
        """the skin with its holes, the roof, and (near) the inside lining. arches: (y, z, radius) both sides"""
        A = [(q(y), z - s.z0, r) for y, z, r in arches for q in (s.L, s.R)]
        us, vs, H = sorted({*s.us, *extra_u}), sorted({*s.vs, *extra_v}), s.split(holes)
        holed(M, s.P, us, vs, H, m, part, sg=1, arches=A)
        rim = [(s.P(u, s.top), Vector((0, 0, 1))) for u in us[:-1]]
        M.nface(rim, roof, roof_part or part)
        if liner and not s.lo:
            holed(M, s.P, us, [v for v in vs if v >= 0.099], H, liner, lpart, sg=1, arches=[(a, b, r + 0.02) for a, b, r in A], d=-0.045)
            M.nface([(s.P(u, s.top) - Vector((0, 0, 0.05)), Vector((0, 0, -1))) for u in us[:-1]], liner, lpart)

    def fill(s, M, h, part='body', **kw):
        opening(M, s.P, h, sorted({*s.us, *[u - s.per for u in s.us]}), s.vs, part, **kw)

    def leaf(s, M, h, part='body', m='trim', leaves=2, kick=0.3, glass=True, r=0.05):
        """folding or swing door leaves in a hole: a frame round a tall pane"""
        u0, u1, v0, v1 = h[:4]
        if s.lo:
            holed(M, s.P, [u0, u1], [v0, v0 + kick, v1], [(u0, u1, v0 + kick, v1)], m, part)
            return holed(M, s.P, [u0, u1], [v0 + kick, v1], [], 'glass', part)
        for k in range(leaves):
            a, b = lerp(u0, u1, k / leaves) + 0.008, lerp(u0, u1, (k + 1) / leaves) - 0.008
            g = (a + 0.07, b - 0.07, v0 + kick, v1 - 0.09)
            holed(M, s.P, [a, b], [v0 + 0.01, v1 - 0.01], [g], m, part, d=-0.012)
            S2 = lambda u, v: s.P(u, v) - surf_n(s.P, u, v) * 0.012
            opening(M, S2, g, [a, b], [v0, v1], part, r=r, w=0.022)
        for k in range(leaves + 1):  # the dark gaps
            u = lerp(u0, u1, k / leaves)
            holed(M, s.P, [u - 0.012, u + 0.012], [v0, v1], [], 'tire', part, d=-0.022)
        holed(M, s.P, [u0, u1], [v0, v0 + 0.02], [], 'tire', part, d=-0.022)
        holed(M, s.P, [u0, u1], [v1 - 0.02, v1], [], 'tire', part, d=-0.022)

    def wells(s, M, arches, depth=0.5, part='body', lip=True, m='trim'):
        for y, zc, r in arches:
            k = 6 if M.lo else 16
            for sx in ((1, -1) if M.lo else M.sides()):
                x1 = s.h
                P = [[Vector((sx * x, y - math.cos(math.pi * i / k) * r, zc + math.sin(math.pi * i / k) * r)) for i in range(k + 1)] for x in (x1 - 0.004, x1 - depth)]
                skin(M, P, m, part, out=lambda p: Vector((0, y - p.y, zc - p.z)))
                if lip and not M.lo:
                    rr = [(r - 0.004, 0.0), (r - 0.004, 0.012), (r + 0.012, 0.016), (r + 0.03, 0.008), (r + 0.032, -0.002)]
                    skin(M, [[Vector((sx * (x1 + o), y - math.cos(math.pi * i / k) * q, zc + math.sin(math.pi * i / k) * q)) for i in range(k + 1)] for q, o in rr], 'tire', part, out=(sx, 0, 0))


def bench(M, x, y, z, w, part='interior', back=0.62, d=0.44, m='interior', legs=True, floor=0.36):
    """a bus seat: cushion and back in one shell, a grab handle; (x, y, z) the cushion's top middle"""
    rbox(M, (x, y - 0.02, z - 0.06), (w, d, 0.13), RU, m, part, seg=(3, 2), e=0.3, raw=True)
    Rb = (Vector((1, 0, 0)), Vector((0, 0.13, 0.99)), Vector((0, -0.99, 0.13)))
    rbox(M, (x, y + d / 2 + 0.03, z + back / 2 - 0.03), (w, back, 0.09), Rb, m, part, seg=(3, 2), e=0.3, raw=True)
    if legs:
        chamfer(M, (x, y + 0.05, (z - 0.1 + floor) / 2), (w * 0.5, 0.05, max(0.1, z - 0.1 - floor)), RU, 'trim', part, 0.008)


def wheel_in(M, c, r, tilt, part='interior'):
    """a steering wheel at c, tilted back from flat by `tilt` degrees, on its column"""
    if M.lo:
        return
    c, t = Vector(c), math.radians(tilt)
    R = (Vector((1, 0, 0)), Vector((0, -math.cos(t), math.sin(t))), Vector((0, math.sin(t), math.cos(t))))
    n = 24
    ring = [c + R[0] * math.cos(2 * math.pi * k / n) * r + R[1] * math.sin(2 * math.pi * k / n) * r for k in range(n)]
    rings = []
    for k in range(n):
        d = (ring[k] - c).normalized()
        rings.append([(ring[k] + d * math.cos(2 * math.pi * q / 7) * 0.014 + R[2] * math.sin(2 * math.pi * q / 7) * 0.014, d * math.cos(2 * math.pi * q / 7) + R[2] * math.sin(2 * math.pi * q / 7)) for q in range(7)])
    for k in range(n):
        for q in range(7):
            M.nface([rings[k][q], rings[k][(q + 1) % 7], rings[(k + 1) % n][(q + 1) % 7], rings[(k + 1) % n][q]], 'trim', part)
    for a in (90 - 180, 25, 155):
        a = math.radians(a)
        tube(M, [c - R[2] * 0.02, c + (R[0] * math.cos(a) + R[1] * math.sin(a)) * r * 0.97], 0.011, 7, 'trim', part)
    rbox(M, c - R[2] * 0.015, (0.12, 0.09, 0.05), R, 'trim', part, seg=(4, 3), e=0.5)
    cyl(M, c - R[2] * 0.03, c - R[2] * 0.4 + Vector((0, -0.05, 0)), 0.028, 10, 'trim', part, caps=False)


# ---------------------------------------------------------------- more wheels (the same size and axle as cars.py's wheel; carmodel.js WHEEL_OF picks)
def more_wheels():
    O, X = Vector((0, 0, 0)), (1, 0, 0)
    out = []
    def make(name, hi, tyre, rim_r):
        root = bpy.data.objects.new(name, None)
        link(root)
        M = Mesh()
        turn = lambda prof, n, mats: spin(M, O, X, prof, n, mats if isinstance(mats, list) else [mats] * (len(prof) - 1), 'hi', both=False, up=(0, 0, 1))
        hi(M, turn)
        Lm = Mesh(True)
        lathe(Lm, tyre, 14, 'tire', 'lo')
        rr = lathe(Lm, [(0.09, rim_r), (0.07, rim_r - 0.012)], 14, 'rim', 'lo')
        disk(Lm, rr[-1], (0.05, 0, 0), 'rim', 'lo')
        for o in (M.build(name + '_hi', 'hi', sharp=30), Lm.build(name + '_lo', 'lo', sharp=40)):
            o.parent = root
        out.append(root)
    pt = lambda x, r, a: (x, math.cos(a) * r, math.sin(a) * r)

    def bike_tyre(M, turn, rim):
        P = [(-0.075, rim + 0.004), (-0.1, rim + 0.02), (-0.112, rim + 0.042), (-0.1, 0.304), (-0.068, 0.322), (-0.03, 0.3305), (0, 0.332)]
        turn(P + [(-x, r) for x, r in P[-2::-1]], 40, 'tire')
        turn([(0.075, rim + 0.004), (0.082, rim - 0.002), (0.07, rim - 0.014), (0.03, rim - 0.02), (-0.03, rim - 0.02), (-0.07, rim - 0.014), (-0.082, rim - 0.002), (-0.075, rim + 0.004)], 36, 'rim')

    def cast(M, turn):  # five forked spokes, twin drilled discs
        bike_tyre(M, turn, 0.262)
        turn([(-0.13, 0.0), (-0.13, 0.03), (-0.11, 0.038), (0.11, 0.038), (0.13, 0.03), (0.13, 0.0)], 18, ['trim', 'rim', 'rim', 'rim', 'trim'])
        for k in range(5):
            a = 2 * math.pi * k / 5
            for sg in (-1, 1):
                tw = Vector((0, -math.sin(a), math.cos(a)))
                q = [Vector(pt(0, 0.034, a)), Vector(pt(0, 0.13, a)) + tw * sg * 0.012, Vector(pt(0, 0.25, a + sg * 0.21))]
                for p0, p1, w0, w1 in ((q[0], q[1], 0.03, 0.02), (q[1], q[2], 0.02, 0.018)):
                    d = (p1 - p0)
                    u = d.normalized()
                    sd = Vector((1, 0, 0)).cross(u)
                    for s in (-1, 1):
                        M.nface([(p0 + sd * s * w0 / 2 + Vector((x, 0, 0)), sd * s) for x in (-0.045, 0.045)] + [(p1 + sd * s * w1 / 2 + Vector((x, 0, 0)), sd * s) for x in (0.045, -0.045)], 'rim', 'hi')
                        M.nface([(p0 + sd * o * w0 / 2 + Vector((s * 0.045, 0, 0)), (s, 0, 0)) for o in (-1, 1)] + [(p1 + sd * o * w1 / 2 + Vector((s * 0.045, 0, 0)), (s, 0, 0)) for o in (1, -1)], 'rim', 'hi')
        for s in (-1, 1):
            turn([(s * 0.1, 0.075), (s * 0.1, 0.165), (s * 0.115, 0.165), (s * 0.115, 0.075), (s * 0.1, 0.075)], 28, 'disc')
            for k in range(5):
                a = 2 * math.pi * (k + 0.5) / 5
                p, q = Vector(pt(s * 0.108, 0.03, a)), Vector(pt(s * 0.108, 0.08, a))
                box(M, (p + q) / 2, (0.012, 0.016, 0.05), (Vector((1, 0, 0)), Vector((0, -math.sin(a), math.cos(a))), (q - p).normalized()), 'trim', 'hi')
    ty = [(-0.09, 0.262), (-0.11, 0.3), (-0.05, 0.33), (0.05, 0.33), (0.11, 0.3), (0.09, 0.262)]
    make('wheel_bike', cast, ty, 0.262)

    def wire(M, turn):  # laced spokes on a drum hub
        bike_tyre(M, turn, 0.268)
        turn([(-0.13, 0.0), (-0.13, 0.03), (-0.1, 0.036), (-0.1, 0.052), (-0.08, 0.052), (-0.07, 0.036), (0.07, 0.036), (0.08, 0.052), (0.1, 0.052), (0.1, 0.036), (0.13, 0.03), (0.13, 0.0)], 18, 'rim')
        for k in range(36):
            s = 1 if k % 2 else -1
            a = 2 * math.pi * k / 36
            b = a + (0.5 if (k // 2) % 2 else -0.5)
            p, q = Vector(pt(s * 0.09, 0.048, a)), Vector(pt(s * 0.02, 0.25, b))
            u = (q - p).normalized()
            e = u.cross(Vector((1, 0, 0))).normalized()
            f = u.cross(e)
            T = [e * 0.0026, (e * -0.5 + f * 1.8) * 0.0026, (e * -0.5 - f * 1.8) * 0.0026]
            for i in range(3):
                A, B = T[i], T[(i + 1) % 3]
                M.nface([(p + A, A.normalized()), (p + B, B.normalized()), (q + B, B.normalized()), (q + A, A.normalized())], 'rim', 'hi')
        turn([(0.108, 0.07), (0.108, 0.15), (0.122, 0.15), (0.122, 0.07), (0.108, 0.07)], 26, 'disc')
        turn([(0.115, 0.035), (0.115, 0.075)], 12, 'trim')
    make('wheel_wire', wire, ty, 0.262)

    def steel(M, turn):  # a truck's pressed steel disc: hand holes, ten nuts, a grease cap
        half = [(0.092, 0.222), (0.104, 0.228), (0.111, 0.245), (0.1135, 0.272), (0.111, 0.3), (0.106, 0.318), (0.094, 0.329)]
        tread = [(0.062, 0.331), (0.06, 0.32), (0.05, 0.32), (0.048, 0.332), (0.012, 0.332), (0.01, 0.321), (0.0, 0.321)]
        side = half + tread
        turn([(-x, r) for x, r in side] + [(x, r) for x, r in side[-2::-1]], 36, 'tire')
        turn([(0.092, 0.222), (0.102, 0.2225), (0.107, 0.218), (0.104, 0.21), (0.085, 0.205), (0.05, 0.2), (0.02, 0.196)], 36, 'rim')
        turn([(-0.09, 0.216), (0.0, 0.2)], 28, 'trim')
        N = 8
        for k in range(N):  # the ring with its holes
            a0, a1 = 2 * math.pi * k / N, 2 * math.pi * (k + 1) / N
            am = (a0 + a1) / 2
            ri, ro, xi, xo = 0.118, 0.196, 0.034, 0.02
            P = lambda r, a: Vector(pt(lerp(xi, xo, (r - ri) / (ro - ri)), r, a))
            outer = [(ri, lerp(a0, a1, q / 4)) for q in range(5)] + [(lerp(ri, ro, q / 3), a1) for q in range(1, 3)] + [(ro, lerp(a1, a0, q / 4)) for q in range(5)] + [(lerp(ro, ri, q / 3), a0) for q in range(1, 3)]
            rc = 0.157
            hole = []
            for r, a in outer:
                t = math.atan2((r - rc), (a - am) * rc)
                hole.append((rc + math.sin(t) * 0.022, am + math.cos(t) * 0.033 / rc))
            n = len(outer)
            for i in range(n):
                j = (i + 1) % n
                nn = lambda q: (Vector((0.98, 0, 0)) + Vector((0, math.cos(q[1]), math.sin(q[1]))) * 0.18).normalized()
                M.nface([(P(*q), nn(q)) for q in (outer[i], outer[j], hole[j], hole[i])], 'rim', 'hi')
                p, q = P(*hole[i]), P(*hole[j])
                c = P(rc, am)
                M.nface([(p, (c - p).normalized()), (q, (c - q).normalized()), (q - Vector((0.02, 0, 0)), (c - q).normalized()), (p - Vector((0.02, 0, 0)), (c - p).normalized())], 'rim', 'hi')
        turn([(-0.01, 0.2), (-0.01, 0.1)], 24, 'tire')
        turn([(0.034, 0.118), (0.052, 0.108), (0.055, 0.1), (0.055, 0.05), (0.09, 0.046), (0.097, 0.038), (0.099, 0.0)], 28, ['rim', 'rim', 'rim', 'chrome', 'chrome', 'chrome'])
        for k in range(10):
            a = 2 * math.pi * k / 10
            cyl(M, pt(0.052, 0.076, a), pt(0.071, 0.076, a), 0.0085, 6, 'chrome', 'hi')
    make('wheel_truck', steel, [(-0.1, 0.222), (-0.112, 0.29), (-0.095, 0.33), (0.095, 0.33), (0.112, 0.29), (0.1, 0.222)], 0.222)

    def farm(M, turn):  # deep bar treads on a dished centre
        turn([(-0.085, 0.2), (-0.1, 0.215), (-0.112, 0.25), (-0.106, 0.29), (-0.085, 0.308), (0.0, 0.314), (0.085, 0.308), (0.106, 0.29), (0.112, 0.25), (0.1, 0.215), (0.085, 0.2)], 40, 'tire')
        n = 20
        for k in range(n):
            for s in (-1, 1):
                a = 2 * math.pi * (k + (0.5 if s > 0 else 0)) / n
                rows = []
                for x, r0, r1, da in ((0.006, 0.31, 0.333, 0.0), (0.055, 0.31, 0.332, 0.1), (0.1, 0.296, 0.322, 0.19), (0.113, 0.268, 0.288, 0.22)):
                    w = 0.014
                    rows.append([Vector(pt(s * x, r, a + da + q * w / r)) for r, q in ((r0, -1.5), (r1, -1), (r1, 1), (r0, 1.5))])
                skin(M, rows, 'tire', 'hi', cut=(1, 2), out=lambda p: Vector((0, p.y, p.z)))
                M.face([M.vert(p) for p in rows[0]], 'tire', 'hi')
        turn([(0.085, 0.2), (0.093, 0.2), (0.096, 0.19), (0.085, 0.183), (0.05, 0.178), (0.03, 0.165), (0.045, 0.1), (0.05, 0.05), (0.075, 0.045), (0.08, 0.0)], 32, ['rim'] * 7 + ['trim'] * 2)
        turn([(-0.085, 0.2), (0.02, 0.178)], 28, 'rim')
        for k in range(8):
            a = 2 * math.pi * k / 8
            cyl(M, pt(0.045, 0.074, a), pt(0.06, 0.074, a), 0.009, 6, 'chrome', 'hi')
    make('wheel_farm', farm, [(-0.09, 0.2), (-0.112, 0.27), (-0.08, 0.328), (0.08, 0.328), (0.112, 0.27), (0.09, 0.2)], 0.2)
    return out
