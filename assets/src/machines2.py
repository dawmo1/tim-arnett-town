# School bus, step van, ice cream truck, motorhome, semi, tractor, combine, ATV, dirt bike, golf cart, jet ski and pontoon boat
# (run by cars2.py; built from shapes.py's and trucks.py's parts).


def cab_mirrors(M, C, y, z, out=0.22, part='body', h=0.36):
    """a pair of tall truck mirrors on arms (left side; call inside M.sides())"""
    x = C.h
    tube(M, [(x - 0.03, y, z + 0.18), (x + out * 0.7, y - 0.18, z + 0.22), (x + out, y - 0.26, z + 0.1), (x + out, y - 0.26, z - 0.1), (x + out * 0.6, y - 0.16, z - 0.2), (x - 0.03, y, z - 0.18)], 0.013, 8, 'trim', part)
    pod(M, [(y - 0.33, z, 0.09, h / 2, h / 2, 0.45), (y - 0.28, z, 0.105, h / 2 + 0.015, h / 2 + 0.015, 0.45), (y - 0.25, z, 0.1, h / 2, h / 2, 0.45)], 'trim', part, n=18, steps=2, cx=x + out)
    panel(M, (x + out, y - 0.216, z), RB, 0.15, h * 0.8, 'chrome', part)


def gauge_dash(M, x, y, z, w, part='interior'):
    """a dash across the cab with a binnacle in front of the driver"""
    pod(M, [(y - 0.16, z, w, 0.09, 0.32, 0.25), (y + 0.02, z, w, 0.1, 0.32, 0.25), (y + 0.1, z - 0.04, w, 0.06, 0.26, 0.25)], 'interior', part, n=22, steps=2, cap=(0.1, 0.1))
    rbox(M, (x, y + 0.06, z + 0.1), (0.44, 0.17, 0.16), RB, 'trim', part)
    for k in (-0.1, 0.1):
        spin(M, (x + k, y + 0.142, z + 0.11), (0, 1, 0), [(0, 0.058), (0.007, 0.056), (0.007, 0.048)], 18, ['chrome'] * 2, part, both=False)


def build_schoolbus(key):
    """a conventional school bus: long hood with separate wings, split windows, rub rails, lamps, stop arm and crossing arm"""
    L, W, H = 10.4, 2.44, 3.2
    yF, yR = -L / 2, L / 2
    yW = yF + 1.75
    fl, rl, r, track = yF + 0.85, yF + 0.85 + 5.6, 0.5, 2.06
    root = new_root(key)
    Mh, Ml = Mesh(), Mesh(True)
    for M, lo in ((Mh, False), (Ml, True)):
        y1, z0 = yR - 0.05, 0.62
        C = Coach(W, yW, y1, z0, H, rf=0.2, rb=0.14, rr=0.3, tuck=0.03, lo=lo)
        arch = [(rl, r, r + 0.12)]
        shield = C.front(C.f + C.af * 0.5, 1.62, 2.66)
        n = 9
        ya0 = yW + 0.36
        w_ = (y1 - 0.32 - ya0 - 0.95) / n
        door = C.right(yW + 0.12, yW + 0.98, 0.72, 2.62)
        L_ = [C.left(yW + 0.3, yW + 1.12, 1.86, 2.55)] + [C.left(yW + 1.2 + k * w_ + 0.04, yW + 1.2 + (k + 1) * w_ - 0.04, 1.86, 2.55) for k in range(n)]
        R_ = [C.right(yW + 1.2 + k * w_ + 0.04, yW + 1.2 + (k + 1) * w_ - 0.04, 1.86, 2.55) for k in range(n)]
        B_ = [C.back(-0.38, 0.38, 1.9, 2.55), C.back(0.55, 1.0, 1.9, 2.55), C.back(-1.0, -0.55, 1.9, 2.55)]
        C.shell(M, [shield, door, *L_, *R_, *B_], lambda u, v: 'trim' if v < 0.05 else 'paint', arches=arch, extra_v=[0.05], roof='paint2')
        C.wells(M, arch, 0.62)
        C.fill(M, shield, r=0.12, w=0.04, split=1)
        for h in [*L_, *R_]:
            C.fill(M, h, r=0.06, w=0.026)
        for h in B_:
            C.fill(M, h, r=0.07, w=0.03)
        C.leaf(M, door, leaves=2, kick=0.28)
        # hood, grille shell, wings
        pod(M, [(yF + 0.16, 1.12, 0.7, 0.36, 0.42, 0.32), (yF + 0.3, 1.13, 0.75, 0.42, 0.45, 0.32), (yF + 1.0, 1.14, 0.8, 0.47, 0.45, 0.32), (yW + 0.06, 1.15, 0.86, 0.5, 0.45, 0.32)], 'paint', 'hood', n=30, steps=3, cap=(0.12, 0.02))
        for sx in ((1, -1) if lo else M.sides()):
            A = [(fl + math.sin(math.radians(a)) * (r + 0.1), r + math.cos(math.radians(a)) * (r + 0.1)) for a in (-78, -50, -22, 8, 36, 62, 84)]
            pod(M, [(y, z, w, 0.1, 0.02, 0.35) for (y, z), w in zip(A, (0.16, 0.2, 0.22, 0.22, 0.22, 0.22, 0.2))], 'paint', 'body', n=16, steps=3, cap=(0.4, 0.1), along=True, cx=sx * 0.94)
            if not lo:
                arcband(M, (0.94, fl, r), r + 0.075, 0.4, -82, 88, 0.01, 'tire', 'body')
                slab(M, 0.55, 1.15, fl + 0.62, yW + 0.1, 0.62, 0.68, 'trim', 'body', r=0.015)
                slab(M, 0.72, 1.12, fl + 0.6, yW + 0.03, 0.68, 1.12, 'paint', 'body', r=0.03)
                headlight(M, (0.55, yF + 0.115, 1.06), 0.1, 'hood', shell='trim', depth=0.08)
                lite(M, (0.55, yF + 0.14, 1.28), RF, 0.2, 0.08, 'lamp_amber', 'hood')
                beacon_ = None
                for x, m in ((0.98, 'lamp_tail'), (0.76, 'lamp_amber')):  # warning lamps over both ends, hooded
                    for y, R in ((yW, RF), (y1, RB)):
                        round_lite(M, (x if R is RF else x, y + (0.002 if R is RB else -0.002), 2.86), R, 0.085, m, 'body')
                        arcband(M, (x, y, 2.86), 0.1, 0.02, -1, 1, 0.01, 'trim', 'body') if False else None
                for z in (1.12, 1.5, 1.76):  # rub rails
                    slab(M, W / 2 - 0.02, W / 2 + 0.016, yW + (0.3 if z < 1.6 else 0.3), y1 - 0.18, z - 0.03, z + 0.03, 'trim', 'body', r=0.008) if z > 1.3 else (slab(M, W / 2 - 0.02, W / 2 + 0.016, yW + 1.1, rl - 0.75, z - 0.03, z + 0.03, 'trim', 'body', r=0.008), slab(M, W / 2 - 0.02, W / 2 + 0.016, rl + 0.75, y1 - 0.18, z - 0.03, z + 0.03, 'trim', 'body', r=0.008))
                cab_mirrors(M, C, yW + 0.25, 2.2)
                tube(M, [(0.92, fl + 0.05, 1.2), (1.02, fl - 0.35, 1.72)], 0.012, 8, 'trim', 'body')  # crossview mirrors
                rbox(M, (1.02, fl - 0.38, 1.78), (0.24, 0.16, 0.17), RF, 'trim', 'body', seg=(4, 4), e=0.9)
                rbox(M, (1.02, fl - 0.355, 1.78), (0.21, 0.13, 0.15), RF, 'chrome', 'body', seg=(4, 4), e=0.9)
                for y, m in ((yW + 0.2, 'lamp_amber'), (y1 - 0.2, 'lamp_tail')):
                    lite(M, (W / 2, y, 2.72), RX(1), 0.1, 0.045, m, 'body')
                for x in (0.98,):  # tail: brake lamp, indicator, reverse
                    round_lite(M, (x, y1 + 0.002, 1.32), RB, 0.095, 'lamp_tail', 'body')
                    round_lite(M, (x, y1 + 0.002, 1.08), RB, 0.075, 'lamp_amber', 'body')
                    round_lite(M, (x, y1 + 0.002, 0.88), RB, 0.06, 'lamp_rev', 'body')
                tube(M, [(0.6, y1 + 0.06, 0.55), (0.6, y1 + 0.02, 0.6)], 0.012, 6, 'trim', 'body')
            else:
                box(M, (sx * 0.55, yF + 0.12, 1.06), (0.2, 0.2, 0.04), RF, 'lamp_head', 'hood')
                box(M, (sx * 0.98, y1 + 0.005, 1.25), (0.18, 0.3, 0.03), RB, 'lamp_tail', 'body')
        for x in (-0.44, 0.44) if lo else ():
            pass
        if lo:
            slab(M, -1.15, 1.15, yF - 0.05, yF + 0.2, 0.42, 0.7, 'trim', 'bumpF')
            slab(M, -1.15, 1.15, yR - 0.1, yR + 0.12, 0.42, 0.7, 'trim', 'bumpR')
            slab(M, -0.45, 0.45, yF + 0.3, yR - 0.3, 0.45, 0.62, 'trim', 'body')
            continue
        slab(M, -0.42, 0.42, yF + 0.085, yF + 0.14, 0.82, 1.42, 'chrome', 'hood', r=0.05)
        panel(M, (0, yF + 0.083, 1.12), RF, 0.74, 0.5, 'tire', 'hood')
        for k in range(7):
            chamfer(M, (0, yF + 0.076, 0.92 + k * 0.067), (0.74, 0.022, 0.02), RF, 'chrome', 'hood', 0.006)
        holed(M, lambda u, v: Vector((u, yW - 0.012, v)), [-0.62, 0.62], [2.74, 2.98], [], 'trim', 'body')
        decal(M, (0, yW - 0.0165, 2.86), RF, 1.2, 0.2, 'body', UV_SCHOOLBUS)
        decal(M, (0, y1 + 0.005, 2.86), RB, 1.2, 0.2, 'body', UV_SCHOOLBUS)
        for sx in (1, -1):
            decal(M, (sx * (W / 2 + 0.004), 0.6, 2.72), RX(sx), 3.6, 0.17, 'body', UV_DISTRICT)
        # emergency door
        for x in (-0.47, 0.47):
            slab(M, x - 0.01, x + 0.01, y1 - 0.01, y1 + 0.006, 0.8, 2.66, 'tire', 'body')
        slab(M, -0.47, 0.47, y1 - 0.01, y1 + 0.006, 2.65, 2.67, 'tire', 'body')
        rbox(M, (-0.38, y1 + 0.03, 1.6), (0.05, 0.22, 0.04), RB, 'chrome', 'body')
        rear_plate(M, 0, y1, 1.02, 'body')
        # bumpers
        for y0b, yb1, pn in ((yF - 0.06, yF + 0.1, 'bumpF'), (yR - 0.06, yR + 0.12, 'bumpR')):
            slab(M, -1.17, 1.17, y0b, yb1, 0.44, 0.72, 'trim', pn, r=0.045, seg=4)
            for sx in M.sides():
                slab(M, 0.42, 0.52, (yF + 0.05 if pn == 'bumpF' else yR - 0.4), (yF + 0.5 if pn == 'bumpF' else yR - 0.05), 0.48, 0.64, 'trim', pn)
        tube(M, [(W / 2 - 0.15, yF - 0.09, 0.62), (-0.7, yF - 0.09, 0.62)], 0.018, 8, 'implement', 'bumpF')
        # stop arm on the left
        q = Vector((W / 2 + 0.05, yW + 1.0, 1.62))
        oc = lambda rad, k: q + Vector((0, math.cos(math.pi / 8 + k * math.pi / 4) * rad, math.sin(math.pi / 8 + k * math.pi / 4) * rad))
        uv = [((UV_STOP[0] + UV_STOP[2]) / 2 - (UV_STOP[2] - UV_STOP[0]) * 0.5 * math.cos(math.pi / 8 + k * math.pi / 4) * -1, (UV_STOP[1] + UV_STOP[3]) / 2 + (UV_STOP[3] - UV_STOP[1]) * 0.5 * math.sin(math.pi / 8 + k * math.pi / 4)) for k in range(8)]
        M.nface([(oc(0.215, k) + Vector((0.009, 0, 0)), (1, 0, 0)) for k in range(8)], 'decal2', 'body', uv)
        M.nface([(oc(0.23, k) + Vector((0.004, 0, 0)), (1, 0, 0)) for k in range(8)], 'paint2', 'body')
        for k in range(8):
            a, b = oc(0.23, k), oc(0.23, (k + 1) % 8)
            nn = ((a + b) / 2 - q).normalized()
            M.nface([(a + Vector((0.004, 0, 0)), nn), (b + Vector((0.004, 0, 0)), nn), (b - Vector((0.012, 0, 0)), nn), (a - Vector((0.012, 0, 0)), nn)], 'paint2', 'body')
        box(M, (W / 2 + 0.02, yW + 1.0, 1.62), (0.05, 0.2, 0.12), RS, 'trim', 'body')
        # frame, tank and axles
        for sx in M.sides():
            slab(M, 0.4, 0.46, yF + 0.2, yR - 0.2, 0.52, 0.72, 'trim', 'body')
            box(M, (1.02, rl + r + 0.2, 0.42), (0.5, 0.45, 0.014), RB, 'tire', 'body')
        cyl(M, (-0.9, rl, r), (0.9, rl, r), 0.08, 12, 'trim', 'body')
        rbox(M, (0, rl, r), (0.4, 0.4, 0.4), RU, 'trim', 'body', e=0.8)
        slab(M, -1.1, -0.55, -0.9, 0.5, 0.36, 0.66, 'trim', 'body', r=0.06)
        for y in (-1.0, 2.0, 4.0):  # roof hatches and a strobe
            slab(M, -0.35, 0.35, y - 0.35, y + 0.35, H - 0.005, H + 0.05, 'paint2', 'body', r=0.03) if y != 4.0 else beacon(M, (0, y, H + 0.03), 0.06, 'lamp_rev', 'body')
        # ---- inside
        zf = 0.78
        M.nface([((x, y, zf), (0, 0, 1)) for x, y in ((-1.14, yW + 0.1), (1.14, yW + 0.1), (1.14, y1 - 0.1), (-1.14, y1 - 0.1))], 'interior', 'interior')
        for k in range(10):
            y = yW + 1.55 + k * 0.7
            for sx in M.sides():
                bench(M, 0.68, y, 1.15, 0.92, back=0.6, floor=0.78)
        seat(M, 0.6, yW + 0.52, 1.15, 0.6, 0.14, 0.5)
        slab(M, 0.48, 0.72, yW + 0.4, yW + 0.66, zf, 1.05, 'trim', 'interior', r=0.03)
        gauge_dash(M, 0.6, yW + 0.1, 1.42, 1.02)
        wheel_in(M, (0.6, yW + 0.24, 1.62), 0.23, 32)
    assemble(key, root, Mh, Ml, None, pivots={'bumpF': (0, yF, 0.55), 'bumpR': (0, yR, 0.55), 'hood': (0, yW, 1.55)})
    wheels_at(root, fl, rl, track, r, duals=0.3)
    E(root, 'seat_D', (0.6, yW + 0.5, 1.15))
    E(root, 'seat_P', (-0.66, yW + 1.3, 1.15))
    E(root, 'seat_RL', (0.66, yW + 2.08, 1.15))
    E(root, 'seat_RR', (-0.66, yW + 2.08, 1.15))
    E(root, 'lamp_head_L', (0.55, yF + 0.08, 1.06))
    E(root, 'lamp_head_R', (-0.55, yF + 0.08, 1.06))
    E(root, 'lamp_tail_L', (0.98, yR, 1.32))
    E(root, 'lamp_tail_R', (-0.98, yR, 1.32))
    return root


