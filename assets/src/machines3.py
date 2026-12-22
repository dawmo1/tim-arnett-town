# Stake truck, farm truck, dump truck, cement mixer, bucket truck, rollback, kei truck, airport shuttle, party bus, go-kart, cruiser and
# sport bike (run by cars3.py; built from shapes.py's and trucks.py's parts).


def beam(M, a, b, w, h, m, part='cargo', e=0.008):
    """a bar from a to b, w wide and h deep, its edges eased"""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    x = Vector((1, 0, 0)) if abs(d.x) < 0.9 else Vector((0, 1, 0))
    u = d.cross(x).normalized()
    x = u.cross(d).normalized()
    if M.lo:
        return box(M, (a + b) / 2, (w, h, (b - a).length), (x, u, d), m, part)
    chamfer(M, (a + b) / 2, (w, h, (b - a).length), (x, u, d), m, part, e)


def tail3(M, yR, z, x=0.93, w=0.13, plate=-0.45, bar=True):
    """lamps, plate and marker lamps on a rear cross bar"""
    if bar:
        slab(M, -1.12, 1.12, yR - 0.07, yR - 0.002, z - 0.11, z + 0.11, 'trim', 'cargo', **({} if M.lo else dict(r=0.012)))
    for sx in ((1, -1) if M.lo else M.sides()):
        tail_cluster(M, sx * x, yR, z, w=w)
    if plate is not None:
        rear_plate(M, plate, yR, z)
    if not M.lo:
        for k in (-0.16, 0, 0.16):
            lite(M, (k + 0.05, yR, z + 0.05), RB, 0.08, 0.035, 'lamp_tail')
    return {'lamp_tail_L': (x, yR + 0.04, z), 'lamp_tail_R': (-x, yR + 0.04, z)}


def planks(M, W, y0, y1, z, n=11):
    """a wooden deck: boards along it with dark joints, a steel rub rail round the edge, cross members under it"""
    slab(M, -W / 2 + 0.04, W / 2 - 0.04, y0, y1 - 0.02, z - 0.07, z - 0.006, 'trim', 'cargo')
    w = (W - 0.08) / n
    for k in range(n):
        x = -W / 2 + 0.04 + (k + 0.5) * w
        if not M.lo:
            chamfer(M, (x, (y0 + y1) / 2, z - 0.006), (w - 0.012, y1 - y0 - 0.06, 0.012), RU, 'wood', 'cargo', 0.003)
    if M.lo:
        panel(M, (0, (y0 + y1) / 2, z), RU, W - 0.1, y1 - y0 - 0.05, 'wood', 'cargo')
        return
    for sx in M.sides():
        slab(M, W / 2 - 0.045, W / 2, y0, y1, z - 0.1, z + 0.004, 'steel', 'cargo', r=0.008)
    slab(M, -W / 2 + 0.05, W / 2 - 0.05, y1 - 0.05, y1 - 0.004, z - 0.1, z + 0.004, 'steel', 'cargo')
    n = int((y1 - y0) / 0.4)
    for k in range(n + 1):
        y = lerp(y0 + 0.06, y1 - 0.12, k / n)
        slab(M, -W / 2 + 0.06, W / 2 - 0.06, y - 0.03, y + 0.03, z - 0.16, z - 0.07, 'trim', 'cargo')


def stake_body(M, S, total, yc, yR, lo):
    """12 ft stake bed: a plank deck in a steel frame, three-board racks standing in pockets, a slatted headboard"""
    W, y0, z = 2.36, yc + 0.12, 1.02
    chassis(M, S, yc - 0.3, yR - 0.05, lo)
    planks(M, W, y0, yR, z)
    zt = z + 0.95
    x = W / 2 - 0.055
    if lo:
        for sx in (1, -1):
            slab(M, sx * x - 0.02, sx * x + 0.02, y0 + 0.1, yR - 0.05, z + 0.15, zt, 'wood', 'cargo')
        slab(M, -x, x, y0, y0 + 0.05, z, zt + 0.1, 'steel', 'cargo')
        slab(M, -x, x, yR - 0.06, yR - 0.03, z + 0.15, zt, 'wood', 'cargo')
        return tail3(M, yR, 0.82)
    for sx in M.sides():
        for k in range(7):
            y = lerp(y0 + 0.2, yR - 0.12, k / 6)
            chamfer(M, (x - 0.028, y, (z + zt) / 2 + 0.01), (0.03, 0.07, zt - z + 0.02), RU, 'steel', 'cargo', 0.006)
            slab(M, W / 2 - 0.001, W / 2 + 0.014, y - 0.055, y + 0.055, z - 0.09, z - 0.015, 'trim', 'cargo')  # the pocket it stands in
            for zz in (0.24, 0.52, 0.8):
                cyl(M, (x + 0.015, y, z + zz), (x + 0.024, y, z + zz), 0.014, 7, 'chrome', 'cargo')
        for zz in (0.24, 0.52, 0.8):
            chamfer(M, (x + 0.003, (y0 + yR) / 2 + 0.03, z + zz), (0.026, yR - y0 - 0.2, 0.17), RU, 'wood', 'cargo', 0.006)
        for y in (y0 + 0.5, yR - 0.5):
            lite(M, (W / 2, y, z - 0.05), RX(1), 0.1, 0.045, 'lamp_amber' if y < yR - 1 else 'lamp_tail')
        slab(M, x - 0.07, x, y0 + 0.02, y0 + 0.09, z, zt + 0.16, 'steel', 'cargo', r=0.008)
    for zz in (0.24, 0.52, 0.8):  # tailgate boards on their own stakes
        chamfer(M, (0, yR - 0.06, z + zz), (2 * x - 0.08, 0.026, 0.17), RU, 'wood', 'cargo', 0.006)
    for xx in (-0.75, -0.25, 0.25, 0.75):
        chamfer(M, (xx, yR - 0.089, (z + zt) / 2), (0.07, 0.03, zt - z), RU, 'steel', 'cargo', 0.006)
    slab(M, -x + 0.04, x - 0.04, y0 + 0.03, y0 + 0.08, zt + 0.08, zt + 0.15, 'steel', 'cargo', r=0.008)  # the headboard
    for k in range(9):
        chamfer(M, (lerp(-x + 0.16, x - 0.16, k / 8), y0 + 0.055, (z + zt) / 2 + 0.05), (0.09, 0.025, zt - z + 0.1), RU, 'steel', 'cargo', 0.005)
    return tail3(M, yR, 0.8)


def bale(M, c, w, d, h):
    rbox(M, c, (w, d, h), RU, 'canvas', 'cargo', seg=(4, 3), e=0.22)
    if not M.lo:
        for k in (-0.22, 0.22):  # its two strings
            slab(M, c[0] + k * w - 0.006, c[0] + k * w + 0.006, c[1] - d / 2 - 0.003, c[1] + d / 2 + 0.003, c[2] - h / 2 - 0.002, c[2] + h / 2 + 0.003, 'implement', 'cargo')


def flatbed_body(M, S, total, yc, yR, lo):
    """a 9 ft steel flatbed (farm one-ton): treadplate deck, headache rack with a mesh window, pipe rails, two bales"""
    W, y0, z = 2.24, yc + 0.1, 0.98
    chassis(M, S, yc - 0.3, yR - 0.05, lo, fuel=False)
    slab(M, -W / 2, W / 2, y0, yR, z - 0.1, z, 'steel', 'cargo', **({} if lo else dict(r=0.012)))
    bale(M, (-0.3, y0 + 0.62, z + 0.2), 1.0, 0.46, 0.38)
    bale(M, (0.32, y0 + 1.5, z + 0.2), 1.0, 0.46, 0.38)
    if lo:
        slab(M, -W / 2 + 0.04, W / 2 - 0.04, y0, y0 + 0.05, z, z + 0.9, 'trim', 'cargo')
        return tail3(M, yR, 0.77, x=0.88)
    for k in range(6):
        for i in range(10):
            chamfer(M, (lerp(-0.95, 0.95, k / 5) + (0.09 if i % 2 else 0), lerp(y0 + 0.15, yR - 0.15, i / 9), z + 0.003), (0.1, 0.016, 0.006), RU, 'trim', 'cargo', 0.002)
    for sx in M.sides():
        tube(M, [(W / 2 - 0.1, y0 + 0.04, z), (W / 2 - 0.1, y0 + 0.04, z + 0.84), (W / 2 - 0.16, y0 + 0.04, z + 0.9), (0, y0 + 0.04, z + 0.9)], 0.03, 10, 'trim', 'cargo')
        rail(M, [(W / 2 - 0.05, y0 + 0.12, z + 0.32), (W / 2 - 0.05, yR - 0.1, z + 0.32)], 'trim', r=0.02)
        for k in range(4):
            y = lerp(y0 + 0.2, yR - 0.12, k / 3)
            cyl(M, (W / 2 - 0.05, y, z - 0.01), (W / 2 - 0.05, y, z + 0.32), 0.018, 9, 'trim', 'cargo', caps=False)
        for y in (y0 + 0.4, yR - 0.4):
            lite(M, (W / 2, y, z - 0.05), RX(1), 0.1, 0.045, 'lamp_amber' if y < yR - 1 else 'lamp_tail')
        slab(M, 0.6, 1.02, y0 + 0.35, y0 + 1.0, 0.5, 0.86, 'trim', 'cargo', r=0.02)  # under-deck boxes
        hatch(M, (1.02, y0 + 0.675, 0.68), RX(1), 0.58, 0.3, 'steel')
    slab(M, -W / 2 + 0.13, W / 2 - 0.13, y0 + 0.03, y0 + 0.05, z, z + 0.3, 'trim', 'cargo')
    for k in range(13):
        x = lerp(-W / 2 + 0.17, W / 2 - 0.17, k / 12)
        cyl(M, (x, y0 + 0.04, z + 0.3), (x, y0 + 0.04, z + 0.9), 0.009, 6, 'trim', 'cargo', caps=False)
    return tail3(M, yR, 0.77, x=0.88)


