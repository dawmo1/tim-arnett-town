# The city bus, motorbike, scooter, speedboat and helicopter (run by cars.py; built from shapes.py's parts).


def ends(key):
    root = bpy.data.objects.new('car_' + key, None)
    link(root)
    return root, Mesh(), Mesh(True)


def build_bus(key):
    """a 35 ft low-floor city bus: curved windscreen under the sign, big side glass in a black band, folding doors"""
    L, W, H = 10.7, 2.59, 3.1
    fo, wb, r, track = 2.1, 5.18, 0.5, 2.1
    yF, yR = -L / 2, L / 2
    root, Mh, Ml = ends(key)
    ax = (yF + fo, yF + fo + wb)
    for M, lo in ((Mh, False), (Ml, True)):
        y0, y1, z0, z1 = yF + 0.1, yR - 0.16, 0.3, H - 0.06
        rake = lambda p: Vector((p.x, p.y + max(0.0, p.z - 1.0) * 0.1 * max(0.0, 1 - (p.y - y0) / 0.6), p.z))
        C = Coach(W, y0, y1, z0, z1, rf=0.42, rb=0.16, rr=0.2, tuck=0.05, warp=rake, lo=lo)
        arches = [(y, r, r + 0.1) for y in ax]
        fw = C.f + C.af * 0.62
        shield = C.front(fw, 1.02, 2.55)
        sign = C.front(C.f + 0.12, 2.6, 2.86)
        zw0, zw1 = 1.42, 2.6
        L_ = [C.left(a, b, zw0, zw1) for a, b in ((yF + 0.72, yF + 1.55), *[(yF + 1.65 + k * 1.24, yF + 1.65 + k * 1.24 + 1.17) for k in range(6)])]
        dF, dR = (yF + 0.42, yF + 1.42), (ax[1] - 1.75, ax[1] - 0.82)
        R_ = [C.right(a, b, zw0, zw1) for a, b in ((yF + 1.65, yF + 2.75), (yF + 2.85, yF + 3.95), (yF + 4.05, dR[0] - 0.1), (dR[1] + 0.1, dR[1] + 1.22), (dR[1] + 1.32, dR[1] + 2.4))]
        doors = [C.right(dF[0], dF[1], 0.36, 2.62), C.right(dR[0], dR[1], 0.36, 2.62)]
        rearw = C.back(-0.86, 0.86, 1.95, 2.6)
        bandu = (C.L(yF + 0.5), C.R(yF + 0.5))
        def m(u, v):
            z = z0 + v
            if (u < bandu[0] or u > bandu[1]) and z > 0.98:
                return 'trim' if z < 2.92 else 'paint2'  # the black front mask
            if z > 1.36 and z < 2.66 and (u < C.uL + C.l - 1.2 or u > C.uR + 1.2):
                return 'trim'
            return 'trim' if z < 0.42 else 'paint' if z < 1.3 else 'paint2'
        C.shell(M, [shield, sign, *L_, *R_, *doors, rearw], m, arches=arches, extra_v=[x - z0 for x in (0.42, 0.98, 1.3, 1.36, 2.66, 2.92)], extra_u=[*bandu, C.uL + C.l - 1.2, C.uR + 1.2])
        C.wells(M, arches, 0.62)
        C.fill(M, shield, r=0.16, w=0.045, split=1)
        for h in [*L_, *R_, rearw]:
            C.fill(M, h, r=0.09, w=0.035)
        for h in doors:
            C.leaf(M, h, leaves=2, kick=0.34)
        # the destination sign: lit letters behind the glass's upper strip
        S0 = C.P
        u0, u1, v0, v1 = sign
        n = 1 if lo else 6
        for k in range(n):
            a, b = lerp(u0, u1, k / n), lerp(u0, u1, (k + 1) / n)
            vs = [M.vert(S0(u, v)) for u, v in ((a, v0), (b, v0), (b, v1), (a, v1))]
            ta, tb = k / n, (k + 1) / n  # (from the front you read towards the bus's left)
            M.face(vs, 'decal', 'body', [(ta, 0.5), (tb, 0.5), (tb, 0.625), (ta, 0.625)])
        if lo:
            for sx in (1, -1):
                box(M, (sx * 0.95, y0 - 0.0, 0.8), (0.4, 0.16, 0.06), RF, 'lamp_head', 'body')
                box(M, (sx * (W / 2 - 0.2), y1 + 0.005, 1.15), (0.16, 0.5, 0.03), RB, 'lamp_tail', 'body')
            slab(M, -1.2, 1.2, yF - 0.08, yF + 0.2, 0.33, 0.62, 'trim', 'bumpF')
            slab(M, -1.2, 1.2, yR - 0.2, yR - 0.02, 0.33, 0.6, 'trim', 'bumpR')
            slab(M, -1.0, 1.0, yF + 2.2, yF + 5.2, H - 0.08, H + 0.12, 'paint2', 'body')
            continue
        # lamps in the nose: a dark recess round the corner with two round lenses and an amber strip
        for sx in M.sides():
            for u, z, rr in ((C.f - 0.02, 0.78, 0.085), (C.f - 0.24, 0.78, 0.085)):
                p, q = C.P(u, z - z0), surf_n(C.P, u, z - z0)
                q = Vector((q.x * 0.4, q.y, 0)).normalized()
                spin(M, p - q * 0.02, q, [(0.0, rr * 1.35), (0.028, rr * 1.25), (0.03, rr * 1.05), (0.012, rr)], 22, ['trim'] * 3, 'body')
                spin(M, p - q * 0.02, q, [(0.014, rr), (0.028, rr * 0.7), (0.034, 0)], 22, ['lamp_head'] * 2, 'body')
            u = C.f + C.af * 0.45
            holed(M, C.P, [u - 0.09, u, u + 0.09], [0.4, 0.56], [], 'lamp_amber', 'body', d=0.008)
            holed(M, C.P, [u - 0.105, u, u + 0.105], [0.385, 0.575], [], 'trim', 'body', d=0.004)
            # mirrors on long arms
            tube(M, [(W / 2 - 0.16, y0 + 0.3, 2.74), (W / 2 + 0.12, y0 - 0.05, 2.78), (W / 2 + 0.2, y0 - 0.22, 2.62), (W / 2 + 0.2, y0 - 0.24, 2.4)], 0.02, 8, 'trim', 'body')
            pod(M, [(y0 - 0.29, 2.2, 0.11, 0.21, 0.21, 0.45), (y0 - 0.235, 2.2, 0.125, 0.23, 0.23, 0.45), (y0 - 0.2, 2.2, 0.12, 0.22, 0.22, 0.45)], 'trim', 'body', n=20, steps=2, cx=W / 2 + 0.2)
            panel(M, (W / 2 + 0.2, y0 - 0.125, 2.2), RB, 0.17, 0.34, 'chrome', 'body')
            for y in (yF + 1.7, 0.3, y1 - 0.5):
                lite(M, (W / 2, y, 2.8), RX(1), 0.12, 0.05, 'lamp_amber' if y < 1 else 'lamp_tail', 'body')
            lite(M, (W / 2 - 0.0, y1 - 0.4, 0.85), RX(1), 0.14, 0.07, 'lamp_tail', 'body')
            # skirt doors: fuel, battery, coolant
            for a, b in ((yF + 3.2, yF + 4.4), (yF + 4.45, yF + 5.65), (ax[1] + 0.85, ax[1] + 1.75), (ax[1] + 1.8, y1 - 0.3)):
                panel(M, (W / 2 + 0.0005, (a + b) / 2, 0.74), RX(1), b - a - 0.03, 0.52, 'paint', 'body')
                chamfer(M, (W / 2 + 0.007, (a + b) / 2, 0.93), (0.1, 0.03, 0.008), RX(1), 'trim', 'body', 0.003)
            # the back: a tall lamp column, engine doors with louvres
            chamfer(M, (W / 2 - 0.27, y1 + 0.004, 1.28), (0.2, 0.86, 0.02), RB, 'trim', 'body', 0.006)
            for z, mm in ((1.58, 'lamp_tail'), (1.38, 'lamp_tail'), (1.18, 'lamp_amber'), (0.98, 'lamp_rev')):
                round_lite(M, (W / 2 - 0.27, y1 + 0.013, z), RB, 0.078, mm, 'body')
            lite(M, (0.62, y1, 2.78), RB, 0.14, 0.05, 'lamp_tail', 'body')
        chamfer(M, (0, y1 + 0.004, 1.22), (1.62, 1.02, 0.018), RB, 'paint', 'body', 0.008)
        for k in range(9):
            chamfer(M, (0, y1 + 0.016, 1.0 + k * 0.075), (1.3, 0.034, 0.024), RB, 'trim', 'body', 0.01)
        chamfer(M, (0, y1 + 0.016, 0.82), (0.2, 0.03, 0.02), RB, 'chrome', 'body', 0.006)
        rear_plate(M, -0.55, y1 + 0.012, 0.83, 'body')
        lite(M, (0, y1, 2.78), RB, 0.3, 0.05, 'lamp_tail', 'body')
        # bumpers wrap the corners
        for (pn, sgn) in (('bumpF', 1), ('bumpR', -1)):
            rf = 0.42 if sgn > 0 else 0.16
            C2 = Coach(W + 0.03, y0 - 0.09, y1 + 0.06, 0.32, 0.64, rf=rf, rb=0.16, rr=0.02, tuck=0.0)
            ua, ub = (-(C2.uL + 0.12), C2.uL + 0.12) if sgn > 0 else (C2.uB - C2.ab - 0.12, C2.uR + 0.12)
            uu = sorted({ua, ub, *[x for x in [*C2.us, *[q - C2.per for q in C2.us]] if ua < x < ub]})
            P = []
            for (v, d) in ((0.0, -0.1), (0.0, -0.02), (0.02, 0.0), (0.14, 0.01), (0.26, 0.0), (0.29, -0.02), (0.29, -0.12)):
                P.append([C2.P(u, v) + surf_n(C2.P, u, 0.15) * d for u in uu])
            skin(M, P, 'trim', pn, rcut=(1, 5), out=(0, -sgn, 0) if False else (lambda p: Vector((p.x * 0.3, p.y, 0))))
        plate_y = y0 - 0.095
        chamfer(M, (0, plate_y - 0.002, 0.47), (0.33, 0.175, 0.012), RF, 'trim', 'bumpF', 0.004)
        panel(M, (0, plate_y - 0.0095, 0.47), RF, 0.305, 0.152, 'plate', 'bumpF', uv=(0.0, 0.0, 0.5, 0.25))
        # bike rack, folded up
        for x in (-0.62, 0.62):
            tube(M, [(x, y0 - 0.08, 0.6), (x, y0 - 0.2, 0.64), (x, y0 - 0.22, 1.02)], 0.018, 8, 'steel', 'bumpF')
        for z in (0.7, 0.86, 1.0):
            tube(M, [(-0.74, y0 - 0.22, z), (0.74, y0 - 0.22, z)], 0.014, 8, 'steel', 'bumpF')
        for x in (-0.3, 0.3):
            tube(M, [(x, y0 - 0.22, 0.7), (x, y0 - 0.25, 0.85), (x, y0 - 0.22, 1.0)], 0.012, 7, 'steel', 'bumpF')
        # wipers, roof unit and hatches
        for sx in (1, -1):
            a, b = C.P(sx * 0.1 + 0.3, 1.04 - z0), C.P(sx * 0.35 + 0.35, 1.85 - z0)
            tube(M, [a + Vector((0, -0.02, 0)), b + Vector((0, -0.02, 0))], 0.009, 6, 'trim', 'body')
        pod(M, [(yF + 2.0, H - 0.06, 0.95, 0.12, 0.05, 0.25), (yF + 2.2, H - 0.06, 1.02, 0.19, 0.05, 0.25), (yF + 4.9, H - 0.06, 1.02, 0.19, 0.05, 0.25), (yF + 5.15, H - 0.06, 0.95, 0.11, 0.05, 0.25)], 'paint2', 'body', n=28, steps=2, cap=(0.2, 0.2))
        for x in (-0.45, 0.45):
            spin(M, (x, yF + 3.1, H + 0.128), (0, 0, 1), [(0.0, 0.3), (0.012, 0.29), (0.012, 0.24)], 24, ['trim', 'trim'], 'body', up=(0, 1, 0))
            spin(M, (x, yF + 3.1, H + 0.128), (0, 0, 1), [(0.007, 0.24), (0.007, 0.0)], 24, ['tire'], 'body', up=(0, 1, 0))
        for y in (yF + 6.3, yF + 8.4):
            slab(M, -0.4, 0.4, y - 0.4, y + 0.4, H - 0.07, H - 0.02, 'paint2', 'body', r=0.02)
        # ---- inside
        zf = 0.42
        M.nface([((x, y, zf), (0, 0, 1)) for x, y in ((-1.2, y0 + 0.25), (1.2, y0 + 0.25), (1.2, y1 - 0.1), (-1.2, y1 - 0.1))], 'interior', 'interior')
        slab(M, -0.66, 0.66, ax[1] - 0.7, y1 - 0.1, zf - 0.02, zf + 0.35, 'interior', 'interior', r=0.02)
        for sx in M.sides():
            for y in ax:  # the wheel housings' inner sides
                M.nface([((C.h - 0.62, y - math.cos(math.pi * i / 16) * (r + 0.1), r + math.sin(math.pi * i / 16) * (r + 0.1)), (-1, 0, 0)) for i in range(17)], 'trim', 'interior')
        for k in range(7):
            y = yF + 2.95 + k * 0.92
            z = 0.88 + (0.32 if y > ax[1] - 0.7 else 0)
            for sx in M.sides() if not (dR[0] - 0.35 < y < dR[1] + 0.1) else (1,):
                bench(M, sx * 0.74, y, z, 0.86)
        # driver: seat on a post, dash with its binnacle, wheel, farebox
        seat(M, 0.72, yF + 1.17, 1.12, 0.66, 0.16, 0.52)
        slab(M, 0.55, 0.89, yF + 1.0, yF + 1.36, zf, 1.0, 'trim', 'interior', r=0.04)
        pod(M, [(y0 + 0.24, 0.94, 1.02, 0.12, 0.45, 0.3), (y0 + 0.5, 0.98, 1.05, 0.14, 0.4, 0.3), (y0 + 0.56, 0.9, 1.04, 0.08, 0.3, 0.3)], 'interior', 'interior', n=24, steps=2, cap=(0.1, 0.1))
        rbox(M, (0.72, y0 + 0.55, 1.12), (0.5, 0.16, 0.16), RB, 'trim', 'interior')
        wheel_in(M, (0.72, yF + 0.76, 1.3), 0.23, 28)
        slab(M, -0.28, -0.06, yF + 0.95, yF + 1.15, zf, 1.35, 'steel', 'interior', r=0.03)
        for x in (0.36, -0.36):
            tube(M, [(x, yF + 2.0, 2.5), (x, y1 - 0.8, 2.5)], 0.016, 8, 'implement', 'interior')
            for y in (yF + 2.3, yF + 4.2, yF + 6.1, yF + 8.0):
                cyl(M, (x, y, zf), (x, y, 2.8), 0.016, 8, 'implement', 'interior', caps=False)
    assemble(key, root, Mh, Ml, None, pivots={'bumpF': (0, yF, 0.5), 'bumpR': (0, yR, 0.5)})
    for nm, p in {'w_FL': (track / 2, yF + fo, r), 'w_FR': (-track / 2, yF + fo, r), 'w_RL': (track / 2, yF + fo + wb, r), 'w_RR': (-track / 2, yF + fo + wb, r),
                  'w_RL2': (track / 2 - 0.3, yF + fo + wb, r), 'w_RR2': (-track / 2 + 0.3, yF + fo + wb, r),
                  'seat_D': (0.72, yF + 1.15, 1.12), 'seat_P': (-0.72, yF + 2.7, 1.22), 'seat_RL': (0.72, yF + 3.55, 1.22), 'seat_RR': (-0.72, yF + 3.55, 1.22),
                  'lamp_head_L': (0.86, yF + 0.04, 0.78), 'lamp_head_R': (-0.86, yF + 0.04, 0.78),
                  'lamp_tail_L': (W / 2 - 0.27, yR - 0.12, 1.4), 'lamp_tail_R': (-W / 2 + 0.27, yR - 0.12, 1.4)}.items():
        E(root, nm, p)
    return root