def build_stepvan(key, icecream=False):
    """a walk-in van: upright screen over a short sloping nose, sliding doors, a riveted aluminium body"""
    L, W, H = 7.0 if not icecream else 6.4, 2.34, 2.95
    yF, yR = -L / 2, L / 2
    r, track = 0.4, 1.85
    fl, rl = yF + 0.95, yF + 0.95 + (3.9 if not icecream else 3.5)
    yN = yF + 0.55
    root = new_root(key)
    Mh, Ml = Mesh(), Mesh(True)
    top = 'paint2' if icecream else 'paint'
    for M, lo in ((Mh, False), (Ml, True)):
        z0 = 0.55
        y0 = yF + 0.16
        zb = 1.3  # the belt under the windscreen
        lean = lambda p: Vector((p.x, p.y + (yN - y0) * smooth(1.0, 1.42, p.z) * clamp(1 - (p.y - y0) / 0.9, 0, 1) + 0.12 * max(0, p.z - 1.42) * clamp(1 - (p.y - y0) / 0.9, 0, 1), p.z))
        C = Coach(W, y0, yR, z0, H, rf=0.2, rb=0.07, rr=0.13, tuck=0.02, warp=lean, lo=lo)
        arches = [(fl, r, r + 0.085), (rl, r, r + 0.085)]
        shield = C.front(C.f + C.af * 0.35, 1.44, 2.5)
        dy0, dy1 = yN + 0.96, yN + 1.72
        side = [C.left(yN + 0.28, yN + 0.86, 1.5, 2.45), C.right(yN + 0.28, yN + 0.86, 1.5, 2.45)]
        doors = [C.left(dy0, dy1, 0.66, 2.55), C.right(dy0, dy1, 0.66, 2.55)]
        ys = yN + 2.78
        serve = [C.right(ys - 0.85, ys + 0.85, 1.32, 2.2)] if icecream else []
        band = (lambda u, v: 'trim' if v < 0.06 else 'paint' if v < 0.95 or not icecream else 'paint2') if icecream else (lambda u, v: 'trim' if v < 0.06 else 'paint')
        C.shell(M, [shield, *doors, *serve, *side], band, arches=arches, extra_v=[0.06, 0.5, 0.95], roof=top)
        C.wells(M, arches, 0.55)
        C.fill(M, shield, r=0.1, w=0.04, split=1)
        for h in doors:
            C.leaf(M, h, m='paint', leaves=1, kick=0.75, r=0.07)
        for h in side:
            C.fill(M, h, r=0.08, w=0.03)
        if serve:
            C.fill(M, serve[0], r=0.04, w=0.05, frame='chrome', split=1)
        for sx in ((1, -1) if lo else M.sides()):
            if lo:
                box(M, (sx * 0.75, y0 - 0.005, 0.92), (0.24, 0.2, 0.03), RF, 'lamp_head', 'body')
                box(M, (sx * (W / 2 - 0.13), yR + 0.004, 1.0), (0.14, 0.4, 0.02), RB, 'lamp_tail', 'body')
                continue
            headlight(M, (0.76, y0 - 0.02, 0.93), 0.1, 'body', shell='trim', depth=0.05)
            lite(M, (0.98 - 0.02, y0 + 0.012, 1.1), RF, 0.13, 0.06, 'lamp_amber', 'body')
            cab_mirrors(M, C, yN + 0.22, 1.9, h=0.34)
            chamfer(M, (W / 2 - 0.13, yR + 0.004, 1.02), (0.16, 0.6, 0.016), RB, 'trim', 'body', 0.005)
            for z, m in ((1.2, 'lamp_tail'), (1.02, 'lamp_amber'), (0.84, 'lamp_rev')):
                round_lite(M, (W / 2 - 0.13, yR + 0.011, z), RB, 0.062, m, 'body')
            for y, m in ((yN + 0.25, 'lamp_amber'), ((yN + yR) / 2, 'lamp_amber'), (yR - 0.12, 'lamp_tail')):
                lite(M, (W / 2, y, H - 0.2), RX(1), 0.1, 0.045, m, 'body')
            for x in (0.25, 0.7):
                lite(M, (x, yR, H - 0.14), RB, 0.1, 0.045, 'lamp_tail', 'body')
            tread(M, W / 2 - 0.3, W / 2 + 0.03, dy0, dy1, 0.52, 'body')
            rail(M, [(W / 2 + 0.004, dy1 + 0.06, 1.0), (W / 2 + 0.05, dy1 + 0.06, 1.05), (W / 2 + 0.05, dy1 + 0.06, 1.7), (W / 2 + 0.004, dy1 + 0.06, 1.75)], part='body', r=0.013)
            for y0_, y1_ in ((dy1 + 0.2, rl - r - 0.15), (rl + r + 0.15, yR - 0.12)):  # rub rails
                if y1_ > y0_ + 0.2:
                    slab(M, W / 2 - 0.02, W / 2 + 0.02, y0_, y1_, 0.72, 0.8, 'steel', 'body', r=0.015)
            slab(M, W / 2 - 0.02, W / 2 + 0.012, dy1 + 0.2, yR - 0.1, 1.24, 1.28, 'steel', 'body', r=0.006) if not icecream else None
            k = dy1 + 0.75
            while k < yR - 0.3 and not icecream:  # panel seams
                panel(M, (W / 2 - 0.0025, k, 1.95), RX(1), 0.035, 1.35, 'paint', 'body') if abs(k - 0.5) > 9 else None
                k += 0.8
            slab(M, 0.42, 0.48, yF + 0.3, yR - 0.15, 0.4, 0.56, 'trim', 'body')
            box(M, (0.93, rl + r + 0.17, 0.36), (0.45, 0.36, 0.014), RB, 'tire', 'body')
        if lo:
            slab(M, -1.1, 1.1, yF - 0.02, yF + 0.2, 0.38, 0.6, 'trim', 'bumpF')
            slab(M, -1.1, 1.1, yR - 0.05, yR + 0.15, 0.38, 0.58, 'trim', 'bumpR')
            if not icecream:
                continue
        if not lo:
            slab(M, -0.46, 0.46, y0 - 0.03, y0 + 0.02, 0.72, 1.12, 'trim', 'body', r=0.04)
            for k in range(6):
                chamfer(M, (0, y0 - 0.036, 0.79 + k * 0.053), (0.8, 0.02, 0.018), RF, 'chrome' if icecream else 'steel', 'body', 0.005)
            slab(M, -1.12, 1.12, yF - 0.02, yF + 0.12, 0.38, 0.6, 'trim', 'bumpF', r=0.035)
            slab(M, -1.12, 1.12, yR - 0.03, yR + 0.15, 0.4, 0.56, 'steel', 'bumpR', r=0.03)
            for sx in M.sides():
                slab(M, 0.42, 0.5, yF + 0.1, yF + 0.4, 0.42, 0.55, 'trim', 'bumpF')
            for sx in (1, -1):
                a, b = C.P(sx * 0.12 + 0.25, 1.46 - z0), C.P(sx * 0.3 + 0.35, 2.1 - z0)
                tube(M, [a + Vector((0, -0.02, 0)), b + Vector((0, -0.02, 0))], 0.009, 6, 'trim', 'body')
            cyl(M, (-0.85, rl, r), (0.85, rl, r), 0.07, 12, 'trim', 'body')
        if not icecream:
            for sx in (1, -1):
                decal(M, (sx * (W / 2 + 0.004), (dy1 + 0.25 + yR - 0.15) / 2, 2.02), RX(sx), yR - dy1 - 0.7, 0.44, 'body', UV_PARCEL)
            shutter(M, (0, yR, 1.6), RB, 1.62, 1.86, 'paint', 'body', pitch=0.14, rails='steel')
            rear_plate(M, 0.0, yR + 0.02, 0.76, 'body')
        else:
            Ra = (Vector((0, -1, 0)), Vector((-0.75, 0, 0.66)).normalized(), Vector((-0.66, 0, -0.75)).normalized())
            if not lo:
                # a striped awning with a scalloped edge, the counter, menu boards
                p0 = Vector((-(W / 2 + 0.01), ys, 2.36))
                nS = 9
                for k in range(nS):
                    ya, yb = ys - 0.95 + 1.9 * k / nS, ys - 0.95 + 1.9 * (k + 1) / nS
                    m = 'lamp_tail' if False else ('paint' if k % 2 else 'paint2')
                    prof = [(0.0, 0.0), (-0.18, 0.02), (-0.4, -0.06), (-0.6, -0.17), (-0.61, -0.26)]
                    skin(M, [[(p0.x + x, y, p0.z + z) for x, z in prof] for y in (ya, yb)], m, 'body', out=(-0.3, 0, 1))
                    skin(M, [[(p0.x + x, y, p0.z + z - 0.006) for x, z in prof] for y in (ya, yb)], m, 'body', out=(0.3, 0, -1))
                for y in (ys - 0.93, ys + 0.93):
                    tube(M, [(-(W / 2), y, 1.95), (-(W / 2 + 0.58), y, 2.18)], 0.012, 7, 'chrome', 'body')
                slab(M, -(W / 2 + 0.3), -(W / 2 - 0.02), ys - 0.92, ys + 0.92, 1.24, 1.28, 'chrome', 'body', r=0.015)
                for y in (ys - 0.7, ys + 0.7):
                    tube(M, [(-(W / 2), y, 1.05), (-(W / 2 + 0.24), y, 1.24)], 0.014, 7, 'chrome', 'body')
                for sx in (1, -1):
                    decal(M, (sx * (W / 2 + 0.004), ys + 0.1 if sx > 0 else yR - 0.85, 2.42 if sx < 0 else 2.0), RX(sx), 2.4 if sx > 0 else 1.2, 0.6 if sx > 0 else 0.3, 'body', UV_SCOOPS)
                    decal(M, (sx * (W / 2 + 0.004), yR - 0.72, 1.85), RX(sx), 0.85, 0.72, 'body', UV_CONE)
                hatch(M, (0, yR, 1.55), RB, 0.86, 1.7, 'paint2', 'body', handle='r')
                pane(M, (0, yR + 0.018, 2.05), RB, 0.5, 0.42, 'body')
                decal(M, (0, yR + 0.004, 2.62), RB, 1.3, 0.28, 'body', UV_SCOOPS)
                rear_plate(M, 0, yR + 0.016, 0.88, 'body')
                rbox(M, (0.35, yR - 1.0, H + 0.1), (0.7, 0.24, 0.8), RF, 'paint2', 'body', e=0.3)
            # the cone on the roof: a waffled cone, two scoops, a cherry
            c = Vector((0, yN + 1.05, H - 0.02))
            spin(M, c, (0, 0, 1), [(0.0, 0.05), (0.62, 0.235), (0.66, 0.25), (0.7, 0.24)], 22 if not lo else 8, ['implement', 'wood' if False else 'implement', 'implement'], 'body', both=False, up=(0, 1, 0))
            if not lo:
                for k in range(8):
                    a = math.pi * k / 4
                    for sg in (1, -1):
                        P = []
                        for q in range(7):
                            t = q / 6
                            rr = lerp(0.056, 0.238, t)
                            b = a + sg * t * 1.4
                            P.append(c + Vector((math.cos(b) * rr, math.sin(b) * rr, t * 0.62)))
                        tube(M, P, 0.007, 4, 'caliper' if False else 'interior', 'body')
            for z, rr, m in ((0.86, 0.27, 'lamp_tail'), (1.13, 0.2, 'paint2')):
                rbox(M, c + Vector((0, 0, z)), (rr * 2, rr * 2, rr * 1.8), RU, m, 'body', seg=(8, 6) if not lo else (4, 3), e=1.0)
            if not lo:
                rbox(M, c + Vector((0, 0, 1.35)), (0.11, 0.11, 0.11), RU, 'lamp_tail', 'body', seg=(4, 4), e=1.0)
        if lo:
            continue
        # ---- the cab
        zf = 0.7
        M.nface([((x, y, zf), (0, 0, 1)) for x, y in ((-1.1, yN - 0.1), (1.1, yN - 0.1), (1.1, yR - 0.1), (-1.1, yR - 0.1))], 'interior', 'interior')
        seat(M, 0.6, yN + 0.62, 1.15, 0.6, 0.12, 0.5)
        cyl(M, (0.6, yN + 0.62, zf), (0.6, yN + 0.62, 1.05), 0.06, 12, 'trim', 'interior')
        gauge_dash(M, 0.6, yN + 0.16, 1.36, 1.0)
        wheel_in(M, (0.6, yN + 0.34, 1.6), 0.22, 30)
        slab(M, -1.08, 1.08, yN + 1.8, yN + 1.85, zf, H - 0.1, 'interior', 'interior')
        if icecream:
            slab(M, -0.95, -0.35, ys - 0.9, ys + 0.9, zf, 1.2, 'steel', 'interior', r=0.02)
            slab(M, 0.5, 1.05, ys - 1.0, ys + 1.0, zf, 1.6, 'steel', 'interior', r=0.02)
    assemble(key, root, Mh, Ml, None, pivots={'bumpF': (0, yF, 0.5), 'bumpR': (0, yR, 0.5)})
    wheels_at(root, fl, rl, track, r, duals=0.28)
    E(root, 'seat_D', (0.6, yN + 0.6, 1.15))
    E(root, 'seat_P', (-0.6, yN + 0.6, 1.15))
    E(root, 'lamp_head_L', (0.76, yF + 0.09, 0.93))
    E(root, 'lamp_head_R', (-0.76, yF + 0.09, 0.93))
    E(root, 'lamp_tail_L', (W / 2 - 0.13, yR + 0.03, 1.1))
    E(root, 'lamp_tail_R', (-W / 2 + 0.13, yR + 0.03, 1.1))
    return root


