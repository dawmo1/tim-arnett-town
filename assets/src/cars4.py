# Cars, part four (assets/models/cars4.glb): the military vehicles Big Muddy Defense Surplus sells besides the tank and
# the jet (src/web/sites/surplus.js): an armored utility truck, a 6x6 canvas-backed cargo truck and a twin-engine
# transport helicopter. Same parts contract as cars.py (read its header): every vehicle is a root empty car_<key> holding
# <key>__<part> empties with <part>_hi and <part>_lo meshes, plus w_* wheel, seat_* and lamp_* empties; the helicopter
# adds rotor / tailrotor (spun by main.js) and has its landing gear in its own mesh (no w_ empties). The game uses
# cars.glb's shared wheel for the trucks. Original designs (generic classes, no real makes): sizes are the real ones for
# the class each stands for. This file runs cars3.py up to its "build + export" section (which runs cars2.py's and
# cars.py's builders), so those stay untouched. Material names are theirs, plus:
#   milcanvas   the cargo truck's canvas cover (keeps this file's colour; the paint swatches don't touch it)
# Run: TAT_ROOT=$PWD/ /opt/blender-dl/blender-5.2.5-linux-x64/blender -b -P assets/src/cars4.py
#      then node tools/fix-zfight.mjs assets/models/cars4.glb && node tools/pack-glb.mjs assets/models/cars4.glb
# ONLY=key,key builds just those (EXPORT=0: no export; PREVIEW=<dir> renders a few test shots of each).
import math, os
_src3 = open(os.environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/') + 'assets/src/cars3.py').read()
exec(_src3.rsplit('# ---------------------------------------------------------------- build + export', 1)[0], globals())

_base_mats3 = make_mats


def make_mats():
    _base_mats3()
    MAT.update({
        'milcanvas': mat('milcanvas', (0.2, 0.21, 0.13), 0.92),
    })


# ---------------------------------------------------------------- helpers
def F(M, pts, out, m, part, uv=None):
    """one flat face through pts, wound so its normal points along `out` (whatever order the points come in)"""
    P = [V3(p) for p in pts]
    n = V3((0, 0, 0))
    for i in range(len(P)):
        a, b = P[i], P[(i + 1) % len(P)]
        n.x += (a.y - b.y) * (a.z + b.z)
        n.y += (a.z - b.z) * (a.x + b.x)
        n.z += (a.x - b.x) * (a.y + b.y)
    if n.dot(V3(out)) < 0:
        P = P[::-1]
        uv = uv[::-1] if uv else None
    M.face([M.vert(p) for p in P], m, part, uv)


def _area(P):
    return sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P)))


def _to3(ax, u, v, t):
    return (t, u, v) if ax == 'x' else (u, t, v) if ax == 'y' else (u, v, t)


def prism(M, P, ax, t0, t1, m, part, caps=(True, True), cap_m=None, mfn=None):
    """a 2D polygon P (in the plane across axis ax: x -> (y, z), y -> (x, z), z -> (x, y)) extruded from t0 to t1"""
    if _area(P) < 0:
        P = P[::-1]
    n = len(P)
    for i in range(n):
        (u0, v0), (u1, v1) = P[i], P[(i + 1) % n]
        du, dv = u1 - u0, v1 - v0
        out = _to3(ax, dv, -du, 0)
        mm = mfn(i, P[i], P[(i + 1) % n]) if mfn else m
        if mm is None:
            continue
        F(M, [_to3(ax, u0, v0, t0), _to3(ax, u1, v1, t0), _to3(ax, u1, v1, t1), _to3(ax, u0, v0, t1)], out, mm, part)
    lo, hi = (t0, t1) if t0 < t1 else (t1, t0)
    if caps[0]:
        F(M, [_to3(ax, u, v, lo) for u, v in P], _to3(ax, 0, 0, -1), cap_m or m, part)
    if caps[1]:
        F(M, [_to3(ax, u, v, hi) for u, v in P], _to3(ax, 0, 0, 1), cap_m or m, part)


def loft_y(M, A, yA, B, yB, m, part, caps=(True, True), mfn=None, closed=True, cap_m=None):
    """join two (x, z) sections of the same point count at yA and yB (yA < yB). mfn(i) -> material per edge"""
    if closed and _area(A) < 0:
        A, B = A[::-1], B[::-1]
    n = len(A)
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        dx, dz = (A[j][0] - A[i][0]) + (B[j][0] - B[i][0]), (A[j][1] - A[i][1]) + (B[j][1] - B[i][1])
        if closed:
            out = (dz, 0, -dx)
        else:  # an open profile (a canvas): outward is away from its middle
            cx, cz = sum(p[0] for p in A) / n, min(p[1] for p in A)
            mx, mz = (A[i][0] + A[j][0]) / 2, (A[i][1] + A[j][1]) / 2
            out = (mx - cx, 0, mz - cz)
        mm = mfn(i) if mfn else m
        if mm is None:
            continue
        F(M, [(A[i][0], yA, A[i][1]), (A[j][0], yA, A[j][1]), (B[j][0], yB, B[j][1]), (B[i][0], yB, B[i][1])], out, mm, part)
    if caps[0]:
        F(M, [(x, yA, z) for x, z in A], (0, -1, 0), cap_m or m, part)
    if caps[1]:
        F(M, [(x, yB, z) for x, z in B], (0, 1, 0), cap_m or m, part)


def bar(M, p0, p1, w, d, m, part):
    """a square-section beam from p0 to p1 (w x d)"""
    p0, p1 = V3(p0), V3(p1)
    R = frame_from(p1 - p0)
    box(M, (p0 + p1) / 2, (w, d, (p1 - p0).length), R, m, part)


def mirror_x(pts):
    return [(-x, y, z) for x, y, z in pts]


def wheel_x(M, c, r, w, part, lo, n=None):
    """a small wheel with its axle along x (landing gear): tyre, hub"""
    x, y, z = c
    n = n or (8 if lo else 16)
    cyl(M, (x - w / 2, y, z), (x + w / 2, y, z), r, n, 'tire', part)
    if not lo:
        for s in (-1, 1):
            cyl(M, (x + s * (w / 2 - 0.01), y, z), (x + s * (w / 2 + 0.012), y, z), r * 0.55, 10, 'rim', part)


def bolts(M, x, ys, zs, part, sx):
    for y in ys:
        for z in zs:
            box(M, (x, y, z), (0.03, 0.03, 0.022), RX(sx), 'steel', part)


