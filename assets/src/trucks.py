# Truck bodies (run by cars.py): the parts a working truck is made of (doors that stand off their openings, roll-up shutters,
# windows in rubber frames, ladders, grab rails, lamp clusters) and the bodies built from them.
# A body function is called for the near and the far model (lo) and returns where its tail lamps are; it builds behind the cab
# (yc: the cab's back, yR: the vehicle's end), into the part 'cargo'.
# A place on a wall: c = the spot on the wall's face, R = RX(side) / RF / RB / RU (right, up, out).


def hatch(M, c, R, w, h, m='paint', part='cargo', handle='r', off=0.0, hinges=True, vent=False):
    """a door on a body's side: a dark gap round it, the door standing a little proud, hinges and a recessed handle"""
    c = Vector(c)
    if M.lo:
        return
    panel(M, c + R[2] * (0.002 + off), R, w + 0.016, h + 0.016, 'trim', part)
    chamfer(M, c + R[2] * (0.009 + off), (w, h, 0.018), R, m, part, 0.006)
    f = c + R[2] * (0.018 + off)
    if handle:
        s = {'r': 1, 'l': -1, 'c': 0}[handle]
        q = f + R[0] * s * (w / 2 - 0.1) + (R[1] * (h * 0.32) if s == 0 else Vector())
        panel(M, q + R[2] * 0.001, R, 0.11, 0.075, 'trim', part)
        chamfer(M, q + R[2] * 0.012, (0.085, 0.022, 0.012), R, 'chrome', part, 0.004)
        if hinges and s:
            for z in (-0.36, 0.36):
                cyl(M, c + R[0] * (-s * (w / 2 + 0.006)) + R[1] * (z * h - 0.05) + R[2] * (0.016 + off), c + R[0] * (-s * (w / 2 + 0.006)) + R[1] * (z * h + 0.05) + R[2] * (0.016 + off), 0.011, 8, 'chrome', part)
    if vent:
        n = max(3, int(h * 0.5 / 0.05))
        for k in range(n):
            chamfer(M, f + R[1] * ((k - (n - 1) / 2) * 0.05 + 0.02), (w * 0.6, 0.02, 0.014), R, 'trim', part, 0.005)


def shutter(M, c, R, w, h, m='steel', part='cargo', pitch=0.075, rails='chrome'):
    """a roll-up door: rounded slats between two guides, a bottom bar with a lift handle"""
    c = Vector(c)
    if M.lo:
        panel(M, c + R[2] * 0.004, R, w, h, m, part)
        return
    n = max(3, round(h / pitch))
    p = h / n
    prof = [(0.0, 0.002, -0.5), (0.12, 0.011, -0.55), (0.5, 0.015, 0.0), (0.88, 0.011, 0.55), (1.0, 0.002, 0.5)]
    for k in range(n):
        z = -h / 2 + k * p
        for (a, d0, t0), (b, d1, t1) in zip(prof, prof[1:]):
            f = []
            for s, q, d, t in ((-1, a, d0, t0), (1, a, d0, t0), (1, b, d1, t1), (-1, b, d1, t1)):
                f.append((c + R[0] * s * w / 2 + R[1] * (z + q * p) + R[2] * d, (R[2] + R[1] * t * 0.9).normalized()))
            M.nface(f, m, part)
    for s in (-1, 1):
        chamfer(M, c + R[0] * s * (w / 2 + 0.012) + R[2] * 0.012, (0.036, h + 0.03, 0.03), R, rails, part, 0.007)
    chamfer(M, c + R[1] * (h / 2 + 0.02) + R[2] * 0.014, (w + 0.06, 0.05, 0.036), R, rails, part, 0.008)
    chamfer(M, c + R[1] * (-h / 2 + 0.025) + R[2] * 0.018, (w - 0.01, 0.05, 0.02), R, rails, part, 0.006)
    q = c + R[1] * (-h / 2 + 0.05) + R[2] * 0.028
    tube(M, [q - R[0] * 0.12, q - R[0] * 0.11 + R[2] * 0.035, q + R[0] * 0.11 + R[2] * 0.035, q + R[0] * 0.12], 0.009, 7, 'trim', part)


def pane(M, c, R, w, h, part='cargo', r=0.05, tint=True):
    """a window in a rubber frame (dark behind the glass: there's no inside to see)"""
    c = Vector(c)
    if M.lo:
        panel(M, c + R[2] * 0.004, R, w, h, 'trim', part)
        return
    P = lambda x, y, z: c + R[0] * x + R[1] * y + R[2] * z
    q = rounded([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], r, 3)
    q1, q2 = grow(q, -0.012), grow(q, -0.03)
    n = len(q)
    M.nface([(P(x, y, 0.004), R[2]) for x, y in q2], 'trim', part)
    M.nface([(P(x, y, 0.0075), R[2]) for x, y in q2], 'glass', part)
    for k in range(n):
        j = (k + 1) % n
        o = lambda i: (R[0] * (q[i][0] - q2[i][0]) + R[1] * (q[i][1] - q2[i][1])).normalized()
        M.nface([(P(*q[k], 0.001), o(k)), (P(*q[j], 0.001), o(j)), (P(*q1[j], 0.014), (R[2] * 2 + o(j)).normalized()), (P(*q1[k], 0.014), (R[2] * 2 + o(k)).normalized())], 'trim', part)
        M.nface([(P(*q1[k], 0.014), (R[2] * 2 + o(k)).normalized()), (P(*q1[j], 0.014), (R[2] * 2 + o(j)).normalized()), (P(*q2[j], 0.006), (R[2] - o(j) * 0.8).normalized()), (P(*q2[k], 0.006), (R[2] - o(k) * 0.8).normalized())], 'trim', part)


def lite(M, c, R, w, h, m, part='cargo'):
    """a lamp on a wall (w wide, h tall)"""
    c = Vector(c)
    if M.lo:
        if min(w, h) >= 0.09:
            box(M, c + R[2] * 0.015, (w, h, 0.03), R, m, part)
        return
    lens(M, c + R[2] * 0.012, (w, h, 0.024), R, m, part)


def round_lite(M, c, R, r, m, part='cargo'):
    """a round lamp in a rubber ring"""
    c = Vector(c)
    if M.lo:
        M.face([M.vert(c + R[2] * 0.012 + R[0] * math.cos(math.pi * k / 4) * r + R[1] * math.sin(math.pi * k / 4) * r) for k in range(8)], m, part)
        return
    spin(M, c, R[2], [(0.0, r * 1.22), (0.012, r * 1.18), (0.013, r * 0.98)], 16, ['trim', 'trim'], part, both=False)
    spin(M, c, R[2], [(0.008, r), (0.018, r * 0.86), (0.024, r * 0.5), (0.026, 0)], 16, [m] * 3, part, both=False)