def rv_body(M, S, total, yc, yR, lo):
    """class C coach: a rounded box with a bunk reaching over the cab, tinted windows, awning, ladder, roof air"""
    W = 2.44
    y0 = yc - 1.05
    yb = yc + 0.02
    ry, r = S['_ry'], S['r']
    chassis(M, S, yc - 0.3, yR - 0.3, lo, fuel=False)
    C = Coach(W, yb, yR, 0.72, 3.25, rf=0.05, rb=0.16, rr=0.16, tuck=0.02, lo=lo)
    arch = [(ry, r, r + 0.12)]
    ye = yb + 2.3
    win = [C.left(yb + 0.45, yb + 1.6, 1.95, 2.6), C.left(yR - 1.75, yR - 0.85, 1.95, 2.6), C.left(yb + 2.2, yb + 2.7, 2.1, 2.6),
           C.right(yb + 0.45, yb + 1.6, 1.95, 2.6), C.right(yR - 1.6, yR - 0.8, 1.95, 2.6), C.back(-0.55, 0.55, 1.95, 2.55)]
    C.shell(M, win, lambda u, v: 'trim' if v < 0.05 else 'paint2', 'cargo', arches=arch, extra_v=[0.05], lpart='cargo')
    C.wells(M, arch, 0.5, 'cargo')
    for h in win:
        C.fill(M, h, 'cargo', r=0.09, w=0.03)
    pod(M, [(y0 + 0.12, 2.68, W / 2 - 0.1, 0.34, 0.3, 0.2), (y0 + 0.4, 2.76, W / 2 - 0.02, 0.45, 0.42, 0.16), (yb + 0.05, 2.78, W / 2 - 0.004, 0.465, 0.46, 0.14)], 'paint2', 'cargo', n=36, steps=4, cap=(0.4, 0.0))
    for sx in ((1, -1) if lo else (1, -1)):
        decal(M, (sx * (W / 2 + 0.006), (yb + yR) / 2, 1.42), RX(sx), yR - yb - 0.5, 0.62, 'cargo', UV_RV)
        if lo:
            box(M, (sx * 0.95, yR + 0.01, 1.05), (0.2, 0.3, 0.04), RB, 'lamp_tail', 'cargo')
    out = {'lamp_tail_L': (0.95, yR + 0.04, 1.05), 'lamp_tail_R': (-0.95, yR + 0.04, 1.05)}
    slab(M, -W / 2 + 0.1, W / 2 - 0.1, yR - 0.02, yR + 0.12, 0.6, 0.74, 'trim', 'cargo', r=0.03 if not lo else 0)
    if lo:
        return out
    for sx in M.sides():
        pane(M, (W / 2 - 0.002, y0 + 0.62, 2.82), RX(1), 0.5, 0.34, 'cargo')
        for y, m in ((yb + 0.15, 'lamp_amber'), (yR - 0.2, 'lamp_tail')):
            lite(M, (W / 2, y, 3.05), RX(1), 0.1, 0.045, m)
        lite(M, (0.75, y0 + 0.11, 3.0), RF, 0.1, 0.045, 'lamp_amber')
        tail_cluster(M, 0.98, yR, 1.05, tall=True, w=0.15)
        lite(M, (0.85, yR, 3.03), RB, 0.12, 0.045, 'lamp_tail')
        for a, b, c, d in ((yb + 0.5, yb + 1.15, 0.8, 1.12), (yR - 0.75, yR - 0.25, 0.8, 1.12)):
            hatch(M, (W / 2, (a + b) / 2, (c + d) / 2), RX(1), b - a, d - c, 'paint2', handle='c', hinges=False)
        slab(M, W / 2 - 0.03, W / 2 + 0.014, yb + 0.05, yR - 0.2, 1.8, 1.84, 'steel', 'cargo', r=0.008)
    # entry door (right), step, awning along the roof edge
    hatch(M, (-W / 2, ye, 1.66), RX(-1), 0.7, 1.78, 'paint2', handle='r')
    pane(M, (-W / 2 - 0.016, ye, 2.15), RX(-1), 0.42, 0.5, 'cargo')
    tread(M, -W / 2 - 0.2, -W / 2 + 0.1, ye - 0.3, ye + 0.3, 0.56)
    rail(M, [(-W / 2, ye + 0.45, 1.2), (-W / 2 - 0.05, ye + 0.45, 1.25), (-W / 2 - 0.05, ye + 0.45, 1.75), (-W / 2, ye + 0.45, 1.8)])
    cyl(M, (-(W / 2 + 0.07), yb + 0.4, 2.95), (-(W / 2 + 0.07), yR - 0.3, 2.95), 0.065, 16, 'canvas', 'cargo')
    for y in (yb + 0.38, yR - 0.28):
        rbox(M, (-(W / 2 + 0.06), y, 2.95), (0.15, 0.06, 0.16), RS, 'trim', 'cargo')
        slab(M, -(W / 2 + 0.05), -(W / 2 - 0.0), y - 0.02, y + 0.02, 1.4, 2.95, 'steel', 'cargo')
    # roof: air conditioner, vents, rack, ladder
    pod(M, [(yb + 1.4, 3.27, 0.36, 0.16, 0.04, 0.4), (yb + 1.7, 3.27, 0.4, 0.23, 0.04, 0.35), (yb + 2.2, 3.27, 0.36, 0.17, 0.04, 0.4)], 'paint2', 'cargo', n=24, steps=3, cap=(0.4, 0.4))
    for y in (yb + 0.7, yR - 0.9):
        slab(M, -0.2, 0.2, y - 0.2, y + 0.2, 3.24, 3.34, 'trim', 'cargo', r=0.04)
    rung_ladder(M, (0.86, yR + 0.09, 0.85), (0.86, yR + 0.09, 3.35), 0.3, (1, 0, 0), m='chrome', rail=0.022) if False else None
    for x in (0.52, 0.8):
        tube(M, [(x, yR + 0.0, 0.95), (x, yR + 0.09, 1.0), (x, yR + 0.09, 3.32), (x, yR - 0.35, 3.36), (x, yR - 0.4, 3.25)], 0.014, 8, 'chrome', 'cargo')
    for k in range(8):
        cyl(M, (0.52, yR + 0.09, 1.15 + k * 0.28), (0.8, yR + 0.09, 1.15 + k * 0.28), 0.012, 7, 'chrome', 'cargo', caps=False)
    pod(M, [(yR + 0.02, 1.25, 0.32, 0.32, 0.32, 0.95), (yR + 0.16, 1.25, 0.33, 0.33, 0.33, 0.95), (yR + 0.2, 1.25, 0.3, 0.3, 0.3, 0.95)], 'canvas', 'cargo', n=26, steps=2, cap=(0.0, 0.12), cx=-0.2)  # covered spare
    rear_plate(M, 0.3, yR, 0.88)
    # inside: floor, dinette, kitchen
    M.nface([((x, y, 0.95), (0, 0, 1)) for x, y in ((-1.15, yb + 0.1), (1.15, yb + 0.1), (1.15, yR - 0.1), (-1.15, yR - 0.1))], 'interior', 'cargo')
    for y, b in ((yb + 0.6, 1), (yb + 1.6, 0)):
        rbox(M, (0.72, y, 1.35), (0.8, 0.5, 0.5), RU, 'interior', 'cargo')
    slab(M, 0.35, 1.1, yb + 0.9, yb + 1.3, 1.66, 1.7, 'wood' if 'wood' in MAT else 'interior', 'cargo')
    slab(M, -1.12, -0.6, yb + 0.4, yb + 1.7, 0.95, 1.85, 'paint2', 'cargo', r=0.02)
    return out


BODY['rv'] = rv_body


def semi_body(M, S, total, yc, yR, lo):
    """class 8 tractor's back half: sleeper with fairings, polished tanks and stacks, fifth wheel, suspension, flaps"""
    W = 2.48
    ys = yc + 1.9
    ry, r = S['_ry'], S['r']
    chassis(M, S, yc - 0.6, yR - 0.15, lo, fuel=False, air=False)
    C = Coach(W - 0.04, yc - 0.05, ys, 1.15, 3.55, rf=0.05, rb=0.14, rr=0.3, tuck=0.03, lo=lo)
    win = [C.left(yc + 0.45, yc + 1.1, 2.2, 2.75), C.right(yc + 0.45, yc + 1.1, 2.2, 2.75)]
    C.shell(M, win, lambda u, v: 'trim' if v < 0.05 else 'paint', 'cargo', roof='paint', extra_v=[0.05], lpart='cargo')
    for h in win:
        C.fill(M, h, 'cargo', r=0.1, w=0.03)
    out = {'lamp_tail_L': (0.55, yR, 1.0), 'lamp_tail_R': (-0.55, yR, 1.0)}
    roof = S['cabin']['roof']
    yk = yc - 1.15
    # the roof fairing sweeps up from the cab to the sleeper
    n = 3 if lo else 10
    P = []
    for k in range(n + 1):
        t = k / n
        y = lerp(yk, yc + 0.12, t)
        z = roof - 0.02 + (3.53 - roof) * (t ** 0.75)
        w = lerp(0.88, W / 2 - 0.06, t ** 0.8)
        P.append([Vector((x * w, y, roof - 0.1 + (z - roof + 0.1) * h)) for x, h in ((-1.0, 0), (-0.99, 0.55), (-0.9, 0.9), (-0.7, 1.0), (0, 1.03), (0.7, 1.0), (0.9, 0.9), (0.99, 0.55), (1.0, 0))])
    skin(M, P, 'paint', 'cargo', out=lambda p: Vector((p.x * 0.4, -0.3, 1)))
    slab(M, -0.5, 0.5, yR - 2.0, yR - 0.9, 1.07, 1.12, 'trim', 'cargo')
    if lo:
        for sx in (1, -1):
            cyl(M, (sx * 0.98, yc - 1.1, 0.78), (sx * 0.98, yc + 0.35, 0.78), 0.32, 8, 'chrome', 'cargo')
            cyl(M, (sx * 1.12, ys + 0.12, 1.2), (sx * 1.12, ys + 0.12, 3.9), 0.09, 6, 'chrome', 'cargo')
            box(M, (sx * 0.55, yR - 0.02, 1.0), (0.2, 0.1, 0.04), RB, 'lamp_tail', 'cargo')
        return out
    for sx in M.sides():
        slab(M, W / 2 - 0.06, W / 2 - 0.02, ys - 0.03, ys + 0.42, 1.32, 3.36, 'paint', 'cargo', r=0.018)  # side extenders
        # polished tank with straps and steps, sleeper boxes
        cyl(M, (0.97, yc - 1.15, 0.76), (0.97, yc + 0.35, 0.76), 0.33, 28, 'chrome', 'cargo')
        for y in (yc - 0.95, yc - 0.4, yc + 0.15):
            cyl(M, (0.97, y - 0.03, 0.76), (0.97, y + 0.03, 0.76), 0.338, 28, 'steel', 'cargo', caps=False)
        for z in (0.52, 0.92):
            tread(M, 1.1, 1.36, yc - 0.9, yc - 0.1, z + 0.04)
        cyl(M, (1.02, yc + 0.22, 1.06), (1.04, yc + 0.22, 1.13), 0.05, 14, 'trim', 'cargo')
        hatch(M, (C.h, yc + 1.35, 1.62), RX(1), 0.75, 0.72, 'paint', handle='c')
        slab(M, 0.62, 1.2, yc + 0.5, yc + 1.75, 0.55, 1.12, 'steel', 'cargo', r=0.05)
        hatch(M, (1.2, yc + 1.12, 0.84), RX(1), 1.05, 0.44, 'steel', handle='c', hinges=False)
        # stacks: a heat shield with slots, a curved tip
        cyl(M, (1.1, ys + 0.14, 1.0), (1.1, ys + 0.14, 2.2), 0.062, 14, 'chrome', 'cargo')
        cyl(M, (1.1, ys + 0.14, 1.9), (1.1, ys + 0.14, 3.2), 0.095, 18, 'chrome', 'cargo')
        tube(M, [(1.1, ys + 0.14, 3.18), (1.1, ys + 0.14, 3.75), (1.1, ys + 0.26, 3.98)], 0.062, 14, 'chrome', 'cargo')
        for k in range(8):
            for q in (-1, 0, 1):
                a = q * 0.45
                chamfer(M, (1.1 + math.cos(a) * 0.094, ys + 0.14 + math.sin(a) * 0.094, 2.05 + k * 0.13), (0.02, 0.07, 0.008), (Vector((-math.sin(a), math.cos(a), 0)), Vector((0, 0, 1)), Vector((math.cos(a), math.sin(a), 0))), 'trim', 'cargo', 0.003)
        for y in (yc + 0.2, ys - 0.2):
            lite(M, (C.h, y, 3.15), RX(1), 0.1, 0.045, 'lamp_amber')
        # quarter fenders, flaps, lamp bar
        for ya in (ry - S['tandem'] / 2, ry + S['tandem'] / 2):
            fender(M, ya, r, 0.62, 1.22, 'cargo', 'steel', -38, 38, off=0.06)
        lite(M, (0.62, yR - 0.05, 0.93), RB, 0.14, 0.12, 'lamp_tail')
        lite(M, (0.44, yR - 0.05, 0.93), RB, 0.14, 0.12, 'lamp_amber')
        box(M, (0.92, yR - 0.06, 0.55), (0.62, 0.68, 0.016), RB, 'tire', 'cargo')
        slab(M, 0.62, 1.23, yR - 0.075, yR - 0.045, 0.88, 0.94, 'chrome', 'cargo')
    slab(M, -0.74, 0.74, yR - 0.1, yR - 0.05, 0.84, 1.02, 'trim', 'cargo', r=0.015)
    rear_plate(M, 0, yR - 0.05, 0.93)
    # fifth wheel: a greased plate with its throat, on brackets
    c = Vector((0, yR - 1.45, 1.17))
    Rp = [(math.cos(a) * 0.5, math.sin(a) * 0.46) for a in (math.radians(x) for x in range(-65, 246, 10))]
    Rp = [p for p in Rp if not (abs(p[0]) < 0.14 and p[1] > 0)]
    left = sorted([p for p in Rp if p[0] > 0.0], key=lambda p: math.atan2(p[1], p[0]))
    poly = [(0.0, -0.46), *[p for p in left if p[1] > -0.45], (0.17, 0.42), (0.06, 0.05), (0.0, 0.03)]
    for s in (1, -1):
        M.nface([(c + Vector((s * x, y, 0.03)), (0, 0, 1)) for x, y in poly], 'steel', 'cargo')
        for a, b in zip(poly, poly[1:]):
            nn = Vector((s * (b[1] - a[1]), -(b[0] - a[0]), 0))
            M.nface([(c + Vector((s * q[0], q[1], h)), nn.normalized()) for q, h in ((a, 0.03), (b, 0.03), (b, -0.03), (a, -0.03))], 'steel', 'cargo')
        slab(M, s * 0.36 - 0.05, s * 0.36 + 0.05, c.y - 0.2, c.y + 0.2, 1.02, 1.15, 'trim', 'cargo')
    slab(M, -0.5, 0.5, ys + 0.03, ys + 0.62, 1.0, 1.05, 'steel', 'cargo', r=0.01)
    for x, m in ((0.12, 'lamp_tail'), (0.0, 'trim'), (-0.12, 'steel')):  # coiled air lines
        pts = []
        for k in range(40):
            t = k / 39
            pts.append((x + math.cos(k * 1.4) * 0.035, ys + 0.12 + t * 0.45 + math.sin(k * 1.4) * 0.03, 2.35 - 1.05 * math.sin(t * math.pi * 0.62) ** 1.2))
        tube(M, [(x, ys, 2.42), *pts], 0.008, 4, m, 'cargo')
    for x in (-0.6, -0.3, 0, 0.3, 0.6):
        rbox(M, (x, yk + 0.08, roof + 0.045), (0.11, 0.05, 0.07), RF, 'lamp_amber', 'cargo', seg=(4, 3), e=0.6)
    return out