# ================================================================ armored utility truck
# --- "Mudcat LTV": a four-door light tactical vehicle, up-armored (generic class: HMMWV-size): 4.95 x 2.18 x 1.95 m
#     (2.1 m over the gunner's ring), wheelbase 3.3 m, track 1.84 m, 37 in tyres, 41 cm under the body
def build_mudcat(key):
    root = new_root(key)
    yF, yN, yW, yB, yR = -2.5, -2.36, -0.62, 1.14, 2.42
    fl, rl, r, tr = -1.6, 1.7, 0.47, 1.84
    HW = 1.09
    D1, D2 = (-0.46, 0.3), (0.32, 1.12)  # front, rear door
    Mh, Ml = Mesh(), Mesh(True)

    def hood_sec(zb, zs, zh, zc):
        return [(HW, zb), (HW, zs), (0.99, zh), (0.55, zc - 0.006), (0, zc), (-0.55, zc - 0.006), (-0.99, zh), (-HW, zs), (-HW, zb)]

    for M, lo in ((Mh, False), (Ml, True)):
        seg = 1 if lo else 2
        # the tub between the wheels (engine bay, floor, wheel-well liners) and the rocker under the doors
        slab(M, -0.74, 0.74, yN + 0.1, yR - 0.04, 0.5, 1.0, 'paint', 'body', mats={'bottom': 'trim'})
        for sx in (1, -1):
            x0, x1 = sorted((sx * 0.74, sx * 1.04))
            slab(M, x0, x1, -1.02, 1.16, 0.5, 0.6, 'trim', 'body')
        # the hood: one wide tilting piece over the engine and both front wheels, with a bevelled front edge
        A, B, C = hood_sec(1.0, 1.06, 1.1, 1.12), hood_sec(1.0, 1.1, 1.16, 1.19), hood_sec(1.0, 1.22, 1.28, 1.31)
        last = len(A) - 1
        mf = lambda i: 'trim' if i == last else 'paint'
        loft_y(M, A, yN, B, yN + 0.12, 'paint', 'hood', caps=(True, False), mfn=mf)
        loft_y(M, B, yN + 0.12, C, yW, 'paint', 'hood', caps=(False, False), mfn=mf)
        # the fender fronts below it (the tyres show at the corners, between them the radiator)
        slab(M, -HW, HW, yN, yN + 0.07, 0.84, 1.0, 'paint', 'hood')
        if not lo:
            # radiator slots in the front: vertical louvres across the valance and the hood's front face
            for k in range(11):
                x = -0.5 + k * 0.1
                panel(M, (x, yN - 0.004, 0.97), RF, 0.04, 0.2, 'trim', 'hood')
            # hood hinges, latches and the ribs on top
            for sx in (1, -1):
                box(M, (sx * 0.98, yN + 0.02, 1.08), (0.1, 0.04, 0.05), RF, 'trim', 'hood')
                for k in range(3):
                    y = yN + 0.45 + k * 0.32
                    box(M, (sx * 0.62, y, curve([(0, 1.19), (1, 1.31)], (y - yN - 0.12) / (yW - yN - 0.12)) + 0.008), (0.5, 0.05, 0.016), RS, 'paint', 'hood')
                box(M, (sx * (HW + 0.004), yN + 0.35, 1.13), (0.012, 0.1, 0.04), RS, 'lamp_amber', 'hood')  # side marker
        # headlights in square bezels at the fender fronts, with guards
        for sx in (1, -1):
            c = (sx * 0.86, yN - 0.01, 0.98)
            box(M, (c[0], yN - 0.012, c[2]), (0.24, 0.025, 0.22), RF, 'trim', 'hood')
            ring = [M.vert((c[0] + math.cos(2 * math.pi * k / 12) * 0.085, yN - 0.026, c[2] + math.sin(2 * math.pi * k / 12) * 0.085)) for k in range(12)]
            disk(M, ring, (c[0], yN - 0.03, c[2]), 'lamp_head', 'hood', flip=True)
            if not lo:
                box(M, (sx * 0.86, yN - 0.02, 1.1), (0.08, 0.02, 0.04), RF, 'lamp_amber', 'hood')
                tube(M, [(sx * 0.73, yN - 0.01, 0.86), (sx * 0.73, yN - 0.09, 0.86), (sx * 0.73, yN - 0.09, 1.1), (sx * 0.99, yN - 0.09, 1.1), (sx * 0.99, yN - 0.09, 0.86), (sx * 0.99, yN - 0.01, 0.86)], 0.012, 5, 'trim', 'hood')
        # front bumper: a steel beam with a winch and two shackles
        slab(M, -1.02, 1.02, yF, yN, 0.55, 0.76, 'paint', 'bumpF', r=0.02 if not lo else 0, seg=1)
        box(M, (0, yF - 0.03, 0.665), (0.56, 0.14, 0.17), RS, 'trim', 'bumpF')
        if not lo:
            cyl(M, (-0.22, yF - 0.06, 0.665), (0.22, yF - 0.06, 0.665), 0.07, 10, 'steel', 'bumpF')
            for sx in (1, -1):
                pts = [(sx * 0.62, yF - 0.02 + math.cos(2 * math.pi * k / 8) * 0.05, 0.6 + math.sin(2 * math.pi * k / 8) * 0.05) for k in range(8)]
                tube(M, pts, 0.014, 5, 'trim', 'bumpF', closed=True)
            slab(M, -0.7, 0.7, yN + 0.1, 0.4, 0.46, 0.5, 'trim', 'body')  # skid plate
        # cowl sides between the front wheels and the doors, the A-pillar wedge beside the windshield
        for sx in (1, -1):
            x0, x1 = sorted((sx * 1.0, sx * 1.065))
            slab(M, x0, x1, fl + 0.56, D1[0], 0.6, 1.3, 'paint', 'body')
            prism(M, [(yW, 1.29), (D1[0], 1.29), (D1[0], 1.88), (yW + 0.14, 1.88)], 'x', x0, x1, 'paint', 'body')
        # doors: thick armored panels with small framed windows, exposed hinges
        for sx in (1, -1):
            for i, (d0, d1) in enumerate((D1, D2)):
                part = ('doorL' if sx > 0 else 'doorR') + ('' if i == 0 else '2')
                x0, x1 = sorted((sx * 1.0, sx * 1.085))
                slab(M, x0, x1, d0 + 0.006, d1 - 0.006, 0.6, 1.3, 'paint', part, r=0.015 if not lo else 0, seg=1)
                xa, xb = sorted((sx * 1.0, sx * 1.07))
                slab(M, xa, xb, d0 + 0.006, d0 + 0.08, 1.3, 1.86, 'paint', part)
                slab(M, xa, xb, d1 - 0.08, d1 - 0.006, 1.3, 1.86, 'paint', part)
                slab(M, xa, xb, d0 + 0.006, d1 - 0.006, 1.79, 1.86, 'paint', part)
                panel(M, (sx * 1.04, (d0 + d1) / 2, 1.545), RX(sx), d1 - d0 - 0.16, 0.49, 'glass', part)
                if not lo:
                    # an inner face for the glass (seen from inside) and the window's rubber seal
                    panel(M, (sx * 1.034, (d0 + d1) / 2, 1.545), RX(-sx), d1 - d0 - 0.16, 0.49, 'glass', part)
                    # the bolted armor plate on the door skin
                    xp = sx * 1.089
                    panel(M, (xp, (d0 + d1) / 2, 0.95), RX(sx), d1 - d0 - 0.14, 0.52, 'paint', part)
                    bolts(M, sx * 1.093, (d0 + 0.1, d1 - 0.1), (0.72, 1.18), part, sx)
                    for z in (0.78, 1.18):  # hinges at the front edge
                        box(M, (sx * 1.092, d0 + 0.03, z), (0.03, 0.06, 0.1), RX(sx), 'trim', part)
                    box(M, (sx * 1.095, d1 - 0.16, 1.15), (0.035, 0.16, 0.035), RX(sx), 'trim', part)  # handle
        # the windshield: two flat armored panes, raked a little, in a heavy frame
        z0, z1, y0, y1 = 1.31, 1.86, yW + 0.005, yW + 0.145
        nW = V3((0, -(z1 - z0), (y1 - y0))).normalized()
        for xa, xb in ((0.04, 0.98), (-0.98, -0.04)):
            F(M, [(xa, y0, z0), (xb, y0, z0), (xb, y1, z1), (xa, y1, z1)], nW, 'glass', 'cabin')
            if not lo:
                F(M, [(xa, y0 + 0.012, z0), (xb, y0 + 0.012, z0), (xb, y1 + 0.012, z1), (xa, y1 + 0.012, z1)], -nW, 'glass', 'cabin')
        for x in (-1.01, 0.0, 1.01):
            bar(M, (x, yW - 0.005, 1.28), (x, yW + 0.135, 1.9), 0.07 if x else 0.06, 0.06, 'paint', 'cabin')
        bar(M, (-1.04, yW - 0.01, 1.3), (1.04, yW - 0.01, 1.3), 0.06, 0.07, 'paint', 'cabin')
        if not lo:
            for x in (0.5, -0.5):  # wipers
                bar(M, (x - 0.1, yW - 0.012, 1.33), (x + 0.05, yW + 0.06, 1.6), 0.012, 0.012, 'trim', 'cabin')
        # roof, with the gunner's ring and a closed hatch
        slab(M, -1.07, 1.07, yW + 0.12, yB + 0.02, 1.86, 1.95, 'paint', 'cabin', r=0.03 if not lo else 0, seg=1)
        cyl(M, (0, 0.45, 1.95), (0, 0.45, 2.06), 0.56, 10 if lo else 24, 'paint', 'cabin')
        cyl(M, (0, 0.45, 2.06), (0, 0.45, 2.095), 0.44, 10 if lo else 24, 'paint', 'cabin')
        if not lo:
            box(M, (0.3, 0.45, 2.105), (0.06, 0.25, 0.03), RS, 'trim', 'cabin')  # hatch handle
            for a in range(8):  # ring bolts
                t = 2 * math.pi * a / 8
                box(M, (math.cos(t) * 0.56, 0.45 + math.sin(t) * 0.56, 2.0), (0.03, 0.03, 0.04), RS, 'steel', 'cabin')
        # cargo shell behind the cab: the roof slopes down to the tail (an armored hatch at the back)
        rsec = lambda z: [(1.065, 1.0), (1.065, z - 0.05), (1.02, z), (-1.02, z), (-1.065, z - 0.05), (-1.065, 1.0)]
        yS = 1.72  # the roof runs on flat to here, then the armored hatch slopes down to the tail
        loft_y(M, rsec(1.95), yB, rsec(1.95), yS, 'paint', 'body', caps=(False, False), mfn=lambda i: 'trim' if i == 5 else 'paint')
        loft_y(M, rsec(1.95), yS, rsec(1.5), yR, 'paint', 'body', caps=(False, True), mfn=lambda i: 'trim' if i == 5 else 'paint')
        if not lo:  # the hatch's seam and hinges
            nH = V3((0, 0.45, 0.62)).normalized()
            for (ya, za), (yb, zb) in (((yS + 0.04, 1.952), (yR - 0.04, 1.505)),):
                for x in (-0.9, 0.9):
                    F(M, [(x - 0.012, ya, za + 0.004), (x + 0.012, ya, za + 0.004), (x + 0.012, yb, zb + 0.004), (x - 0.012, yb, zb + 0.004)], nH, 'trim', 'body')
                F(M, [(-0.9, ya, za + 0.004), (0.9, ya, za + 0.004), (0.9, ya + 0.02, za - 0.008), (-0.9, ya + 0.02, za - 0.008)], nH, 'trim', 'body')
        for sx in (1, -1):  # the quarter panels behind the rear doors, the corners behind the rear wheels
            x0, x1 = sorted((sx * 1.0, sx * 1.065))
            slab(M, x0, x1, D2[1], rl - 0.52, 0.6, 1.0, 'paint', 'body')
            x0, x1 = sorted((sx * 0.74, sx * 1.065))
            slab(M, x0, x1, rl + 0.53, yR, 0.62, 1.0, 'paint', 'body')
        if not lo:
            # the rear hatch outline, a small armored rear window, jerry cans in a rack
            panel(M, (0, yR + 0.004, 1.21), RB, 0.5, 0.13, 'glass', 'body')
            for sx in (1, -1):
                rbox(M, (sx * 0.5, yR + 0.1, 0.86), (0.17, 0.44, 0.34), RF, 'paint', 'body', seg=(2, 2), e=0.25)
                box(M, (sx * 0.5, yR + 0.05, 1.09), (0.22, 0.02, 0.04), RS, 'trim', 'body')
                box(M, (sx * 0.5, yR + 0.12, 1.1), (0.04, 0.05, 0.05), RS, 'trim', 'body')
            # whip antennas at the rear corners, a snorkel up the right A-pillar, mirrors on arms
            for sx in (1, -1):
                box(M, (sx * 0.93, 2.15, 1.37), (0.08, 0.08, 0.06), RS, 'trim', 'body')
                tube(M, [(sx * 0.93, 2.15, 1.4), (sx * 0.93, 2.16, 2.4), (sx * 0.935, 2.2, 3.3)], 0.006, 4, 'trim', 'body')
            cyl(M, (-1.12, yW - 0.2, 1.0), (-1.12, yW - 0.12, 1.86), 0.065, 10, 'trim', 'body')
            box(M, (-1.12, yW - 0.09, 1.9), (0.16, 0.2, 0.1), RS, 'trim', 'body')
            for sx in (1, -1):  # front tow eyes on the hood sides, step plates
                box(M, (sx * 0.96, 0.1, 0.48), (0.24, 0.3, 0.02), RS, 'steel', 'body')
        for sx in (1, -1):
            tube(M, [(sx * 1.06, D1[0] + 0.02, 1.52), (sx * 1.2, D1[0] - 0.05, 1.54), (sx * 1.25, D1[0] - 0.06, 1.56)], 0.015, 4 if lo else 6, 'trim', 'body')
            bx(M, sx * 1.23, sx * 1.29, D1[0] - 0.1, D1[0] - 0.04, 1.44, 1.7, 'trim', 'body')
            if not lo:
                panel(M, (sx * 1.26, D1[0] - 0.035, 1.57), RB, 0.05, 0.24, 'chrome', 'body')
        # rear bumper, tail lamps, the exhaust
        slab(M, -1.0, 1.0, yR - 0.02, yR + 0.1, 0.56, 0.74, 'paint', 'bumpR')
        if not lo:
            box(M, (0, yR + 0.14, 0.62), (0.12, 0.1, 0.1), RS, 'trim', 'bumpR')  # pintle hook
        for sx in (1, -1):
            box(M, (sx * 0.86, yR + 0.006, 0.86), (0.16, 0.012, 0.1), RS, 'lamp_tail', 'body')
            if not lo:
                box(M, (sx * 0.86, yR + 0.006, 0.95), (0.16, 0.012, 0.06), RS, 'lamp_amber', 'body')
                box(M, (sx * 0.86, yR + 0.004, 0.9), (0.22, 0.004, 0.22), RS, 'trim', 'body')
        if not lo:
            cyl(M, (-0.55, 1.9, 0.48), (-0.55, yR + 0.05, 0.48), 0.045, 8, 'trim', 'body')
        # inside: floor, the big centre tunnel, dash, wheel and four seats
        slab(M, -0.98, 0.98, -1.0, 2.3, 0.6, 0.64, 'interior', 'interior')
        slab(M, -0.28, 0.28, yW + 0.1, 1.05, 0.64, 1.02, 'interior', 'interior')
        slab(M, -0.98, 0.98, yW + 0.02, -0.36, 1.0, 1.3, 'interior', 'interior')
        for sx in (1, -1):
            for y in (0.0, 0.84):
                seat_block(M, (sx * 0.5, y, 1.0), 0.48, lo, back=0.6)
        steering(M, (0.5, -0.32, 1.33), 0.19, 0.5, lo)
        if not lo:
            slab(M, -0.98, 0.98, yB + 0.05, 2.3, 0.64, 0.98, 'interior', 'interior')  # gear in the back
            box(M, (0, -0.37, 1.24), (0.4, 0.04, 0.2), RF, 'trim', 'interior')  # radios
    assemble(key, root, Mh, Ml, None, pivots={
        'hood': (0, yW, 1.3), 'bumpF': (0, yN, 0.62), 'bumpR': (0, yR, 0.62),
        'doorL': (1.085, D1[0], 0), 'doorL2': (1.085, D2[0], 0), 'doorR': (-1.085, D1[0], 0), 'doorR2': (-1.085, D2[0], 0)})
    E(root, 'w_FL', (tr / 2, fl, r))
    E(root, 'w_FR', (-tr / 2, fl, r))
    E(root, 'w_RL', (tr / 2, rl, r))
    E(root, 'w_RR', (-tr / 2, rl, r))
    E(root, 'seat_D', (0.5, 0.0, 1.0))
    E(root, 'seat_P', (-0.5, 0.0, 1.0))
    E(root, 'seat_RL', (0.5, 0.84, 1.0))
    E(root, 'seat_RR', (-0.5, 0.84, 1.0))
    E(root, 'lamp_head_L', (0.86, yN - 0.03, 0.98))
    E(root, 'lamp_head_R', (-0.86, yN - 0.03, 0.98))
    E(root, 'lamp_tail_L', (0.86, yR + 0.015, 0.86))
    E(root, 'lamp_tail_R', (-0.86, yR + 0.015, 0.86))
    E(root, 'exh_0', (-0.55, yR + 0.06, 0.48))
    return root