def swingarm(M, y0, z0, wr, rad, w=0.1):
    for sx in M.sides():
        chamfer_bar(M, (w, y0, z0), (w, wr + 0.05, rad), 0.028, 0.05, 'trim')
        cyl(M, (w + 0.012, wr, rad), (w + 0.03, wr, rad), 0.022, 12, 'chrome', 'body')


def chamfer_bar(M, a, b, w, h, m, part='body'):
    a, b = Vector(a), Vector(b)
    d = b - a
    R = frame_from(d)
    R = (Vector((1, 0, 0)), d.normalized().cross(Vector((1, 0, 0))), d.normalized()) if abs(d.normalized().x) < 0.5 else R
    chamfer(M, (a + b) / 2, (w, h, d.length), R, m, part, min(w, h) * 0.25)


def build_bike(key, scooter=False):
    root, Mh, Ml = ends(key)
    wf, wr, rad = (-0.66, 0.66, 0.235) if scooter else (-0.7, 0.7, 0.31)
    for M, lo in ((Mh, False), (Ml, True)):
        if scooter:
            # classic step-through: shield, floor and tail in one pressed-steel body with round side cowls
            pod(M, [(-0.6, 1.0, 0.14, 0.035, 0.03, 0.6), (-0.57, 0.86, 0.2, 0.035, 0.03, 0.6), (-0.52, 0.66, 0.225, 0.03, 0.03, 0.55), (-0.46, 0.45, 0.2, 0.03, 0.03, 0.5), (-0.36, 0.31, 0.17, 0.04, 0.03, 0.45), (-0.2, 0.26, 0.165, 0.04, 0.03, 0.4), (0.0, 0.255, 0.165, 0.04, 0.03, 0.4), (0.12, 0.29, 0.155, 0.05, 0.05, 0.45)], 'paint', 'body', n=22, steps=4, along=True, cap=(0.4, 0.2))
            pod(M, [(0.06, 0.42, 0.1, 0.14, 0.16, 0.7), (0.14, 0.52, 0.14, 0.24, 0.24, 0.7), (0.3, 0.58, 0.155, 0.24, 0.27, 0.7), (0.52, 0.6, 0.145, 0.2, 0.22, 0.75), (0.7, 0.61, 0.1, 0.13, 0.15, 0.8), (0.8, 0.6, 0.06, 0.07, 0.09, 0.9)], 'paint', 'body', n=26, steps=4)
            for sx in M.sides():  # side cowls
                pod(M, [(0.12, 0.44, 0.03, 0.05, 0.05, 0.8), (0.22, 0.45, 0.075, 0.14, 0.13, 0.85), (0.4, 0.46, 0.095, 0.17, 0.15, 0.85), (0.58, 0.47, 0.075, 0.13, 0.11, 0.85), (0.7, 0.47, 0.03, 0.05, 0.05, 0.9)], 'paint', 'body', n=22, steps=4, cx=0.15)
                if not lo:
                    for k in range(3):
                        chamfer(M, (0.244, 0.34 + k * 0.05, 0.5), (0.014, 0.12, 0.006), RX(1), 'trim', 'body', 0.002)
                    for y0, y1 in ((-0.3, 0.05),):
                        for x in (0.05, 0.1):
                            chamfer(M, (x, (y0 + y1) / 2, 0.301), (0.02, y1 - y0, 0.012), RU, 'tire', 'body', 0.004)
                    tube(M, [(0.215, -0.54, 0.7), (0.19, -0.6, 0.98)], 0.008, 6, 'chrome', 'body')
            pod(M, [(0.02, 0.85, 0.09, 0.045, 0.04, 0.6), (0.12, 0.85, 0.125, 0.05, 0.05, 0.55), (0.3, 0.845, 0.14, 0.048, 0.05, 0.5), (0.46, 0.87, 0.135, 0.055, 0.06, 0.5), (0.6, 0.865, 0.1, 0.045, 0.05, 0.6)], 'interior', 'body', n=22, steps=4)
            arcband(M, (0, wf, rad), rad + 0.03, 0.15, -75, 68, 0.03, 'paint', 'body')
            if not lo:
                pod(M, [(wf - 0.02, rad + 0.24, 0.03, 0.03, 0.03, 1), (wf + 0.02, rad + 0.3, 0.05, 0.05, 0.05, 1)], 'paint', 'body', n=12, steps=2)
                chamfer(M, (0, wf - 0.02, 2 * rad + 0.075), (0.012, 0.16, 0.03), RU, 'chrome', 'body', 0.005)
            cyl(M, (0, -0.63, 0.5), (0, -0.55, 1.02), 0.028, 10, 'trim', 'body')
            for sx in M.sides():
                cyl(M, (0.075, wf, rad), (0.055, wf + 0.03, rad + 0.3), 0.018, 10, 'chrome', 'body')
            # headset
            pod(M, [(-0.66, 1.05, 0.075, 0.075, 0.07, 0.9), (-0.6, 1.06, 0.1, 0.06, 0.06, 0.85), (-0.53, 1.06, 0.12, 0.035, 0.04, 0.8), (-0.49, 1.055, 0.1, 0.02, 0.025, 0.8)], 'paint', 'body', n=22, steps=3, cap=(0.1, 0.4))
            headlight(M, (0, -0.675, 1.05), 0.066, shell='paint', depth=0.05)
            for sx in M.sides():
                tube(M, [(0.08, -0.55, 1.06), (0.2, -0.55, 1.065), (0.28, -0.53, 1.06)], 0.013, 8, 'chrome', 'body')
                grips(M, 1, (0.27, -0.533, 1.06), (0.38, -0.51, 1.055))
                bike_mirror(M, 1, (0.18, -0.545, 1.07), (0.27, -0.52, 1.22))
                pip(M, (0.155, -0.63, 1.0), (0, -1, 0))
                pip(M, (0.115, 0.78, 0.66), (0, 1, 0))
            if lo:
                box(M, (0, 0.83, 0.72), (0.14, 0.06, 0.03), RB, 'lamp_tail', 'body')
            else:
                box(M, (0, 0.815, 0.71), (0.12, 0.06, 0.05), RB, 'lamp_tail', 'body')
                hang_plate(M, (0, 0.845, 0.56), arm=(0, 0.76, 0.6))
                arcband(M, (0, wr, rad), rad + 0.035, 0.14, -20, 80, 0.02, 'trim', 'body')
                # engine block beside the wheel, pipe, kick stand, rear rack
                rbox(M, (0.085, 0.45, 0.3), (0.12, 0.2, 0.34), RF, 'trim', 'body', seg=(4, 3), e=0.5)
                cyl(M, (0.1, wr, rad), (0.125, wr, rad), 0.05, 16, 'steel', 'body')
                tube(M, [(-0.1, 0.35, 0.28), (-0.13, 0.45, 0.2), (-0.14, 0.55, 0.22)], 0.016, 8, 'chrome', 'body')
                pod(M, [(0.52, 0.225, 0.035, 0.05, 0.05, 1), (0.6, 0.235, 0.045, 0.06, 0.06, 1), (0.8, 0.27, 0.045, 0.055, 0.055, 1)], 'chrome', 'body', n=16, steps=2, cx=-0.145)
                for x in (-0.09, -0.03, 0.03, 0.09):
                    tube(M, [(x, 0.6, 0.86), (x, 0.66, 0.89), (x, 0.88, 0.9)], 0.007, 6, 'chrome', 'body')
                tube(M, [(-0.11, 0.62, 0.885), (-0.11, 0.88, 0.9), (0.11, 0.88, 0.9), (0.11, 0.62, 0.885)], 0.009, 7, 'chrome', 'body')
                tube(M, [(0.09, 0.02, 0.22), (0.13, 0.06, 0.03), (0.17, 0.1, 0.02)], 0.01, 7, 'trim', 'body')
            seat_, head, tail = (0, 0.25, 0.86), (0, -0.68, 1.05), (0, 0.76, 0.74)
        else:
            # roadster: teardrop tank, stepped seat, steel trellis frame round a parallel twin
            pod(M, [(-0.42, 0.93, 0.085, 0.045, 0.06, 0.75), (-0.36, 0.95, 0.14, 0.075, 0.1, 0.7), (-0.22, 0.965, 0.165, 0.1, 0.12, 0.7), (-0.06, 0.945, 0.14, 0.09, 0.1, 0.72), (0.08, 0.9, 0.085, 0.045, 0.06, 0.8)], 'paint', 'body', n=28, steps=5)
            pod(M, [(0.0, 0.855, 0.09, 0.035, 0.05, 0.6), (0.12, 0.845, 0.115, 0.03, 0.05, 0.5), (0.26, 0.855, 0.13, 0.035, 0.05, 0.5), (0.36, 0.885, 0.125, 0.045, 0.06, 0.5), (0.5, 0.915, 0.105, 0.04, 0.05, 0.55), (0.6, 0.925, 0.08, 0.03, 0.035, 0.6)], 'interior', 'body', n=22, steps=4)
            pod(M, [(0.3, 0.8, 0.1, 0.04, 0.05, 0.6), (0.45, 0.835, 0.115, 0.05, 0.045, 0.6), (0.62, 0.875, 0.095, 0.05, 0.035, 0.6), (0.78, 0.91, 0.06, 0.03, 0.025, 0.65), (0.84, 0.915, 0.045, 0.02, 0.02, 0.7)], 'paint', 'body', n=22, steps=4)
            for sx in M.sides():  # side covers
                pod(M, [(-0.02, 0.77, 0.018, 0.045, 0.05, 0.8), (0.1, 0.74, 0.024, 0.07, 0.07, 0.7), (0.25, 0.75, 0.018, 0.045, 0.045, 0.8)], 'paint', 'body', n=16, steps=3, cx=0.115)
            # engine: crankcase, clutch cover, two finned barrels, head
            pod(M, [(-0.27, 0.45, 0.1, 0.1, 0.09, 0.6), (-0.14, 0.44, 0.145, 0.13, 0.12, 0.5), (0.04, 0.44, 0.145, 0.13, 0.11, 0.5), (0.17, 0.47, 0.1, 0.09, 0.08, 0.6)], 'trim', 'body', n=20, steps=3)
            for sx in M.sides():
                fins(M, (0.07, -0.13, 0.55), (0.07, -0.2, 0.75), 0.066, 'steel', 'body', n=7)
            if lo:
                cyl(M, (0, -0.35, 0.5), (0.15, 0.7, 0.42), 0.05, 5, 'chrome', 'body')
            else:
                rbox(M, (0, -0.215, 0.785), (0.27, 0.075, 0.15), RF, 'steel', 'body', seg=(4, 3), e=0.4)
                for sx in M.sides():
                    spin(M, (0.13, -0.08, 0.44), (1, 0, 0), [(0.0, 0.105), (0.025, 0.1), (0.035, 0.08), (0.036, 0)], 22, ['steel', 'steel', 'trim'], 'body')
                    spin(M, (0.12, 0.1, 0.45), (1, 0, 0), [(0.0, 0.06), (0.025, 0.055), (0.028, 0)], 18, ['trim', 'steel'], 'body')
                    # trellis frame
                    tube(M, [(0.055, -0.46, 0.92), (0.115, -0.24, 0.84), (0.12, 0.05, 0.72), (0.1, 0.12, 0.45)], 0.015, 9, 'trim', 'body')
                    tube(M, [(0.05, -0.45, 0.84), (0.1, -0.3, 0.66), (0.115, -0.05, 0.62), (0.11, 0.09, 0.56)], 0.013, 8, 'trim', 'body')
                    for a, b in (((0.1, -0.31, 0.68), (0.112, -0.25, 0.835)), ((0.105, -0.22, 0.655), (0.115, -0.1, 0.79)), ((0.112, -0.04, 0.625), (0.12, 0.03, 0.73))):
                        tube(M, [a, b], 0.011, 7, 'trim', 'body')
                    tube(M, [(0.1, 0.05, 0.7), (0.09, 0.35, 0.79), (0.06, 0.62, 0.86)], 0.012, 8, 'trim', 'body')
                    # header pipes out of the head, down under the engine
                    tube(M, [(0.07, -0.28, 0.76), (0.07, -0.37, 0.72), (0.06, -0.385, 0.5), (0.03, -0.32, 0.3), (0.0, -0.15, 0.25)], 0.02, 10, 'chrome', 'body')
                    # pegs, brake disc guards
                    cyl(M, (0.13, 0.13, 0.38), (0.24, 0.14, 0.38), 0.014, 9, 'tire', 'body')
                    cyl(M, (0.12, 0.36, 0.48), (0.22, 0.38, 0.49), 0.011, 8, 'tire', 'body')
                    tube(M, [(0.1, 0.1, 0.48), (0.11, 0.36, 0.48), (0.1, 0.42, 0.78)], 0.009, 7, 'trim', 'body')
                tube(M, [(0.0, -0.15, 0.25), (-0.06, 0.05, 0.26), (-0.15, 0.25, 0.32), (-0.165, 0.45, 0.42)], 0.026, 11, 'chrome', 'body')
                pod(M, [(0.42, 0.41, 0.03, 0.03, 0.03, 1), (0.48, 0.44, 0.05, 0.06, 0.06, 0.9), (0.78, 0.53, 0.05, 0.065, 0.065, 0.9), (0.84, 0.55, 0.035, 0.045, 0.045, 1)], 'steel', 'body', n=18, steps=3, cx=-0.17, along=True, cap=(0.1, 0.05))
                spin(M, (-0.17, 0.843, 0.551), (0, 1, 0.27), [(0.002, 0.03), (0.004, 0.0)], 14, ['tire'], 'body')
                rbox(M, (0, -0.42, 0.63), (0.25, 0.24, 0.04), (Vector((1, 0, 0)), Vector((0, 0.12, 0.99)), Vector((0, -0.99, 0.12))), 'trim', 'body', seg=(3, 2), e=0.2)  # radiator
                for k in range(8):
                    chamfer(M, (0, -0.443 + k * 0.0033, 0.54 + k * 0.026), (0.21, 0.008, 0.008), RF, 'steel', 'body', 0.002)
                # shock with a yellow spring
                cyl(M, (0, 0.24, 0.5), (0, 0.36, 0.76), 0.016, 9, 'chrome', 'body')
                for k in range(7):
                    p = Vector((0, 0.255 + k * 0.014, 0.53 + k * 0.03))
                    spin(M, p, (0, 0.42, 0.91), [(-0.006, 0.03), (0.0, 0.037), (0.006, 0.03)], 14, ['implement'] * 2, 'body')
                # chain run and sprocket
                for z in (0.045, -0.045):
                    tube(M, [(0.075, 0.1, 0.45 + z * 0.8), (0.075, wr, rad + z * 1.4)], 0.006, 5, 'trim', 'body')
                spin(M, (0.07, wr, rad), (1, 0, 0), [(0.0, 0.07), (0.008, 0.07), (0.008, 0.04)], 20, ['steel'] * 2, 'body')
                hang_plate(M, (0, 0.95, 0.72), arm=(0, 0.8, 0.88))
                for sx in M.sides():
                    pip(M, (0.1, 0.87, 0.83), (0, 1, 0))
                    pip(M, (0.155, -0.62, 0.98), (0, -1, 0))
                for sx in M.sides():  # triple clamps, brake calipers, disc
                    rbox(M, (0.08, wf + 0.05, rad + 0.09), (0.035, 0.1, 0.06), RF, 'caliper', 'body', seg=(3, 2), e=0.5)
                for y, z in ((-0.5, 0.99), (-0.545, 0.83)):
                    rbox(M, (0, y, z), (0.23, 0.035, 0.07), RF, 'trim', 'body', seg=(4, 2), e=0.35)
            swingarm(M, 0.12, 0.44, wr, rad, 0.095)
            arcband(M, (0, wf, rad), rad + 0.025, 0.12, -38, 62, 0.02, 'paint', 'body')
            arcband(M, (0, wr, rad), rad + 0.025, 0.14, -50, 10, 0.02, 'trim', 'body')
            for sx in M.sides():  # upside-down forks: fat gold-free uppers, bright sliders
                a, b = Vector((0.095, wf, rad)), Vector((0.095, -0.49, 1.01))
                cyl(M, a, a.lerp(b, 0.45), 0.02, 12, 'chrome', 'body')
                cyl(M, a.lerp(b, 0.42), b, 0.028, 14, 'trim', 'body')
                tube(M, [(0.0, -0.49, 1.02), (0.07, -0.49, 1.03), (0.16, -0.51, 1.1), (0.28, -0.47, 1.1)], 0.012, 9, 'trim', 'body')
                grips(M, 1, (0.27, -0.473, 1.1), (0.38, -0.44, 1.095))
                bike_mirror(M, 1, (0.21, -0.495, 1.11), (0.29, -0.47, 1.26))
            headlight(M, (0, -0.68, 0.98), 0.088, shell='paint', depth=0.13)
            if not lo:  # clocks
                spin(M, (0, -0.55, 1.09), (0, 0.45, 0.9), [(-0.04, 0.02), (-0.03, 0.045), (0.0, 0.05), (0.004, 0.044)], 20, ['trim'] * 3, 'body')
                spin(M, (0, -0.55, 1.09), (0, 0.45, 0.9), [(0.002, 0.044), (0.002, 0)], 20, ['paint2'], 'body')
                box(M, (0, 0.875, 0.912), (0.085, 0.032, 0.03), RB, 'lamp_tail', 'body')
            else:
                box(M, (0, 0.86, 0.91), (0.1, 0.05, 0.03), RB, 'lamp_tail', 'body')
            seat_, head, tail = (0, 0.22, 0.86), (0, -0.7, 1.0), (0, 0.85, 0.86)
    assemble(key, root, Mh, Ml, None)
    E(root, 'w_F', (0, wf, rad))
    E(root, 'w_R', (0, wr, rad))
    E(root, 'seat_D', seat_)
    E(root, 'lamp_head_L', head)
    E(root, 'lamp_tail_L', tail)
    return root