BODY['semi'] = semi_body
# conventional long-hood cab: the cab part of a 7.4 m tractor
spec('semi', **base_spec(3.75, 2.48, 3.15, 5.4, 1.15, 0.52, 2.06,
    belt=[(0, 1.3), (0.02, 1.42), (0.06, 1.5), (0.2, 1.58), (0.5, 1.66), (0.53, 1.78), (1, 1.84)],
    sill=[(0, 0.6), (0.04, 0.55), (0.15, 0.55), (1, 0.75)],
    plan=[(0, 0.72), (0.03, 0.8), (0.1, 0.83), (0.45, 0.85), (0.55, 0.98), (0.6, 1), (1, 1)],
    shdrop=[(0, 0.1), (0.1, 0.12), (1, 0.12)], tumble=0.03, rr=0.06, noseb=0.06, tailb=0.0, lean_f=0.12, lean_r=0.0,
    cabin=dict(a=0.56, r1=0.69, r2=0.97, c=0.99, roof=3.15, roofw=0.86, crown=0.04, rcurve=1.2, wcurve=1.4),
    doors=[(0.62, 0.95)], sideglass=[(0.6, 0.94)], hood=(0.015, 0.54), trunk=None, bumpers=((0.05, 0.85), (2, 2)), bumper_m='chrome',
    head=dict(x0=0.5, x1=0.98, z0=1.0, z1=1.16, wrap=0.45, slant=0.04),
    tail=None, grille=dict(z0=0.9, z1=1.62, w=0.62, bars=9, surround='chrome', bar_m='chrome'),
    plateF=(0.7, 'bumpF'), plateR=None, lip=0.03, exhaust=[], noantenna=True, chmsl=False, mirror_k=1.8, mirror_m='chrome',
    duals=True, tandem=1.32, floor=1.2, hip=1.6, seat_t=0.8, step=0.25, frame_z=0.95, seat_x=0.55))


# ---------------------------------------------------------------- farm tractor (row-crop)
def build_tractor(key):
    root = new_root(key)
    yF, yR = -2.45, 2.45
    fl, rl, rf, rr_ = -1.5, 1.2, 0.55, 0.86
    tf, tr = 1.75, 1.95
    Mh, Ml = Mesh(), Mesh(True)
    for M, lo in ((Mh, False), (Ml, True)):
        # hood: narrow, its top falling to the nose, a black grille wrapped in it
        pod(M, [(yF + 0.18, 1.2, 0.3, 0.34, 0.36, 0.4), (yF + 0.32, 1.22, 0.36, 0.42, 0.42, 0.35), (-1.5, 1.24, 0.41, 0.5, 0.42, 0.35), (-0.6, 1.25, 0.44, 0.58, 0.4, 0.32), (-0.05, 1.26, 0.46, 0.62, 0.4, 0.3)], 'paint', 'hood', n=30, steps=4, cap=(0.25, 0.0))
        cy0, cy1, cz0, cz1 = -0.15, 1.75, 1.6, 2.85
        # the cab: a glasshouse on slim pillars, wider at the shoulder, a white roof
        C = Coach(1.72, cy0, cy1, 1.5, 2.95, rf=0.22, rb=0.2, rr=0.06, tuck=0.0, warp=lambda p: Vector((p.x * (1 + 0.05 * (p.z - 2.2)), p.y - 0.06 * (p.z - 1.6) * (1 if p.y < 0.4 else -0.4), p.z)), lo=lo)
        win = [C.front(C.f + C.af * 0.72, 1.78, 2.82), C.left(cy0 + 0.26, 0.88, 1.6, 2.82), C.right(cy0 + 0.26, 0.88, 1.6, 2.82), C.left(0.95, cy1 - 0.24, 1.85, 2.82), C.right(0.95, cy1 - 0.24, 1.85, 2.82), C.back(-0.62, 0.62, 1.85, 2.82)]
        C.shell(M, win, 'trim', 'cabin', roof='paint2', liner=None)
        for h in win:
            C.fill(M, h, 'cabin', r=0.08, w=0.025)
        pod(M, [(cy0 - 0.22, 2.93, 0.86, 0.05, 0.05, 0.3), (cy0 + 0.1, 2.96, 0.95, 0.1, 0.07, 0.25), (cy1 - 0.1, 2.96, 0.95, 0.1, 0.07, 0.25), (cy1 + 0.14, 2.94, 0.88, 0.06, 0.05, 0.3)], 'paint2', 'cabin', n=32, steps=3, cap=(0.6, 0.6))
        # transmission, axles
        slab(M, -0.4, 0.4, -0.5, yR - 0.4, 0.66, 1.52, 'trim', 'body', r=0.1 if not lo else 0, seg=3)
        for sx in ((1, -1) if lo else M.sides()):
            fender(M, rl, rr_, sx * 0.62 if sx > 0 else sx * (tr / 2 + 0.32), sx * (tr / 2 + 0.32) if sx > 0 else sx * 0.62, 'body', 'paint', -72, 60, off=0.09)
            if lo:
                box(M, (sx * 0.24, yF + 0.13, 1.42), (0.18, 0.1, 0.04), RF, 'lamp_head', 'hood')
                box(M, (sx * (tr / 2 + 0.2), rl + 0.62, 1.55), (0.12, 0.1, 0.04), RB, 'lamp_tail', 'body')
        slab(M, -0.5, 0.5, yF - 0.12, yF + 0.12, 0.45, 0.9, 'trim', 'bumpF', r=0.05 if not lo else 0)
        if lo:
            slab(M, -tf / 2 + 0.1, tf / 2 - 0.1, fl - 0.08, fl + 0.08, 0.48, 0.62, 'trim', 'body')
            continue
        # nose: grille mesh, stacked lamps, badge stripe
        slab(M, -0.27, 0.27, yF + 0.09, yF + 0.17, 0.9, 1.5, 'trim', 'hood', r=0.06, seg=4)
        for k in range(8):
            chamfer(M, (0, yF + 0.086, 0.96 + k * 0.055), (0.46, 0.014, 0.02), RF, 'steel', 'hood', 0.005)
        for sx in M.sides():
            lite(M, (0.165, yF + 0.088, 1.44), RF, 0.17, 0.08, 'lamp_head', 'hood')
            for k in range(7):  # side vents
                chamfer(M, (0.42, -1.75 + k * 0.09, 1.2), (0.05, 0.34, 0.03), RX(1), 'trim', 'hood', 0.008)
            slab(M, 0.425, 0.452, -1.0, -0.12, 1.44, 1.5, 'implement', 'hood', r=0.008)
            # front axle, steering arms, mudguards on stalks
            cyl(M, (0.0, fl, 0.55), (tf / 2 - 0.2, fl, 0.55), 0.075, 14, 'trim', 'body')
            rbox(M, (tf / 2 - 0.22, fl, 0.55), (0.16, 0.26, 0.24), RF, 'trim', 'body', e=0.6)
            tube(M, [(0.1, fl + 0.2, 0.6), (tf / 2 - 0.25, fl + 0.22, 0.58)], 0.022, 8, 'chrome', 'body')
            fender(M, fl, rf, tf / 2 - 0.2, tf / 2 + 0.2, 'body', 'paint', -45, 50, off=0.08)
            tube(M, [(tf / 2 - 0.24, fl, 0.62), (tf / 2 - 0.3, fl, 1.05), (tf / 2 - 0.1, fl, 1.2)], 0.02, 8, 'trim', 'body')
            # fender's inner wall, tail lamps
            cyl(M, (0.35, rl, rr_), (tr / 2 - 0.2, rl, rr_), 0.14, 18, 'trim', 'body')
            chamfer(M, (tr / 2 + 0.17, rl + 0.79, 1.42), (0.24, 0.14, 0.04), RB, 'trim', 'body', 0.01)
            lite(M, (tr / 2 + 0.22, rl + 0.81, 1.42), RB, 0.1, 0.1, 'lamp_tail', 'body')
            lite(M, (tr / 2 + 0.1, rl + 0.81, 1.42), RB, 0.1, 0.1, 'lamp_amber', 'body')
            slab(M, 0.6, tr / 2 + 0.3, rl + 0.72, rl + 0.8, 1.4, 1.46, 'paint', 'body')
            # work lamps in the roof
            for x in (0.35, 0.66):
                lite(M, (x, cy0 - 0.25, 2.95), RF, 0.17, 0.075, 'lamp_head', 'cabin')
            lite(M, (0.6, cy1 + 0.165, 2.95), RB, 0.17, 0.075, 'lamp_amber', 'cabin')
            bike_mirror(M, 1, (0.86, 0.0, 2.5), (1.15, -0.1, 2.45), 'cabin') if False else None
            tube(M, [(0.84, 0.02, 2.75), (1.12, -0.12, 2.72), (1.14, -0.13, 2.55)], 0.012, 8, 'trim', 'cabin')
            rbox(M, (1.14, -0.14, 2.4), (0.17, 0.3, 0.05), RF, 'trim', 'cabin', e=0.4)
            panel(M, (1.14, -0.112, 2.4), RB, 0.13, 0.25, 'chrome', 'cabin')
            # hitch arms
            tube(M, [(0.35, yR - 0.45, 0.75), (0.42, yR + 0.18, 0.6)], 0.035, 9, 'trim', 'bumpR')
            spin(M, (0.42, yR + 0.2, 0.6), (1, 0, 0), [(-0.03, 0.05), (0.03, 0.05), (0.03, 0.025), (-0.03, 0.025), (-0.03, 0.05)], 14, 'steel steel steel steel'.split(), 'bumpR')
            tube(M, [(0.3, yR - 0.5, 1.35), (0.4, yR - 0.02, 0.68)], 0.022, 8, 'steel', 'bumpR')
        for sx in (1, -1):
            decal(M, (sx * 0.4495, -0.55, 1.3), RX(sx), 0.42, 0.21, 'hood', UV_DOE)
        for k in range(8):  # suitcase weights
            slab(M, -0.5 + k * 0.126, -0.39 + k * 0.126, yF - 0.24, yF - 0.02, 0.48, 0.88, 'trim', 'bumpF', r=0.03)
        for k in range(4):  # steps (left)
            tread(M, 0.86, 1.14, -0.42, -0.1, 0.62 + k * 0.28, 'body')
        for y in (-0.44, -0.08):
            slab(M, 0.98, 1.02, y - 0.012, y + 0.012, 0.55, 1.52, 'trim', 'body')
        slab(M, -0.98, 0.98, -0.45, 0.35, 1.46, 1.52, 'trim', 'body', r=0.02)
        rail(M, [(0.9, -0.17, 1.55), (0.94, -0.24, 1.6), (0.94, -0.24, 2.4), (0.89, -0.18, 2.45)], 'trim', 'cabin')
        # exhaust stack with a guard, air cleaner
        cyl(M, (-0.36, -0.42, 1.7), (-0.36, -0.42, 2.35), 0.075, 16, 'trim', 'body')
        tube(M, [(-0.36, -0.42, 2.33), (-0.36, -0.42, 2.85), (-0.36, -0.34, 3.0)], 0.045, 12, 'steel', 'body')
        # back: top link, PTO, drawbar, triangle
        tube(M, [(0, yR - 0.45, 1.3), (0, yR + 0.12, 1.1)], 0.026, 9, 'steel', 'bumpR')
        cyl(M, (0, yR - 0.42, 0.85), (0, yR - 0.12, 0.85), 0.04, 14, 'chrome', 'bumpR')
        slab(M, -0.05, 0.05, yR - 0.5, yR + 0.25, 0.44, 0.49, 'trim', 'bumpR')
        ring = [((math.cos(math.pi / 2 + 2 * math.pi * k / 3) * 0.2, cy1 + 0.07, 1.68 + math.sin(math.pi / 2 + 2 * math.pi * k / 3) * 0.2), (0, 1, 0)) for k in range(3)]
        M.nface(ring, 'decal2', 'cabin', [(0.375, 0.24), (0.27, 0.13), (0.48, 0.13)])
        beacon(M, (0.55, 1.5, 3.09), 0.06, 'lamp_amber', 'cabin')
        # inside
        slab(M, -0.8, 0.8, cy0 + 0.1, cy1 - 0.1, 1.5, 1.54, 'interior', 'cabin')
        seat(M, 0, 0.97, 2.0, 0.6, 0.12, 0.52, part='cabin')
        rbox(M, (0, 0.97, 1.72), (0.4, 0.36, 0.4), RF, 'trim', 'cabin')
        slab(M, -0.52, -0.3, 0.55, 1.25, 1.95, 2.1, 'trim', 'cabin', r=0.04)
        rbox(M, (0, 0.18, 1.95), (0.36, 0.7, 0.24), RF, 'trim', 'cabin')
        wheel_in(M, (0, 0.44, 2.4), 0.2, 35, 'cabin')
    assemble(key, root, Mh, Ml, None, pivots={'bumpF': (0, yF, 0.6), 'bumpR': (0, yR, 0.8), 'hood': (0, -0.05, 1.7)})
    E(root, 'w_FL', (tf / 2, fl, rf))
    E(root, 'w_FR', (-tf / 2, fl, rf))
    E(root, 'w_RL', (tr / 2, rl, rr_))
    E(root, 'w_RR', (-tr / 2, rl, rr_))
    E(root, 'seat_D', (0, 0.95, 2.0))
    E(root, 'seat_P', (0.55, 0.6, 1.95))
    E(root, 'lamp_head_L', (0.17, yF + 0.06, 1.44))
    E(root, 'lamp_head_R', (-0.17, yF + 0.06, 1.44))
    E(root, 'lamp_tail_L', (tr / 2 + 0.22, rl + 0.84, 1.42))
    E(root, 'lamp_tail_R', (-tr / 2 - 0.22, rl + 0.84, 1.42))
    return root