def rung_ladder(M, a, b, w, side, step=0.3, m='steel', part='cargo', rail=0.03):
    """a ladder from a to b: two rails `w` apart along the direction `side`, round rungs"""
    a, b, side = Vector(a), Vector(b), Vector(side).normalized()
    ax = (b - a)
    up = ax.normalized()
    R = (side, side.cross(up).normalized(), up)
    if M.lo:
        box(M, (a + b) / 2, (w, rail, ax.length), R, m, part)
        return
    for s in (-1, 1):
        chamfer(M, (a + b) / 2 + side * s * w / 2, (rail * 0.7, rail * 2, ax.length), R, m, part, 0.006)
    n = int(ax.length / step)
    for k in range(n):
        p = a + up * (ax.length * (k + 0.5) / n)
        cyl(M, p - side * w / 2, p + side * w / 2, 0.014, 7, m, part, caps=False)


def rail(M, pts, m='chrome', part='cargo', r=0.016):
    if not M.lo:
        tube(M, pts, r, 7, m, part)


def tail_cluster(M, x, yR, z, part='cargo', w=0.16, tall=False):
    """red / amber / white lamps in a row on the back (one side; call inside M.sides())"""
    if M.lo:
        return box(M, (x, yR + 0.015, z), (w * 2, 0.12, 0.03), RB, 'lamp_tail', part)
    if tall:
        chamfer(M, (x, yR + 0.008, z), (w + 0.05, 0.52, 0.016), RB, 'trim', part, 0.005)
        for k, (m, h) in enumerate((('lamp_tail', 0.2), ('lamp_amber', 0.12), ('lamp_rev', 0.1))):
            lite(M, (x, yR + 0.012, z + (0.14, -0.04, -0.17)[k]), RB, w, h, m, part)
        return
    chamfer(M, (x - w * 0.1, yR + 0.008, z), (w * 3 + 0.02, 0.16, 0.016), RB, 'trim', part, 0.005)
    for k, m in enumerate(('lamp_tail', 'lamp_amber', 'lamp_rev')):
        round_lite(M, (x + w * 0.9 - k * w, yR + 0.014, z), RB, w * 0.36, m, part)


def rear_plate(M, x, yR, z, part='cargo'):
    if M.lo:
        return
    chamfer(M, (x, yR + 0.006, z), (0.33, 0.175, 0.012), RB, 'trim', part, 0.004)
    panel(M, (x, yR + 0.0135, z), RB, 0.305, 0.152, 'plate', part, uv=(0.0, 0.0, 0.5, 0.25))


def tread(M, x0, x1, y0, y1, z, part='cargo', m='steel'):
    """a step: a plate with a turned-down edge and raised grips"""
    if M.lo:
        return
    slab(M, x0, x1, y0, y1, z - 0.045, z, m, part)
    n = max(2, int((x1 - x0) / 0.16))
    for k in range(n):
        x = lerp(x0 + 0.06, x1 - 0.06, k / max(1, n - 1))
        chamfer(M, (x, (y0 + y1) / 2, z + 0.003), (0.03, (y1 - y0) * 0.75, 0.008), RU, 'trim', part, 0.003)


def fender(M, y, r, x0, x1, part='cargo', m='trim', a0=-80, a1=80, off=0.07, z0=None):
    """a curved mudguard over a wheel at y (one side)"""
    rows, n = [], 4 if M.lo else 14
    for k in range(n + 1):
        a = math.radians(lerp(a0, a1, k / n))
        rows.append((math.sin(a), math.cos(a)))
    z = r if z0 is None else z0
    for (s0, c0), (s1, c1) in zip(rows, rows[1:]):
        for q, sg in ((r + off, -1), (r + off + 0.02, 1)):
            M.nface([((x0, y + s0 * q, z + c0 * q), (0, s0 * sg, c0 * sg)), ((x1, y + s0 * q, z + c0 * q), (0, s0 * sg, c0 * sg)), ((x1, y + s1 * q, z + c1 * q), (0, s1 * sg, c1 * sg)), ((x0, y + s1 * q, z + c1 * q), (0, s1 * sg, c1 * sg))], m, part)
        q0, q1 = r + off - 0.03, r + off + 0.02
        M.nface([((x1, y + s0 * q0, z + c0 * q0), (1, 0, 0)), ((x1, y + s1 * q0, z + c1 * q0), (1, 0, 0)), ((x1, y + s1 * q1, z + c1 * q1), (1, 0, 0)), ((x1, y + s0 * q1, z + c0 * q1), (1, 0, 0))], m, part)


def beacon(M, c, r=0.075, m='lamp_amber', part='cargo'):
    c = Vector(c)
    if M.lo:
        return cyl(M, c, c + Vector((0, 0, 0.13)), r, 8, m, part)
    spin(M, c, (0, 0, 1), [(-0.03, r * 1.2), (0.02, r * 1.2), (0.028, r)], 18, ['trim'] * 2, part, both=False, up=(0, 1, 0))
    spin(M, c, (0, 0, 1), [(0.026, r), (0.11, r * 0.95), (0.14, r * 0.7), (0.15, 0)], 18, [m] * 3, part, both=False, up=(0, 1, 0))