# ---------------------------------------------------------------- speedboat: a 6 m bowrider with an outboard
def build_boat(key):
    root, Mh, Ml = ends(key)
    L, W = 6.0, 2.3
    for M, lo in ((Mh, False), (Ml, True)):
        N = 9 if lo else 34
        y_ = lambda t: -L / 2 + t * L
        hw_ = lambda t: W / 2 * curve([(0, 0.02), (0.04, 0.24), (0.12, 0.54), (0.24, 0.81), (0.4, 0.97), (0.65, 1.0), (1, 0.95)], t)
        keel_ = lambda t: curve([(0, 0.78), (0.05, 0.42), (0.14, 0.0), (0.3, -0.2), (0.6, -0.2), (1, -0.14)], t)
        deck_ = lambda t: curve([(0, 1.17), (0.3, 1.05), (0.7, 0.98), (1, 0.94)], t)
        chine_ = lambda t: curve([(0, 0.86), (0.12, 0.5), (0.3, 0.26), (0.6, 0.18), (1, 0.18)], t)
        rows = []
        for i in range(N + 1):
            t = i / N
            h, k, d, c = hw_(t), keel_(t), deck_(t), chine_(t)
            f = 0.86 - 0.1 * (1 - min(1, t / 0.3))  # the bow flares
            q = [(0, k), (h * f * 0.5, lerp(k, c, 0.5) - 0.01), (h * f * 0.52, lerp(k, c, 0.5) - 0.03), (h * f * 0.97, c - 0.035), (h * f, c), (h * lerp(f, 1, 0.55), lerp(c, d, 0.38)), (h * 0.985, d - 0.16), (h * 1.0, d - 0.13),
                 (h * 1.02, d - 0.1), (h * 1.02, d - 0.05), (h * 1.0, d - 0.03), (h * 0.985, d), (max(0.0, h - 0.06), d + 0.018)]
            if lo:
                q = [q[0], q[4], q[7], q[12]]
            rows.append([(x, y_(t), z) for x, z in q])
        cols = ['paint2', 'trim', 'paint2', 'paint2', 'paint', 'paint', 'paint2', 'tire', 'chrome', 'tire', 'paint2', 'paint2'] if not lo else ['paint2', 'paint', 'paint2']
        for sx in ((1, -1) if lo else M.sides()):
            skin(M, [[(sx * x, y, z) for x, y, z in r] for r in rows], lambda i, j: cols[j], 'body', cut=(1, 2, 4, 7, 10) if not lo else (1, 2), out=lambda p: Vector((p.x, 0, p.z - 0.8)))
            tr = [(sx * x, y, z) for x, y, z in rows[-1]]  # the transom's half
            M.nface([(p, (0, 1, 0)) for p in [*tr, (0, y_(1), tr[-1][2])]], 'paint2', 'body')
        # the deck: a foredeck, the cockpit's coaming, a sole down inside
        cy0, cy1 = -2.05, 2.55  # the well, bow seat to stern
        inn = lambda y: max(0.06, hw_((y + L / 2) / L) - 0.2)
        dk = lambda y: deck_((y + L / 2) / L) + 0.018
        ys = [y_(k / N) for k in range(N + 1)]
        Y = sorted({cy0, cy1, *[y for y in ys if cy0 < y < cy1]})
        for sx in ((1, -1) if lo else M.sides()):
            edge = lambda y: (sx * max(0.0, hw_((y + L / 2) / L) - 0.06), y, dk(y))
            fr = sorted({*[y for y in ys if y <= cy0], cy0})
            skin(M, [[(edge(y)[0] * q, y, dk(y) + 0.05 * (1 - q * q) * min(1, (y + L / 2) / 0.6)) for q in (0, 0.35, 0.7, 1)] for y in fr], 'paint2', 'body', out=(0, 0, 1))
            bk = sorted({*[y for y in ys if y >= cy1], cy1})
            if len(bk) > 1:
                skin(M, [[(edge(y)[0] * q, y, dk(y)) for q in (0, 0.5, 1)] for y in bk], 'paint2', 'body', out=(0, 0, 1))
            # gunwale to coaming to sole
            C_ = lambda y: [edge(y), (sx * (inn(y) + 0.03), y, dk(y) + 0.012), (sx * inn(y), y, dk(y) - 0.02), (sx * (inn(y) - 0.02), y, 0.62), (sx * (inn(y) - 0.02), y, 0.42), (0, y, 0.42)]
            mm = ['paint2', 'chrome', 'interior', 'paint2', 'trim']
            skin(M, [C_(y) for y in Y], lambda i, j: mm[j], 'details' if False else 'body', cut=(2, 3, 4), out=lambda p: Vector((-p.x, 0, 1.0)))
            for y, d in ((cy0, 1), (cy1, -1)):
                M.nface([(p, (0, d, 0)) for p in [C_(y)[1], C_(y)[3], C_(y)[4], C_(y)[5], (0, y, dk(y) + (0.05 if d > 0 else 0))]], 'paint2', 'body')
        # consoles either side of a walk-through, a wrap windscreen on them
        zc = 1.12
        for sx in ((1, -1) if lo else M.sides()):
            pod(M, [(-0.5, 0.78, 0.31, 0.34, 0.36, 0.3), (-0.3, 0.78, 0.32, 0.36, 0.36, 0.25), (-0.02, 0.76, 0.32, 0.3, 0.34, 0.25)], 'paint2', 'details', n=20, steps=2, cap=(0.15, 0.12), cx=sx * 0.52)
            sc = [(0.2, -0.46), (0.55, -0.47), (0.82, -0.4), (0.96, -0.18), (0.985, 0.2)]
            sc = rounded(sc, 0.14, 3, closed=False) if not lo else sc
            top = [(x * 0.95, y + 0.2) for x, y in sc]
            zt = lambda y: 1.5 - 0.22 * max(0, (y + 0.1)) ** 1.0
            A = [(sx * x, y, dk(y) + 0.06) for x, y in sc]
            B = [(sx * x, y, zt(y)) for x, y in top]
            skin(M, [A, B], 'glass', 'details', out=lambda p: Vector((p.x * 0.7, -1 if p.y < 0 else 0, 0.2)))
            if not lo:
                tube(M, A, 0.014, 8, 'trim', 'details')
                tube(M, B, 0.012, 8, 'chrome', 'details')
                for k in (0, len(A) - 1):
                    tube(M, [A[k], B[k]], 0.011, 8, 'chrome', 'details')
        if not lo:
            # helm
            rbox(M, (0.52, -0.05, 1.08), (0.46, 0.14, 0.12), RB, 'trim', 'details', seg=(4, 3), e=0.4)
            for x in (0.42, 0.52, 0.62):
                spin(M, (x, 0.012, 1.1), (0, 1, 0.2), [(0, 0.036), (0.008, 0.034), (0.008, 0.03)], 16, ['chrome'] * 2, 'details')
                spin(M, (x, 0.012, 1.1), (0, 1, 0.2), [(0.006, 0.03), (0.006, 0)], 16, ['paint2'], 'details')
            wheel_in(M, (0.4, 0.14, 1.05), 0.17, 60, 'details')
            rbox(M, (0.82, 0.08, 1.0), (0.06, 0.12, 0.12), RF, 'trim', 'details')
            tube(M, [(0.82, 0.08, 1.05), (0.82, 0.14, 1.16)], 0.01, 7, 'chrome', 'details')
            for sx in M.sides():  # helm seats, bow and stern lounges in white and dark vinyl
                seat(M, 0.35, 0.57, 1.0, 0.44, 0.12, 0.5, head=False, part='details')
                cyl(M, (0.35, 0.58, 0.42), (0.35, 0.58, 0.9), 0.05, 14, 'chrome', 'details')
                spin(M, (0.35, 0.58, 0.42), (0, 0, 1), [(0, 0.16), (0.02, 0.14), (0.03, 0.05)], 18, ['chrome'] * 2, 'details', up=(0, 1, 0))
                P = [(-1.9, 0.68, 0.3), (-1.1, 0.68, 0.36), (-0.62, 0.68, 0.36)]
                pod(M, [(-1.9, 0.7, 0.13, 0.09, 0.27, 0.3), (-1.4, 0.7, 0.2, 0.09, 0.27, 0.3), (-0.72, 0.7, 0.22, 0.09, 0.27, 0.3)], lambda t, a: 'interior' if 20 < a < 160 else 'paint2', 'details', n=20, steps=2, cap=(0.2, 0.2), cx=0.5 if False else 0.42)
                rail(M, [(0.1, -2.86, dk(-2.86) + 0.02), (0.13, -2.72, 1.38), (0.52, -2.3, 1.38), (0.86, -1.55, 1.32), (0.98, -1.1, 1.26), (1.0, -0.95, dk(-0.95) + 0.01)], part='details', r=0.013)
                for y, x in ((-2.3, 0.5), (-1.6, 0.83)):
                    cyl(M, (x, y, dk(y)), (x + 0.01, y, 1.37 if y < -2 else 1.325), 0.01, 7, 'chrome', 'details', caps=False)
                for y in (-2.45, 0.2, 2.3):  # cleats
                    x = hw_((y + 3) / 6) - 0.09
                    tube(M, [(x, y - 0.08, dk(y) + 0.035), (x, y + 0.08, dk(y) + 0.035)], 0.01, 7, 'chrome', 'details')
                    cyl(M, (x, y, dk(y)), (x, y, dk(y) + 0.035), 0.013, 8, 'chrome', 'details')
                slab(M, 0.52, 0.92, 2.98, 3.32, 0.34, 0.39, 'paint2', 'details', r=0.02)  # swim platforms
                lite(M, (0.8, 2.995, 0.8), RB, 0.1, 0.05, 'lamp_tail', 'details')
            slab(M, -0.88, 0.88, 1.62, 2.2, 0.42, 0.74, 'paint2', 'details', r=0.04)
            pod(M, [(1.6, 0.78, 0.86, 0.05, 0.05, 0.3), (1.9, 0.78, 0.88, 0.06, 0.06, 0.3), (2.18, 0.78, 0.86, 0.05, 0.05, 0.3)], 'interior', 'details', n=26, steps=2, cap=(0.5, 0.5))
            rbox(M, (0, 2.3, 1.02), (1.74, 0.42, 0.14), (Vector((1, 0, 0)), Vector((0, 0.16, 0.98)), Vector((0, -0.98, 0.16))), 'interior', 'details', seg=(6, 4), e=0.25)
            for sx, nm in ((1, 'lamp_tail'), (-1, 'lamp_head')):  # bow lights
                pod(M, [(-2.92, 1.24, 0.03, 0.02, 0.02, 0.9), (-2.82, 1.245, 0.045, 0.025, 0.025, 0.8)], nm, 'details', n=12, steps=2, cx=sx * 0.05)
            cyl(M, (0.7, 2.75, 0.95), (0.7, 2.75, 1.62), 0.011, 8, 'chrome', 'details')
            rbox(M, (0.7, 2.75, 1.64), (0.05, 0.05, 0.05), RF, 'lamp_head', 'details', seg=(3, 3), e=0.9)
        else:
            box(M, (0, 1.9, 0.75), (1.7, 0.6, 0.2), RU, 'interior', 'details')
            for sx in (1, -1):
                box(M, (sx * 0.35, 0.75, 1.1), (0.45, 0.1, 0.5), RU, 'interior', 'details')
        # outboard: cowl with a paint stripe, midsection, gearcase and a three-bladed propeller
        yo = 3.24
        pod(M, [(yo - 0.2, 1.08, 0.13, 0.16, 0.18, 0.55), (yo - 0.08, 1.1, 0.19, 0.24, 0.24, 0.5), (yo + 0.14, 1.11, 0.195, 0.25, 0.25, 0.5), (yo + 0.3, 1.07, 0.15, 0.17, 0.2, 0.6)], (lambda t, a: 'chrome' if 335 < a or a < 12 or 168 < a < 205 else 'trim') if not lo else 'trim', 'details', n=30, steps=4, cap=(0.6, 0.4))
        pod(M, [(yo + 0.03, 0.9, 0.11, 0.12, 0.05, 0.6), (yo + 0.04, 0.6, 0.075, 0.12, 0.09, 0.8), (yo + 0.07, 0.2, 0.05, 0.12, 0.09, 0.9), (yo + 0.1, -0.12, 0.04, 0.1, 0.09, 0.9)], 'trim', 'details', n=14, steps=2, along=True, cap=(0.1, 0.1))
        if not lo:
            slab(M, -0.14, 0.14, yo - 0.26, yo - 0.1, 0.52, 0.84, 'trim', 'details', r=0.02)
            slab(M, -0.12, 0.12, yo - 0.1, yo + 0.36, 0.14, 0.165, 'trim', 'details', r=0.01)
            pod(M, [(yo - 0.08, -0.08, 0.02, 0.03, 0.03, 1), (yo + 0.05, -0.08, 0.055, 0.06, 0.06, 1), (yo + 0.26, -0.08, 0.05, 0.055, 0.055, 1)], 'trim', 'details', n=14, steps=2)
            for k in range(3):
                a = 2 * math.pi * k / 3 + 0.4
                d, e = Vector((math.cos(a), 0, math.sin(a))), Vector((-math.sin(a), 0.7, math.cos(a))).normalized()
                c = Vector((0, yo + 0.33, -0.08))
                q = [c + d * 0.04 - e * 0.03, c + d * 0.11 - e * 0.075, c + d * 0.17 - e * 0.05, c + d * 0.185, c + d * 0.16 + e * 0.05, c + d * 0.1 + e * 0.05, c + d * 0.04 + e * 0.03]
                M.face([M.vert(p) for p in q], 'steel', 'details')
            cyl(M, (0, yo + 0.28, -0.08), (0, yo + 0.4, -0.08), 0.045, 14, 'steel', 'details', r1=0.03)
    assemble(key, root, Mh, Ml, None)
    E(root, 'seat_D', (0.35, 0.55, 1.0))
    E(root, 'seat_P', (-0.35, 0.55, 1.0))
    E(root, 'lamp_head_L', (0.0, -L / 2 + 0.4, 1.15))
    E(root, 'lamp_tail_L', (0.0, L / 2 - 0.1, 1.2))
    return root