# ================================================================ 6x6 cargo truck
# --- "Packmule 6x6": a 2.5-ton class cargo truck (generic deuce-and-a-half): 6.9 x 2.44 x 2.9 m, front axle and a
#     tandem 1.3 m apart (3.9 m to the tandem's middle), single 46 in tyres all round, a canvas cover on five bows over
#     a 3.1 m steel bed with wooden troop benches, flat front fenders with the headlamps on top
def build_packmule(key):
    root = new_root(key)
    yF, yR = -3.45, 3.45
    fl, rl1, rl2, r, tr = -2.3, 1.0, 2.3, 0.52, 1.86
    cy0, cy1 = -1.55, -0.12  # cab
    by0, by1 = 0.25, 3.36  # bed
    BW = 1.22
    Mh, Ml = Mesh(), Mesh(True)

    def canvas_sec(sag):
        return [(BW, 1.88), (BW, 2.5 + sag * 0.2), (1.16, 2.68 + sag * 0.5), (0.95, 2.8 + sag * 0.8), (0.5, 2.86 + sag), (0, 2.88 + sag),
                (-0.5, 2.86 + sag), (-0.95, 2.8 + sag * 0.8), (-1.16, 2.68 + sag * 0.5), (-BW, 2.5 + sag * 0.2), (-BW, 1.88)]

    for M, lo in ((Mh, False), (Ml, True)):
        seg = 1 if lo else 2
        # frame rails, crossmembers
        for sx in (1, -1):
            slab(M, sx * 0.47 - 0.06, sx * 0.47 + 0.06, -3.3, 3.38, 0.7, 0.98, 'trim', 'body')
        if not lo:
            for y in (-2.9, -1.0, 0.6, 1.65, 3.0):
                slab(M, -0.45, 0.45, y - 0.05, y + 0.05, 0.75, 0.92, 'trim', 'body')
            # axles and differentials
            for y in (fl, rl1, rl2):
                cyl(M, (-0.82, y, r), (0.82, y, r), 0.09, 8, 'trim', 'body')
                rbox(M, (0.1, y, r), (0.36, 0.34, 0.3), RF, 'trim', 'body', seg=(2, 2), e=0.4)
            for sx in (1, -1):  # the tandem's walking beams, leaf springs at the front
                slab(M, sx * 0.62 - 0.05, sx * 0.62 + 0.05, rl1 - 0.1, rl2 + 0.1, r - 0.06, r + 0.08, 'trim', 'body')
                slab(M, sx * 0.47 - 0.05, sx * 0.47 + 0.05, fl - 0.6, fl + 0.6, 0.64, 0.7, 'steel', 'body')
        # front bumper with a winch and towing shackles
        slab(M, -1.18, 1.18, yF, yF + 0.2, 0.62, 0.92, 'paint', 'bumpF', r=0.02 if not lo else 0, seg=1)
        cyl(M, (-0.38, yF + 0.02, 1.02), (0.38, yF + 0.02, 1.02), 0.13, 8 if lo else 14, 'trim', 'bumpF')
        if not lo:
            for sx in (1, -1):
                slab(M, sx * 0.44 - 0.04, sx * 0.44 + 0.04, yF - 0.08, yF + 0.2, 0.88, 1.14, 'paint', 'bumpF')
                pts = [(sx * 0.85, yF - 0.04 + math.cos(2 * math.pi * k / 8) * 0.06, 0.7 + math.sin(2 * math.pi * k / 8) * 0.06) for k in range(8)]
                tube(M, pts, 0.016, 5, 'trim', 'bumpF', closed=True)
            cyl(M, (-0.3, yF + 0.02, 1.02), (0.3, yF + 0.02, 1.02), 0.14, 14, 'steel', 'bumpF')
        # the narrow engine hood, radiator and its brush guard
        slab(M, -0.6, 0.6, -3.12, cy0 + 0.02, 1.0, 1.66, 'paint', 'hood', r=0.07 if not lo else 0, seg=seg)
        slab(M, -0.56, 0.56, -3.2, -3.1, 0.92, 1.6, 'trim', 'hood')
        if not lo:
            for k in range(9):  # guard bars
                x = -0.48 + k * 0.12
                slab(M, x - 0.018, x + 0.018, -3.27, -3.22, 0.9, 1.6, 'paint', 'hood')
            slab(M, -0.56, 0.56, -3.28, -3.2, 1.56, 1.62, 'paint', 'hood')
            slab(M, -0.56, 0.56, -3.28, -3.2, 0.88, 0.94, 'paint', 'hood')
            for sx in (1, -1):  # louvres down each side of the hood, the hood's hinge line on top
                for k in range(5):
                    panel(M, (sx * 0.603, -2.6 + k * 0.17, 1.38), RX(sx), 0.11, 0.26, 'trim', 'hood')
            box(M, (0, -2.3, 1.665), (0.02, 1.6, 0.012), RS, 'trim', 'hood')
        # flat front fenders, the headlamps standing on them in guards, steps up to the cab
        for sx in (1, -1):
            x0, x1 = sorted((sx * 0.6, sx * 1.22))
            slab(M, x0, x1, -3.06, cy0 + 0.05, 1.18, 1.23, 'paint', 'body')
            slab(M, x0, x1, -3.1, -3.04, 0.94, 1.23, 'paint', 'body')
            xa, xb = sorted((sx * 1.18, sx * 1.22))
            slab(M, xa, xb, -3.06, cy0 + 0.05, 1.04, 1.2, 'paint', 'body')
            hx = sx * 0.9
            cyl(M, (hx, -2.84, 1.38), (hx, -2.98, 1.38), 0.13, 8 if lo else 14, 'paint', 'body')
            ring = [M.vert((hx + math.cos(2 * math.pi * k / 12) * 0.105, -2.985, 1.38 + math.sin(2 * math.pi * k / 12) * 0.105)) for k in range(12)]
            disk(M, ring, (hx, -2.99, 1.38), 'lamp_head', 'body', flip=True)
            bar(M, (hx, -2.84, 1.23), (hx, -2.84, 1.27), 0.08, 0.08, 'paint', 'body')
            if not lo:
                tube(M, [(hx - 0.17, -2.8, 1.23), (hx - 0.17, -3.06, 1.23), (hx - 0.17, -3.06, 1.58), (hx + 0.17, -3.06, 1.58), (hx + 0.17, -3.06, 1.23), (hx + 0.17, -2.8, 1.23)], 0.014, 5, 'paint', 'body')
                box(M, (sx * 0.9, -3.0, 1.29), (0.1, 0.02, 0.05), RF, 'lamp_amber', 'body')
                for k in range(2):
                    slab(M, *sorted((sx * 0.98, sx * 1.22)), cy0 + 0.1, cy0 + 0.4, 0.62 + k * 0.32, 0.65 + k * 0.32, 'steel', 'body')
        # the cab: lower tub, windshield in a frame, roof, back wall with a small window
        slab(M, -1.1, 1.1, cy0, cy1, 0.95, 1.66, 'paint', 'body', mats={'bottom': 'trim'})
        slab(M, -1.1, 1.1, cy1 - 0.1, cy1, 1.66, 2.42, 'paint', 'body')
        slab(M, -1.14, 1.14, cy0 + 0.02, cy1 + 0.02, 2.42, 2.52, 'paint', 'cabin', r=0.03 if not lo else 0, seg=1)
        z0, z1, y0, y1 = 1.7, 2.38, cy0 + 0.02, cy0 + 0.1
        nW = V3((0, -(z1 - z0), (y1 - y0))).normalized()
        for xa, xb in ((0.04, 1.05), (-1.05, -0.04)):
            F(M, [(xa, y0, z0), (xb, y0, z0), (xb, y1, z1), (xa, y1, z1)], nW, 'glass', 'cabin')
            if not lo:
                F(M, [(xa, y0 + 0.012, z0), (xb, y0 + 0.012, z0), (xb, y1 + 0.012, z1), (xa, y1 + 0.012, z1)], -nW, 'glass', 'cabin')
        for x in (-1.08, 0.0, 1.08):
            bar(M, (x, y0 - 0.01, 1.64), (x, y1 - 0.01, 2.44), 0.07 if x else 0.06, 0.06, 'paint', 'cabin')
        bar(M, (-1.1, y0 - 0.01, 1.68), (1.1, y0 - 0.01, 1.68), 0.06, 0.06, 'paint', 'cabin')
        bar(M, (-1.1, y1 - 0.01, 2.39), (1.1, y1 - 0.01, 2.39), 0.06, 0.06, 'paint', 'cabin')
        panel(M, (0, cy1 + 0.004, 2.08), RB, 0.7, 0.26, 'glass', 'body')
        for sx in (1, -1):
            x0, x1 = sorted((sx * 1.04, sx * 1.1))
            slab(M, x0, x1, cy1 - 0.12, cy1, 1.66, 2.42, 'paint', 'body')  # B pillars
            x0, x1 = sorted((sx * 1.04, sx * 1.1))
            slab(M, x0, x1, cy0, cy0 + 0.1, 1.66, 2.42, 'paint', 'body')  # A pillars
        # doors
        for sx in (1, -1):
            part = 'doorL' if sx > 0 else 'doorR'
            d0, d1 = cy0 + 0.1, cy1 - 0.12
            x0, x1 = sorted((sx * 1.1, sx * 1.16))
            slab(M, x0, x1, d0, d1, 0.98, 1.7, 'paint', part, r=0.012 if not lo else 0, seg=1)
            slab(M, x0, x1, d0, d0 + 0.06, 1.7, 2.4, 'paint', part)
            slab(M, x0, x1, d1 - 0.06, d1, 1.7, 2.4, 'paint', part)
            slab(M, x0, x1, d0, d1, 2.34, 2.4, 'paint', part)
            panel(M, (sx * 1.135, (d0 + d1) / 2, 2.02), RX(sx), d1 - d0 - 0.12, 0.64, 'glass', part)
            if not lo:
                panel(M, (sx * 1.125, (d0 + d1) / 2, 2.02), RX(-sx), d1 - d0 - 0.12, 0.64, 'glass', part)
                box(M, (sx * 1.17, d1 - 0.18, 1.5), (0.035, 0.16, 0.035), RX(sx), 'trim', part)
                for z in (1.15, 1.55):
                    box(M, (sx * 1.165, d0 + 0.02, z), (0.03, 0.06, 0.1), RX(sx), 'trim', part)
                panel(M, (sx * 1.163, (d0 + d1) / 2, 1.3), RX(sx), d1 - d0 - 0.2, 0.5, 'paint', part)
        # mirrors on arms, the fuel tank and battery box under the doors, air cleaner, exhaust stack
        for sx in (1, -1):
            tube(M, [(sx * 1.1, cy0 + 0.05, 1.95), (sx * 1.42, cy0 - 0.02, 1.95)], 0.016, 4 if lo else 6, 'trim', 'body')
            tube(M, [(sx * 1.1, cy0 + 0.05, 2.25), (sx * 1.42, cy0 - 0.02, 2.25)], 0.016, 4 if lo else 6, 'trim', 'body')
            bx(M, sx * 1.39, sx * 1.47, cy0 - 0.1, cy0 + 0.02, 1.88, 2.32, 'trim', 'body')
            if not lo:
                panel(M, (sx * 1.43, cy0 + 0.025, 2.1), RB, 0.06, 0.4, 'chrome', 'body')
        slab(M, 0.6, 1.06, cy0 + 0.15, cy1 - 0.2, 0.55, 0.92, 'paint', 'body', r=0.05 if not lo else 0, seg=seg)  # fuel tank (left)
        slab(M, -1.06, -0.62, cy0 + 0.15, cy1 - 0.3, 0.55, 0.9, 'paint', 'body')  # battery box (right)
        if not lo:
            cyl(M, (0.83, cy1 - 0.32, 0.92), (0.83, cy1 - 0.32, 0.96), 0.06, 8, 'trim', 'body')  # filler cap
            rbox(M, (-1.0, cy0 - 0.2, 1.55), (0.26, 0.6, 0.3), RF, 'paint', 'body', seg=(2, 2), e=0.3)  # air cleaner
            cyl(M, (-0.98, cy1 + 0.1, 1.0), (-0.98, cy1 + 0.1, 2.75), 0.055, 10, 'trim', 'body')  # exhaust stack
            cyl(M, (-0.98, cy1 + 0.1, 1.9), (-0.98, cy1 + 0.1, 2.5), 0.08, 10, 'steel', 'body')  # its heat shield
        # the spare wheel behind the cab
        cyl(M, (0, cy1 + 0.02, 1.62), (0, cy1 + 0.3, 1.62), 0.5, 10 if lo else 20, 'rubber', 'cargo')
        if not lo:
            cyl(M, (0, cy1 + 0.0, 1.62), (0, cy1 + 0.32, 1.62), 0.28, 12, 'paint', 'cargo')
        # bed: floor, steel sides, front wall, tailgate; wooden troop benches down both sides
        slab(M, -BW, BW, by0, by1, 1.18, 1.3, 'paint', 'cargo', mats={'bottom': 'trim'})
        for sx in (1, -1):
            x0, x1 = sorted((sx * (BW - 0.05), sx * BW))
            slab(M, x0, x1, by0, by1, 1.3, 1.9, 'paint', 'cargo')
            if not lo:
                for k in range(7):  # stake pockets / stiffeners
                    y = by0 + 0.2 + k * (by1 - by0 - 0.4) / 6
                    xa, xb = sorted((sx * BW, sx * (BW + 0.03)))
                    slab(M, xa, xb, y - 0.04, y + 0.04, 1.2, 1.9, 'paint', 'cargo')
                xa, xb = sorted((sx * 0.72, sx * (BW - 0.05)))
                slab(M, xa, xb, by0 + 0.15, by1 - 0.15, 1.62, 1.66, 'wood', 'cargo')  # bench seats
                for k in range(4):
                    y = by0 + 0.3 + k * (by1 - by0 - 0.6) / 3
                    slab(M, *sorted((sx * 0.74, sx * 0.78)), y - 0.03, y + 0.03, 1.3, 1.62, 'steel', 'cargo')
                xa, xb = sorted((sx * (BW - 0.09), sx * (BW - 0.05)))
                slab(M, xa, xb, by0 + 0.15, by1 - 0.15, 1.68, 1.98, 'wood', 'cargo')  # bench backs
        slab(M, -BW, BW, by0, by0 + 0.06, 1.3, 1.9, 'paint', 'cargo')
        slab(M, -BW + 0.05, BW - 0.05, by1 - 0.06, by1, 1.3, 1.86, 'paint', 'cargo')
        # the canvas cover on its bows, sagging a little between them, open at the back under a rolled-up flap
        bows = [by0 + 0.03 + k * (by1 - by0 - 0.06) / 4 for k in range(5)]
        ns = 12 if lo else 40
        ys = [by0 + (by1 - by0) * k / ns for k in range(ns + 1)]
        def sag_at(y):
            for b0, b1 in zip(bows, bows[1:]):
                if b0 <= y <= b1:
                    return -0.045 * math.sin(math.pi * (y - b0) / (b1 - b0))
            return 0.0
        for ya, yb in zip(ys, ys[1:]):
            A, B = canvas_sec(sag_at(ya)), canvas_sec(sag_at(yb))
            loft_y(M, A, ya, B, yb, 'milcanvas', 'cargo', caps=(False, False), closed=False)
            # the inside, seen through the open back
            Ai = [(x * 0.99, z - 0.012) for x, z in A]
            Bi = [(x * 0.99, z - 0.012) for x, z in B]
            for i in range(len(Ai) - 1):
                mx, mz = (Ai[i][0] + Ai[i + 1][0]) / 2, (Ai[i][1] + Ai[i + 1][1]) / 2
                F(M, [(Ai[i][0], ya, Ai[i][1]), (Ai[i + 1][0], ya, Ai[i + 1][1]), (Bi[i + 1][0], yb, Bi[i + 1][1]), (Bi[i][0], yb, Bi[i][1])], (-mx, 0, -(mz - 1.88)), 'milcanvas', 'cargo')
        Cf = canvas_sec(0)
        F(M, [(x, by0, z) for x, z in Cf], (0, -1, 0), 'milcanvas', 'cargo')
        top = [(x, z) for x, z in Cf if z >= 2.5]
        top = [(BW, 2.42)] + top + [(-BW, 2.42)]
        F(M, [(x, by1, z) for x, z in top], (0, 1, 0), 'milcanvas', 'cargo')
        F(M, [(x, by1 - 0.012, z) for x, z in top], (0, -1, 0), 'milcanvas', 'cargo')
        cyl(M, (-BW + 0.02, by1 + 0.06, 2.42), (BW - 0.02, by1 + 0.06, 2.42), 0.09, 6 if lo else 10, 'milcanvas', 'cargo')  # rolled flap
        if not lo:
            for b in bows[1:-1]:  # the bows showing through as ridges
                A = [(x * 1.006 + (0.004 if x > 0 else -0.004), z + 0.012) for x, z in canvas_sec(0)]
                loft_y(M, A, b - 0.03, A, b + 0.03, 'milcanvas', 'cargo', caps=(True, True), closed=False)
            for sx in (1, -1):  # lashing rail and tie-down loops along the bottom edge
                xa, xb = sorted((sx * BW, sx * (BW + 0.025)))
                slab(M, xa, xb, by0, by1, 1.86, 1.9, 'trim', 'cargo')
                for k in range(9):
                    y = by0 + 0.15 + k * (by1 - by0 - 0.3) / 8
                    box(M, (sx * (BW + 0.02), y, 1.95), (0.012, 0.03, 0.1), RS, 'trim', 'cargo')
        # rear: bumper with a pintle hook, tail lamps in guards, mud flaps
        slab(M, -1.12, 1.12, by1, by1 + 0.12, 0.8, 1.0, 'trim', 'bumpR')
        for sx in (1, -1):
            box(M, (sx * 0.95, by1 + 0.126, 0.9), (0.18, 0.012, 0.11), RS, 'lamp_tail', 'bumpR')
            if not lo:
                box(M, (sx * 0.95, by1 + 0.126, 0.97), (0.18, 0.012, 0.04), RS, 'lamp_amber', 'bumpR')
                tube(M, [(sx * 0.84, by1 + 0.12, 0.82), (sx * 0.84, by1 + 0.2, 0.82), (sx * 0.84, by1 + 0.2, 1.04), (sx * 1.06, by1 + 0.2, 1.04), (sx * 1.06, by1 + 0.2, 0.82), (sx * 1.06, by1 + 0.12, 0.82)], 0.012, 5, 'trim', 'bumpR')
                box(M, (sx * tr / 2, rl2 + r + 0.15, 0.55), (0.42, 0.015, 0.6), RS, 'rubber', 'cargo')
                box(M, (sx * tr / 2, fl + r + 0.12, 0.72), (0.42, 0.015, 0.5), RS, 'rubber', 'body')
        box(M, (0, by1 + 0.17, 0.86), (0.14, 0.12, 0.12), RS, 'trim', 'bumpR')
        # inside the cab: floor, dash, a big flat wheel, two seats
        slab(M, -1.04, 1.04, cy0 + 0.1, cy1 - 0.12, 1.0, 1.04, 'interior', 'interior')
        slab(M, -1.04, 1.04, cy0 + 0.08, cy0 + 0.35, 1.04, 1.68, 'interior', 'interior')
        for sx in (1, -1):
            seat_block(M, (sx * 0.5, -0.62, 1.45), 0.52, lo, back=0.62)
        steering(M, (0.5, -1.12, 1.9), 0.22, 0.85, lo)
    assemble(key, root, Mh, Ml, None, pivots={
        'hood': (0, cy0, 1.66), 'bumpF': (0, yF + 0.2, 0.77), 'bumpR': (0, by1, 0.9),
        'doorL': (1.16, cy0 + 0.1, 0), 'doorR': (-1.16, cy0 + 0.1, 0)})
    E(root, 'w_FL', (tr / 2, fl, r))
    E(root, 'w_FR', (-tr / 2, fl, r))
    E(root, 'w_RL', (tr / 2, rl1, r))
    E(root, 'w_RR', (-tr / 2, rl1, r))
    E(root, 'w_RL2', (tr / 2, rl2, r))
    E(root, 'w_RR2', (-tr / 2, rl2, r))
    E(root, 'seat_D', (0.5, -0.62, 1.45))
    E(root, 'seat_P', (-0.5, -0.62, 1.45))
    for nm, x, y in (('RL', 0.95, 0.9), ('RR', -0.95, 0.9), ('R2L', 0.95, 2.1), ('R2R', -0.95, 2.1)):
        E(root, 'seat_' + nm, (x, y, 1.66))
    E(root, 'lamp_head_L', (0.9, -3.0, 1.38))
    E(root, 'lamp_head_R', (-0.9, -3.0, 1.38))
    E(root, 'lamp_tail_L', (0.95, by1 + 0.14, 0.9))
    E(root, 'lamp_tail_R', (-0.95, by1 + 0.14, 0.9))
    E(root, 'exh_0', (-0.98, cy1 + 0.1, 2.78))
    return root