def box_body(M, S, total, yc, yR, lo):
    """16 ft dry-freight box: aluminium rails and posts round smooth white walls, a roll-up rear door, a rear step"""
    W = 2.44
    y0 = yc + 0.12
    z0, z1 = 1.05, 3.35
    chassis(M, S, yc - 0.3, yR - 0.05, lo)
    slab(M, -W / 2 + 0.01, W / 2 - 0.01, y0, yR - 0.02, z0, z1, 'paint2', 'cargo', r=0.05 if not lo else 0, seg=3, mats={'bottom': 'trim'})
    if not lo:
        for sx in M.sides():
            x = W / 2 - 0.01
            slab(M, x - 0.05, x + 0.014, yR - 0.1, yR + 0.012, z0 - 0.03, z1 + 0.01, 'steel', 'cargo')  # rear posts
            slab(M, x - 0.05, x + 0.012, y0 - 0.012, y0 + 0.08, z0 - 0.03, z1 + 0.01, 'steel', 'cargo')
            slab(M, x - 0.05, x + 0.013, y0, yR, z1 - 0.1, z1 + 0.012, 'steel', 'cargo')
            slab(M, x - 0.05, x + 0.013, y0, yR, z0 - 0.04, z0 + 0.1, 'steel', 'cargo')
            n = 7
            for k in range(1, n):  # the wall panels' joints
                panel(M, (x + 0.001, lerp(y0, yR, k / n), (z0 + z1) / 2), RX(1), 0.05, z1 - z0 - 0.2, 'paint2', 'cargo')
            for y in (y0 + 0.35, (y0 + yR) / 2, yR - 0.35):
                lite(M, (x + 0.012, y, z0 + 0.03), RX(1), 0.12, 0.045, 'lamp_amber' if y < yR - 1 else 'lamp_tail')
            lite(M, (x + 0.012, y0 + 0.2, z1 - 0.045), RX(1), 0.1, 0.045, 'lamp_amber')
            lite(M, (0.95, y0 - 0.008, z1 - 0.05), RF, 0.1, 0.045, 'lamp_amber')
        slab(M, -W / 2 + 0.05, W / 2 - 0.05, y0 - 0.014, y0 + 0.05, z1 - 0.12, z1 + 0.01, 'steel', 'cargo')
        slab(M, -W / 2 + 0.05, W / 2 - 0.05, yR - 0.1, yR + 0.014, z1 - 0.14, z1 + 0.012, 'steel', 'cargo')
        slab(M, -W / 2 + 0.05, W / 2 - 0.05, yR - 0.1, yR + 0.02, z0 - 0.16, z0 + 0.04, 'steel', 'cargo')
        shutter(M, (0, yR - 0.012, (z0 + z1) / 2 - 0.045), RB, W - 0.2, z1 - z0 - 0.2, 'paint2', pitch=0.12, rails='steel')
        for x in (-0.3, 0, 0.3):
            lite(M, (x, yR + 0.012, z1 - 0.06), RB, 0.1, 0.045, 'lamp_tail')
        for sx in M.sides():
            tail_cluster(M, 0.93, yR + 0.004, 0.94 + 0.03, w=0.13)
            slab(M, 0.3, 0.36, yR - 0.06, yR + 0.24, 0.52, 0.58, 'trim', 'cargo')
            rail(M, [(W / 2 - 0.18, yR + 0.015, 1.35), (W / 2 - 0.18, yR + 0.07, 1.4), (W / 2 - 0.18, yR + 0.07, 1.9), (W / 2 - 0.18, yR + 0.015, 1.95)])
        tread(M, -0.95, 0.95, yR + 0.06, yR + 0.3, 0.6)
        rear_plate(M, -0.45, yR + 0.014, 0.95)
    else:
        box(M, (0, yR - 0.005, 2.2), (W - 0.2, 2.1, 0.02), RB, 'paint2', 'cargo')
        for sx in (1, -1):
            box(M, (sx * 0.95, yR + 0.03, 0.97), (0.3, 0.12, 0.04), RB, 'lamp_tail', 'cargo')
    return {'lamp_tail_L': (0.95, yR + 0.05, 0.97), 'lamp_tail_R': (-0.95, yR + 0.05, 0.97)}