# ---------------------------------------------------------------- combine harvester (with a corn head)
def build_combine(key):
    root = new_root(key)
    yF, yR = -4.9, 3.9
    fl, rl, rf, rr_ = -1.6, 2.4, 0.88, 0.58
    tf, tr = 2.9, 2.5
    HW = 4.6
    Mh, Ml = Mesh(), Mesh(True)
    for M, lo in ((Mh, False), (Ml, True)):
        # separator body: panels leaning in at the top, rounded shoulders, a tapering tail
        C = Coach(2.5, -1.9, yR - 0.25, 1.1, 3.4, rf=0.12, rb=0.35, rr=0.25, tuck=0.25, lean=0.02, lo=lo)
        C.shell(M, [], lambda u, v: 'trim' if v < 0.05 else 'paint', extra_v=[0.05], roof='paint', liner=None)
        # grain tank: a hopper flaring outward, open on top
        tz0, tz1 = 3.38, 4.1
        q0, q1 = (1.15, -1.2, 1.9), (1.45, -1.35, 2.0)
        ring = lambda h, y0, y1, z: [(h, y0, z), (h, y1, z), (-h, y1, z), (-h, y0, z)]
        for a, b, m, o in ((ring(1.15, -1.2, 1.85, tz0), ring(1.45, -1.35, 2.0, tz1), 'paint', 1), (ring(1.12, -1.17, 1.82, tz0), ring(1.42, -1.32, 1.97, tz1), 'steel', -1)):
            skin(M, [a, b], m, 'body', close=True, cut=(0, 1, 2, 3), out=lambda p: Vector((p.x, p.y - 0.33, 0)) * o)
        M.nface([(p, (0, 0, 1)) for p in ring(1.12, -1.17, 1.82, tz0 + 0.12)], 'implement', 'body')
        for a, b, c, d in zip(ring(1.45, -1.35, 2.0, tz1), ring(1.45, -1.35, 2.0, tz1)[1:] + ring(1.45, -1.35, 2.0, tz1)[:1], ring(1.42, -1.32, 1.97, tz1)[1:] + ring(1.42, -1.32, 1.97, tz1)[:1], ring(1.42, -1.32, 1.97, tz1)):
            M.nface([(p, (0, 0, 1)) for p in (a, b, c, d)], 'paint', 'body')
        # unloading auger folded back along the left
        tube(M, [(1.2, -0.9, 3.3), (1.56, -0.9, 3.55), (1.56, -0.4, 3.62), (1.56, 3.3, 3.5)], 0.17, 18 if not lo else 6, 'paint', 'body')
        slab(M, -0.62, 0.62, -3.29, -1.8, 0.75, 1.65, 'paint', 'body', r=0.06 if not lo else 0, seg=3)  # feeder house
        hy0, hy1 = yF, yF + 1.55
        # header: back sheet, trough, end shields, snouts
        P = [(hy1, 1.3), (hy1, 0.35), (hy1 - 0.15, 0.26), (hy0 + 0.75, 0.26), (hy0 + 0.5, 0.32)]
        skin(M, [[(x, y, z) for y, z in P] for x in (-HW / 2, HW / 2)], 'implement', 'cargo', cut=(1, 2, 3), out=(0, -0.6, 1))
        skin(M, [[(x, y + 0.012, z - 0.012) for y, z in P] for x in (-HW / 2, HW / 2)], 'implement', 'cargo', cut=(1, 2, 3), out=(0, 0.6, -1))
        slab(M, -HW / 2, HW / 2, hy1 - 0.08, hy1 + 0.04, 1.24, 1.36, 'implement', 'cargo', r=0.03 if not lo else 0)
        n = 6
        for k in range(n + 1):
            x = -HW / 2 + HW * k / n
            x = clamp(x, -HW / 2 + 0.1, HW / 2 - 0.1)
            e = 0.17 if 0 < k < n else 0.12
            pod(M, [(hy0 + 0.05, 0.3, 0.03, 0.03, 0.03, 0.8), (hy0 + 0.45, 0.42, e * 0.8, 0.12, 0.1, 0.7), (hy0 + 0.85, 0.55, e, 0.17, 0.2, 0.6), (hy0 + 1.15, 0.6, e * 0.6, 0.1, 0.2, 0.6)], 'implement', 'cargo', n=16, steps=3, cap=(0.6, 0.3), cx=x)
        for sx in ((1, -1) if lo else M.sides()):
            slab(M, *sorted((sx * (HW / 2 - 0.05), sx * (HW / 2))), hy0 + 0.6, hy1, 0.26, 1.3, 'implement', 'cargo', r=0.02 if not lo else 0)
        # the cab: a tall curved screen leaning over the header
        cy0, cy1, cz0, cz1 = -3.0, -1.5, 2.1, 3.65
        K = Coach(1.8, cy0, cy1, 1.75, cz1, rf=0.3, rb=0.08, rr=0.08, tuck=0.1, warp=lambda p: Vector((p.x, p.y - 0.16 * (p.z - 2.2) * clamp(1 - (p.y - cy0) / 1.0, 0, 1), p.z)), lo=lo)
        win = [K.front(K.f + K.af * 0.85, cz0, 3.52), K.left(cy0 + 0.36, cy1 - 0.12, cz0, 3.52), K.right(cy0 + 0.36, cy1 - 0.12, cz0, 3.52)]
        K.shell(M, win, lambda u, v: 'trim' if v > 0.28 else 'paint', 'cabin', extra_v=[0.28], roof='paint2', lpart='cabin')
        for h in win:
            K.fill(M, h, 'cabin', r=0.09, w=0.03)
        pod(M, [(cy0 - 0.42, 3.68, 0.86, 0.05, 0.05, 0.3), (cy0 - 0.1, 3.72, 1.0, 0.1, 0.07, 0.25), (cy1, 3.72, 1.0, 0.1, 0.07, 0.25)], 'paint2', 'cabin', n=30, steps=3, cap=(0.6, 0.2))
        for sx in ((1, -1) if lo else M.sides()):
            if lo:
                box(M, (sx * 1.0, yR - 0.24, 1.6), (0.16, 0.2, 0.04), RB, 'lamp_tail', 'body')
                box(M, (sx * 0.5, cy0 - 0.45, 3.68), (0.5, 0.08, 0.04), RF, 'lamp_head', 'cabin')
        slab(M, -tf / 2 + 0.3, tf / 2 - 0.3, fl - 0.18, fl + 0.18, 0.74, 1.12, 'trim', 'body', r=0.05 if not lo else 0)
        slab(M, -tr / 2 + 0.25, tr / 2 - 0.25, rl - 0.1, rl + 0.1, 0.48, 0.68, 'trim', 'body', r=0.03 if not lo else 0)
        if lo:
            continue
        slab(M, -0.12, 0.12, rl - 0.14, rl + 0.14, 0.6, 1.2, 'trim', 'body')
        # cross auger with its flights, deck between the snouts
        cyl(M, (-HW / 2 + 0.08, hy0 + 1.22, 0.62), (HW / 2 - 0.08, hy0 + 1.22, 0.62), 0.11, 18, 'steel', 'cargo')
        N = 90
        for s in M.sides():
            A = []
            for k in range(N + 1):
                a, x = k * 0.42, lerp(0.35, HW / 2 - 0.1, k / N)
                A.append([Vector((x, hy0 + 1.22 + math.cos(a) * q, 0.62 + math.sin(a) * q)) for q in (0.1, 0.235)])
            skin(M, A, 'steel', 'cargo', out=(1, 0, 0))
        for k in range(n):
            x = -HW / 2 + HW * (k + 0.5) / n
            for d in (-0.05, 0.05):
                cyl(M, (x + d, hy0 + 0.55, 0.4), (x + d, hy0 + 1.0, 0.46), 0.035, 10, 'trim', 'cargo', r1=0.045)
        for sx in M.sides():
            # doors in the side panels, belt shield, badge stripe
            for a, b, c, d in ((-0.4, 1.35, 1.5, 2.9), (1.42, 3.05, 1.5, 2.9)):
                hatch(M, (C.h - 0.03, (a + b) / 2, (c + d) / 2), RX(1), b - a, d - c, 'paint', 'body', handle='l')
            slab(M, C.h - 0.05, C.h + 0.02, -1.0, 3.0, 2.98, 3.05, 'implement', 'body', r=0.012)
            for k in range(8):
                chamfer(M, (C.h - 0.01, 2.0 + k * 0.1, 2.5), (0.05, 0.5, 0.03), RX(1), 'trim', 'body', 0.01)
            for x in (0.3, 0.62):
                lite(M, (x, cy0 - 0.4 if x < 0.5 else cy0 - 0.33, 3.7), RF, 0.2, 0.085, 'lamp_head', 'cabin')
            lite(M, (1.0, cy0 + 0.0, 1.95), RF, 0.18, 0.1, 'lamp_head', 'cabin')
            slab(M, 0.86, 1.1, cy0 + 0.03, cy0 + 0.1, 1.88, 2.02, 'trim', 'cabin')
            slab(M, 0.86, 1.14, yR - 0.27, yR - 0.23, 1.4, 1.72, 'trim', 'body', r=0.02)
            lite(M, (1.0, yR - 0.235, 1.63), RB, 0.18, 0.1, 'lamp_tail', 'body')
            lite(M, (1.0, yR - 0.235, 1.49), RB, 0.18, 0.1, 'lamp_amber', 'body')
            tube(M, [(0.94, cy0 + 0.1, 3.3), (1.45, cy0 - 0.25, 3.35), (1.5, cy0 - 0.28, 3.1)], 0.016, 8, 'trim', 'cabin')
            rbox(M, (1.5, cy0 - 0.29, 2.92), (0.2, 0.38, 0.06), RF, 'trim', 'cabin', e=0.4)
            panel(M, (1.5, cy0 - 0.256, 2.92), RB, 0.16, 0.32, 'chrome', 'cabin')
        for sx in (1, -1):
            decal(M, (sx * (C.h - 0.006), 0.48, 2.45), RX(sx), 1.0, 0.5, 'body', UV_DOE)
        # platform, ladder and rails on the left
        slab(M, 0.92, 1.62, cy0 + 0.35, cy1 + 0.35, 2.02, 2.08, 'steel', 'body', r=0.015)
        rung_ladder(M, (1.75, -2.55, 0.5), (1.5, -2.3, 2.05), 0.42, (0.3, 1, 0), m='steel', part='body', rail=0.024)
        rail(M, [(1.58, cy1 + 0.3, 2.08), (1.58, cy1 + 0.3, 2.95), (1.58, -2.0, 2.95), (1.58, -2.0, 2.08)], 'implement', 'body', 0.018)
        tube(M, [(1.58, cy1 + 0.3, 2.5), (1.58, -2.0, 2.5)], 0.014, 8, 'implement', 'body')
        # the back: rotary screen, spreader hood, stack, beacon
        spin(M, (0.35, yR - 0.27, 2.55), (0, 1, 0), [(0.0, 0.52), (0.05, 0.5), (0.06, 0.44)], 32, ['trim'] * 2, 'body', both=False)
        spin(M, (0.35, yR - 0.27, 2.55), (0, 1, 0), [(0.045, 0.45), (0.05, 0.0)], 32, ['steel'], 'body', both=False)
        for k in range(6):
            a = math.pi * k / 6
            d = Vector((math.cos(a), 0, math.sin(a)))
            chamfer(M, Vector((0.35, yR - 0.205, 2.55)), (0.9, 0.02, 0.014), (d, d.cross(Vector((0, 1, 0))), Vector((0, 1, 0))), 'trim', 'body', 0.004)
        pod(M, [(yR - 0.6, 1.3, 0.95, 0.3, 0.2, 0.3), (yR - 0.1, 1.15, 0.9, 0.22, 0.25, 0.3), (yR + 0.02, 0.98, 0.85, 0.1, 0.15, 0.3)], 'trim', 'body', n=22, steps=3, cap=(0.1, 0.1))
        cyl(M, (-0.75, 2.6, 3.35), (-0.75, 2.6, 3.95), 0.07, 14, 'trim', 'body')
        tube(M, [(-0.75, 2.6, 3.9), (-0.75, 2.6, 4.15), (-0.75, 2.72, 4.28)], 0.05, 12, 'steel', 'body')
        beacon(M, (0.7, -1.7, 3.85), 0.06, 'lamp_amber', 'cabin')
        rung_ladder(M, (0.95, yR - 0.16, 1.75), (0.95, yR - 0.16, 3.3), 0.34, (1, 0, 0), m='steel', part='body', rail=0.022)
        # inside
        slab(M, -0.85, 0.85, cy0 + 0.1, cy1 - 0.08, 1.95, 2.0, 'interior', 'cabin')
        seat(M, 0, -2.08, 2.55, 0.62, 0.12, 0.52, part='cabin')
        rbox(M, (0, -2.08, 2.25), (0.42, 0.45, 0.42), RF, 'trim', 'cabin')
        slab(M, -0.5, -0.3, -2.4, -1.85, 2.55, 2.7, 'trim', 'cabin', r=0.04)
        wheel_in(M, (0, -2.52, 2.85), 0.19, 35, 'cabin')
        rbox(M, (-0.62, -2.55, 3.0), (0.3, 0.24, 0.06), (Vector((1, 0, 0)), Vector((0, 0, 1)), Vector((0, 1, 0))), 'trim', 'cabin')
    assemble(key, root, Mh, Ml, None, pivots={})
    E(root, 'w_FL', (tf / 2, fl, rf))
    E(root, 'w_FR', (-tf / 2, fl, rf))
    E(root, 'w_RL', (tr / 2, rl, rr_))
    E(root, 'w_RR', (-tr / 2, rl, rr_))
    E(root, 'seat_D', (0, -2.1, 2.55))
    E(root, 'lamp_head_L', (1.0, -3.05, 1.95))
    E(root, 'lamp_head_R', (-1.0, -3.05, 1.95))
    E(root, 'lamp_tail_L', (1.0, yR - 0.2, 1.63))
    E(root, 'lamp_tail_R', (-1.0, yR - 0.2, 1.63))
    return root