def blade(M, R, r0, r1, w0, w1, th, m='trim', part='hi', tip=None, twist=6, sg=1):
    """a rotor blade along R[0]: an aerofoil that thins and twists towards the tip"""
    n = 8
    P = []
    for k in range(n + 1):
        t = k / n
        r, w = lerp(r0, r1, t), lerp(w0, w1, t)
        a = math.radians(twist * (1 - t)) * sg
        c, s = math.cos(a), math.sin(a)
        q = [(-0.3, 0.0), (-0.22, 0.6), (0.0, 1.0), (0.35, 0.55), (0.7, 0.0), (0.3, -0.35), (0.0, -0.5), (-0.22, -0.4)]
        P.append([R[0] * r + R[1] * (x * w * c - h * th * s) * sg + R[2] * (x * w * s + h * th * c) for x, h in q])
    skin(M, P, (lambda i, j: tip if tip and i == n - 1 else m), part, close=True, cut=(4,))
    M.face([M.vert(p) for p in P[-1]], tip or m, part)


def build_heli(key):
    """a light turbine helicopter: teardrop cabin with a real glasshouse, engine deck, slim boom, two-blade rotor on a mast"""
    root, Mh, Ml = ends(key)
    y0, y1 = -2.5, 1.75
    for M, lo in ((Mh, False), (Ml, True)):
        r_ = lambda t: curve([(0, 0.0), (0.015, 0.16), (0.05, 0.33), (0.13, 0.54), (0.28, 0.73), (0.45, 0.79), (0.65, 0.76), (0.82, 0.56), (0.93, 0.36), (1, 0.26)], t)
        up_ = lambda t: curve([(0, 0.0), (0.015, 0.12), (0.05, 0.25), (0.13, 0.46), (0.28, 0.75), (0.42, 0.88), (0.65, 0.86), (0.82, 0.6), (0.93, 0.36), (1, 0.25)], t)
        dn_ = lambda t: curve([(0, 0.0), (0.015, 0.12), (0.05, 0.24), (0.13, 0.4), (0.3, 0.58), (0.6, 0.6), (0.82, 0.48), (0.93, 0.32), (1, 0.25)], t)
        zc_ = lambda t: curve([(0, 1.05), (0.25, 1.22), (0.6, 1.3), (0.82, 1.52), (1, 1.77)], t)
        def S(u, v):  # u 0..1 nose to tail, v degrees round from the bottom, up the left side
            a = math.radians(v)
            c, s = sq(a - math.pi / 2, 0.82)
            return Vector((c * r_(u) * (1 if v <= 180 else 1), y0 + u * (y1 - y0), zc_(u) + s * (up_(u) if s > 0 else dn_(u))))
        us = [0.0, 0.015, 0.05, 0.13, 0.3, 0.5, 0.68, 0.84, 1.0] if lo else sorted({0.0, 0.004, 0.015, 0.03, 0.05, 0.08, 0.13, 0.18, 0.24, 0.3, 0.36, 0.42, 0.48, 0.54, 0.6, 0.65, 0.7, 0.74, 0.78, 0.81, 0.84, 0.87, 0.9, 0.93, 0.96, 1.0})
        vs = [k * 360 / (12 if lo else 40) for k in range((12 if lo else 40) + 1)]
        # glass: the windscreen's halves, chin windows, a big door window each side and a rear cabin window
        H = [(0.055, 0.29, 100, 175), (0.045, 0.2, 42, 80), (0.33, 0.5, 92, 142), (0.55, 0.7, 92, 138), (0.33, 0.5, 152, 176)]
        H += [(a, b, 360 - d, 360 - c) for a, b, c, d in H]
        m = lambda u, v: 'paint2' if (min(v, 360 - v) < 58 and u > 0.03) else 'trim' if min(v, 360 - v) > 58 and u < 0.05 and False else 'paint'
        holed(M, S, us, vs, H, m, 'body', sg=1 if surf_n(S, 0.5, 90).x > 0 else -1)
        sg = 1 if surf_n(S, 0.5, 90).x > 0 else -1
        if not lo:  # the cabin's lining
            holed(M, S, [u for u in us if 0.03 <= u <= 0.73], vs, [(max(0.0301, a), b, c, d) for a, b, c, d in H], 'interior', 'interior', sg=sg, d=-0.03)
        for h in H:
            opening(M, S, h, us, vs, 'body', sg=sg, r=0.1, w=0.03, proud=0.008, sink=0.004)
        pt = [S(1.0, v) for v in vs[:-1]]
        M.nface([(p, (0, 1, 0)) for p in pt], 'trim', 'body')
        # tail boom, tailplane with end plates, fin above and below, tail skid
        pod(M, [(1.55, 1.75, 0.27, 0.27, 0.27, 0.95), (2.6, 1.8, 0.2, 0.2, 0.2, 1), (4.6, 1.88, 0.145, 0.145, 0.145, 1), (6.5, 1.96, 0.1, 0.1, 0.1, 1)], (lambda t, a: 'paint2' if 0.28 < t < 0.36 else 'paint') if not lo else 'paint', 'body', n=20, steps=5, cap=(0.1, 0.8))
        # engine deck and mast fairing, intakes, exhaust
        pod(M, [(-0.45, 2.1, 0.16, 0.06, 0.12, 0.8), (-0.1, 2.16, 0.36, 0.2, 0.2, 0.75), (0.5, 2.18, 0.42, 0.33, 0.3, 0.65), (1.05, 2.12, 0.36, 0.27, 0.3, 0.7), (1.55, 2.0, 0.22, 0.14, 0.2, 0.85), (1.9, 1.95, 0.12, 0.06, 0.1, 0.9)], 'paint', 'body', n=26, steps=4)
        for sx in M.sides():
            zt = [(6.15, 0.0), (6.55, 0.0), (7.02, 0.98), (6.72, 1.0)]
        def plate3(P, th, axis):  # a tapered aerofoil slab from two chords: P = (root front, root back, tip front, tip back)
            a, b, c, d = [Vector(p) for p in P]
            ax_ = Vector(axis)
            rows = []
            for t in ((0, 1.0) if lo else (0, 0.25, 0.5, 0.75, 0.94, 1.0)):
                f, k = a.lerp(c, t), b.lerp(d, t)
                th_ = th * (1 - 0.35 * t) * (0.45 if t == 1.0 and not lo else 1)
                q = [(0.0, 0), (0.08, 0.7), (0.3, 1), (0.65, 0.65), (1.0, 0), (0.65, -0.65), (0.3, -1), (0.08, -0.7)]
                rows.append([f.lerp(k, x) + ax_ * (y * th_ / 2) for x, y in q])
            skin(M, rows, 'paint', 'body', close=True, cut=(4,))
            M.face([M.vert(p) for p in rows[-1]], 'paint', 'body')
        plate3(((0, 6.05, 1.95), (0, 6.6, 1.98), (0, 6.75, 3.0), (0, 7.05, 3.0)), 0.075, (1, 0, 0))
        plate3(((0, 6.1, 1.95), (0, 6.5, 1.95), (0, 6.45, 1.25), (0, 6.7, 1.25)), 0.06, (1, 0, 0))
        for sx in ((1, -1) if lo else M.sides()):
            plate3(((sx * 0.08, 5.2, 1.9), (sx * 0.08, 5.6, 1.9), (sx * 0.78, 5.28, 1.9), (sx * 0.78, 5.55, 1.9)), 0.05, (0, 0, 1))
            plate3(((sx * 0.78, 5.1, 1.72), (sx * 0.78, 5.5, 1.72), (sx * 0.78, 5.38, 2.28), (sx * 0.78, 5.6, 2.28)), 0.035, (1, 0, 0))
            # skids: curved tubes with cross tubes that bow up into the belly
            tube(M, [(sx * 0.95, -1.72, 0.36), (sx * 0.95, -1.55, 0.16), (sx * 0.95, -1.25, 0.065), (sx * 0.95, 1.55, 0.065), (sx * 0.95, 1.62, 0.08)], 0.04, 12 if not lo else 4, 'trim', 'body')
            for y in (-0.72, 0.78):
                tube(M, [(sx * 0.95, y, 0.07), (sx * 0.8, y, 0.45), (sx * 0.45, y, 0.68), (0, y, 0.74)], 0.034, 10 if not lo else 4, 'trim', 'body')
        if lo:
            continue
        for sx in M.sides():
            spin(M, (0.28, 0.0, 2.27), (0.45, -0.85, 0.1), [(-0.06, 0.1), (0.02, 0.105), (0.03, 0.09), (-0.02, 0.08)], 20, ['paint', 'trim', 'trim'], 'body')
            spin(M, (0.28, 0.0, 2.27), (0.45, -0.85, 0.1), [(-0.015, 0.082), (-0.015, 0)], 20, ['tire'], 'body')
            tube(M, [(0.24, 1.2, 2.2), (0.33, 1.4, 2.27), (0.4, 1.62, 2.34)], 0.075, 14, 'steel', 'body')
            for k in range(4):  # louvres on the engine deck
                chamfer(M, (0.418, 0.36 + k * 0.09, 2.16), (0.05, 0.15, 0.03), RX(1), 'trim', 'body', 0.006)
            # door lines and handles: a thin dark seam just off the skin round each door
            for (a, b, c, d) in ((0.31, 0.52, 40, 147), (0.535, 0.72, 40, 143)):
                q = 0.0022
                for ha in ((a, a + q, c, d), (b - q, b, c, d), (a, b, c, c + 0.7), (a, b, d - 0.7, d)):
                    holed(M, S, sorted({ha[0], ha[1], *[x for x in us if ha[0] < x < ha[1]]}), sorted({ha[2], ha[3], *[x for x in vs if ha[2] < x < ha[3]]}), [], 'trim', 'body', sg=sg, d=0.003)
                p = S(b - 0.03, 82)
                rbox(M, p + Vector((0.012, 0, 0)), (0.11, 0.025, 0.025), RX(1), 'chrome', 'body', seg=(3, 2), e=0.5)
            for y in (-0.72, 0.78):  # step
                pass
            rail(M, [(0.66, -0.75, 0.62), (0.84, -0.75, 0.52), (0.84, -0.1, 0.52), (0.66, -0.1, 0.62)], 'trim', 'body', 0.016)
            # inside: seats, belts, cyclic
            seat(M, 0.32, -1.03, 1.05, 0.62, 0.14, 0.46)
            tube(M, [(0.32, -1.32, 0.78), (0.32, -1.38, 1.0), (0.32, -1.32, 1.18)], 0.013, 8, 'trim', 'interior')
            bench(M, 0.33, 0.05, 1.05, 0.62, legs=False)
        skin(M, [[(x * w, y, z) for x in (-1, 0, 1)] for y, w, z in ((-2.0, 0.3, 0.92), (-1.6, 0.45, 0.88), (-0.4, 0.5, 0.87), (0.5, 0.46, 0.92))], 'interior', 'interior', out=(0, 0, 1))
        # instrument pedestal and binnacle
        pod(M, [(-1.78, 0.95, 0.16, 0.2, 0.2, 0.5), (-1.62, 0.98, 0.17, 0.22, 0.2, 0.5)], 'trim', 'interior', n=16, steps=2, cap=(0.1, 0.1))
        rbox(M, (0, -1.68, 1.27), (0.62, 0.26, 0.16), RB, 'trim', 'interior', seg=(5, 3), e=0.35)
        for x in (-0.2, -0.07, 0.07, 0.2):
            for z in (1.22, 1.33):
                spin(M, (x, -1.598, z), (0, 1, 0), [(0, 0.044), (0.008, 0.042), (0.008, 0.036)], 14, ['steel'] * 2, 'interior')
        # mast, swashplate, landing light, beacons, aerial, tail skid
        cyl(M, (0, 0.6, 2.45), (0, 0.6, 3.24), 0.055, 16, 'steel', 'body')
        spin(M, (0, 0.6, 2.62), (0, 0, 1), [(-0.03, 0.1), (0.0, 0.17), (0.04, 0.17), (0.06, 0.08)], 22, ['trim'] * 3, 'body', up=(0, 1, 0))
        for a in range(4):
            d = Vector((math.cos(a * math.pi / 2), math.sin(a * math.pi / 2), 0)) * 0.13
            cyl(M, Vector((0, 0.6, 2.66)) + d, Vector((0, 0.6, 3.12)) + d * 0.9, 0.011, 7, 'chrome', 'body', caps=False)
        round_lite(M, (0, -2.33, 0.86), (Vector((1, 0, 0)), Vector((0, -0.5, 0.86)), Vector((0, -0.86, -0.5))), 0.085, 'lamp_head', 'body')
        beacon(M, (0, 0.95, 2.51), 0.045, 'lamp_tail', 'body')
        beacon(M, (0, 6.9, 3.0), 0.035, 'lamp_tail', 'body')
        tube(M, [(0, 6.55, 1.32), (0, 6.75, 1.12), (0, 6.95, 1.1)], 0.018, 8, 'steel', 'body')
        tube(M, [(0, 2.4, 1.6), (0, 2.5, 1.32), (0, 2.9, 1.3)], 0.008, 6, 'trim', 'body')
        rbox(M, (0.1, 6.6, 2.05), (0.18, 0.18, 0.24), RF, 'trim', 'body', seg=(4, 4), e=0.7)
    assemble(key, root, Mh, Ml, None)
    # rotors: separate parts the game spins
    for nm, loc, rad, nb in (('rotor', (0, 0.6, 3.28), 5.3, 2), ('tailrotor', (0.16, 6.6, 2.05), 0.825, 2)):
        Mr = Mesh()
        big = nm == 'rotor'
        for k in range(nb):
            a = 2 * math.pi * k / nb + 0.3
            Rk = (Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0)), Vector((0, 0, 1)))
            blade(Mr, Rk, 0.5 if big else 0.12, rad, 0.3 if big else 0.11, 0.26 if big else 0.1, 0.045 if big else 0.018, tip='implement' if big else 'paint2')
            chamfer(Mr, Rk[0] * (0.34 if big else 0.08), (0.62 if big else 0.16, 0.13 if big else 0.05, 0.07 if big else 0.03), Rk, 'steel', 'hi', 0.012)
        cyl(Mr, (0, 0, -0.08 if big else -0.05), (0, 0, 0.09 if big else 0.04), 0.11 if big else 0.045, 16, 'trim', 'hi')
        e = bpy.data.objects.new(nm, None)
        link(e)
        e.location = loc
        e.parent = root
        o = Mr.build(key + '__' + nm + '_hi', 'hi', (0, 0, 0))
        o.parent = e
        if nm == 'tailrotor':  # the tail rotor spins about its own axis across the boom
            o.rotation_euler = (0, math.pi / 2, 0)
    E(root, 'seat_D', (0.32, -1.05, 1.05))
    E(root, 'seat_P', (-0.32, -1.05, 1.05))
    E(root, 'lamp_head_L', (0, -2.45, 1.0))
    E(root, 'lamp_tail_L', (0, 6.8, 2.0))
    return root