def garbage_body(M, S, total, yc, yR, lo):
    """rear-loader refuse body: a ribbed hopper, then the packer tailgate with its loading trough, rams and riding steps"""
    W = 2.48
    y0 = yc + 0.1
    yt = yR - 1.75  # the tailgate's seam
    chassis(M, S, yc - 0.3, yR - 0.3, lo, fuel=False)
    slab(M, -W / 2 + 0.03, W / 2 - 0.03, y0, yt, 1.0, 3.45, 'paint2', 'cargo', r=0.16 if not lo else 0, seg=4, mats={'bottom': 'trim'})
    prof = [(yt + 0.01, 1.0), (yt + 0.01, 3.45), (yt + 0.9, 3.3), (yR, 2.12), (yR, 1.98)]
    hop = [(yR, 1.98), (yR - 0.55, 1.75), (yR - 0.75, 1.3), (yR - 0.55, 0.98), (yR - 0.12, 0.95), (yR, 1.12)]  # the trough
    low = [(yR, 1.12), (yR + 0.0, 1.04), (yR - 0.3, 0.75), (yt + 0.2, 0.75)]
    xs = W / 2 - 0.02
    full = prof + low
    if lo:
        for sx in (1, -1):
            vs = [M.vert((sx * xs, y, z)) for y, z in full]
            M.face(vs if sx < 0 else vs[::-1], 'paint', 'cargo')
        n = len(full)
        for k in range(n):
            a, b = full[k], full[(k + 1) % n]
            q = [M.vert((xs, *a)), M.vert((xs, *b)), M.vert((-xs, *b)), M.vert((-xs, *a))]
            M.face(q, 'trim' if k == 4 else 'paint', 'cargo')
        for sx in (1, -1):
            box(M, (sx * (W / 2 - 0.15), yR + 0.02, 2.2), (0.16, 0.2, 0.04), RB, 'lamp_tail', 'cargo')
        return {'lamp_tail_L': (W / 2 - 0.15, yR + 0.04, 2.2), 'lamp_tail_R': (-W / 2 + 0.15, yR + 0.04, 2.2)}
    P = Vector
    # side plates: 9 cm thick cheeks with the trough cut out of them behind
    cheek = rounded(prof + hop[1:-1] + [(yR - 0.03, 1.12)] + low[1:], [0.02, 0.12, 0.25, 0.1, 0.05] + [0.1] * 4 + [0.04, 0.03, 0.1, 0.05], 3)
    def solid(poly, x0, x1, m):  # an outline in (y, z) given a thickness, its outer edge eased
        ar = sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly)))
        sg = 1 if ar > 0 else -1
        n, ins = len(poly), grow(poly, -0.012)
        for x, xx, p2, nx in ((x1, x1 - 0.012, ins, 1), (x0, x0, poly, -1)):
            ix = [M.vert((x, y, z)) for y, z in p2]
            for i in ix:
                M.vn[i] = Vector((nx, 0, 0))
            M.face(ix if (sg > 0) == (nx > 0) else ix[::-1], m, 'cargo')
        for k in range(n):
            j = (k + 1) % n
            d = P((0, (poly[j][1] - poly[k][1]) * sg, -(poly[j][0] - poly[k][0]) * sg)).normalized()
            M.nface([((x0, *poly[k]), d), ((x0, *poly[j]), d), ((x1 - 0.012, *poly[j]), d), ((x1 - 0.012, *poly[k]), d)], m, 'cargo')
            M.nface([((x1 - 0.012, *poly[k]), d), ((x1 - 0.012, *poly[j]), d), ((x1, *ins[j]), (1, 0, 0)), ((x1, *ins[k]), (1, 0, 0))], m, 'cargo')
    for sx in M.sides():
        solid(cheek, xs - 0.09, xs, 'paint')
    def skin(line, m, sg=1):  # a plate across between the cheeks
        for a, b in zip(line, line[1:]):
            d = P((0, (b[1] - a[1]) * sg, -(b[0] - a[0]) * sg)).normalized()
            M.nface([((xs - 0.05, *a), d), ((xs - 0.05, *b), d), ((-xs + 0.05, *b), d), ((-xs + 0.05, *a), d)], m, 'cargo')
    skin([(y - (0.012 if i else 0), z - 0.012) for i, (y, z) in enumerate(prof)], 'paint', -1)
    skin(hop, 'steel', -1)
    skin([(y - 0.01, z + 0.012) for y, z in low], 'paint', -1)
    skin([(yR - 0.5, 1.72), (yR - 0.3, 1.45), (yR - 0.36, 1.32)], 'trim', -1)  # the packer blade
    slab(M, -xs + 0.06, xs - 0.06, yR - 0.05, yR + 0.045, 1.04, 1.16, 'trim', 'cargo', r=0.03)  # the lip you tip a can over
    slab(M, -0.62, 0.62, yR - 0.02, yR + 0.03, 1.98, 2.1, 'trim', 'cargo', r=0.02)
    for sx in M.sides():
        n = 7
        for k in range(n):  # body ribs: a tapered channel
            y = lerp(y0 + 0.12, yt - 0.12, k / (n - 1))
            chamfer(M, (W / 2 - 0.012, y, 2.21), (0.11, 2.1, 0.055), RX(1), 'paint2', 'cargo', 0.02)
        for z in (1.12, 3.24):
            slab(M, W / 2 - 0.06, W / 2 + 0.028, y0 + 0.02, yt - 0.02, z - 0.05, z + 0.05, 'paint2', 'cargo', r=0.02)
        # the tailgate's ram, its hinge and the packer's ram
        a, b = P((xs + 0.045, yt - 0.55, 2.35)), P((xs + 0.045, yt + 0.55, 3.12))
        d = (b - a).normalized()
        cyl(M, a, a + d * 0.8, 0.05, 14, 'trim', 'cargo')
        cyl(M, a + d * 0.78, b, 0.028, 10, 'chrome', 'cargo')
        for q in (a, b):
            cyl(M, q + P((-0.07, 0, 0)), q + P((0.05, 0, 0)), 0.05, 12, 'paint', 'cargo')
        cyl(M, (xs - 0.1, yt + 0.02, 3.5), (xs + 0.03, yt + 0.02, 3.5), 0.06, 14, 'trim', 'cargo')
        cyl(M, (xs + 0.03, yR - 0.62, 2.5), (xs + 0.03, yR - 0.62, 1.95), 0.045, 12, 'trim', 'cargo')
        cyl(M, (xs + 0.03, yR - 0.62, 1.96), (xs + 0.03, yR - 0.5, 1.55), 0.024, 10, 'chrome', 'cargo')
        # riding step and grab bars
        tread(M, xs - 0.42, xs + 0.03, yR + 0.02, yR + 0.4, 0.62)
        for q in (xs - 0.36, xs - 0.05):
            slab(M, q - 0.02, q + 0.02, yR - 0.15, yR + 0.3, 0.58, 0.61, 'trim', 'cargo')
        rail(M, [(xs - 0.02, yR + 0.0, 1.45), (xs + 0.03, yR + 0.08, 1.5), (xs + 0.03, yR + 0.08, 2.0), (xs - 0.02, yR + 0.0, 2.05)], r=0.018)
        rail(M, [(xs - 0.005, yR - 0.35, 1.25), (xs + 0.075, yR - 0.35, 1.3), (xs + 0.075, yR - 0.35, 1.8), (xs - 0.005, yR - 0.35, 1.85)], r=0.018)
        lite(M, (W / 2 + 0.024, y0 + 0.3, 3.24), RX(1), 0.12, 0.05, 'lamp_amber')
        lite(M, (W / 2 + 0.024, yt - 0.3, 3.24), RX(1), 0.12, 0.05, 'lamp_tail')
        # lamps on the slope of the tailgate
        n_ = P((0, 1.18, 0.9)).normalized()
        R_ = (P((-1, 0, 0)), P((0, -0.9, 1.18)).normalized(), n_)
        for z, m in ((2.28, 'lamp_tail'), (2.52, 'lamp_amber'), (2.72, 'lamp_rev')):
            y = lerp(yR, yt + 0.9, (z - 2.12) / 1.18)
            lite(M, P((xs - 0.2, y, z)) - n_ * 0.004, R_, 0.17, 0.17 if m == 'lamp_tail' else 0.11, m)
        for k in range(4):  # chevron-striped guard on the cheek's edge
            pass
    decal_y = yR + 0.031
    panel(M, (0, decal_y, 2.04), RB, 1.2, 0.09, 'decal', 'cargo', uv=(0.752, 0.27, 0.99, 0.33))
    rear_plate(M, 0.55, yR - 0.2, 0.86)
    beacon(M, (0, yc - 0.6, S['cabin']['roof'] + 0.05))
    beacon(M, (0, yt - 0.12, 3.47), m='lamp_amber')
    return {'lamp_tail_L': (W / 2 - 0.2, yR + 0.0, 2.28), 'lamp_tail_R': (-W / 2 + 0.2, yR + 0.0, 2.28)}