def dump_body(M, S, total, yc, yR, lo):
    """a 16 ft steel dump body: ribbed tub with a rolled top rail, cab shield, hinged tailgate on chains, the ram and hinge under it"""
    W, y0 = 2.44, yc + 0.25
    chassis(M, S, yc - 0.6, yR - 0.1, lo, fuel=False)
    zb, zt, t = 1.25, 2.5, 0.05
    h = W / 2
    e = 0.02
    for sx in ((1, -1) if lo else M.sides()):
        x = sx * h
        slab(M, *sorted((x, x - sx * t)), y0, yR - 0.09, zb, zt, 'paint2', 'cargo')
    slab(M, -h + t, h - t, y0, y0 + t, zb, zt + 0.1, 'paint2', 'cargo')
    slab(M, -h + t, h - t, y0 + t, yR - 0.09, zb, zb + 0.05, 'steel', 'cargo')
    slab(M, -h + 0.06, h - 0.06, yR - 0.085, yR - 0.03, zb + 0.02, zt - 0.02, 'paint2', 'cargo')
    if lo:
        slab(M, -h + 0.1, h - 0.1, y0 - 1.0, y0 + 0.02, zt + 0.32, zt + 0.37, 'paint2', 'cargo')
        slab(M, -h + 0.1, h - 0.1, y0 - 0.02, y0 + 0.04, zt, zt + 0.34, 'paint2', 'cargo')
        return tail3(M, yR - 0.02, 0.92)
    for sx in M.sides():
        for k in range(7):  # ribs, tapered at the foot
            y = lerp(y0 + 0.1, yR - 0.18, k / 6)
            beam(M, (h + 0.018, y, zb + 0.04), (h + 0.018, y, zt - 0.04), 0.045, 0.09, 'paint2', e=0.012)
        slab(M, h - 0.07, h + 0.05, y0 - 0.02, yR - 0.06, zt - 0.05, zt + 0.06, 'paint2', 'cargo', r=0.03, seg=3)
        slab(M, h - 0.05, h + 0.045, y0 - 0.02, yR - 0.06, zb - 0.06, zb + 0.05, 'paint2', 'cargo', r=0.02)
        # the company panel between the ribs, on its own plate
        chamfer(M, (h + 0.046, (y0 + yR) / 2, zb + 0.72), (2.5, 0.46, 0.012), RX(1), 'paint2', 'cargo', 0.004)
        slab(M, h - 0.16, h - 0.04, yR - 0.03, yR + 0.03, zt - 0.1, zt + 0.02, 'trim', 'cargo', r=0.02)  # gate hinges and latches
        slab(M, h - 0.2, h - 0.1, yR - 0.03, yR + 0.03, zb - 0.04, zb + 0.12, 'trim', 'cargo', r=0.02)
        for k in range(9):  # the spreader chain
            q = Vector((h - 0.03, yR - 0.02 + 0.03 * math.sin(k * 0.4), zb + 0.3 + k * 0.07))
            rbox(M, q, (0.016, 0.016, 0.055) if k % 2 else (0.028, 0.012, 0.055), RU, 'chrome', 'cargo', seg=(3, 2), e=0.8)
        for y in (y0 + 0.3, yR - 0.4):
            lite(M, (h + 0.045, y, zb - 0.005), RX(1), 0.1, 0.045, 'lamp_amber' if y < yR - 1 else 'lamp_tail')
        slab(M, 0.32, 0.4, y0 + 0.1, yR - 0.15, zb - 0.16, zb - 0.02, 'trim', 'cargo')  # long sills
        beam(M, (h - 0.12, y0 - 0.95, zt + 0.37), (h - 0.12, y0 + 0.02, zt + 0.37), 0.05, 0.08, 'paint2')
        lite(M, (0.75, y0 - 0.985, zt + 0.36), RF, 0.16, 0.05, 'lamp_amber')
    for sx in (1, -1):
        decal(M, (sx * (h + 0.0535), (y0 + yR) / 2, zb + 0.72), RX(sx), 2.4, 0.4, 'cargo', UV_AGG, m='decal3')
    for zz in (0.35, 0.72, 1.05):  # tailgate stiffeners
        beam(M, (-h + 0.1, yR - 0.02, zb + zz), (h - 0.1, yR - 0.02, zb + zz), 0.035, 0.08, 'paint2', e=0.01)
    panel(M, (0, yR - 0.0255, zb + 0.18), RB, W - 0.5, 0.18, 'decal3', 'cargo', uv=UV_CHEVRON)
    slab(M, -h + 0.05, h - 0.05, y0 - 1.0, y0 + 0.02, zt + 0.3, zt + 0.34, 'paint2', 'cargo', r=0.015)  # cab shield
    slab(M, -h + 0.05, h - 0.05, y0 - 0.02, y0 + 0.03, zt + 0.05, zt + 0.34, 'paint2', 'cargo', r=0.015)
    slab(M, -h + 0.05, h - 0.05, y0 - 1.0, y0 - 0.95, zt + 0.26, zt + 0.36, 'paint2', 'cargo', r=0.015)
    cyl(M, (0, y0 + 0.5, 0.85), (0, y0 + 0.16, zb - 0.02), 0.11, 16, 'trim', 'cargo')  # the ram
    cyl(M, (0, y0 + 0.3, 1.0), (0, y0 + 0.12, zb), 0.085, 16, 'chrome', 'cargo')
    cyl(M, (-0.6, yR - 0.3, zb - 0.12), (0.6, yR - 0.3, zb - 0.12), 0.05, 12, 'trim', 'cargo')
    rung_ladder(M, (h + 0.06, y0 + 0.35, zb - 0.25), (h + 0.06, y0 + 0.35, zt), 0.3, (0, 1, 0), 0.3, 'trim')
    slab(M, -0.62, 0.62, yR - 0.1, yR - 0.02, 0.6, 0.78, 'trim', 'cargo', r=0.015)
    return tail3(M, yR - 0.02, 0.92)