# ---------------------------------------------------------------- ATV (utility quad)
def build_atv(key):
    root = new_root(key)
    fl, rl, r, track = -0.64, 0.64, 0.3, 0.95
    Mh, Ml = Mesh(), Mesh(True)
    for M, lo in ((Mh, False), (Ml, True)):
        # one-piece plastics: nose and front wings, tank, tail wings
        pod(M, [(fl - 0.46, 0.68, 0.13, 0.06, 0.07, 0.6), (fl - 0.34, 0.72, 0.24, 0.07, 0.1, 0.42), (fl - 0.1, 0.77, 0.29, 0.07, 0.09, 0.36), (fl + 0.14, 0.82, 0.24, 0.09, 0.13, 0.45), (-0.3, 0.87, 0.18, 0.09, 0.18, 0.6), (0.0, 0.83, 0.15, 0.06, 0.16, 0.6), (0.45, 0.8, 0.15, 0.07, 0.12, 0.5)], 'paint', 'body', n=24, steps=4)
        for sx in ((1, -1) if lo else M.sides()):
            for yc, a0, a1, sg in ((fl, -60, 58, 1), (rl, -58, 60, 1)):
                A = [(yc + math.sin(math.radians(a)) * (r + 0.1), r + 0.02 + math.cos(math.radians(a)) * (r + 0.1)) for a in [lerp(a0, a1, k / 5) for k in range(6)]]
                pod(M, [(y, z, w, 0.02, 0.012, 0.4) for (y, z), w in zip(A, (0.14, 0.18, 0.2, 0.2, 0.18, 0.15))], 'paint', 'body', n=14, steps=3, cap=(1.2, 1.2), along=True, cx=sx * 0.41)
            slab(M, *sorted((sx * 0.2, sx * 0.48)), -0.28, 0.32, 0.33, 0.36, 'trim', 'body', r=0.012 if not lo else 0)
        pod(M, [(0.34, 0.76, 0.17, 0.06, 0.1, 0.45), (rl - 0.08, 0.79, 0.28, 0.06, 0.1, 0.36), (rl + 0.18, 0.78, 0.3, 0.05, 0.09, 0.34), (rl + 0.4, 0.74, 0.22, 0.045, 0.07, 0.42)], 'paint', 'body', n=20, steps=3)
        pod(M, [(-0.12, 0.9, 0.1, 0.035, 0.05, 0.6), (0.05, 0.895, 0.14, 0.04, 0.06, 0.5), (0.3, 0.9, 0.17, 0.045, 0.07, 0.45), (0.5, 0.93, 0.17, 0.05, 0.08, 0.45), (0.62, 0.95, 0.12, 0.035, 0.06, 0.5)], 'interior', 'body', n=20, steps=3)
        rbox(M, (0, 0.0, 0.47), (0.32, 0.36, 0.62), RF, 'trim', 'body', seg=(5, 4) if not lo else (2, 2), e=0.4)
        for y in (fl - 0.1, rl + 0.12):  # tube racks
            z = 0.93
            if lo:
                box(M, (0, y, z), (0.8, 0.5, 0.02), RU, 'trim', 'details')
                continue
            tube(M, [(-0.4, y - 0.28, z), (0.4, y - 0.28, z), (0.42, y + 0.28, z), (-0.42, y + 0.28, z)], 0.013, 8, 'trim', 'details', closed=True)
            for k in range(1, 5):
                x = -0.41 + 0.82 * k / 5
                cyl(M, (x, y - 0.28, z), (x, y + 0.28, z), 0.009, 7, 'trim', 'details', caps=False)
            for sx in M.sides():
                for q in (-0.2, 0.2):
                    tube(M, [(0.3, y + q, z), (0.24, y + q, z - 0.14)], 0.011, 7, 'trim', 'details')
        for sx in ((1, -1) if lo else M.sides()):
            if lo:
                box(M, (sx * 0.16, fl - 0.45, 0.72), (0.12, 0.07, 0.03), RF, 'lamp_head', 'body')
                box(M, (sx * 0.2, rl + 0.45, 0.74), (0.08, 0.05, 0.03), RB, 'lamp_tail', 'body')
                continue
            q = Vector((0.55, -0.8, 0.1)).normalized()
            spin(M, (0.15, fl - 0.4, 0.72), (0.25, -0.95, 0.1), [(-0.04, 0.05), (0.02, 0.055), (0.026, 0.047)], 18, ['trim'] * 2, 'body')
            spin(M, (0.15, fl - 0.4, 0.72), (0.25, -0.95, 0.1), [(0.02, 0.048), (0.032, 0.03), (0.036, 0)], 18, ['lamp_head'] * 2, 'body')
            lite(M, (0.13, rl + 0.42, 0.75), RB, 0.09, 0.045, 'lamp_tail', 'body')
            # a-arms, shocks, bars
            for z in (0.26, 0.38):
                for d in (-0.12, 0.12):
                    tube(M, [(0.12, fl + d, z + 0.04), (0.36, fl, z)], 0.013, 7, 'trim', 'body')
                    tube(M, [(0.12, rl + d, z + 0.04), (0.36, rl, z)], 0.013, 7, 'trim', 'body')
            for y in (fl, rl):
                cyl(M, (0.33, y + 0.03, 0.3), (0.2, y + 0.03, 0.62), 0.016, 9, 'chrome', 'body')
                for k in range(6):
                    p = Vector((0.33, y + 0.03, 0.3)).lerp(Vector((0.2, y + 0.03, 0.62)), 0.25 + k * 0.11)
                    spin(M, p, (-0.13, 0, 0.32), [(-0.006, 0.026), (0.0, 0.034), (0.006, 0.026)], 12, ['implement'] * 2, 'body')
            tube(M, [(0.0, -0.42, 1.02), (0.1, -0.42, 1.02), (0.2, -0.43, 1.07), (0.36, -0.38, 1.07)], 0.012, 8, 'trim', 'body')
            grips(M, 1, (0.36, -0.38, 1.07), (0.47, -0.355, 1.065))
            tube(M, [(0.12, fl - 0.42, 0.42), (0.17, fl - 0.55, 0.5), (0.17, fl - 0.55, 0.68), (0.0, fl - 0.56, 0.7)], 0.016, 9, 'trim', 'bumpF')
            for y in (-0.2, 0.0, 0.2):
                chamfer(M, (0.34, y, 0.365), (0.2, 0.02, 0.012), RU, 'steel', 'body', 0.004)
        if not lo:
            cyl(M, (0, -0.5, 0.7), (0, -0.42, 1.02), 0.024, 12, 'trim', 'body')
            rbox(M, (0, -0.44, 1.04), (0.17, 0.05, 0.12), RU, 'trim', 'body')
            tube(M, [(-0.1, 0.1, 0.55), (-0.2, 0.35, 0.58), (-0.22, 0.5, 0.6)], 0.018, 9, 'chrome', 'body')
            pod(M, [(0.45, 0.6, 0.035, 0.035, 0.035, 1), (0.52, 0.61, 0.055, 0.055, 0.055, 1), (0.82, 0.64, 0.05, 0.05, 0.05, 1)], 'steel', 'body', n=16, steps=2, cx=-0.22)
            hang_plate(M, (0, rl + 0.47, 0.6), arm=(0, rl + 0.36, 0.72))
            tube(M, [(-0.17, fl - 0.55, 0.6), (0.17, fl - 0.55, 0.6)], 0.013, 8, 'trim', 'bumpF')
            cyl(M, (-0.1, fl - 0.47, 0.42), (0.1, fl - 0.47, 0.42), 0.035, 14, 'steel', 'bumpF')  # winch
    assemble(key, root, Mh, Ml, None)
    wheels_at(root, fl, rl, track, r)
    E(root, 'seat_D', (0, 0.22, 0.95))
    E(root, 'lamp_head_L', (0.16, fl - 0.45, 0.72))
    E(root, 'lamp_head_R', (-0.16, fl - 0.45, 0.72))
    E(root, 'lamp_tail_L', (0.13, rl + 0.45, 0.75))
    E(root, 'lamp_tail_R', (-0.13, rl + 0.45, 0.75))
    return root


# ---------------------------------------------------------------- dirt bike (enduro single)
def build_dirtbike(key):
    root = new_root(key)
    wf, wr, rf, rr_ = -0.76, 0.72, 0.37, 0.35
    Mh, Ml = Mesh(), Mesh(True)
    for M, lo in ((Mh, False), (Ml, True)):
        pod(M, [(-0.42, 0.93, 0.05, 0.05, 0.08, 0.7), (-0.3, 0.97, 0.1, 0.07, 0.12, 0.65), (-0.15, 0.98, 0.11, 0.06, 0.12, 0.65), (0.02, 0.97, 0.08, 0.035, 0.08, 0.7)], 'paint', 'body', n=22, steps=4)
        for sx in ((1, -1) if lo else M.sides()):  # radiator shrouds: a swept blade each side
            P = [[(sx * 0.12, -0.5, 0.98), (sx * 0.15, -0.5, 0.86), (sx * 0.135, -0.46, 0.7)], [(sx * 0.145, -0.34, 1.0), (sx * 0.18, -0.36, 0.86), (sx * 0.155, -0.38, 0.68)], [(sx * 0.13, -0.18, 0.99), (sx * 0.155, -0.2, 0.86), (sx * 0.125, -0.27, 0.72)], [(sx * 0.1, 0.05, 0.98), (sx * 0.115, 0.03, 0.88), (sx * 0.1, -0.08, 0.8)]]
            skin(M, P, 'paint', 'body', out=(sx, 0, 0))
            pod(M, [(0.12, 0.88, 0.012, 0.08, 0.1, 0.5), (0.35, 0.9, 0.018, 0.08, 0.11, 0.5), (0.55, 0.95, 0.012, 0.045, 0.06, 0.6)], 'paint2', 'body', n=14, steps=3, cx=sx * 0.105)  # side plates
        pod(M, [(-0.16, 1.03, 0.055, 0.025, 0.04, 0.6), (0.0, 1.025, 0.08, 0.03, 0.05, 0.5), (0.3, 1.03, 0.095, 0.035, 0.05, 0.45), (0.58, 1.045, 0.09, 0.03, 0.05, 0.45)], 'interior', 'body', n=20, steps=4)
        pod(M, [(0.4, 1.0, 0.08, 0.02, 0.03, 0.4), (0.62, 1.03, 0.1, 0.022, 0.03, 0.4), (0.86, 1.07, 0.075, 0.018, 0.02, 0.45)], 'paint', 'body', n=16, steps=3)
        pod(M, [(wf - 0.33, 0.86, 0.035, 0.012, 0.012, 0.5), (wf - 0.12, 0.89, 0.065, 0.018, 0.016, 0.45), (wf + 0.14, 0.875, 0.07, 0.018, 0.016, 0.45), (wf + 0.42, 0.8, 0.05, 0.012, 0.012, 0.5)], 'paint', 'body', n=14, steps=4, along=True)  # the high front guard
        pod(M, [(-0.22, 0.5, 0.08, 0.1, 0.1, 0.6), (-0.06, 0.49, 0.115, 0.13, 0.12, 0.55), (0.12, 0.5, 0.09, 0.1, 0.1, 0.6)], 'trim', 'body', n=18, steps=3)
        fins(M, (0, -0.1, 0.58), (0, -0.16, 0.82), 0.075, 'steel', 'body', n=7)
        # headlamp mask
        pod(M, [(-0.77, 1.01, 0.075, 0.09, 0.1, 0.55), (-0.71, 1.03, 0.095, 0.11, 0.13, 0.5), (-0.67, 1.03, 0.085, 0.1, 0.11, 0.55)], 'paint2', 'body', n=20, steps=2, cap=(0.12, 0.05))
        if lo:
            box(M, (0, -0.79, 1.02), (0.12, 0.1, 0.02), RF, 'lamp_head', 'body')
            box(M, (0, 0.87, 1.05), (0.08, 0.03, 0.03), RB, 'lamp_tail', 'body')
        else:
            spin(M, (0, -0.785, 1.02), (0, -1, 0), [(-0.01, 0.06), (0.006, 0.06), (0.01, 0.052)], 20, ['trim'] * 2, 'body')
            spin(M, (0, -0.785, 1.02), (0, -1, 0), [(0.004, 0.053), (0.014, 0.03), (0.017, 0)], 20, ['lamp_head'] * 2, 'body')
            lite(M, (0, 0.862, 1.06), RB, 0.08, 0.03, 'lamp_tail', 'body')
            hang_plate(M, (0, 0.85, 0.93), arm=(0, 0.75, 1.02))
        for sx in ((1, -1) if lo else M.sides()):
            a, b = Vector((sx * 0.095, wf, rf)), Vector((sx * 0.095, -0.54, 1.12))
            cyl(M, a, a.lerp(b, 0.5), 0.024, 12, 'paint2', 'body')
            cyl(M, a.lerp(b, 0.48), b, 0.022, 12, 'steel', 'body')
            chamfer_bar(M, (sx * 0.09, 0.08, 0.48), (sx * 0.095, wr + 0.05, rr_), 0.026, 0.048, 'steel') if not lo else tube(M, [(sx * 0.09, 0.05, 0.48), (sx * 0.09, wr, rr_)], 0.025, 4, 'trim', 'body')
            tube(M, [(0, -0.53, 1.15), (sx * 0.08, -0.53, 1.15), (sx * 0.2, -0.55, 1.2), (sx * 0.3, -0.52, 1.2)], 0.013, 8, 'trim', 'body')
            if lo:
                continue
            grips(M, 1, (0.29, -0.523, 1.2), (0.4, -0.49, 1.195))
            tube(M, [(0.24, -0.55, 1.19), (0.3, -0.61, 1.18), (0.4, -0.59, 1.18), (0.425, -0.5, 1.19)], 0.009, 7, 'steel', 'body')  # hand guards
            skin(M, [[(x, y - 0.012 - 0.01 * (1 - abs(h)), 1.175 + 0.042 * h * k) for h in (-1, -0.5, 0, 0.5, 1)] for x, y, k in ((0.26, -0.58, 0.55), (0.3, -0.61, 0.95), (0.36, -0.605, 1), (0.41, -0.575, 0.8), (0.43, -0.53, 0.45))], 'paint2', 'body', out=(0, -1, 0))
            tube(M, [(0.06, -0.46, 1.0), (0.1, -0.2, 0.84), (0.1, 0.12, 0.8), (0.08, 0.16, 0.45)], 0.015, 8, 'trim', 'body')
            tube(M, [(0.045, -0.46, 0.9), (0.06, -0.33, 0.5), (0.07, -0.2, 0.36), (0.07, 0.12, 0.36)], 0.015, 8, 'trim', 'body')
            cyl(M, (0.1, 0.1, 0.4), (0.21, 0.11, 0.4), 0.014, 8, 'steel', 'body')
            rbox(M, (0.095, -0.4, 0.8), (0.07, 0.24, 0.05), RF, 'trim', 'body')
            pip(M, (0.12, 0.8, 1.0), (0, 1, 0))
        if not lo:
            for y, z in ((-0.545, 1.1), (-0.6, 0.93)):
                rbox(M, (0, y, z), (0.24, 0.035, 0.06), RF, 'trim', 'body', seg=(4, 2), e=0.35)
            tube(M, [(0, -0.22, 0.78), (0.03, -0.33, 0.7), (0.1, -0.26, 0.5), (0.13, 0.0, 0.58), (0.125, 0.3, 0.78)], 0.02, 10, 'chrome', 'body')
            pod(M, [(0.28, 0.77, 0.025, 0.03, 0.03, 1), (0.36, 0.8, 0.045, 0.055, 0.055, 0.9), (0.68, 0.92, 0.045, 0.055, 0.055, 0.9), (0.74, 0.94, 0.03, 0.035, 0.035, 1)], 'steel', 'body', n=16, steps=3, cx=0.15, along=True)
            cyl(M, (0, 0.2, 0.48), (0, 0.24, 0.86), 0.016, 9, 'chrome', 'body')
            for k in range(8):
                spin(M, (0, 0.21 + k * 0.004, 0.52 + k * 0.036), (0, 0.1, 1), [(-0.006, 0.03), (0.0, 0.038), (0.006, 0.03)], 14, ['implement'] * 2, 'body')
            spin(M, (0.1, -0.03, 0.48), (1, 0, 0), [(0, 0.09), (0.03, 0.085), (0.034, 0)], 20, ['steel'] * 2, 'body', both=False)
            for z in (0.045, -0.045):
                tube(M, [(-0.075, 0.1, 0.48 + z * 0.7), (-0.075, wr, rr_ + z * 1.4)], 0.006, 5, 'trim', 'body')
            spin(M, (-0.07, wr, rr_), (-1, 0, 0), [(0.0, 0.07), (0.008, 0.07), (0.008, 0.04)], 20, ['implement'] * 2, 'body', both=False)
    assemble(key, root, Mh, Ml, None)
    E(root, 'w_F', (0, wf, rf))
    E(root, 'w_R', (0, wr, rr_))
    E(root, 'seat_D', (0, 0.18, 1.02))
    E(root, 'lamp_head_L', (0, -0.79, 1.02))
    E(root, 'lamp_tail_L', (0, 0.87, 1.06))
    return root