def tow_body(M, S, total, yc, yR, lo):
    """wrecker: diamond-plate deck between tool boxes, a two-stage boom on a mast with its winch, a wheel lift behind"""
    W = 2.36
    y0 = yc + 0.12
    P = Vector
    ye = yR - 0.35
    chassis(M, S, yc - 0.3, yR - 0.1, lo, fuel=False)
    ry, r = S['_ry'], S['r']
    a = 0.28
    Rb = (P((1, 0, 0)), P((0, math.sin(a) * -1, math.cos(a))), P((0, math.cos(a), math.sin(a))))  # across, up, along the boom
    by0, by1 = y0 + 0.6, yR - 0.2
    c = P((0, (by0 + by1) / 2, 1.55))
    Lb = by1 - by0 + 0.4
    out = {'lamp_tail_L': (0.95, yR - 0.3, 0.9), 'lamp_tail_R': (-0.95, yR - 0.3, 0.9)}
    if lo:
        for sx in (1, -1):
            slab(M, *sorted((sx * W / 2, sx * (W / 2 - 0.5))), y0, ye, 0.62, 1.45, 'paint', 'cargo')
        slab(M, -W / 2 + 0.5, W / 2 - 0.5, y0, ye, 1.0, 1.08, 'trim', 'cargo')
        box(M, c, (0.3, 0.3, Lb), Rb, 'implement', 'cargo')
        return out
    for sx in M.sides():
        x0, x1 = W / 2 - 0.5, W / 2
        # the tool boxes: round over the wheels
        zb = r * 2 + 0.12
        ya, yb = ry - r - 0.12, ry + r + 0.12
        slab(M, x0, x1, y0, ya, 0.62, 1.45, 'paint', 'cargo', r=0.035, seg=3)
        slab(M, x0, x1, ya - 0.05, yb + 0.05, zb, 1.45, 'paint', 'cargo', r=0.035, seg=3)
        slab(M, x0, x1, yb, ye, 0.62, 1.45, 'paint', 'cargo', r=0.035, seg=3)
        fender(M, ry, r, x0 - 0.05, x1 + 0.03, m='tire', off=0.075, a0=-90, a1=90)
        hatch(M, (x1, (y0 + ya) / 2 - 0.29, 1.03), RX(1), (ya - y0) / 2 - 0.09 if ya - y0 > 1 else ya - y0 - 0.12, 0.68)
        if ya - y0 > 1:
            hatch(M, (x1, (y0 + ya) / 2 + (ya - y0) / 4, 1.03), RX(1), (ya - y0) / 2 - 0.09, 0.68)
        hatch(M, (x1, ry, (zb + 1.45) / 2), RX(1), yb - ya - 0.12, 1.45 - zb - 0.13)
        if ye - yb > 0.3:
            hatch(M, (x1, (yb + ye) / 2, 1.03), RX(1), ye - yb - 0.12, 0.68)
        slab(M, x0 + 0.02, x1 - 0.02, y0 + 0.02, ye - 0.02, 1.45, 1.47, 'steel', 'cargo')
        rail(M, [(x1 - 0.06, y0 + 0.1, 1.46), (x1 - 0.06, y0 + 0.14, 1.62), (x1 - 0.06, ye - 0.14, 1.62), (x1 - 0.06, ye - 0.1, 1.46)], r=0.018)
        lite(M, (x1 - 0.12, ye, 1.26), RB, 0.14, 0.14, 'lamp_tail')
        lite(M, (x1 - 0.31, ye, 1.26), RB, 0.14, 0.14, 'lamp_amber')
        lite(M, (x1 - 0.12, ye, 1.08), RB, 0.14, 0.1, 'lamp_rev')
        for y in (y0 + 0.07, ye - 0.07):
            lite(M, (x1, y, 0.7), RX(1), 0.09, 0.045, 'lamp_amber' if y < ry else 'lamp_tail')
        # the mast that carries the boom, and the ram that lifts it
        slab(M, 0.2, 0.26, y0 + 0.12, y0 + 0.72, 1.08, 1.5, 'trim', 'cargo')
    slab(M, -W / 2 + 0.5, W / 2 - 0.5, y0, ye, 1.0, 1.08, 'steel', 'cargo')
    for i in range(5):
        for k in range(8):
            y = lerp(y0 + 0.9, ye - 0.15, k / 7)
            chamfer(M, ((i - 2) * 0.24 + (0.06 if k % 2 else -0.06), y, 1.083), (0.09, 0.016, 0.006), RU, 'trim', 'cargo', 0.002)
    slab(M, -W / 2 + 0.52, W / 2 - 0.52, y0 - 0.02, y0 + 0.05, 1.08, 1.75, 'paint', 'cargo', r=0.02)  # the headboard with its lamps
    for sx in M.sides():
        lite(M, (0.45, y0 + 0.05, 1.62), RB, 0.2, 0.1, 'lamp_rev')
    # the boom: an outer box with hazard stripes, an inner stage, sheaves at the tip
    uv = [(0.75, 0.25), (0.75, 0.5), (1.0, 0.5), (1.0, 0.25)]
    h = 0.15
    q = lambda x, u, l: c + Rb[0] * x + Rb[1] * u + Rb[2] * l
    l0, l1 = -Lb / 2, Lb / 2 - 0.45
    for (ax, au), (bx_, bu), n in (((-h, h), (h, h), Rb[1]), ((h, -h), (-h, -h), -Rb[1]), ((h, h), (h, -h), Rb[0]), ((-h, -h), (-h, h), -Rb[0])):
        f = [M.vert(q(ax, au, l0)), M.vert(q(ax, au, l1)), M.vert(q(bx_, bu, l1)), M.vert(q(bx_, bu, l0))]
        g = (Vector(M.v[f[1]]) - Vector(M.v[f[0]])).cross(Vector(M.v[f[2]]) - Vector(M.v[f[0]]))
        for i in f:
            M.vn[i] = n
        M.face(f if g.dot(n) > 0 else f[::-1], 'decal', 'cargo', uv if g.dot(n) > 0 else uv[::-1])
    for l in (l0, l1):
        chamfer(M, q(0, 0, l), (0.34, 0.34, 0.06), Rb, 'trim', 'cargo', 0.01)
    chamfer(M, q(0, 0, l1 + 0.22), (0.22, 0.22, 0.46), Rb, 'steel', 'cargo', 0.012)
    tip = q(0, -0.02, Lb / 2 + 0.02)
    for x in (-0.09, 0.09):
        chamfer(M, tip + Rb[0] * x, (0.02, 0.24, 0.24), Rb, 'trim', 'cargo', 0.006)
    cyl(M, tip - Rb[0] * 0.075, tip + Rb[0] * 0.075, 0.085, 18, 'chrome', 'cargo')
    for x in (-0.13, 0.13):
        cyl(M, q(x * 0.9, -0.3, -Lb / 2 + 0.75) - P((0, 0, 0.12)), q(x * 0.9, -0.16, 0.25), 0.045, 14, 'trim', 'cargo')
        cyl(M, q(x * 0.9, -0.17, 0.2), q(x * 0.9, -0.12, 0.55), 0.026, 10, 'chrome', 'cargo')
    # winch
    wq = q(0, 0.25, l0 + 0.25)
    cyl(M, wq - Rb[0] * 0.13, wq + Rb[0] * 0.13, 0.07, 18, 'steel', 'cargo')
    for x in (-0.14, 0.14):
        cyl(M, wq + Rb[0] * (x - 0.01), wq + Rb[0] * (x + 0.01), 0.11, 18, 'trim', 'cargo')
    tube(M, [wq + Rb[1] * 0.06, tip + Rb[1] * 0.09], 0.007, 6, 'trim', 'cargo')
    d = tip + P((0, 0.085, -0.02))
    tube(M, [d, d + P((0, 0, -0.62))], 0.007, 6, 'trim', 'cargo')
    k0 = d + P((0, 0, -0.62))
    rbox(M, k0 + P((0, 0, -0.05)), (0.07, 0.12, 0.07), RF, 'lamp_tail' if False else 'implement', 'cargo')
    tube(M, [k0 + P((0, 0, -0.1)), k0 + P((0, 0, -0.16)), k0 + P((0, 0.06, -0.22)), k0 + P((0, 0.02, -0.29)), k0 + P((0, -0.05, -0.25))], 0.014, 8, 'chrome', 'cargo')
    # the wheel lift, folded out low behind
    slab(M, -0.09, 0.09, yR - 0.55, yR + 0.3, 0.44, 0.6, 'trim', 'cargo')
    slab(M, -0.065, 0.065, yR + 0.1, yR + 0.32, 0.46, 0.58, 'steel', 'cargo')
    slab(M, -0.9, 0.9, yR + 0.27, yR + 0.4, 0.42, 0.54, 'implement', 'cargo', r=0.02)
    for sx in M.sides():
        slab(M, 0.78, 0.9, yR + 0.38, yR + 0.44, 0.4, 0.56, 'trim', 'cargo')
        slab(M, 0.86, 0.92, yR + 0.12, yR + 0.42, 0.42, 0.5, 'trim', 'cargo')
    rear_plate(M, -0.5, yR + 0.055, 0.57)
    # amber light bar on the cab roof
    z, yb_ = S['cabin']['roof'] + 0.045, yc - 0.8
    amber_bar(M, yb_, z, 1.36)
    return out