# ================================================================ transport helicopter
# --- "Riverhawk UH-6": a twin-engine utility helicopter (generic medium-lift class, Black Hawk size): fuselage 15.3 m
#     nose to tail, 2.36 m wide, a four-blade 16.4 m main rotor with its hub 3.9 m up, a four-blade tail rotor on the
#     right of a swept fin, fixed tailwheel gear, two pilots and four in the cabin behind big sliding doors
RH_MAST = (0, -2.4, 3.9)
RH_TR = (-0.36, 7.55, 3.55)


def build_riverhawk(key):
    root = new_root(key)
    yN, yT = -7.0, 8.0
    Mh, Ml = Mesh(), Mesh(True)
    # fuselage stations: y, half width, belly, top, squareness (1 round .. 0.3 boxy)
    ST = [(-7.0, 0.1, 1.06, 1.34, 0.8), (-6.9, 0.42, 0.9, 1.6, 0.65), (-6.6, 0.72, 0.75, 1.86, 0.55), (-6.1, 0.95, 0.65, 2.16, 0.45),
          (-5.5, 1.08, 0.6, 2.42, 0.38), (-4.8, 1.16, 0.57, 2.54, 0.32), (-4.5, 1.18, 0.56, 2.55, 0.3), (-1.2, 1.18, 0.56, 2.55, 0.3), (-0.4, 1.1, 0.7, 2.52, 0.36),
          (0.6, 0.86, 1.08, 2.45, 0.5), (1.5, 0.55, 1.5, 2.38, 0.62), (3.0, 0.42, 1.66, 2.34, 0.72), (5.0, 0.33, 1.76, 2.32, 0.8),
          (6.6, 0.27, 1.82, 2.32, 0.85), (7.4, 0.22, 1.88, 2.4, 0.9), (8.0, 0.1, 2.02, 2.38, 1.0)]

    def at(y, k):
        return curve([(s[0], s[k]) for s in ST], y)

    def glass_at(y, ca, sa):
        if -6.75 < y < -5.55 and 0.12 < ca < 0.97 and abs(sa) > 0.06:
            return True  # windshields (split down the middle)
        if -5.4 < y < -4.7 and -0.2 < ca < 0.6:
            return True  # cockpit door windows
        if -6.8 < y < -6.0 and -0.75 < ca < -0.2:
            return True  # chin windows
        return False

    for M, lo in ((Mh, False), (Ml, True)):
        N, K = (18, 12) if lo else (72, 32)
        ys = []
        for i in range(N + 1):  # more stations up front where it curves
            t = i / N
            ys.append(yN + (yT - yN) * (t ** 1.35))
        rings = []
        for y in ys:
            hw, zb, zt, e = at(y, 1), at(y, 2), at(y, 3), at(y, 4)
            zc, hh = (zb + zt) / 2, (zt - zb) / 2
            ring = []
            for k in range(K):
                a = 2 * math.pi * k / K
                s, c = math.sin(a), math.cos(a)
                ring.append(M.vert((math.copysign(abs(s) ** e, s) * hw, y, zc + math.copysign(abs(c) ** e, c) * hh)))
            rings.append((y, ring))
        for (y0, r0), (y1, r1) in zip(rings, rings[1:]):
            ym = (y0 + y1) / 2
            for k in range(K):
                k2 = (k + 1) % K
                am = 2 * math.pi * (k + 0.5) / K
                m = 'glass' if glass_at(ym, math.cos(am), math.sin(am)) else 'paint'
                M.quad(r0[k], r0[k2], r1[k2], r1[k], m, 'body')
        disk(M, rings[0][1], (0, yN - 0.06, 1.32), 'paint', 'body', flip=True)
        disk(M, rings[-1][1], (0, yT + 0.04, 2.2), 'paint', 'body')
        # engines on the roof either side of the transmission, their exhaust suppressors, the mast fairing
        sg = (3, 2) if lo else (6, 4)
        for sx in (1, -1):
            rbox(M, (sx * 0.6, -1.5, 2.8), (0.66, 0.62, 3.3), RF, 'paint', 'body', seg=sg, e=0.4)
            cyl(M, (sx * 0.6, -3.17, 2.82), (sx * 0.6, -3.12, 2.82), 0.21, 8 if lo else 14, 'trim', 'body')
            bar(M, (sx * 0.62, 0.05, 2.86), (sx * 1.0, 0.95, 2.7), 0.32, 0.3, 'trim', 'body')
        rbox(M, (0, -2.4, 2.86), (0.72, 0.56, 1.7), RF, 'paint', 'body', seg=sg, e=0.4)
        rbox(M, (0, -0.1, 2.62), (0.9, 0.36, 2.4), RF, 'paint', 'body', seg=sg, e=0.45)
        cyl(M, (0, -2.4, 3.05), (0, -2.4, 3.8), 0.15, 8 if lo else 14, 'trim', 'body')
        # the swept fin with the tail-rotor gearbox, the stabilator across the tail
        prism(M, [(5.95, 2.2), (7.3, 4.15), (7.95, 4.22), (8.1, 3.55), (8.06, 2.1), (6.8, 2.1)], 'x', -0.1, 0.1, 'paint', 'body')
        rbox(M, (-0.14, 7.62, 3.55), (0.28, 0.4, 0.5), RF, 'paint', 'body', seg=(2, 2) if lo else (4, 3), e=0.4)
        stab = [(0.0, 7.02), (2.2, 7.38), (2.2, 7.92), (0.0, 7.95), (-2.2, 7.92), (-2.2, 7.38)]
        prism(M, stab, 'z', 1.98, 2.06, 'paint', 'body')
        # landing gear: two main wheels on struts and drag beams under the cockpit's back corners, a tailwheel
        for sx in (1, -1):
            hub = (sx * 1.5, -4.5, 0.36)
            wheel_x(M, hub, 0.36, 0.24, 'body', lo)
            bar(M, (sx * 1.0, -4.3, 0.95), (sx * 1.38, -4.5, 0.36), 0.1, 0.1, 'trim', 'body')
            bar(M, (sx * 0.62, -5.0, 0.64), (sx * 1.38, -4.5, 0.36), 0.08, 0.08, 'trim', 'body')
            bar(M, (sx * 1.12, -4.45, 1.5), (sx * 1.4, -4.5, 0.42), 0.09, 0.09, 'steel', 'body')
        bar(M, (0, 5.9, 1.82), (0, 6.3, 0.24), 0.08, 0.08, 'trim', 'body')
        wheel_x(M, (0, 6.32, 0.22), 0.22, 0.14, 'body', lo)
        # cabin doors (sliding, on a track) with windows, the gunner's windows, the cockpit doors' outlines
        for sx in (1, -1):
            x = sx * 1.192
            panel(M, (x, -3.0, 1.8), RX(sx), 0.9, 0.5, 'glass', 'body')
            panel(M, (x, -4.25, 1.78), RX(sx), 0.36, 0.52, 'glass', 'body')
            if not lo:
                panel(M, (x - sx * 0.02, -3.0, 1.8), RX(-sx), 0.9, 0.5, 'glass', 'body')
                for (ya, yb, za, zb) in ((-3.95, -1.95, 2.22, 2.25), (-3.95, -1.95, 0.95, 0.98), (-3.98, -3.95, 0.95, 2.25), (-1.98, -1.95, 0.95, 2.25),
                                         (-5.95, -4.62, 2.37, 2.4), (-4.65, -4.62, 0.85, 2.4), (-4.5, -4.0, 2.07, 2.1), (-4.5, -4.0, 1.48, 1.51)):
                    panel(M, (x + sx * 0.002, (ya + yb) / 2, (za + zb) / 2), RX(sx), yb - ya, zb - za, 'trim', 'body')
                bar(M, (x + sx * 0.03, -4.0, 2.33), (x + sx * 0.03, 0.2, 2.33), 0.05, 0.05, 'trim', 'body')  # door track
                box(M, (x + sx * 0.02, -2.2, 1.6), (0.03, 0.05, 0.22), RX(sx), 'trim', 'body')  # door handle
                box(M, (sx * 1.22, -4.0, 0.62), (0.3, 0.28, 0.03), RS, 'trim', 'body')  # boarding step
        # under the nose: the landing light; on top: wire cutters, antennas; the pitot probes
        box(M, (0, -6.55, 0.74), (0.2, 0.2, 0.03), RS, 'lamp_head', 'body')
        box(M, (0, 8.08, 4.22), (0.08, 0.08, 0.06), RS, 'lamp_tail', 'body')
        if not lo:
            box(M, (1.21, -1.0, 1.7), (0.02, 0.08, 0.08), RX(1), 'lamp_tail', 'body')  # nav lights: red left,
            box(M, (-1.21, -1.0, 1.7), (0.02, 0.08, 0.08), RX(-1), 'lamp_drl', 'body')  # (white right)
            bar(M, (0, -6.2, 2.25), (0, -5.3, 2.75), 0.03, 0.06, 'trim', 'body')
            bar(M, (0, -6.9, 1.0), (0, -6.6, 0.55), 0.03, 0.06, 'trim', 'body')
            for sx in (1, -1):
                bar(M, (sx * 0.35, -6.7, 1.7), (sx * 0.4, -7.35, 1.72), 0.025, 0.025, 'chrome', 'body')
            for y in (1.5, 3.5):
                bar(M, (0, y, 2.36), (0, y + 0.35, 2.75), 0.02, 0.12, 'trim', 'body')
            box(M, (0, -1.0, 0.55), (0.3, 0.3, 0.06), RS, 'trim', 'body')  # cargo hook
        # inside: cockpit floor, instrument panel and glareshield, two pilot seats; the cabin's floor, back wall and
        # four seats
        slab(M, -0.95, 0.95, -6.3, -4.55, 0.68, 0.72, 'interior', 'interior')
        slab(M, -0.98, 0.98, -6.05, -5.82, 1.1, 1.55, 'interior', 'interior')
        slab(M, -0.16, 0.16, -5.85, -4.8, 0.72, 1.1, 'interior', 'interior')
        slab(M, -1.12, 1.12, -4.55, -1.2, 0.72, 0.76, 'interior', 'interior')
        slab(M, -1.12, 1.12, -1.25, -1.15, 0.76, 2.45, 'interior', 'interior')
        for sx in (1, -1):
            seat_block(M, (sx * 0.52, -5.05, 1.12), 0.5, lo, back=0.62)
            seat_block(M, (sx * 0.55, -3.4, 1.2), 0.52, lo, back=0.6)
            seat_block(M, (sx * 0.55, -2.4, 1.2), 0.52, lo, back=0.6)
            if not lo:
                bar(M, (sx * 0.52, -5.45, 0.75), (sx * 0.52, -5.55, 1.2), 0.03, 0.03, 'trim', 'interior')  # cyclic
    assemble(key, root, Mh, Ml, None)
    # the rotors: separate parts the game spins (main rotor about its mast, the tail rotor about its axle across the fin)
    Mr = Mesh()
    for k in range(4):
        a = math.pi / 2 * k + 0.4
        d = V3((math.cos(a), math.sin(a), 0))
        R = (V3((math.sin(a), -math.cos(a), 0)), d, V3((0, 0, 1)))
        L = 7.85
        box(Mr, d * (0.35 + L / 2), (0.53, L, 0.06), R, 'trim', 'hi')
        box(Mr, d * (0.35 + L + 0.08), (0.4, 0.16, 0.05), R, 'paint', 'hi')  # tip cap
        bar(Mr, (0, 0, 0.0), tuple(d * 0.45), 0.14, 0.14, 'steel', 'hi')
    cyl(Mr, (0, 0, -0.14), (0, 0, 0.14), 0.32, 12, 'trim', 'hi')
    cyl(Mr, (0, 0, 0.14), (0, 0, 0.3), 0.14, 10, 'steel', 'hi')
    Mt = Mesh()
    for k in range(4):
        a = math.pi / 2 * k + 0.2
        d = V3((0, math.cos(a), math.sin(a)))
        R = (V3((1, 0, 0)), d, V3((0, -math.sin(a), math.cos(a))))
        box(Mt, d * (0.12 + 0.78), (0.035, 1.56, 0.26), R, 'trim', 'hi')
    cyl(Mt, (-0.12, 0, 0), (0.12, 0, 0), 0.1, 10, 'steel', 'hi')
    for nm, loc, Mm in (('rotor', RH_MAST, Mr), ('tailrotor', RH_TR, Mt)):
        e = bpy.data.objects.new(nm, None)
        link(e)
        e.location = loc
        e.parent = root
        o = Mm.build(key + '__' + nm + '_hi', 'hi', (0, 0, 0))
        o.parent = e
    E(root, 'seat_D', (0.52, -5.05, 1.12))
    E(root, 'seat_P', (-0.52, -5.05, 1.12))
    for nm, x, y in (('RL', 0.55, -3.4), ('RR', -0.55, -3.4), ('R2L', 0.55, -2.4), ('R2R', -0.55, -2.4)):
        E(root, 'seat_' + nm, (x, y, 1.2))
    E(root, 'lamp_head_L', (0, -6.55, 0.72))
    E(root, 'lamp_tail_L', (0, 8.1, 4.25))
    return root