# ---------------------------------------------------------------- golf cart (4 seats, canopy)
def build_golfcart(key):
    root = new_root(key)
    fl, rl, r, track = -0.82, 0.83, 0.23, 0.9
    yF, yR = -1.25, 1.25
    Mh, Ml = Mesh(), Mesh(True)
    for M, lo in ((Mh, False), (Ml, True)):
        # front cowl rolling up into the dash; the rear body over the back wheels
        pod(M, [(yF + 0.1, 0.62, 0.3, 0.1, 0.14, 0.5), (fl - 0.2, 0.66, 0.5, 0.16, 0.12, 0.45), (fl + 0.02, 0.72, 0.56, 0.17, 0.12, 0.4), (fl + 0.27, 0.8, 0.55, 0.16, 0.14, 0.35), (fl + 0.36, 0.84, 0.52, 0.12, 0.12, 0.35)], 'paint', 'body', n=28, steps=4, cap=(0.5, 0.1))
        pod(M, [(yF + 0.12, 0.42, 0.2, 0.14, 0.12, 0.5), (fl, 0.42, 0.25, 0.2, 0.13, 0.4), (fl + 0.3, 0.45, 0.4, 0.3, 0.16, 0.35)], 'paint', 'body', n=20, steps=3)
        slab(M, -0.58, 0.58, fl + 0.27, 0.15, 0.25, 0.31, 'trim', 'body', r=0.02 if not lo else 0)
        pod(M, [(0.02, 0.56, 0.55, 0.14, 0.27, 0.25), (0.15, 0.56, 0.57, 0.15, 0.2, 0.25), (rl - 0.3, 0.63, 0.575, 0.1, 0.09, 0.28), (rl + 0.1, 0.65, 0.575, 0.09, 0.09, 0.3), (yR - 0.1, 0.62, 0.52, 0.09, 0.12, 0.35)], 'paint', 'body', n=28, steps=3, cap=(0.05, 0.2))
        slab(M, -0.33, 0.33, 0.1, yR - 0.12, 0.26, 0.6, 'trim', 'body')
        for y, f in ((0.2, 1), (0.95, -1)):  # two benches back to back
            pod(M, [(y - 0.24, 0.69, 0.47, 0.045, 0.06, 0.35), (y, 0.69, 0.5, 0.05, 0.06, 0.3), (y + 0.24, 0.69, 0.47, 0.045, 0.06, 0.35)], 'interior', 'body', n=22, steps=2, cap=(0.5, 0.5))
            for sx in ((1, -1) if lo else M.sides()):
                rbox(M, (sx * 0.25, y + f * 0.27, 0.99), (0.46, 0.42, 0.1), (Vector((1, 0, 0)), Vector((0, 0.12 * f, 0.99)), Vector((0, -0.99, 0.12 * f))), 'interior', 'body', seg=(5, 4) if not lo else (2, 2), e=0.3)
        pod(M, [(-0.7, 1.87, 0.52, 0.02, 0.03, 0.3), (-0.5, 1.89, 0.6, 0.04, 0.03, 0.25), (0.3, 1.91, 0.61, 0.045, 0.03, 0.25), (1.1, 1.89, 0.6, 0.04, 0.03, 0.25), (1.28, 1.87, 0.52, 0.02, 0.03, 0.3)], 'paint2', 'cabin', n=30, steps=3, cap=(0.8, 0.8))
        for sx in ((1, -1) if lo else M.sides()):
            tube(M, [(sx * 0.5, fl + 0.34, 0.86), (sx * 0.52, -0.42, 1.5), (sx * 0.52, -0.38, 1.87)], 0.018, 9 if not lo else 4, 'trim', 'cabin')
            tube(M, [(sx * 0.52, 1.12, 0.62), (sx * 0.53, 1.14, 1.3), (sx * 0.52, 1.1, 1.87)], 0.018, 9 if not lo else 4, 'trim', 'cabin')
            if lo:
                box(M, (sx * 0.38, yF + 0.17, 0.68), (0.14, 0.08, 0.03), RF, 'lamp_head', 'body')
                box(M, (sx * 0.42, yR - 0.05, 0.62), (0.1, 0.06, 0.03), RB, 'lamp_tail', 'body')
        skin(M, [[(x, -0.445 - 0.05 * (1 - (x / 0.5) ** 2) + 0.07 * (z - 1.0), z) for x in (-0.5, -0.25, 0, 0.25, 0.5)] for z in (0.92, 1.35, 1.8)], 'glass', 'cabin', out=(0, -1, 0))
        if lo:
            continue
        for sx in M.sides():
            q = Vector((0.45, -0.85, 0.25)).normalized()
            spin(M, (0.33, yF + 0.09, 0.64), q, [(-0.05, 0.055), (0.0, 0.062), (0.008, 0.055)], 20, ['chrome'] * 2, 'body')
            spin(M, (0.33, yF + 0.09, 0.64), q, [(0.0, 0.056), (0.014, 0.035), (0.018, 0)], 20, ['lamp_head'] * 2, 'body')
            lite(M, (0.4, yR - 0.03, 0.63), RB, 0.12, 0.05, 'lamp_tail', 'body')
            tube(M, [(0.52, 0.02, 0.62), (0.56, 0.0, 0.9), (0.56, 0.3, 0.92), (0.53, 0.42, 0.78)], 0.014, 9, 'chrome', 'body')
            cyl(M, (0.1, fl, r), (0.36, fl, r), 0.025, 10, 'trim', 'body')
            cyl(M, (0.1, rl, r), (0.36, rl, r), 0.04, 12, 'trim', 'body')
            arcband(M, (0.45, fl, r), r + 0.05, 0.2, -60, 62, 0.012, 'trim', 'body')
            arcband(M, (0.45, rl, r), r + 0.05, 0.2, -60, 62, 0.012, 'trim', 'body')
            tube(M, [(0.42, yR - 0.05, 0.4), (0.42, yR + 0.12, 0.42), (0.0, yR + 0.14, 0.42)], 0.016, 9, 'trim', 'bumpR')
        slab(M, -0.45, 0.45, yR - 0.12, yR + 0.12, 0.42, 0.45, 'trim', 'bumpR', r=0.01)
        slab(M, -0.42, 0.42, yF - 0.02, yF + 0.12, 0.4, 0.5, 'trim', 'bumpF', r=0.035, seg=4)
        # dash with cup holders, wheel
        rbox(M, (0, fl + 0.4, 0.93), (0.96, 0.14, 0.16), RB, 'trim', 'body', seg=(6, 3), e=0.3)
        for x in (-0.3, -0.05):
            spin(M, (x, fl + 0.4, 0.99), (0, 0, 1), [(-0.02, 0.05), (0.014, 0.05), (0.014, 0.04), (-0.02, 0.036), (-0.02, 0.0)], 18, ['trim', 'trim', 'tire', 'tire'], 'body', up=(0, 1, 0), both=False)
        wheel_in(M, (0.27, -0.2, 1.02), 0.165, 42, 'body')
        # bags in the well with club heads
        for x, m in ((0.24, 'canvas'), (-0.24, 'paint')):
            cyl(M, (x, 1.16, 0.55), (x, 1.24, 1.28), 0.105, 18, m, 'details')
            cyl(M, (x, 1.24, 1.26), (x, 1.244, 1.3), 0.115, 18, 'trim', 'details')
            for k in range(5):
                a = k * 1.26
                p = Vector((x + math.cos(a) * 0.055, 1.245 + math.sin(a) * 0.055, 1.28))
                t = p + Vector((math.cos(a) * 0.02, 0.02, 0.16 + 0.03 * (k % 3)))
                cyl(M, p, t, 0.006, 6, 'chrome', 'details', caps=False)
                rbox(M, t, (0.08, 0.035, 0.045), RF, 'steel' if k % 2 else 'trim', 'details', seg=(3, 3), e=0.8)
    assemble(key, root, Mh, Ml, None)
    wheels_at(root, fl, rl, track, r)
    E(root, 'seat_D', (0.27, 0.2, 0.76))
    E(root, 'seat_P', (-0.27, 0.2, 0.76))
    E(root, 'seat_RL', (0.27, 0.95, 0.76))
    E(root, 'seat_RR', (-0.27, 0.95, 0.76))
    E(root, 'lamp_head_L', (0.33, yF + 0.07, 0.64))
    E(root, 'lamp_head_R', (-0.33, yF + 0.07, 0.64))
    E(root, 'lamp_tail_L', (0.4, yR + 0.0, 0.63))
    E(root, 'lamp_tail_R', (-0.4, yR + 0.0, 0.63))
    return root