def amber_bar(M, y, z, w, ms=('lamp_amber',) * 4, part='cargo'):
    """a roof light bar: a low black tray on two feet, separate lens modules with a clear middle"""
    if M.lo:
        return box(M, (0, y, z + 0.05), (w, 0.28, 0.08), RU, ms[0], part)
    slab(M, -w / 2, w / 2, y - 0.15, y + 0.15, z, z + 0.035, 'trim', part, r=0.012)
    for sx in M.sides():
        slab(M, w * 0.28, w * 0.28 + 0.09, y - 0.1, y + 0.1, z - 0.05, z + 0.004, 'trim', part)
    n = len(ms)
    for k, m in enumerate(ms):
        x = -w / 2 + w * (k + 0.5) / n
        rbox(M, (x, y, z + 0.078), (w / n - 0.012, 0.09, 0.285), RF, m, part, seg=(5, 3), e=0.3)
    slab(M, -w / 2 + 0.01, w / 2 - 0.01, y - 0.06, y + 0.06, z + 0.118, z + 0.128, 'trim', part)


def ambulance_body(M, S, total, yc, yR, lo):
    """Type III module: rounded white box, red band, star of life, compartment doors, warning lamps in bezels, rear doors"""
    W = 2.36
    y0 = yc - 0.15  # the module's front sits just behind the cab, over it a little
    z0, z1 = 0.78, 2.85
    chassis(M, S, yc - 0.3, yR - 0.2, lo, fuel=False)
    ry, r = S['_ry'], S['r']
    out = {'lamp_tail_L': (0.85, yR + 0.04, 1.0), 'lamp_tail_R': (-0.85, yR + 0.04, 1.0)}
    Ls = yR - y0
    slab(M, -W / 2, W / 2, y0, yR, z0, z1, 'paint2', 'cargo', r=0.09 if not lo else 0, seg=4, mats={'bottom': 'trim'})
    band = (0.0, 0.25, 0.5, 0.5)
    if lo:
        for sx in (1, -1):
            panel(M, (sx * (W / 2 + 0.008), (y0 + yR) / 2, 1.5), RX(sx), Ls - 0.1, 0.28, 'lamp_tail', 'cargo')
            box(M, (sx * 0.75, y0 - 0.02, 2.7), (0.4, 0.14, 0.05), RF, 'lamp_tail', 'cargo')
            box(M, (sx * 0.85, yR + 0.015, 1.0), (0.2, 0.25, 0.03), RB, 'lamp_tail', 'cargo')
        return out
    for sx in M.sides():
        # a skirt with the wheel cut out, its fender ring
        slab(M, W / 2 - 0.06, W / 2 - 0.012, y0 + 0.05, ry - r - 0.1, 0.5, z0 + 0.03, 'steel', 'cargo')
        slab(M, W / 2 - 0.06, W / 2 - 0.012, ry + r + 0.1, yR - 0.04, 0.5, z0 + 0.03, 'steel', 'cargo')
        fender(M, ry, r, W / 2 - 0.25, W / 2 + 0.02, m='tire', off=0.06, a0=-88, a1=88)
        x = W / 2
        slab(M, x - 0.02, x + 0.016, y0 + 0.06, yR - 0.06, z0 + 0.0, z0 + 0.05, 'chrome', 'cargo', r=0.012)
        for y, m in ((y0 + 0.16, 'lamp_tail'), (yR - 0.2, 'lamp_tail'), ((y0 + yR) / 2, 'lamp_rev')):  # warning and scene lamps, up high
            lite(M, (x, y, 2.6), RX(1), 0.22, 0.15, m)
        lite(M, (x, ry, 1.18), RX(1), 0.16, 0.08, 'lamp_tail')
        lite(M, (x, y0 + 0.12, 0.92), RX(1), 0.1, 0.05, 'lamp_amber')
        lite(M, (x, yR - 0.1, 0.92), RX(1), 0.1, 0.05, 'lamp_tail')
        pane(M, (x, y0 + 0.95, 2.2), RX(1), 0.6, 0.42)
        slab(M, 0.3, 0.36, yR - 0.05, yR + 0.2, 0.52, 0.58, 'trim', 'cargo')
    for sx in (1, -1):
        x = sx * W / 2
        # the band: solid red with the word in the middle of it
        ym = y0 + Ls * 0.6
        ww = 1.7
        for ya, yb in ((y0 + 0.09, ym - ww / 2), (ym + ww / 2, yR - 0.09)):
            panel(M, (x + sx * 0.0215, (ya + yb) / 2, 1.5), RX(sx), yb - ya, 0.26, 'decal', 'cargo', uv=(0.004, 0.27, 0.012, 0.29))
        panel(M, (x + sx * 0.0215, ym, 1.5), RX(sx), ww, 0.26, 'decal', 'cargo', uv=(0.0, 0.29, 0.5, 0.46))
        panel(M, (x + sx * 0.003, y0 + Ls * 0.62, 2.18), RX(sx), 0.62, 0.62, 'decal', 'cargo', uv=(0.502, 0.252, 0.748, 0.498))
        # compartment doors
        if sx > 0:
            hatch(M, (x, y0 + 0.36, 1.15), RX(1), 0.46, 0.6, 'paint2')
            hatch(M, (x, y0 + 0.36, 1.9), RX(1), 0.46, 0.5, 'paint2') if False else None
        else:  # the side entry door
            hatch(M, (x, y0 + 0.95, 1.72), RX(-1), 0.86, 1.72, 'paint2', off=-0.004)
            pane(M, (x - 0.014, y0 + 0.95, 2.2), RX(-1), 0.6, 0.42)
        hatch(M, (x, yR - 0.5, 1.12), RX(sx), 0.6, 0.5, 'paint2', handle='l')
    # over the cab: red-white-red warning lamps in one long bezel
    slab(M, -1.02, 1.02, y0 - 0.02, y0 + 0.03, 2.58, 2.78, 'trim', 'cargo', r=0.03, seg=3)
    for x, m in ((0.82, 'lamp_tail'), (0.49, 'lamp_tail'), (0.165, 'lamp_head'), (-0.165, 'lamp_head'), (-0.49, 'lamp_tail'), (-0.82, 'lamp_tail')):
        lite(M, (x, y0 - 0.018, 2.68), RF, 0.27, 0.13, m)
    # the back: two doors with windows, grab rails, lamp stacks, a diamond-plate step
    for sx in M.sides():
        hatch(M, (0.44, yR, 1.78), RB, 0.85, 1.7, 'paint2', handle='r' if False else 'l' if False else None)
        pane(M, (0.44, yR + 0.016, 2.2), RB, 0.56, 0.46)
        for z in (1.15, 1.78, 2.4):
            cyl(M, (0.875, yR + 0.014, z - 0.06), (0.875, yR + 0.014, z + 0.06), 0.013, 8, 'chrome', 'cargo')
        rail(M, [(0.72, yR + 0.016, 1.3), (0.72, yR + 0.075, 1.36), (0.72, yR + 0.075, 1.86), (0.72, yR + 0.016, 1.92)])
        chamfer(M, (0.09, yR + 0.028, 1.6), (0.045, 0.2, 0.024), RB, 'chrome', 'cargo', 0.006)
        for z, m, hh in ((1.02, 'lamp_tail', 0.15), (1.2, 'lamp_amber', 0.12), (0.88, 'lamp_rev', 0.08)):
            lite(M, (1.02, yR, z), RB, 0.17, hh, m)
        lite(M, (1.0, yR, 2.68), RB, 0.2, 0.13, 'lamp_tail')
        lite(M, (0.72, yR, 2.71), RB, 0.2, 0.09, 'lamp_amber')
    for x in (0.44, -0.44):
        panel(M, (x, yR + 0.0225, 1.12), RB, 0.78, 0.16, 'decal', 'cargo', uv=(0.0, 0.3, 0.5, 0.45))
    tread(M, -1.0, 1.0, yR + 0.02, yR + 0.3, 0.62)
    slab(M, -1.02, 1.02, yR + 0.29, yR + 0.33, 0.52, 0.62, 'tire', 'cargo', r=0.012)
    rear_plate(M, 0, yR - 0.0, 0.7)
    return out