# ---------------------------------------------------------------- build + export
BUILD = {'mudcat': lambda: build_mudcat('mudcat'), 'packmule': lambda: build_packmule('packmule'), 'riverhawk': lambda: build_riverhawk('riverhawk')}
# vehicle type order (src/vehicles.js TYPES from index 86; carmodel.js KEYS)
ORDER = ['mudcat', 'packmule', 'riverhawk']


def build_all(keys=None):
    reset()
    make_mats()
    BUILT.clear()
    roots = []
    for k in keys or ORDER:
        r = BUILD[k]()
        for c in r.children_recursive:
            base = c.name.split('.')[0]
            if '__' in base:
                base = base.split('__', 1)[1]
            c.name = k + '__' + base
        roots.append(r)
    return roots


ONLY = os.environ.get('ONLY')
roots = build_all(ONLY.split(',') if ONLY else None)
stats = {}
for r in roots:
    hi = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in r.children_recursive if o.type == 'MESH' and o.name.endswith('_hi'))
    lo = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in r.children_recursive if o.type == 'MESH' and o.name.endswith('_lo'))
    stats[r.name[4:]] = (hi, lo)
print('TRIS', stats)
result = {'built': [r.name for r in roots]}
PREV = os.environ.get('PREVIEW')
if PREV:
    os.makedirs(PREV, exist_ok=True)
    for r in roots:
        k = r.name[4:]
        mine = set(o.name for o in r.children_recursive)
        for o in bpy.data.objects:  # one vehicle at a time, hi detail only
            o.hide_render = o.name not in mine or o.name.endswith('_lo')
        big = 1.0 if k != 'riverhawk' else 2.4
        wh = []
        for c in r.children:  # stand-in tyres for the shots (the game adds the real wheel)
            if c.name.split('__')[-1].startswith('w_'):
                rr = c.location.z
                bpy.ops.mesh.primitive_cylinder_add(radius=rr, depth=0.32, location=c.location, rotation=(0, math.pi / 2, 0))
                o = bpy.context.object
                o.data.materials.append(MAT['tire'])
                wh.append(o)
        for yaw, pitch, tag in ((35, 12, 'fq'), (150, 14, 'rq'), (90, 2, 'side'), (0, 4, 'front'), (200, 55, 'top')):
            preview(os.path.join(PREV, '%s_%s.png' % (k, tag)), target=(0, 0, 1.2 * big), dist=(8.5 if k == 'mudcat' else 11) * big, yaw=yaw, pitch=pitch, size=(900, 600), lens=40)
        for o in wh:
            bpy.data.objects.remove(o, do_unlink=True)
if os.environ.get('EXPORT', '1') == '1':
    objs = [o for o in bpy.data.objects if o.name.startswith('car_')]
    for o in objs:
        o.location = (0, 0, 0)
    result['kb'] = export_glb(os.environ.get('OUTNAME', 'cars4'), objs)
print('RESULT', result)