def mixer_body(M, S, total, yc, yR, lo):
    """a 10 yd ready-mix truck: a tilted drum in twisted stripes on two pedestals, charge hopper, swing chute, water tank, ladder"""
    y0 = yc + 0.15
    chassis(M, S, yc - 0.6, yR - 0.1, lo, fuel=False)
    a = math.radians(14)
    c0 = Vector((0, y0 + 0.3, 1.95))
    ax, up, X = Vector((0, math.cos(a), math.sin(a))), Vector((0, -math.sin(a), math.cos(a))), Vector((1, 0, 0))
    prof = [(0.0, 0.3), (0.04, 0.5), (0.2, 0.74), (0.55, 0.98), (1.0, 1.12), (1.5, 1.17), (2.0, 1.18), (2.5, 1.16), (3.0, 1.06), (3.5, 0.9), (4.0, 0.72), (4.4, 0.58), (4.6, 0.5)]
    n, sub = (12, 1) if lo else (40, 2)
    pr = [(curve([(k, p[0]) for k, p in enumerate(prof)], i / sub), curve([(k, p[1]) for k, p in enumerate(prof)], i / sub)) for i in range((len(prof) - 1) * sub + 1)]
    if lo:
        pr = pr[::2]
    P = []
    for l, r in pr:
        P.append([c0 + ax * l + (X * math.cos(q) + up * math.sin(q)) * r for q in (2 * math.pi * k / n + l * 0.75 for k in range(n))])
    band = n // 4
    skin(M, P, lambda i, j: 'paint2' if pr[i][0] < 0.18 or pr[i][0] > 4.35 else ('paint' if (j // (band // 2 or 1)) % 4 == 0 else 'paint2'), 'cargo', close=True)
    spin(M, c0, -ax, [(0.0, 0.3), (0.06, 0.24), (0.07, 0)], 16, ['trim'] * 2, 'cargo', both=False)
    at = lambda l, r, q: c0 + ax * l + (X * math.cos(q) + up * math.sin(q)) * r
    tip = c0 + ax * 4.6
    out = lambda: tail3(M, yR, 0.86)
    if lo:
        spin(M, tip, ax, [(0.0, 0.5), (0.0, 0)], 10, ['trim'], 'cargo', both=False)
        slab(M, -0.5, 0.5, yR - 0.9, yR - 0.6, 0.95, 2.3, 'trim', 'cargo')
        slab(M, -0.6, 0.6, y0 + 0.2, y0 + 0.5, 0.95, 1.7, 'trim', 'cargo')
        return out()
    spin(M, tip, ax, [(-0.01, 0.5), (0.05, 0.52), (0.06, 0.46), (-0.1, 0.4), (-0.4, 0.4)], 28, ['trim'] * 4, 'cargo', both=False)  # the mouth
    for l, r in ((3.52, 0.9),):  # the roller track
        spin(M, c0 + ax * l, ax, [(-0.07, r - 0.02), (-0.07, r + 0.05), (0.07, r + 0.02), (0.07, r - 0.06)], 40, ['steel'] * 3, 'cargo', both=False)
    for sx in (1, -1):  # the company band, wrapped round the drum
        q0, st = (0.0 if sx > 0 else math.pi), 8
        for k in range(st):
            f0, f1 = k / st, (k + 1) / st
            A = [q0 + sx * (f - 0.5) * 0.5 for f in (f0, f1)]
            cs = [(l, q, f) for q, f in zip(A, (f0, f1)) for l in (1.05, 2.95)]
            for i in range(6):
                l0, l1 = lerp(1.05, 2.95, i / 6), lerp(1.05, 2.95, (i + 1) / 6)
                R_ = lambda l: curve([(p[0], p[1]) for p in prof], l) + 0.009
                N = lambda q: (X * math.cos(q) + up * math.sin(q)).normalized()
                U = lambda l: lerp(UV_MIX[0], UV_MIX[2], (l - 1.05) / 1.9 if sx > 0 else 1 - (l - 1.05) / 1.9)
                V_ = lambda f: lerp(UV_MIX[1], UV_MIX[3], f)
                M.nface([(at(l0, R_(l0), A[0]), N(A[0])), (at(l1, R_(l1), A[0]), N(A[0])), (at(l1, R_(l1), A[1]), N(A[1])), (at(l0, R_(l0), A[1]), N(A[1]))], 'decal3', 'cargo', [(U(l0), V_(f0)), (U(l1), V_(f0)), (U(l1), V_(f1)), (U(l0), V_(f1))])
    # front pedestal with the drive gearbox, rear pedestal with its rollers
    for sx in M.sides():
        beam(M, (0.45, y0 + 0.12, 0.95), (0.22, y0 + 0.16, 1.9), 0.09, 0.14, 'trim')
        beam(M, (0.62, yR - 0.98, 0.95), (0.62, yR - 0.98, 2.02), 0.1, 0.16, 'trim')
        cyl(M, at(3.38, 0.98, -0.95), at(3.66, 0.98, -0.95), 0.1, 18, 'steel', 'cargo')
        slab(M, 1.0, 1.2, y0 + 0.4, yR - 0.35, 1.06, 1.1, 'trim', 'cargo', r=0.012)  # side fenders / walkway
        slab(M, 1.17, 1.21, y0 + 0.4, yR - 0.35, 0.94, 1.1, 'trim', 'cargo', r=0.01)
        for y in (y0 + 0.5, yR - 0.5):
            lite(M, (1.21, y, 1.02), RX(1), 0.1, 0.045, 'lamp_amber' if y < yR - 1 else 'lamp_tail')
        beam(M, (0.5, yR - 0.86, 1.95), (0.42, yR - 0.35, 3.0), 0.05, 0.05, 'trim')
    rbox(M, (0, y0 + 0.14, 1.88), (0.5, 0.3, 0.42), RU, 'trim', 'cargo', seg=(4, 3), e=0.35)
    # the hopper over the mouth
    hq = Vector((0, yR - 0.42, 3.25))
    ring = lambda s, z: [hq + Vector((x * s, y * s * 0.8, z)) for x, y in rounded([(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)], 0.16, 4)]
    skin(M, [ring(1.02, 0.02), ring(1.0, 0.0), ring(0.55, -0.5), ring(0.5, -0.6)], 'paint2', 'cargo', close=True)
    skin(M, [ring(1.02, 0.02), ring(0.97, 0.0), ring(0.52, -0.49)], 'steel', 'cargo', close=True, flip=True)
    # collector and the folding chute, a half pipe
    def chute(a_, b_, r):
        a_, b_ = Vector(a_), Vector(b_)
        d = (b_ - a_).normalized()
        s = d.cross(Vector((0, 0, 1))).normalized()
        u = s.cross(d).normalized()
        for rr, fl in ((r, False), (r - 0.02, True)):
            skin(M, [[p + s * math.cos(q) * rr + u * math.sin(q) * rr for q in (math.radians(180 + 180 * k / 10) for k in range(11))] for p in (a_, b_)], 'steel', 'cargo', flip=fl)
        for p in (a_, b_):
            tube(M, [p + s * math.cos(q) * r + u * math.sin(q) * r for q in (math.radians(180 + 180 * k / 8) for k in range(9))], 0.014, 7, 'trim', 'cargo')
    chute((0, yR - 0.55, 2.72), (0, yR - 0.05, 2.15), 0.26)
    chute((0, yR - 0.16, 2.08), (0, yR + 0.42, 1.55), 0.22)
    beam(M, (0, yR - 0.12, 0.95), (0, yR - 0.12, 1.9), 0.09, 0.09, 'trim')
    rung_ladder(M, (0.86, yR - 0.1, 0.95), (0.72, yR - 0.5, 3.1), 0.32, (1, 0, 0), 0.3, 'trim')
    rail(M, [(0.55, yR - 0.62, 3.05), (0.55, yR - 0.62, 3.5), (0.9, yR - 0.62, 3.5), (0.9, yR - 0.62, 3.05)], 'trim', r=0.018)
    tread(M, 0.52, 0.95, yR - 0.85, yR - 0.45, 3.05)
    # water tank crosswise behind the cab
    cyl(M, (-0.85, y0 - 0.02, 2.85), (0.85, y0 - 0.02, 2.85), 0.2, 26, 'chrome', 'cargo')
    for sx in M.sides():
        cyl(M, (0.55, y0 - 0.02, 2.85), (0.59, y0 - 0.02, 2.85), 0.207, 26, 'trim', 'cargo', caps=False)
        beam(M, (0.57, y0 + 0.0, 0.95), (0.57, y0 + 0.0, 2.68), 0.06, 0.06, 'trim')
    return out()


def bucket_body(M, S, total, yc, yR, lo):
    """a line crew's truck: service boxes round the wheels, treadplate deck, a turret with a folded two-part insulated boom and a bucket"""
    W, y0 = 2.36, yc + 0.12
    chassis(M, S, yc - 0.3, yR - 0.05, lo, fuel=False)
    zb, zt = 0.66, 1.52
    ry, r = S['_ry'], S['r']
    yt = yR - 0.75
    A, B = Vector((0, yt + 0.1, 1.92)), Vector((0, yc - 0.75, 2.62))  # the lower boom: turret to elbow over the cab
    C_ = Vector((0, yR - 0.1, 2.42))
    if lo:
        for sx in (1, -1):
            slab(M, *sorted((sx * W / 2, sx * (W / 2 - 0.5))), y0, yR - 0.04, zb, zt, 'paint2', 'cargo')
        slab(M, -W / 2 + 0.5, W / 2 - 0.5, y0, yR - 0.04, 1.0, 1.06, 'trim', 'cargo')
        cyl(M, (0, yt, 1.06), (0, yt, 1.9), 0.25, 6, 'paint2', 'cargo')
        beam(M, A, B, 0.26, 0.26, 'paint2')
        beam(M, B + Vector((0, 0, 0.27)), C_ + Vector((0, 0, 0.2)), 0.2, 0.2, 'steel')
        slab(M, -0.35, 0.35, yR - 0.42, yR + 0.26, 1.5, 2.45, 'implement', 'cargo')
        return tail3(M, yR, 0.8)
    for sx in M.sides():
        x0, x1 = W / 2 - 0.5, W / 2
        zw, ya, yb = r * 2 + 0.12, ry - r - 0.12, ry + r + 0.12
        slab(M, x0, x1, y0, ya, zb, zt, 'paint2', 'cargo', r=0.03, seg=3)
        slab(M, x0, x1, ya - 0.05, yb + 0.05, zw, zt, 'paint2', 'cargo', r=0.03, seg=3)
        slab(M, x0, x1, yb, yR - 0.04, zb, zt, 'paint2', 'cargo', r=0.03, seg=3)
        fender(M, ry, r, x0 - 0.05, x1 + 0.025, m='tire', off=0.075, a0=-90, a1=90)
        n = max(1, round((ya - y0) / 0.75))
        for k in range(n):
            w = (ya - y0 - 0.08) / n
            hatch(M, (x1, y0 + 0.04 + (k + 0.5) * w, (zb + zt) / 2 - 0.1), RX(1), w - 0.05, zt - zb - 0.32, 'paint2')
        if yR - 0.04 - yb > 0.3:
            hatch(M, (x1, (yb + yR - 0.04) / 2, (zb + zt) / 2 - 0.1), RX(1), yR - 0.04 - yb - 0.1, zt - zb - 0.32, 'paint2')
        slab(M, x0 + 0.03, x1 - 0.03, y0 + 0.03, yR - 0.08, zt, zt + 0.015, 'steel', 'cargo')
        for y in (y0 + 0.08, yR - 0.14):
            lite(M, (x1, y, zb + 0.05), RX(1), 0.09, 0.045, 'lamp_amber' if y < ry else 'lamp_tail')
        # outriggers, folded up
        slab(M, 0.94, 1.1, yR - 0.03, yR + 0.09, 0.42, 1.36, 'trim', 'cargo', r=0.012)
        cyl(M, (1.02, yR + 0.03, 0.44), (1.02, yR + 0.03, 0.3), 0.04, 12, 'chrome', 'cargo')
        slab(M, 0.9, 1.14, yR - 0.05, yR + 0.12, 0.27, 0.3, 'trim', 'cargo', r=0.01)
        rail(M, [(x0 + 0.05, y0 + 0.1, zt), (x0 + 0.05, y0 + 0.1, zt + 0.35), (x0 + 0.05, y0 + 1.1, zt + 0.35), (x0 + 0.05, y0 + 1.1, zt)], 'trim', r=0.018)
    for sx in (1, -1):
        decal(M, (sx * (W / 2 + 0.004), (y0 + yR) / 2, zt - 0.11), RX(sx), yR - y0 - 0.5, 0.17, 'cargo', UV_POWER, m='decal3')
    slab(M, -W / 2 + 0.5, W / 2 - 0.5, y0, yR - 0.04, 1.0, 1.06, 'steel', 'cargo')
    panel(M, (0, yR - 0.036, 1.03), RB, 1.2, 0.055, 'trim', 'cargo')
    # pedestal, turret, turntable ring, hydraulic ram
    slab(M, -0.34, 0.34, yt - 0.34, yt + 0.34, 1.06, 1.4, 'paint2', 'cargo', r=0.05, seg=3)
    spin(M, (0, yt, 1.4), (0, 0, 1), [(0.0, 0.32), (0.03, 0.33), (0.07, 0.33), (0.08, 0.27), (0.1, 0.24)], 28, ['trim', 'trim', 'steel', 'paint2'], 'cargo', both=False)
    for sx in M.sides():
        slab(M, 0.16, 0.2, yt - 0.2, yt + 0.24, 1.48, 2.08, 'paint2', 'cargo', r=0.012)
    cyl(M, A - Vector((0.24, 0, 0)), A + Vector((0.24, 0, 0)), 0.05, 16, 'chrome', 'cargo')
    d = (B - A).normalized()
    beam(M, A - d * 0.12, B, 0.27, 0.3, 'paint2', e=0.03)
    for f in (0.3, 0.55, 0.8):
        beam(M, A.lerp(B, f) - d * 0.03, A.lerp(B, f) + d * 0.03, 0.29, 0.32, 'trim')
    cyl(M, (0, yt - 0.12, 1.55), A.lerp(B, 0.24) - Vector((0, 0, 0.14)), 0.055, 14, 'trim', 'cargo')
    cyl(M, (0, yt - 0.3, 1.62), A.lerp(B, 0.3) - Vector((0, 0, 0.14)), 0.032, 12, 'chrome', 'cargo')
    # the elbow and the upper boom, folded back over the lower one: fibreglass, its hoses along it
    E1, E2 = B + Vector((0, 0, 0.36)), C_ + Vector((0, -0.1, 0.33))
    for sx in M.sides():
        beam(M, B + Vector((0.17, 0, -0.12)), E1 + Vector((0.17, 0, 0.08)), 0.035, 0.24, 'trim')
        tube(M, [E1 + Vector((0.1, 0.2, 0.09)), E1.lerp(E2, 0.5) + Vector((0.1, 0, 0.11)), E2 + Vector((0.1, -0.2, 0.09))], 0.012, 7, 'trim', 'cargo')
    for q in (B, E1):
        cyl(M, q - Vector((0.2, 0, 0)), q + Vector((0.2, 0, 0)), 0.045, 14, 'chrome', 'cargo')
    beam(M, E1, E1.lerp(E2, 0.35), 0.22, 0.24, 'paint2', e=0.03)
    beam(M, E1.lerp(E2, 0.34), E2, 0.18, 0.2, 'implement', e=0.03)
    beam(M, (0, yc - 0.95 + 0.25, S['cabin']['roof'] + 0.02), (0, yc - 0.95 + 0.25, B.z - 0.17), 0.3, 0.06, 'trim')  # its rest over the cab
    # the bucket hangs from the tip
    bq = Vector((0, yR - 0.08, 1.98))
    ring = lambda s, z: [bq + Vector((x * s, y * s, z)) for x, y in rounded([(-0.36, -0.33), (0.36, -0.33), (0.36, 0.33), (-0.36, 0.33)], 0.1, 4)]
    skin(M, [ring(1.05, 0.5), ring(1.05, 0.45), ring(1.0, 0.44), ring(0.96, -0.4), ring(0.88, -0.5), ring(0.0001, -0.5)], 'paint2', 'cargo', close=True)
    skin(M, [ring(1.05, 0.5), ring(0.97, 0.49), ring(0.92, -0.38), ring(0.0001, -0.38)], 'trim', 'cargo', close=True, flip=True)
    slab(M, -0.16, 0.16, yR - 0.52, yR - 0.42, 2.0, 2.76, 'trim', 'cargo', r=0.02)
    # cones, chevrons, amber bar
    for k in range(2):
        spin(M, (0.35, y0 + 0.4, 1.06 + k * 0.07), (0, 0, 1), [(0.0, 0.15), (0.02, 0.15), (0.03, 0.11), (0.45, 0.025), (0.46, 0)], 16, ['trim', 'trim', 'lamp_tail', 'lamp_tail'], 'cargo', both=False)
    panel(M, (0, yR + 0.0005, 0.6), RB, 1.5, 0.16, 'decal3', 'cargo', uv=UV_CHEVRON)
    amber_bar(M, yc - 1.12, S['cabin']['roof'] + 0.045, 1.2)
    return tail3(M, yR, 0.8, x=0.66, w=0.11, plate=0.0)


def rollback_body(M, S, total, yc, yR, lo):
    """a 21 ft car carrier: a steel deck sloping a touch to the back, side rails, headboard with lamps, winch, tool boxes, a wheel lift"""
    W, y0 = 2.44, yc + 0.12
    chassis(M, S, yc - 0.3, yR - 0.35, lo, fuel=False)
    a = math.radians(2.0)
    zf = lambda y: 1.2 - math.tan(a) * (y - y0)
    h = W / 2
    top = [Vector((x, y, zf(y))) for x, y in ((-h, y0), (h, y0), (h, yR), (-h, yR))]
    bot = [p - Vector((0, 0, 0.13)) for p in top]
    face4 = lambda P, n, m, uv=None: M.nface([(p, n) for p in P], m, 'cargo', uv)
    face4(top, (0, 0, 1), 'steel')
    face4(bot[::-1], (0, 0, -1), 'trim')
    for k, n in enumerate(((0, -1, 0), (1, 0, 0), (0, 1, 0), (-1, 0, 0))):
        j = (k + 1) % 4
        face4([bot[k], bot[j], top[j], top[k]], n, 'paint2')
    ry, r = S['_ry'], S['r']
    if lo:
        slab(M, -h, h, y0, y0 + 0.08, 1.2, 2.3, 'paint2', 'cargo')
        return tail3(M, yR + 0.075, 0.82)
    up = Vector((0, 0, 1))
    for k in range(5):  # raised grip strips along the deck
        x = lerp(-0.86, 0.86, k / 4)
        n = 12
        for i in range(n):
            y = lerp(y0 + 0.7, yR - 0.25, i / (n - 1))
            chamfer(M, (x + (0.05 if i % 2 else -0.05), y, zf(y) + 0.003), (0.13, 0.02, 0.007), RU, 'trim', 'cargo', 0.002)
    for sx in M.sides():
        beam(M, (h - 0.035, y0 + 0.09, zf(y0) + 0.045), (h - 0.035, yR - 0.35, zf(yR - 0.35) + 0.045), 0.06, 0.1, 'paint2', e=0.02)
        n = 9
        for k in range(n):  # tie-down slots
            y = lerp(y0 + 0.4, yR - 0.5, k / (n - 1))
            panel(M, (h + 0.001, y, zf(y) - 0.065), RX(1), 0.12, 0.05, 'trim', 'cargo')
        for y in (y0 + 0.2, (y0 + yR) / 2, yR - 0.2):
            lite(M, (h, y, zf(y) - 0.065 if y > yR - 1 or y < y0 + 1 else zf(y) - 0.065), RX(1), 0.09, 0.04, 'lamp_amber' if y < yR - 1 else 'lamp_tail')
        yb = y0 + 1.15
        slab(M, 0.62, h - 0.02, y0 + 0.3, yb, 0.5, 1.0, 'paint', 'cargo', r=0.025, seg=3)
        hatch(M, (h - 0.02, (y0 + 0.3 + yb) / 2, 0.76), RX(1), yb - y0 - 0.42, 0.38)
        slab(M, 0.42, 0.52, y0 + 0.05, yR - 0.4, 0.98, 1.0, 'trim', 'cargo')
        fender(M, ry, r, 0.62, h - 0.02, off=0.06, a0=-62, a1=62)
        slab(M, h - 0.1, h - 0.03, y0, y0 + 0.07, 1.2, 2.28, 'paint2', 'cargo', r=0.015)
        rail(M, [(0.62, yR - 0.4, zf(yR) - 0.13), (0.62, yR - 0.4, 0.62)], 'trim', r=0.02)
        lite(M, (h - 0.42, y0 + 0.077, 2.24), RB, 0.2, 0.09, 'lamp_rev')
    # headboard: two rails and a mesh between, the lamp strip on it
    slab(M, -h + 0.1, h - 0.1, y0 + 0.005, y0 + 0.065, 2.18, 2.3, 'paint2', 'cargo', r=0.015)
    slab(M, -h + 0.1, h - 0.1, y0 + 0.005, y0 + 0.065, 1.2, 1.5, 'paint2', 'cargo', r=0.015)
    for k in range(17):
        x = lerp(-h + 0.16, h - 0.16, k / 16)
        cyl(M, (x, y0 + 0.035, 1.5), (x, y0 + 0.035, 2.18), 0.009, 6, 'trim', 'cargo', caps=False)
    for zz in (1.67, 1.84, 2.01):
        cyl(M, (-h + 0.1, y0 + 0.035, zz), (h - 0.1, y0 + 0.035, zz), 0.009, 6, 'trim', 'cargo', caps=False)
    amber_bar(M, y0 + 0.035, 2.34, 1.5, ('lamp_amber',) * 6)
    # winch
    q = Vector((0, y0 + 0.36, zf(y0 + 0.36) + 0.13))
    slab(M, -0.3, 0.3, q.y - 0.16, q.y + 0.16, q.z - 0.13, q.z - 0.11, 'trim', 'cargo')
    cyl(M, q - Vector((0.17, 0, 0)), q + Vector((0.17, 0, 0)), 0.07, 18, 'steel', 'cargo')
    for x in (-0.19, 0.19):
        cyl(M, q + Vector((x - 0.015, 0, 0)), q + Vector((x + 0.015, 0, 0)), 0.11, 20, 'trim', 'cargo')
    rbox(M, q + Vector((0.3, 0, 0.0)), (0.18, 0.18, 0.18), RU, 'trim', 'cargo', seg=(4, 3), e=0.6)
    tube(M, [q + Vector((0, 0.05, 0.05)), Vector((0, y0 + 1.3, zf(y0 + 1.3) + 0.012))], 0.006, 6, 'trim', 'cargo')
    rbox(M, (0, y0 + 1.36, zf(y0 + 1.36) + 0.02), (0.05, 0.14, 0.03), RU, 'implement', 'cargo', seg=(3, 2), e=0.5)
    # the back: approach lip with hazard stripes, wheel lift under it
    panel(M, (0, yR + 0.001, zf(yR) - 0.065), RB, W - 0.2, 0.1, 'decal', 'cargo', uv=(0.75, 0.25, 1.0, 0.5))
    slab(M, -0.09, 0.09, yR - 0.5, yR + 0.22, 0.38, 0.52, 'trim', 'cargo', r=0.012)
    slab(M, -0.9, 0.9, yR + 0.17, yR + 0.29, 0.38, 0.5, 'implement', 'cargo', r=0.02)
    for sx in M.sides():
        slab(M, 0.78, 0.9, yR + 0.28, yR + 0.34, 0.36, 0.52, 'trim', 'cargo')
    return tail3(M, yR, 0.8)


def kei_body(M, S, total, yc, yR, lo):
    """the kei truck's drop-side bed: ribbed steel floor, three folding flaps with latches, a cab guard"""
    W, y0, z = 1.46, yc + 0.03, 0.66
    h = W / 2
    slab(M, -h, h, y0, yR, z - 0.07, z, 'steel', 'cargo')
    for sx in ((1, -1) if lo else M.sides()):
        slab(M, *sorted((sx * h, sx * (h - 0.035))), y0 + 0.05, yR - 0.045, z + 0.004, z + 0.3, 'paint', 'cargo', **({} if lo else dict(r=0.012)))
    slab(M, -h, h, yR - 0.04, yR, z + 0.004, z + 0.3, 'paint', 'cargo', **({} if lo else dict(r=0.012)))
    slab(M, -h, h, y0, y0 + 0.035, z, z + 0.42, 'paint', 'cargo', **({} if lo else dict(r=0.012)))
    lamps = {'lamp_tail_L': (0.6, yR + 0.04, 0.5), 'lamp_tail_R': (-0.6, yR + 0.04, 0.5)}
    if lo:
        for sx in (1, -1):
            box(M, (sx * 0.58, yR + 0.01, 0.5), (0.24, 0.1, 0.03), RB, 'lamp_tail', 'cargo')
        return lamps
    for k in range(9):
        x = lerp(-0.6, 0.6, k / 8)
        chamfer(M, (x, (y0 + yR) / 2, z + 0.004), (0.05, yR - y0 - 0.12, 0.01), RU, 'steel', 'cargo', 0.004)
    zr = S['cabin']['roof'] - 0.03
    for sx in M.sides():
        n = 4
        for k in range(n):  # pressed ribs and hinges on the flaps
            y = lerp(y0 + 0.25, yR - 0.25, k / (n - 1))
            chamfer(M, (h + 0.004, y, z + 0.155), (0.1, 0.18, 0.01), RX(1), 'paint', 'cargo', 0.004)
            cyl(M, (h + 0.004, y - 0.04, z - 0.005), (h + 0.004, y + 0.04, z - 0.005), 0.01, 8, 'trim', 'cargo')
        for y in (y0 + 0.09, yR - 0.08):
            chamfer(M, (h + 0.008, y, z + 0.24), (0.025, 0.09, 0.014), RX(1), 'chrome', 'cargo', 0.004)
        slab(M, 0.22, 0.29, y0, yR - 0.02, 0.4, z - 0.07, 'trim', 'cargo')
        tube(M, [(h - 0.07, y0 + 0.018, z + 0.4), (h - 0.07, y0 + 0.018, zr - 0.06), (h - 0.13, y0 + 0.018, zr), (0, y0 + 0.018, zr)], 0.017, 9, 'trim', 'cargo')
        lite(M, (h, y0 + 0.35, z - 0.035), RX(1), 0.08, 0.035, 'lamp_amber')
        lite(M, (h, yR - 0.35, z - 0.035), RX(1), 0.08, 0.035, 'lamp_tail')
        slab(M, 0.44, 0.7, yR - 0.05, yR - 0.004, 0.42, 0.58, 'trim', 'cargo', r=0.012)
        for x, m in ((0.64, 'lamp_tail'), (0.56, 'lamp_amber'), (0.49, 'lamp_rev')):
            lite(M, (x, yR - 0.004, 0.5), RB, 0.07 if m != 'lamp_rev' else 0.05, 0.11, m)
    for k in range(6):
        x = lerp(-0.55, 0.55, k / 5)
        cyl(M, (x, y0 + 0.018, z + 0.4), (x, y0 + 0.018, zr), 0.008, 6, 'trim', 'cargo', caps=False)
    for x in (-0.45, 0, 0.45):
        chamfer(M, (x, yR + 0.004, z + 0.155), (0.3, 0.16, 0.01), RB, 'paint', 'cargo', 0.004)
    rear_plate(M, 0, yR - 0.02, 0.5)
    cyl(M, (-0.6, S['_ry'], S['r']), (0.6, S['_ry'], S['r']), 0.045, 12, 'trim', 'cargo')
    return lamps


def cutaway(M, S, yc, yR, lo, W, zt, n, color, band, dark=False):
    """a cutaway bus body: rounded roof corners, framed windows, a glazed entry door, a cap over the cab; returns the Coach"""
    ry, r = S['_ry'], S['r']
    yb = yc - 0.02
    chassis(M, S, yc - 0.3, yR - 0.3, lo, fuel=False)
    C = Coach(W, yb, yR, 0.62, zt, rf=0.05, rb=0.14, rr=0.2, tuck=0.02, lo=lo)
    arch = [(ry, r, r + 0.11)]
    z0, z1 = 1.5, zt - 0.36
    door = C.right(yb + 0.25, yb + 1.1, 0.7, zt - 0.32)
    w = (yR - 0.35 - (yb + 0.3)) / n
    L_ = [C.left(yb + 0.3 + k * w + 0.05, yb + 0.3 + (k + 1) * w - 0.05, z0, z1) for k in range(n)]
    w2 = (yR - 0.35 - (yb + 1.25)) / (n - 1)
    R_ = [C.right(yb + 1.25 + k * w2 + 0.05, yb + 1.25 + (k + 1) * w2 - 0.05, z0, z1) for k in range(n - 1)]
    B_ = [C.back(-0.62, 0.62, z0 + 0.1, z1)]
    C.shell(M, [door, *L_, *R_, *B_], lambda u, v: 'trim' if v < 0.05 else color, 'cargo', arches=arch, extra_v=[0.05], roof=color, lpart='cargo')
    C.wells(M, arch, 0.5, 'cargo')
    for h in (*L_, *R_, *B_):
        C.fill(M, h, 'cargo', r=0.08, w=0.026)
    C.leaf(M, door, 'cargo', leaves=2, kick=0.25)
    y0 = yb - 0.95
    zc = S['cabin']['roof']
    pod(M, [(y0, zc + 0.12, W / 2 - 0.35, 0.1, 0.1, 0.3), (y0 + 0.4, zc + 0.24, W / 2 - 0.14, 0.26, 0.24, 0.24), (yb + 0.06, zt - 0.36, W / 2 - 0.012, 0.35, max(0.36, zt - 0.36 - zc + 0.1), 0.18)], color, 'cargo', n=30, steps=4, cap=(0.3, 0.0))
    for sx in (1, -1):
        ya, yz = (yb + 0.3, ry - r - 0.2)
        decal(M, (sx * (W / 2 + 0.006), (yb + 1.2 + yR - 0.2) / 2, 1.22), RX(sx), yR - yb - 1.5, 0.4, 'cargo', band, m='decal3')
    if lo:
        for sx in (1, -1):
            box(M, (sx * 0.98, yR + 0.01, 1.05), (0.18, 0.34, 0.03), RB, 'lamp_tail', 'cargo')
        slab(M, -W / 2 + 0.05, W / 2 - 0.05, yR - 0.02, yR + 0.12, 0.5, 0.7, 'trim', 'cargo')
    else:
        for sx in M.sides():
            tail_cluster(M, 1.0, yR, 1.02, tall=True, w=0.13)
            lite(M, (W / 2 - 0.2, yR, zt - 0.24), RB, 0.1, 0.045, 'lamp_tail')
            lite(M, (0.5, y0 + 0.2, zc + 0.36), RF, 0.1, 0.045, 'lamp_amber')
            for y in (yb + 0.15, yR - 0.22):
                lite(M, (W / 2, y, zt - 0.26), RX(1), 0.09, 0.045, 'lamp_amber' if y < yR - 1 else 'lamp_tail')
        for x in (-0.2, 0, 0.2):
            lite(M, (x, yR, zt - 0.24), RB, 0.09, 0.04, 'lamp_tail')
        slab(M, -W / 2 + 0.03, W / 2 - 0.03, yR - 0.02, yR + 0.13, 0.5, 0.7, 'trim', 'cargo', r=0.035, seg=3)
        rear_plate(M, 0, yR, 1.02)
        M.nface([((x, y, 0.8), (0, 0, 1)) for x, y in ((-W / 2 + 0.05, yb + 0.1), (W / 2 - 0.05, yb + 0.1), (W / 2 - 0.05, yR - 0.1), (-W / 2 + 0.05, yR - 0.1))], 'interior', 'cargo')
    return C, {'lamp_tail_L': (1.0, yR + 0.04, 1.05), 'lamp_tail_R': (-1.0, yR + 0.04, 1.05)}


def shuttle_body(M, S, total, yc, yR, lo):
    """airport shuttle: a 14-seat cutaway, white with the airport band, roof air and a luggage rail inside"""
    C, out = cutaway(M, S, yc, yR, lo, 2.36, 2.85, 4, 'paint2', UV_SHUTTLE)
    if not lo:
        for k in range(4):
            y = yc + 1.75 + k * 0.78
            if y < yR - 0.4:
                bench(M, 0.68, y, 1.18, 0.86, back=0.6, floor=0.8)
                bench(M, -0.68, y, 1.18, 0.86, back=0.6, floor=0.8)
        rbox(M, (0, yR - 1.3, 2.93), (1.3, 1.0, 0.2), RU, 'paint2', 'cargo', seg=(5, 3), e=0.3)
        for k in range(6):
            chamfer(M, (0, yR - 0.798, 2.88 + k * 0.022), (0.9, 0.008, 0.01), RU, 'trim', 'cargo', 0.002)
        slab(M, -0.3, 0.3, yc + 0.9, yc + 1.5, 2.85, 2.9, 'paint2', 'cargo', r=0.02)
        for sx in M.sides():
            rail(M, [(0.9, yc + 0.3, 2.3), (0.9, yR - 0.4, 2.3)], r=0.015)
    return out


def party_body(M, S, total, yc, yR, lo):
    """party bus: a long black cutaway with a neon band, side benches, a bar and a pole inside, lamps along the roof"""
    C, out = cutaway(M, S, yc, yR, lo, 2.44, 2.98, 6, 'paint', UV_PARTY)
    if not lo:
        yb = yc - 0.02
        for sx in M.sides():
            n = 10
            for k in range(n):
                lite(M, (1.05, lerp(yb + 0.4, yR - 0.35, k / (n - 1)), 2.945), RU, 0.07, 0.07, 'lamp_tail' if k % 2 else 'lamp_amber')
            rbox(M, (0.86, (yb + 1.3 + yR) / 2, 1.13), (0.5, yR - yb - 1.8, 0.14), RU, 'interior', 'cargo', seg=(3, 2), e=0.3)
            rbox(M, (1.1, (yb + 1.3 + yR) / 2, 1.36), (0.1, yR - yb - 1.8, 0.45), RU, 'interior', 'cargo', seg=(3, 2), e=0.3)
            slab(M, 0.62, 1.12, yb + 1.45, yR - 0.4, 0.8, 1.06, 'trim', 'cargo')
            rail(M, [(0.55, yb + 0.5, 2.55), (0.55, yR - 0.5, 2.55)], r=0.015)
        cyl(M, (0, (yb + yR) / 2, 0.8), (0, (yb + yR) / 2, 2.9), 0.024, 12, 'chrome', 'cargo')
        slab(M, 0.35, 0.95, yb + 0.35, yb + 1.0, 0.8, 1.35, 'trim', 'cargo', r=0.03)
        slab(M, 0.3, 1.0, yb + 0.3, yb + 1.05, 1.35, 1.39, 'chrome', 'cargo', r=0.015)
    return out


# ---------------------------------------------------------------- go-kart: a rental yard kart
def build_gokart(key):
    root = new_root(key)
    fl, rl, r, track, rtrack = -0.55, 0.5, 0.14, 1.02, 1.1
    Mh, Ml = Mesh(), Mesh(True)
    for M, lo in ((Mh, False), (Ml, True)):
        slab(M, -0.3, 0.3, -0.72, 0.4, 0.07, 0.085, 'trim', 'body')
        pod(M, [(-0.99, 0.14, 0.42, 0.05, 0.05, 0.4), (-0.93, 0.15, 0.5, 0.075, 0.08, 0.4), (-0.8, 0.17, 0.44, 0.09, 0.08, 0.5), (-0.7, 0.2, 0.26, 0.06, 0.06, 0.6)], 'paint', 'body', n=26, steps=4, cap=(0.3, 0.2))  # nose
        for sx in ((1, -1) if lo else M.sides()):  # side pods
            pod(M, [(-0.34, 0.15, 0.06, 0.06, 0.05, 0.5), (-0.24, 0.17, 0.095, 0.085, 0.07, 0.4), (0.08, 0.18, 0.1, 0.09, 0.08, 0.4), (0.3, 0.17, 0.07, 0.07, 0.06, 0.5)], 'paint', 'body', n=20, steps=4, cx=sx * 0.46)
        # steering fairing, a plate for the number
        pod(M, [(-0.66, 0.26, 0.13, 0.05, 0.05, 0.6), (-0.58, 0.36, 0.17, 0.12, 0.1, 0.5), (-0.48, 0.42, 0.14, 0.09, 0.1, 0.5)], 'paint2', 'body', n=20, steps=3)
        # a one-piece bucket seat
        P = []
        for y, z, w, wall in ((-0.16, 0.2, 0.15, 0.03), (-0.04, 0.155, 0.19, 0.08), (0.12, 0.14, 0.2, 0.13), (0.25, 0.19, 0.2, 0.17), (0.33, 0.34, 0.19, 0.12), (0.38, 0.52, 0.175, 0.07), (0.41, 0.62, 0.13, 0.02)):
            f = Vector((0, 0, 1)).lerp(Vector((0, -1, 0)), clamp((y - 0.1) / 0.24, 0, 1)).normalized()
            P.append([Vector((w * x * 1.05, y, z)) + f * (wall * abs(x) ** 3) for x in ((-1, -0.85, -0.6, -0.3, 0, 0.3, 0.6, 0.85, 1) if not lo else (-1, -0.6, 0, 0.6, 1))])
        skin(M, P, 'interior', 'body')
        if not lo:
            skin(M, [[p + Vector((0, 0.006, -0.006)) for p in q] for q in P], 'trim', 'body', flip=True)
            for sx in M.sides():  # tube frame and bumpers
                tube(M, [(0.12, -0.95, 0.09), (0.28, -0.7, 0.09), (0.33, -0.3, 0.09), (0.33, 0.35, 0.1), (0.3, 0.62, 0.12)], 0.016, 9, 'trim', 'body')
                tube(M, [(0.33, -0.3, 0.09), (0.56, -0.24, 0.12), (0.575, 0.0, 0.13), (0.56, 0.26, 0.12), (0.33, 0.33, 0.1)], 0.012, 8, 'chrome', 'body')
                cyl(M, (0.28, fl, r), (0.47, fl, r), 0.014, 9, 'chrome', 'body')
                rbox(M, (0.4, fl, r), (0.05, 0.05, 0.1), RU, 'trim', 'body', seg=(3, 2), e=0.6)
                tube(M, [(0.04, -0.42, 0.12), (0.4, fl + 0.07, r)], 0.008, 7, 'chrome', 'body')
                tube(M, [(0.12, -0.72, 0.09), (0.15, -0.76, 0.2)], 0.008, 7, 'chrome', 'body')  # pedals
                rbox(M, (0.155, -0.765, 0.22), (0.05, 0.015, 0.07), RF, 'steel', 'body', seg=(3, 2), e=0.4)
            cyl(M, (-0.46, rl, r), (0.46, rl, r), 0.016, 12, 'chrome', 'body')  # live axle, its disc
            spin(M, (0.12, rl, r), (1, 0, 0), [(-0.004, 0.03), (-0.004, 0.085), (0.004, 0.085), (0.004, 0.03)], 22, ['steel'] * 3, 'body', both=False)
            spin(M, (-0.12, rl, r), (1, 0, 0), [(-0.003, 0.03), (-0.003, 0.075), (0.003, 0.075), (0.003, 0.03)], 22, ['chrome'] * 3, 'body', both=False)
            wheel_in(M, (0, -0.24, 0.5), 0.13, 52, part='body')
            # engine on the right: finned block, recoil cover, tank, pipe
            fins(M, (-0.3, 0.44, 0.24), (-0.3, 0.5, 0.42), 0.075, 'steel', 'body', n=8)
            rbox(M, (-0.3, 0.45, 0.2), (0.2, 0.26, 0.16), RU, 'trim', 'body', seg=(4, 3), e=0.4)
            spin(M, (-0.4, 0.44, 0.24), (-1, 0, 0), [(0.0, 0.09), (0.03, 0.085), (0.045, 0.05), (0.046, 0)], 20, ['lamp_tail', 'trim', 'trim'], 'body', both=False)
            rbox(M, (-0.3, 0.33, 0.42), (0.18, 0.13, 0.1), RU, 'paint2', 'body', seg=(4, 3), e=0.4)
            tube(M, [(-0.26, 0.52, 0.38), (-0.25, 0.6, 0.36), (-0.25, 0.68, 0.32)], 0.02, 9, 'chrome', 'body')
            cyl(M, (-0.25, 0.64, 0.33), (-0.25, 0.78, 0.29), 0.035, 14, 'chrome', 'body')
            rbox(M, (0, 0.7, 0.18), (1.12, 0.05, 0.12), RU, 'tire', 'bumpR', seg=(6, 3), e=0.4)
            decal(M, (0, -0.672, 0.33), (Vector((1, 0, 0)), Vector((0, 0.45, 0.9)).normalized(), Vector((0, -0.9, 0.45)).normalized()), 0.22, 0.14, 'body', UV_KART, m='decal3')
        else:
            rbox(M, (-0.3, 0.45, 0.28), (0.2, 0.26, 0.3), RU, 'steel', 'body')
            slab(M, -0.56, 0.56, 0.67, 0.73, 0.12, 0.24, 'tire', 'bumpR')
        box(M, (0, -1.012, 0.16), (0.12, 0.03, 0.02), RF, 'lamp_head', 'body')
        box(M, (0, 0.731, 0.18), (0.12, 0.03, 0.012), RB, 'lamp_tail', 'body')
    assemble(key, root, Mh, Ml, None)
    wheels_at(root, fl, rl, track, r, rtrack=rtrack, rr=0.15)
    E(root, 'seat_D', (0, 0.18, 0.22))
    E(root, 'lamp_head_L', (0, -1.0, 0.28))
    E(root, 'lamp_tail_L', (0, 0.73, 0.3))
    return root


# ---------------------------------------------------------------- cruiser motorcycle: a big V-twin, low and long
def build_cruiser(key):
    root = new_root(key)
    wf, wr, rf, rr_ = -0.85, 0.8, 0.33, 0.33
    Mh, Ml = Mesh(), Mesh(True)
    for M, lo in ((Mh, False), (Ml, True)):
        pod(M, [(-0.5, 0.95, 0.06, 0.035, 0.05, 0.8), (-0.42, 0.955, 0.13, 0.075, 0.09, 0.75), (-0.26, 0.945, 0.175, 0.1, 0.12, 0.72), (-0.08, 0.9, 0.15, 0.085, 0.1, 0.74), (0.08, 0.83, 0.075, 0.045, 0.06, 0.8)], 'paint', 'body', n=30, steps=5)
        pod(M, [(0.0, 0.765, 0.1, 0.03, 0.05, 0.6), (0.14, 0.73, 0.17, 0.03, 0.06, 0.55), (0.28, 0.735, 0.19, 0.04, 0.06, 0.55), (0.4, 0.8, 0.16, 0.05, 0.08, 0.55), (0.46, 0.86, 0.11, 0.03, 0.06, 0.6)], 'interior', 'body', n=24, steps=4)
        pod(M, [(0.44, 0.8, 0.09, 0.03, 0.03, 0.55), (0.55, 0.8, 0.12, 0.035, 0.03, 0.5), (0.72, 0.775, 0.1, 0.035, 0.03, 0.5), (0.8, 0.75, 0.07, 0.025, 0.025, 0.6)], 'interior', 'body', n=20, steps=3)
        arcband(M, (0, wr, rr_), rr_ + 0.045, 0.24, -62, 88, 0.035, 'paint', 'body')
        arcband(M, (0, wf, rf), rf + 0.035, 0.15, -52, 84, 0.03, 'paint', 'body')
        pod(M, [(-0.28, 0.42, 0.09, 0.1, 0.1, 0.7), (-0.14, 0.43, 0.135, 0.13, 0.13, 0.6), (0.06, 0.42, 0.135, 0.12, 0.12, 0.6), (0.26, 0.42, 0.1, 0.09, 0.09, 0.6)], 'trim', 'body', n=24, steps=3)
        for d in (-1, 1):  # the two barrels
            a, b = Vector((0, -0.09 + d * 0.05, 0.5)), Vector((0, -0.09 + d * 0.2, 0.76))
            fins(M, a, b, 0.095, 'steel', 'body', n=9)
            if not lo:
                Rb = frame_from(b - a)
                rbox(M, b + Rb[2] * 0.03, (0.2, 0.2, 0.07), Rb, 'chrome', 'body', seg=(5, 3), e=0.5)
        for sx in ((1, -1) if lo else M.sides()):  # raked forks
            a, b = Vector((sx * 0.1, wf, rf)), Vector((sx * 0.1, -0.56, 1.06))
            cyl(M, a, a.lerp(b, 0.42), 0.032, 14 if not lo else 5, 'chrome', 'body')
            cyl(M, a.lerp(b, 0.4), b, 0.024, 12 if not lo else 5, 'chrome', 'body')
        headlight(M, (0, -0.78, 0.98), 0.1, shell='chrome', depth=0.14)
        if lo:
            cyl(M, (0.18, -0.1, 0.32), (0.18, 1.0, 0.36), 0.05, 5, 'chrome', 'body')
            box(M, (0, wr + 0.38, 0.62), (0.12, 0.05, 0.04), RB, 'lamp_tail', 'body')
            for sx in (1, -1):
                rbox(M, (sx * 0.27, 0.68, 0.58), (0.16, 0.5, 0.3), RU, 'interior', 'body')
            continue
        chamfer(M, (0, -0.24, 1.047), (0.05, 0.34, 0.012), RU, 'chrome', 'body', 0.005)  # tank console with a clock
        spin(M, (0, -0.32, 1.05), (0, 0.25, 0.97), [(0.0, 0.05), (0.018, 0.048), (0.02, 0.04)], 22, ['chrome'] * 2, 'body', both=False)
        spin(M, (0, -0.32, 1.05), (0, 0.25, 0.97), [(0.016, 0.041), (0.016, 0)], 22, ['paint2'], 'body', both=False)
        for z0, y, w in ((0.985, -0.52, 0.24), (0.82, -0.6, 0.24)):
            rbox(M, (0, y - 0.03, z0 + 0.02), (w, 0.05, 0.05), RF, 'chrome', 'body', seg=(5, 3), e=0.5)
        # a round chrome air cleaner on the right, timing cover, primary case on the left
        spin(M, (-0.13, -0.09, 0.66), (-1, 0, 0), [(0.0, 0.085), (0.04, 0.09), (0.055, 0.075), (0.062, 0.03), (0.063, 0)], 26, ['chrome'] * 4, 'body', both=False)
        spin(M, (-0.135, -0.09, 0.4), (-1, 0, 0), [(0.0, 0.11), (0.02, 0.105), (0.035, 0.06), (0.036, 0)], 26, ['chrome'] * 3, 'body', both=False)
        pod(M, [(-0.2, 0.39, 0.03, 0.08, 0.08, 0.8), (-0.12, 0.39, 0.045, 0.1, 0.1, 0.7), (0.18, 0.4, 0.045, 0.095, 0.095, 0.7), (0.3, 0.4, 0.03, 0.07, 0.07, 0.8)], 'chrome', 'body', n=22, steps=3, cx=0.14)
        # two pipes down the right side
        tube(M, [(-0.08, -0.3, 0.72), (-0.15, -0.37, 0.62), (-0.17, -0.3, 0.4), (-0.19, -0.1, 0.32), (-0.19, 0.3, 0.3)], 0.024, 11, 'chrome', 'body')
        tube(M, [(-0.08, 0.12, 0.7), (-0.16, 0.17, 0.6), (-0.19, 0.22, 0.46), (-0.2, 0.36, 0.42)], 0.024, 11, 'chrome', 'body')
        for z, y0 in ((0.3, 0.24), (0.42, 0.32)):
            pod(M, [(y0, z, 0.026, 0.026, 0.026, 1), (y0 + 0.08, z, 0.042, 0.042, 0.042, 1), (1.02, z + 0.012, 0.046, 0.046, 0.046, 1), (1.05, z + 0.012, 0.04, 0.04, 0.04, 1)], 'chrome', 'body', n=16, steps=2, cx=-0.2, cap=(0.2, 0.02))
            spin(M, (-0.2, 1.06, z + 0.012), (0, 1, 0), [(0.0, 0.034), (0.0, 0)], 14, ['tire'], 'body', both=False)
        for sx in M.sides():
            tube(M, [(0.05, -0.53, 1.04), (0.1, -0.54, 1.12), (0.26, -0.52, 1.17), (0.38, -0.46, 1.16)], 0.014, 10, 'chrome', 'body')
            grips(M, 1, (0.36, -0.47, 1.162), (0.48, -0.4, 1.145))
            bike_mirror(M, 1, (0.28, -0.515, 1.18), (0.36, -0.52, 1.33))
            tube(M, [(0.04, -0.46, 0.98), (0.07, -0.36, 0.6), (0.11, -0.3, 0.34), (0.11, 0.2, 0.26), (0.11, 0.36, 0.36), (0.1, 0.42, 0.74)], 0.018, 9, 'trim', 'body')
            chamfer(M, (0.25, -0.42, 0.3), (0.09, 0.24, 0.022), RU, 'trim', 'body', 0.008)  # floorboards
            chamfer(M, (0.25, -0.42, 0.314), (0.075, 0.21, 0.008), RU, 'tire', 'body', 0.003)
            beam(M, (0.13, 0.3, 0.38), (0.13, wr + 0.03, rr_), 0.028, 0.05, 'chrome', 'body')
            cyl(M, (0.12, wr, rr_), (0.16, wr, rr_), 0.024, 12, 'chrome', 'body')
            cyl(M, (0.13, 0.52, 0.66), (0.14, wr - 0.03, rr_ + 0.03), 0.026, 12, 'chrome', 'body')
            rbox(M, (0.09, wf + 0.07, rf + 0.12), (0.035, 0.1, 0.06), RF, 'caliper', 'body', seg=(3, 2), e=0.5)
            rbox(M, (0.27, 0.72, 0.6), (0.15, 0.46, 0.27), RU, 'interior', 'body', seg=(5, 4), e=0.35)  # leather bags, straps
            rbox(M, (0.275, 0.72, 0.7), (0.165, 0.48, 0.09), RU, 'interior', 'body', seg=(5, 3), e=0.4)
            for y in (0.6, 0.84):
                chamfer(M, (0.361, y, 0.6), (0.03, 0.2, 0.008), RX(1), 'trim', 'body', 0.003)
                chamfer(M, (0.367, y, 0.63), (0.036, 0.026, 0.006), RX(1), 'chrome', 'body', 0.002)
            pip(M, (0.17, -0.72, 0.93), (0, -1, 0), r=0.03)
            pip(M, (0.12, wr + 0.36, 0.55), (0, 1, 0), r=0.03)
        box(M, (0, wr + 0.375, 0.6), (0.11, 0.05, 0.03), RB, 'lamp_tail', 'body')
        hang_plate(M, (0, wr + 0.4, 0.46), arm=(0, wr + 0.36, 0.52))
        tube(M, [(0.1, 0.55, 0.8), (0.1, 0.83, 0.85), (0.09, 0.88, 1.12), (0, 0.885, 1.16), (-0.09, 0.88, 1.12), (-0.1, 0.83, 0.85), (-0.1, 0.55, 0.8)], 0.01, 8, 'chrome', 'body')  # sissy bar
    assemble(key, root, Mh, Ml, None)
    E(root, 'w_F', (0, wf, rf))
    E(root, 'w_R', (0, wr, rr_))
    E(root, 'seat_D', (0, 0.2, 0.77))
    E(root, 'lamp_head_L', (0, -0.77, 1.0))
    E(root, 'lamp_tail_L', (0, wr + 0.34, rr_ + 0.28))
    return root


# ---------------------------------------------------------------- sport bike: full fairing, tail in the air
def build_sportbike(key):
    root = new_root(key)
    wf, wr, rf, rr_ = -0.7, 0.7, 0.31, 0.32
    Mh, Ml = Mesh(), Mesh(True)
    for M, lo in ((Mh, False), (Ml, True)):
        pod(M, [(-0.8, 0.84, 0.05, 0.03, 0.035, 0.7), (-0.74, 0.88, 0.13, 0.07, 0.07, 0.62), (-0.62, 0.93, 0.18, 0.1, 0.12, 0.6), (-0.48, 0.95, 0.19, 0.08, 0.16, 0.6), (-0.4, 0.93, 0.17, 0.05, 0.14, 0.62)], 'paint', 'body', n=28, steps=5)  # nose
        for sx in ((1, -1) if lo else M.sides()):  # side fairings: thin shells down to the belly pan
            pod(M, [(-0.6, 0.72, 0.02, 0.12, 0.1, 0.5), (-0.46, 0.66, 0.035, 0.2, 0.22, 0.45), (-0.26, 0.58, 0.035, 0.22, 0.28, 0.45), (-0.06, 0.45, 0.03, 0.18, 0.2, 0.5), (0.08, 0.36, 0.018, 0.08, 0.1, 0.6)], 'paint', 'body', n=22, steps=4, cx=sx * 0.165)
        pod(M, [(-0.4, 0.26, 0.09, 0.04, 0.03, 0.6), (-0.25, 0.25, 0.15, 0.05, 0.05, 0.55), (0.05, 0.25, 0.14, 0.05, 0.05, 0.55), (0.24, 0.27, 0.07, 0.03, 0.03, 0.7)], 'paint2', 'body', n=22, steps=3)  # belly pan
        pod(M, [(-0.42, 0.98, 0.09, 0.045, 0.06, 0.65), (-0.32, 1.0, 0.155, 0.085, 0.1, 0.6), (-0.16, 0.985, 0.165, 0.085, 0.1, 0.6), (-0.02, 0.93, 0.11, 0.05, 0.08, 0.7), (0.08, 0.88, 0.07, 0.03, 0.05, 0.8)], 'paint2', 'body', n=28, steps=5)  # tank
        pod(M, [(0.0, 0.88, 0.08, 0.025, 0.04, 0.6), (0.12, 0.875, 0.12, 0.028, 0.04, 0.5), (0.26, 0.89, 0.125, 0.03, 0.04, 0.5), (0.36, 0.93, 0.1, 0.035, 0.04, 0.55)], 'interior', 'body', n=20, steps=4)
        pod(M, [(0.28, 0.87, 0.09, 0.05, 0.05, 0.55), (0.42, 0.94, 0.115, 0.055, 0.05, 0.5), (0.6, 1.0, 0.1, 0.05, 0.04, 0.55), (0.76, 1.035, 0.065, 0.03, 0.03, 0.6), (0.83, 1.035, 0.045, 0.02, 0.02, 0.65)], 'paint', 'body', n=24, steps=4)  # tail
        pod(M, [(0.42, 1.0, 0.07, 0.02, 0.02, 0.5), (0.52, 1.035, 0.08, 0.022, 0.02, 0.5), (0.64, 1.055, 0.06, 0.018, 0.02, 0.55)], 'interior', 'body', n=16, steps=3)
        arcband(M, (0, wf, rf), rf + 0.028, 0.13, -40, 52, 0.025, 'paint', 'body')
        pod(M, [(-0.24, 0.5, 0.12, 0.12, 0.12, 0.5), (0.02, 0.48, 0.14, 0.13, 0.13, 0.45), (0.16, 0.48, 0.1, 0.1, 0.1, 0.6)], 'trim', 'body', n=18, steps=2)
        for sx in ((1, -1) if lo else M.sides()):
            a, b = Vector((sx * 0.1, wf, rf)), Vector((sx * 0.1, -0.46, 0.96))
            cyl(M, a, a.lerp(b, 0.42), 0.02, 12 if not lo else 5, 'chrome', 'body')
            cyl(M, a.lerp(b, 0.38), b, 0.029, 14 if not lo else 5, 'implement', 'body')
        swingarm(M, 0.12, 0.42, wr, rr_, 0.1)
        for sx in ((1, -1) if lo else M.sides()):  # a slanted lamp each side of a dark intake
            if lo:
                box(M, (sx * 0.075, -0.79, 0.87), (0.09, 0.04, 0.05), RF, 'lamp_head', 'body')
            else:
                R = (Vector((0.93, 0.33, 0.16)).normalized(), Vector((-0.2, 0.1, 0.97)).normalized(), Vector((0.3, -0.95, 0.12)).normalized())
                rbox(M, (0.088, -0.757, 0.893), (0.1, 0.03, 0.06), R, 'trim', 'body', seg=(5, 3), e=0.5)
                rbox(M, (0.089, -0.766, 0.893), (0.085, 0.02, 0.06), R, 'lamp_head', 'body', seg=(5, 3), e=0.5)
                rbox(M, (0.0, -0.792, 0.84), (0.05, 0.03, 0.03), RF, 'tire', 'body', seg=(4, 2), e=0.5)
        if lo:
            box(M, (0, 0.85, 1.04), (0.1, 0.03, 0.03), RB, 'lamp_tail', 'body')
            continue
        # the bubble screen
        P = []
        for y, z, w in ((-0.7, 0.99, 0.12), (-0.62, 1.05, 0.14), (-0.53, 1.12, 0.13), (-0.46, 1.165, 0.095)):
            P.append([Vector((w * math.sin(q), y + (1 - math.cos(q)) * 0.1, z - (1 - math.cos(q)) * 0.05)) for q in (math.radians(k * 15 - 75) for k in range(11))])
        skin(M, P, 'glass', 'body')
        for sx in M.sides():
            cyl(M, (0.11, -0.46, 0.965), (0.2, -0.44, 0.97), 0.014, 10, 'trim', 'body')  # clip-ons
            grips(M, 1, (0.24, -0.43, 0.965), (0.35, -0.38, 0.94))
            tube(M, [(0.14, -0.6, 0.99), (0.22, -0.6, 1.06), (0.27, -0.585, 1.08)], 0.009, 7, 'trim', 'body')
            rbox(M, (0.3, -0.58, 1.09), (0.11, 0.06, 0.06), RF, 'paint', 'body', seg=(5, 4), e=0.7)
            rbox(M, (0.3, -0.562, 1.09), (0.095, 0.046, 0.045), RF, 'chrome', 'body', seg=(4, 3), e=0.6)
            for k in range(3):  # vents in the fairing
                beam(M, (0.202, -0.36 + k * 0.055, 0.62 - k * 0.02), (0.202, -0.31 + k * 0.055, 0.52 - k * 0.02), 0.008, 0.026, 'tire', 'body', e=0.003)
            spin(M, (0.14, -0.02, 0.42), (1, 0, 0), [(0.0, 0.085), (0.025, 0.08), (0.035, 0.05), (0.036, 0)], 22, ['steel', 'steel', 'trim'], 'body', both=False)
            beam(M, (0.1, -0.42, 0.93), (0.13, 0.08, 0.56), 0.035, 0.1, 'steel', 'body')  # the frame's twin beams
            beam(M, (0.13, 0.08, 0.6), (0.1, 0.12, 0.36), 0.035, 0.08, 'steel', 'body')
            tube(M, [(0.09, 0.08, 0.74), (0.07, 0.5, 0.95)], 0.013, 8, 'trim', 'body')
            chamfer(M, (0.14, 0.17, 0.46), (0.016, 0.1, 0.14), RU, 'trim', 'body', 0.005)
            cyl(M, (0.14, 0.18, 0.43), (0.24, 0.19, 0.43), 0.012, 9, 'tire', 'body')
            cyl(M, (0.11, 0.4, 0.62), (0.2, 0.42, 0.62), 0.01, 8, 'tire', 'body')
            tube(M, [(0.1, 0.36, 0.84), (0.11, 0.4, 0.62)], 0.009, 7, 'trim', 'body')
            rbox(M, (0.085, wf + 0.075, rf + 0.1), (0.035, 0.12, 0.06), RF, 'caliper', 'body', seg=(3, 2), e=0.5)
            pip(M, (0.11, 0.83, 0.93), (0, 1, 0), r=0.02)
        rbox(M, (0, -0.47, 0.935), (0.25, 0.05, 0.05), RF, 'steel', 'body', seg=(5, 3), e=0.5)
        rbox(M, (0, -0.5, 1.03), (0.13, 0.03, 0.07), RB, 'trim', 'body', seg=(4, 3), e=0.4)
        rbox(M, (0, -0.4, 0.56), (0.28, 0.26, 0.035), RF, 'trim', 'body', seg=(3, 2), e=0.2)
        # pipe: out under the engine, a short can up on the right
        tube(M, [(0.0, -0.3, 0.32), (0.0, 0.05, 0.27), (-0.08, 0.2, 0.32), (-0.14, 0.32, 0.42)], 0.027, 11, 'chrome', 'body')
        pod(M, [(0.3, 0.42, 0.03, 0.035, 0.035, 0.9), (0.36, 0.46, 0.05, 0.065, 0.065, 0.7), (0.62, 0.6, 0.05, 0.07, 0.07, 0.7), (0.68, 0.63, 0.036, 0.05, 0.05, 0.8)], 'steel', 'body', n=18, steps=3, cx=-0.165, along=True, cap=(0.1, 0.05))
        spin(M, (-0.165, 0.688, 0.636), (0, 0.88, 0.47), [(0.0, 0.03), (0.0, 0)], 14, ['tire'], 'body', both=False)
        cyl(M, (0, 0.2, 0.46), (0, 0.32, 0.8), 0.016, 9, 'chrome', 'body')
        for k in range(8):
            spin(M, (0, 0.215 + k * 0.0125, 0.5 + k * 0.034), (0, 0.33, 0.94), [(-0.006, 0.03), (0.0, 0.037), (0.006, 0.03)], 14, ['implement'] * 2, 'body', both=False)
        for z in (0.045, -0.045):
            tube(M, [(0.078, 0.1, 0.42 + z * 0.8), (0.078, wr, rr_ + z * 1.4)], 0.006, 5, 'trim', 'body')
        spin(M, (0.072, wr, rr_), (1, 0, 0), [(0.0, 0.07), (0.008, 0.07), (0.008, 0.04)], 20, ['steel'] * 2, 'body', both=False)
        box(M, (0, 0.862, 1.035), (0.1, 0.028, 0.02), RB, 'lamp_tail', 'body')
        hang_plate(M, (0, 0.93, 0.78), arm=(0, 0.8, 0.98))
    assemble(key, root, Mh, Ml, None)
    E(root, 'w_F', (0, wf, rf))
    E(root, 'w_R', (0, wr, rr_))
    E(root, 'seat_D', (0, 0.28, 0.94))
    E(root, 'lamp_head_L', (0, -0.78, 0.86))
    E(root, 'lamp_tail_L', (0, 0.84, 1.0))
    return root