# ---------------------------------------------------------------- jet ski (3-seat watercraft)
def build_jetski(key):
    root = new_root(key)
    L, W = 3.3, 1.22
    Mh, Ml = Mesh(), Mesh(True)
    for M, lo in ((Mh, False), (Ml, True)):
        N = 8 if lo else 28
        rows = []
        for i in range(N + 1):
            t = i / N
            y = -L / 2 + t * L
            h = W / 2 * curve([(0, 0.02), (0.05, 0.28), (0.15, 0.62), (0.35, 0.93), (0.6, 1.0), (0.88, 0.99), (1, 0.93)], t)
            k = curve([(0, 0.52), (0.06, 0.26), (0.18, 0.02), (0.35, -0.04), (1, 0.0)], t)
            c = curve([(0, 0.55), (0.15, 0.32), (0.4, 0.22), (1, 0.2)], t)
            d = curve([(0, 0.74), (0.2, 0.7), (0.5, 0.56), (1, 0.52)], t)
            top = curve([(0, 0.76), (0.1, 0.86), (0.25, 0.98), (0.4, 0.98), (0.5, 0.7), (0.62, 0.55), (0.9, 0.55), (1, 0.53)], t)
            q = [(0, k), (h * 0.5, lerp(k, c, 0.55)), (h * 0.9, c - 0.02), (h * 0.96, c + 0.02), (h * 1.0, d - 0.06), (h * 1.03, d - 0.04), (h * 1.03, d), (h * 0.96, d + 0.015), (h * 0.62, lerp(d, top, 0.6)), (h * 0.34, lerp(d, top, 0.95)), (0, top + 0.012)]
            rows.append([(x, y, z) for x, z in (q if not lo else [q[0], q[2], q[5], q[7], q[9], q[10]])])
        cols = ['paint2', 'paint2', 'trim', 'paint', 'tire', 'tire', 'paint', 'paint', 'paint', 'paint'] if not lo else ['paint2', 'paint', 'paint', 'paint', 'paint']
        for sx in ((1, -1) if lo else M.sides()):
            skin(M, [[(sx * x, y, z) for x, y, z in r] for r in rows], lambda i, j: cols[j] if not (not lo and j in (6, 7) and i > N * 0.5) else 'trim', 'body', cut=(2, 4, 6, 7) if not lo else (1, 2), out=lambda p: Vector((p.x, 0, p.z - 0.45)))
            tr = [(sx * x, y, z) for x, y, z in rows[-1]]
            M.nface([(p, (0, 1, 0)) for p in tr], 'trim', 'body')
        pod(M, [(-0.05, 0.86, 0.13, 0.07, 0.3, 0.55), (0.1, 0.87, 0.17, 0.07, 0.32, 0.45), (0.45, 0.85, 0.19, 0.07, 0.32, 0.42), (0.62, 0.9, 0.185, 0.07, 0.36, 0.42), (1.1, 0.9, 0.17, 0.065, 0.36, 0.45), (1.25, 0.88, 0.13, 0.05, 0.32, 0.5)], lambda t, a: 'interior' if 12 < a < 168 else 'paint', 'body', n=26, steps=4, cap=(0.5, 0.4))
        # steering pod and a short dark screen
        pod(M, [(-0.62, 0.94, 0.14, 0.05, 0.12, 0.6), (-0.45, 1.0, 0.19, 0.09, 0.14, 0.55), (-0.28, 1.05, 0.17, 0.08, 0.14, 0.55), (-0.18, 1.06, 0.11, 0.05, 0.1, 0.6)], 'paint', 'body', n=22, steps=4)
        if lo:
            box(M, (0, -1.3, 0.89), (0.24, 0.05, 0.04), RU, 'lamp_head', 'body')
            continue
        skin(M, [[(x, -0.6 + 0.16 * h + 0.25 * x * x * 4, 1.0 + 0.17 * h - x * x * 1.2) for x in (-0.18, -0.12, -0.06, 0, 0.06, 0.12, 0.18)] for h in (0, 0.5, 1)], 'glass', 'body', out=(0, -1, 0.5))
        rbox(M, (0, -0.3, 1.13), (0.14, 0.09, 0.1), (Vector((1, 0, 0)), Vector((0, 0.6, 0.8)), Vector((0, -0.8, 0.6))), 'trim', 'body')
        for sx in M.sides():
            tube(M, [(0, -0.22, 1.12), (0.12, -0.23, 1.13), (0.24, -0.2, 1.14)], 0.017, 9, 'trim', 'body')
            grips(M, 1, (0.22, -0.205, 1.14), (0.36, -0.17, 1.135))
            lens(M, (0.075, -1.3, 0.892), (0.13, 0.05, 0.024), (Vector((1, 0, 0)), Vector((0, 0.95, 0.31)).normalized(), Vector((0.12, -0.3, 0.94)).normalized()), 'lamp_head', 'body')
            pod(M, [(-0.66, 1.06, 0.03, 0.02, 0.02, 0.8), (-0.56, 1.07, 0.06, 0.035, 0.035, 0.7), (-0.5, 1.07, 0.055, 0.035, 0.035, 0.7)], 'paint', 'body', n=14, steps=2, cx=0.3)
            panel(M, (0.3, -0.476, 1.07), RB, 0.08, 0.045, 'chrome', 'body')
            tube(M, [(0.3, -0.55, 1.04), (0.2, -0.45, 0.98)], 0.014, 8, 'trim', 'body')
            for k in range(7):
                chamfer(M, (0.45, 0.0 + k * 0.15, 0.568), (0.17, 0.03, 0.01), RU, 'tire', 'body', 0.003)
            chamfer(M, (W / 2 - 0.02, 0.7, 0.4), (0.7, 0.03, 0.03), RX(1), 'paint2', 'body', 0.01)
        cyl(M, (0, L / 2 - 0.05, 0.16), (0, L / 2 + 0.1, 0.16), 0.085, 18, 'trim', 'body', r1=0.065)
        spin(M, (0, L / 2 + 0.101, 0.16), (0, 1, 0), [(0, 0.055), (0, 0)], 16, ['tire'], 'body')
        lite(M, (0, L / 2 - 0.0, 0.44), RB, 0.14, 0.04, 'lamp_tail', 'body')
        slab(M, -0.4, 0.4, 1.3, 1.62, 0.545, 0.57, 'tire', 'body', r=0.008)
        tube(M, [(-0.12, 1.22, 0.86), (-0.12, 1.34, 0.9), (0.12, 1.34, 0.9), (0.12, 1.22, 0.86)], 0.013, 8, 'trim', 'body')
    assemble(key, root, Mh, Ml, None)
    E(root, 'seat_D', (0, 0.3, 0.9))
    E(root, 'seat_P', (0, 0.85, 0.9))
    E(root, 'lamp_head_L', (0, -1.33, 0.9))
    E(root, 'lamp_tail_L', (0, L / 2 + 0.02, 0.44))
    return root


# ---------------------------------------------------------------- pontoon boat (22 ft, two logs)
def build_pontoon(key):
    root = new_root(key)
    L, W = 7.0, 2.5
    yF, yR = -L / 2, L / 2
    Mh, Ml = Mesh(), Mesh(True)
    for M, lo in ((Mh, False), (Ml, True)):
        n = 8 if lo else 28
        for sx in ((1, -1) if lo else M.sides()):
            x = sx * 0.85
            rows = [[Vector((x + math.cos(2 * math.pi * k / n) * q, y, z + math.sin(2 * math.pi * k / n) * q)) for k in range(n)] for y, q, z in ((yF + 0.03, 0.01, 0.5), (yF + 0.12, 0.09, 0.47), (yF + 0.35, 0.2, 0.4), (yF + 0.65, 0.28, 0.34), (yF + 0.95, 0.3, 0.32), (yR - 0.15, 0.3, 0.32))]
            skin(M, rows, 'steel', 'body', close=True)
            M.nface([(p, (0, 1, 0)) for p in rows[-1]], 'steel', 'body')
            if not lo:
                for y in (-2.0, -0.6, 0.8, 2.2):  # weld seams, brackets up to the deck
                    cyl(M, (x, y - 0.012, 0.32), (x, y + 0.012, 0.32), 0.304, 28, 'steel', 'body', caps=False)
                for k in range(8):
                    slab(M, x - 0.16, x + 0.16, yF + 0.9 + k * 0.78, yF + 0.96 + k * 0.78, 0.56, 0.67, 'trim', 'body')
        slab(M, -W / 2, W / 2, yF + 0.15, yR, 0.66, 0.78, 'steel', 'body', r=0.03 if not lo else 0)
        panel(M, (0, (yF + yR) / 2 + 0.07, 0.784), RU, W - 0.1, L - 0.25, 'interior', 'body')
        # the fence: framed panels, a bow gate
        def fence(a, b, nrm):
            a, b = Vector(a), Vector(b)
            Ru = (b - a).normalized()
            R = (Ru, Vector((0, 0, 1)), Vector(nrm))
            c, l = (a + b) / 2, (b - a).length
            if R[0].cross(R[1]).dot(R[2]) < 0:
                R = (-Ru, R[1], R[2])
            if lo:
                return chamfer(M, c + Vector((0, 0, 1.15)), (l, 0.66, 0.03), R, 'paint', 'body', 0.004)
            chamfer(M, c + Vector((0, 0, 1.13)), (l - 0.03, 0.56, 0.014), R, 'paint', 'body', 0.003)
            chamfer(M, c + Vector((0, 0, 1.27)), (l - 0.03, 0.07, 0.022), R, 'paint2', 'body', 0.004)
            for z in (0.835, 1.43):
                chamfer(M, c + Vector((0, 0, z)), (l, 0.035, 0.035), R, 'chrome', 'body', 0.008)
            for q in (a, b):
                chamfer(M, q + Vector((0, 0, 1.12)), (0.035, 0.66, 0.035), R, 'chrome', 'body', 0.008)
        xs = W / 2 - 0.05
        for sx in ((1, -1) if lo else M.sides()):
            ys = [yF + 0.42, -1.55, -0.1, 1.35, yR - 0.35]
            for a, b in zip(ys, ys[1:]):
                fence((sx * xs, a + 0.02, 0), (sx * xs, b - 0.02, 0), (sx, 0, 0))
            fence((sx * 0.42, yF + 0.42, 0), (sx * (xs - 0.03), yF + 0.42, 0), (0, -1, 0))
            fence((sx * 0.45, yR - 0.35, 0), (sx * (xs - 0.03), yR - 0.35, 0), (0, 1, 0))
            # bimini: a cambered canvas on bent tube bows
            for y0_, y1_ in ((0.2, -0.65), (0.2, 0.3), (0.2, 1.25)):
                tube(M, [(sx * xs, y0_, 1.45), (sx * (xs - 0.02), lerp(y0_, y1_, 0.9), 2.3), (sx * (xs - 0.25), y1_, 2.44), (0, y1_, 2.48)], 0.015, 8 if not lo else 4, 'chrome', 'cabin')
        P = [[(x * (W / 2 - 0.06), y, 2.5 - 0.1 * abs(x) ** 3 - 0.03 * abs((y - 0.3) / 1.0) ** 2) for x in (-1, -0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9, 1)] for y in (-0.72, -0.3, 0.3, 0.9, 1.32)]
        skin(M, P, 'canvas', 'cabin', out=(0, 0, 1))
        skin(M, [[(x, y, z - 0.012) for x, y, z in r] for r in P], 'canvas', 'cabin', out=(0, 0, -1))
        # helm on the right
        pod(M, [(-0.72, 1.12, 0.29, 0.25, 0.34, 0.3), (-0.5, 1.14, 0.31, 0.32, 0.36, 0.25), (-0.1, 1.12, 0.31, 0.24, 0.34, 0.25)], 'paint2', 'details', n=22, steps=2, cap=(0.15, 0.1), cx=-0.75)
        skin(M, [[(x, -0.66 - 0.05 * (1 - ((x + 0.75) / 0.3) ** 2) + 0.2 * h, 1.4 + 0.26 * h) for x in (-1.05, -0.9, -0.75, -0.6, -0.45)] for h in (0, 1)], 'glass', 'details', out=(0, -1, 0.3))
        # couches: moulded bases with cushions and backs
        for (cx, cy, w, l, bx_) in ((0.85, -1.6, 0.6, 1.6, 1), (-0.72, -2.35, 0.72, 0.95, -1), (0.85, 1.25, 0.6, 1.7, 1)):
            if lo:
                box(M, (cx, cy, 1.05), (w, l, 0.18), RU, 'interior', 'details')
                continue
            slab(M, cx - w / 2 + 0.03, cx + w / 2, cy - l / 2, cy + l / 2, 0.785, 1.05, 'paint2', 'details', r=0.03)
            k_ = max(1, round(l / 0.75))
            for k in range(k_):
                yk = cy - l / 2 + l * (k + 0.5) / k_
                rbox(M, (cx - 0.03 * bx_, yk, 1.1), (w - 0.06, l / k_ - 0.015, 0.13), RU, 'interior', 'details', e=0.25)
                rbox(M, (cx + bx_ * (w / 2 - 0.06), yk, 1.32), (0.13, l / k_ - 0.015, 0.36), RU, 'interior', 'details', e=0.3)
        if lo:
            box(M, (0, 2.65, 1.05), (1.9, 0.6, 0.18), RU, 'interior', 'details')
        else:
            slab(M, -1.0, 1.0, 2.35, 2.95, 0.785, 1.05, 'paint2', 'details', r=0.03)
            for x in (-0.67, 0, 0.67):
                rbox(M, (x, 2.62, 1.1), (0.65, 0.56, 0.13), RU, 'interior', 'details', e=0.25)
                rbox(M, (x, 2.88, 1.32), (0.65, 0.13, 0.36), RU, 'interior', 'details', e=0.3)
            wheel_in(M, (-0.75, -0.02, 1.36), 0.17, 50, 'details')
            rbox(M, (-0.75, -0.14, 1.33), (0.46, 0.14, 0.1), RB, 'trim', 'details')
            seat(M, -0.75, 0.46, 1.25, 0.5, 0.12, 0.52, part='details', head=False)
            cyl(M, (-0.75, 0.46, 0.78), (-0.75, 0.46, 1.16), 0.045, 14, 'chrome', 'details')
            for sx, m in ((1, 'lamp_tail'), (-1, 'lamp_head')):
                rbox(M, (sx * 1.1, yF + 0.25, 0.81), (0.08, 0.08, 0.05), RU, m, 'details')
            for sx in M.sides():
                for y in (yF + 0.3, yR - 0.12):
                    tube(M, [(1.1, y - 0.07, 0.83), (1.1, y + 0.07, 0.83)], 0.01, 7, 'chrome', 'details')
                    cyl(M, (1.1, y, 0.78), (1.1, y, 0.83), 0.013, 8, 'chrome', 'details')
                tube(M, [(0.3, yR - 0.02, 0.72), (0.3, yR + 0.12, 0.65), (0.3, yR + 0.14, 0.1)], 0.014, 8, 'chrome', 'details') if False else None
            for x in (0.72, 1.02):  # boarding ladder
                tube(M, [(x, yR - 0.15, 0.78), (x, yR - 0.15, 1.25), (x, yR + 0.05, 1.25), (x, yR + 0.1, 0.8), (x, yR + 0.1, 0.05)], 0.013, 8, 'chrome', 'details')
            for z in (0.12, 0.35, 0.58):
                tube(M, [(0.72, yR + 0.1, z), (1.02, yR + 0.1, z)], 0.013, 8, 'chrome', 'details')
        # outboard
        yo = yR + 0.22
        pod(M, [(yo - 0.22, 1.12, 0.13, 0.2, 0.2, 0.55), (yo - 0.08, 1.15, 0.19, 0.27, 0.26, 0.5), (yo + 0.14, 1.16, 0.195, 0.28, 0.27, 0.5), (yo + 0.3, 1.11, 0.15, 0.19, 0.22, 0.6)], (lambda t, a: 'chrome' if 335 < a or a < 12 or 168 < a < 205 else 'trim') if not lo else 'trim', 'details', n=26, steps=4, cap=(0.6, 0.4))
        pod(M, [(yo + 0.03, 0.9, 0.11, 0.12, 0.05, 0.6), (yo + 0.04, 0.6, 0.075, 0.12, 0.09, 0.8), (yo + 0.07, 0.25, 0.05, 0.12, 0.09, 0.9), (yo + 0.1, 0.0, 0.04, 0.1, 0.09, 0.9)], 'trim', 'details', n=14, steps=2, along=True)
    assemble(key, root, Mh, Ml, None)
    E(root, 'seat_D', (-0.75, 0.45, 1.25))
    E(root, 'seat_P', (0.85, -1.6, 1.12))
    E(root, 'seat_RL', (0.85, 1.2, 1.12))
    E(root, 'seat_RR', (0, 2.6, 1.12))
    E(root, 'lamp_head_L', (0.0, yF + 0.3, 0.95))
    E(root, 'lamp_tail_L', (0.0, yR, 1.3))
    return root