def fire_body(M, S, total, yc, yR, lo):
    """pumper: pump panel with gauges, valves and hose ports, roll-up compartments, hose bed, ladders, light bar"""
    W = 2.48
    y0 = yc + 0.1
    yp = y0 + 0.75  # the pump panel's width
    ry, r = S['_ry'], S['r']
    P = Vector
    chassis(M, S, yc - 0.3, yR - 0.2, lo, fuel=False)
    out = {'lamp_tail_L': (0.95, yR + 0.04, 0.95), 'lamp_tail_R': (-0.95, yR + 0.04, 0.95)}
    if lo:
        slab(M, -W / 2, W / 2, y0, yR, 0.7, 2.35, 'paint', 'cargo', mats={'bottom': 'trim'})
        for sx in (1, -1):
            panel(M, (sx * (W / 2 + 0.004), (yp + yR) / 2, 1.5), RX(sx), yR - yp - 0.3, 1.3, 'steel', 'cargo')
            box(M, (sx * 0.95, yR + 0.015, 0.95), (0.22, 0.22, 0.03), RB, 'lamp_tail', 'cargo')
        box(M, (-0.72, (y0 + yR) / 2, 2.6), (0.8, yR - y0 - 0.6, 0.12), RU, 'steel', 'cargo')
        box(M, (0, -total / 2 + 0.75, S['cabin']['roof'] + 0.09), (2.0, 0.28, 0.09), RU, 'lamp_tail', 'cargo')
        return out
    zw = r * 2 + 0.12  # over the wheel
    ya, yb = ry - r - 0.14, ry + r + 0.14
    for a, b, z in ((y0, ya + 0.02, 0.7), (ya, yb, zw), (yb - 0.02, yR, 0.7)):
        slab(M, -W / 2, W / 2, a, b, z, 2.35, 'paint', 'cargo', r=0.045, seg=3, mats={'bottom': 'trim'}, caps=(a == y0 or z == 0.7, True))
    for sx in M.sides():
        x = W / 2
        fender(M, ry, r, x - 0.3, x + 0.035, m='chrome', off=0.06, a0=-90, a1=90)
        # pump panel: brushed plate, gauges, valve handles, two capped hose ports with their yellow caps
        panel(M, (x + 0.004, y0 + 0.38, 1.5), RX(1), 0.68, 1.5, 'steel', 'cargo')
        for i in range(2):
            spin(M, (x + 0.008, y0 + 0.24 + i * 0.28, 2.0), (1, 0, 0), [(0, 0.1), (0.022, 0.1), (0.026, 0.088)], 20, ['chrome'] * 2, 'cargo')
            spin(M, (x + 0.008, y0 + 0.24 + i * 0.28, 2.0), (1, 0, 0), [(0.02, 0.088), (0.02, 0)], 20, ['paint2'], 'cargo')
            chamfer(M, (x + 0.031, y0 + 0.255 + i * 0.28, 2.02), (0.012, 0.075, 0.005), RX(1), 'trim', 'cargo', 0.002)
        for i in range(4):
            spin(M, (x + 0.008, y0 + 0.14 + i * 0.16, 1.78), (1, 0, 0), [(0, 0.048), (0.016, 0.048), (0.02, 0.0)], 14, ['chrome', 'trim'], 'cargo')
            cyl(M, (x, y0 + 0.14 + i * 0.16, 1.6), (x + 0.07, y0 + 0.14 + i * 0.16, 1.6), 0.012, 8, 'chrome', 'cargo')
            rbox(M, (x + 0.08, y0 + 0.14 + i * 0.16, 1.6), (0.05, 0.09, 0.035), RX(1), 'trim', 'cargo', seg=(3, 3), e=0.6)
        for (yy, zz, rr) in ((y0 + 0.21, 1.33, 0.06), (y0 + 0.21, 1.1, 0.06), (y0 + 0.5, 1.2, 0.1)):
            spin(M, (x + 0.004, yy, zz), (1, 0, 0), [(0, rr * 1.25), (0.03, rr * 1.25), (0.034, rr), (0.09, rr), (0.092, rr * 1.12), (0.125, rr * 1.12), (0.13, rr * 0.9), (0.13, 0)], 18, ['chrome'] * 7, 'cargo')
            for q in (0, math.pi):
                cyl(M, (x + 0.11, yy + math.cos(q) * rr, zz + math.sin(q) * rr), (x + 0.11, yy + math.cos(q) * rr * 1.5, zz + math.sin(q) * rr * 1.5), 0.01, 6, 'chrome', 'cargo')
        tread(M, x - 0.12, x + 0.14, y0 + 0.05, y0 + 0.72, 0.64)
        # compartments
        for a, b, z in ((yp + 0.1, ya - 0.06, 0.86), (ya + 0.1, yb - 0.1, zw + 0.12), (yb + 0.06, yR - 0.12, 0.86)):
            if b - a > 0.25:
                shutter(M, (x, (a + b) / 2, (z + 2.1) / 2), RX(1), b - a - 0.06, 2.1 - z - 0.06, 'steel')
        slab(M, x - 0.02, x + 0.03, y0, ya, 0.71, 0.79, 'chrome', 'cargo', r=0.015)
        slab(M, x - 0.02, x + 0.03, yb, yR, 0.71, 0.79, 'chrome', 'cargo', r=0.015)
        panel(M, (x + 0.002, (y0 + yR) / 2, 2.255), RX(1), yR - y0 - 0.08, 0.1, 'paint2', 'cargo')
        for y in (y0 + 0.14, (yp + ya) / 2, yb + 0.3, yR - 0.14):
            lite(M, (x + 0.004, y, 2.255), RX(1), 0.17, 0.075, 'lamp_tail')
        # hose bed walls
        slab(M, x - 0.1, x - 0.03, yR - 2.75, yR - 0.03, 2.33, 2.62, 'paint', 'cargo', r=0.02)
        # tail
        for z, m, h in ((0.98, 'lamp_tail', 0.17), (1.2, 'lamp_amber', 0.17), (1.4, 'lamp_rev', 0.12)):
            lite(M, (1.0, yR, z), RB, 0.2, h, m)
        lite(M, (1.02, yR, 2.2), RB, 0.24, 0.13, 'lamp_tail')
        rail(M, [(0.8, yR + 0.0, 1.0), (0.8, yR + 0.07, 1.06), (0.8, yR + 0.07, 1.95), (0.8, yR + 0.0, 2.0)], r=0.018)
        slab(M, 0.4, 0.47, yR - 0.1, yR + 0.28, 0.44, 0.52, 'trim', 'cargo')
    slab(M, -W / 2 + 0.1, W / 2 - 0.1, yR - 2.75, yR - 2.69, 2.33, 2.62, 'paint', 'cargo', r=0.02)
    slab(M, -W / 2 + 0.1, W / 2 - 0.1, yR - 2.72, yR - 0.03, 2.33, 2.37, 'trim', 'cargo')
    # folded hose in the bed: flat loops lying side by side, their ends showing at the back
    for k in range(13):
        x = lerp(-0.98, 0.98, k / 12)
        rbox(M, (x, yR - 1.4, 2.47), (0.135, 0.19 if k % 3 else 0.24, 2.5), (P((1, 0, 0)), P((0, 0, 1)), P((0, -1, 0))), ('paint2', 'implement', 'paint2')[k % 3], 'cargo', seg=(3, 3), e=0.3)
    # chevrons and the roll-up at the back
    shutter(M, (0, yR, 1.52), RB, 1.3, 1.05, 'steel')
    panel(M, (0, yR + 0.004, 2.2), RB, 1.5, 0.16, 'decal', 'cargo', uv=(0.752, 0.26, 0.99, 0.36))
    tread(M, -W / 2 + 0.1, W / 2 - 0.1, yR + 0.02, yR + 0.36, 0.56)
    rear_plate(M, 0.45, yR, 0.8)
    # ladders on their rack (right side)
    for x in (-0.98, -0.55):
        for z in ((2.72, 2.84) if x < -0.6 else (2.72,)):
            rung_ladder(M, (x, y0 + 0.2, z), (x, yR - 0.4, z), 0.36 if z < 2.8 else 0.28, (1, 0, 0))
    for y in (y0 + 0.5, (y0 + yR) / 2, yR - 0.7):
        slab(M, -1.2, -0.33, y - 0.03, y + 0.03, 2.62, 2.69, 'trim', 'cargo')
        for x in (-1.17, -0.36):
            slab(M, x - 0.025, x + 0.025, y - 0.025, y + 0.025, 2.33, 2.88 if x < -1 else 2.8, 'trim', 'cargo')
    # deck gun and a scene light on the pump house
    cyl(M, (0.35, y0 + 0.4, 2.33), (0.35, y0 + 0.4, 2.58), 0.06, 14, 'chrome', 'cargo')
    rbox(M, (0.35, y0 + 0.4, 2.62), (0.16, 0.16, 0.16), RF, 'paint', 'cargo', seg=(4, 4), e=0.8)
    cyl(M, (0.35, y0 + 0.4, 2.62), (0.35, y0 - 0.12, 2.82), 0.055, 14, 'chrome', 'cargo', r1=0.035)
    # cab roof light bar
    amber_bar(M, -total / 2 + 0.75, S['cabin']['roof'] + 0.05, 2.1, ('lamp_tail', 'lamp_tail', 'lamp_head', 'lamp_head', 'lamp_tail', 'lamp_tail'))
    return out


BODY = {'box': box_body, 'garbage': garbage_body, 'tow': tow_body, 'ambulance': ambulance_body, 'fire': fire_body}
