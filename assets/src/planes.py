# The two small planes (assets/models/planes.glb, src/planes.js): 'cessna' (a four-seat high-wing trainer: 8.3 m long, 11 m
# span, 2.72 m high, strut-braced, tricycle gear with wheel pants, a blue cheatline) and 'cropduster' (a big turboprop
# spray plane: 10.2 m, 15.85 m span, low wing, tail-dragger, the cockpit up behind the hopper, chrome yellow). Original
# liveries. Each root holds <plane>_hi, <plane>_lo and the propeller <plane>_prop, pivoting on its hub. Nose toward
# Blender -Y (three +z), wheels on z = 0. planes.js uses the materials as they are (pl_*).
# Run: TAT_ROOT=$PWD/ blender -b -P assets/src/planes.py, then fix-zfight.mjs and pack-glb.mjs.
import math, os
_R = os.environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/') + 'assets/src/'
exec(open(_R + 'cars.py').read().split('# ---------------------------------------------------------------- build + export')[0], globals())
exec(open(_R + 'wings.py').read(), globals())
lin = lambda h: tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5))
reset()
make_mats()
MAT.update({
    'pl_white': mat('pl_white', lin('#c4c6c4'), 0.32, 0.0), 'pl_blue': mat('pl_blue', lin('#1f4e9a'), 0.28, 0.0),
    'pl_yellow': mat('pl_yellow', lin('#d29e16'), 0.36, 0.0), 'pl_black': mat('pl_black', lin('#161616'), 0.75),
    'pl_dark': mat('pl_dark', lin('#2e3134'), 0.7), 'pl_metal': mat('pl_metal', lin('#b4b8bc'), 0.28, 0.9),
    'pl_glass': mat('pl_glass', lin('#22303a'), 0.05, 0.1, alpha=0.42), 'pl_seat': mat('pl_seat', lin('#5a4a3a'), 0.85),
    'pl_red': mat('pl_red', (0.7, 0.02, 0.02), 0.2), 'pl_green': mat('pl_green', (0.02, 0.5, 0.08), 0.2), 'pl_lamp': mat('pl_lamp', (0.9, 0.9, 0.85), 0.1),
})
V = Vector


def quick_seat(M, x, y, z, w=0.46, m='pl_seat'):
    rbox(M, (x, y, z), (w, 0.46, 0.14), RU, m, 'body', seg=(4, 3), e=0.4)
    rbox(M, (x, y + 0.27, z + 0.36), (w, 0.68, 0.12), (V((1, 0, 0)), V((0, 0.16, 0.99)), V((0, -0.99, 0.16))), m, 'body', seg=(4, 3), e=0.4)


def nav(M, p, m, r=0.045):
    if not M.lo:
        rbox(M, p, (r, r * 2.4, r), RU, m, 'body', seg=(3, 3), e=0.8)


def cessna(M):
    st = [dict(y=-4.06, w=0.33, zb=1.02, zs=1.4, zw=1.44, zt=1.56), dict(y=-3.95, w=0.47, zb=0.9, zs=1.45, zw=1.52, zt=1.68), dict(y=-3.4, w=0.55, zb=0.8, zs=1.52, zw=1.6, zt=1.8),
          dict(y=-2.2, w=0.57, zb=0.75, zs=1.68, zw=1.76, zt=1.93), dict(y=-1.62, w=0.58, zb=0.74, zs=1.7, zw=2.38, zt=2.6, ww=0.5), dict(y=-0.42, w=0.58, zb=0.75, zs=1.7, zw=2.38, zt=2.6, ww=0.5),
          dict(y=0.42, w=0.56, zb=0.8, zs=1.72, zw=2.32, zt=2.56, ww=0.48), dict(y=1.15, w=0.46, zb=0.93, zs=1.72, zw=1.95, zt=2.16, ww=0.42), dict(y=2.5, w=0.27, zb=1.2, zs=1.68, zw=1.76, zt=1.92), dict(y=4.0, w=0.07, zb=1.5, zs=1.68, zw=1.7, zt=1.76)]
    def m(t, j):
        if 3 < t < 4 and j >= 8:
            return 'pl_glass'  # windscreen
        if (4 < t < 6 or 6 < t < 7) and j == 7 + 1:
            return 'pl_glass'
        if 6 < t < 7 and j > 8:
            return 'pl_glass'  # the back window
        return 'pl_blue' if j == 5 or (t > 7 and j in (5, 6)) else 'pl_white'
    F = Fuse(M, st, lambda t, j: m(t, j + 1 if j >= 7 else j), stripe=(0.56, 0.72), steps=4, caps=('pl_white', 'pl_white'), breaks=(3, 4))
    W = [((0, -2.02, 2.63), (0, -0.4, 2.62), 0.2), ((2.6, -2.02, 2.66), (2.6, -0.4, 2.64), 0.2), ((5.4, -1.85, 2.72), (5.4, -0.72, 2.72), 0.13)]
    H = [((0.03, 2.98, 1.64), (0.03, 4.02, 1.62), 0.1), ((1.7, 3.2, 1.64), (1.7, 3.98, 1.62), 0.06)]
    for sx in ((1,) if not M.lo else (1, -1)):
        A = lambda secs: [(V((sx * a[0], *a[1:])), V((sx * b[0], *b[1:])), h) for a, b, h in secs]
        with_ = M.sides() if not M.lo else (1,)
        for _ in with_:
            f = Foil(M, A(W), lambda t, x: 'pl_blue' if t > 0.93 else 'pl_white', tip=0.7)
            g = Foil(M, A(H), 'pl_white', sym=True, tip=0.6)
            f.line(M, (0.28, 0.72), (1.0, 0.72))
            f.line(M, (1.05, 0.74), (1.93, 0.74))
            for t in (0.28, 1.02, 1.93):
                f.line(M, (t, 0.72), (t, 1.0))
            g.line(M, (0.1, 0.58), (0.97, 0.58))
            strut = Foil(M, A([((0.55, -1.12, 0.98), (0.55, -0.98, 0.98), 0.045), ((2.62, -1.42, 2.58), (2.62, -1.28, 2.58), 0.045)]), 'pl_white', up=(0.6 * sx, 0, -0.8), sym=True, tip=0.0)
            # spring steel legs, wheels in pants
            tube(M, [(sx * 0.4, -0.55, 0.82), (sx * 0.72, -0.53, 0.72), (sx * 1.22, -0.5, 0.36)], 0.035, 8 if not M.lo else 4, 'pl_white', 'body')
            tyre(M, (sx * 1.29, -0.5, 0.27), 0.27, 0.15, 'pl_metal', n=22)
            pod(M, [(-0.98, 0.33, 0.07, 0.07, 0.09, 0.9), (-0.75, 0.34, 0.115, 0.16, 0.16, 0.8), (-0.45, 0.34, 0.12, 0.2, 0.16, 0.75), (-0.1, 0.36, 0.08, 0.13, 0.1, 0.85), (0.18, 0.4, 0.025, 0.03, 0.03, 1)], (lambda t, a: 'pl_blue' if 20 < a < 60 or 120 < a < 160 else 'pl_white'), 'body', n=22, steps=4, cx=1.29 * sx)
    # fin with a long dorsal fillet, rudder
    fin = Foil(M, [((0, 1.9, 1.86), (0, 4.08, 1.66), 0.05), ((0, 2.95, 1.98), (0, 4.12, 1.95), 0.1), ((0, 3.5, 2.72), (0, 4.2, 2.72), 0.07)], lambda t, x: 'pl_blue' if t > 0.72 else 'pl_white', up=(1, 0, 0), sym=True)
    fin.line(M, (1.0, 0.62), (1.95, 0.46))
    # nose gear
    tube(M, [(0, -3.25, 0.85), (0, -3.32, 0.27)], 0.035, 8, 'pl_metal', 'body')
    tyre(M, (0, -3.32, 0.23), 0.23, 0.13, 'pl_metal', both=False, n=22)
    pod(M, [(-3.72, 0.29, 0.06, 0.06, 0.07, 0.9), (-3.55, 0.3, 0.1, 0.14, 0.13, 0.8), (-3.28, 0.3, 0.105, 0.18, 0.13, 0.75), (-2.98, 0.32, 0.07, 0.12, 0.09, 0.85), (-2.75, 0.35, 0.02, 0.03, 0.03, 1)], (lambda t, a: 'pl_blue' if 20 < a < 60 or 120 < a < 160 else 'pl_white'), 'body', n=22, steps=4)
    if M.lo:
        return
    for sx in M.sides():
        # cowl intakes, landing light, exhaust, cabin door, windows' posts, wing lights
        rbox(M, (0.2, -4.065, 1.42), (0.2, 0.13, 0.03), RF, 'pl_black', 'body', seg=(5, 4), e=0.6)
        nav(M, (5.5, -1.75, 2.72), 'pl_lamp')
        for t in (4.02, 4.98, 5.98):
            r = F.ring(t)
            tube(M, [r[7] + V((0.004, 0, -0.02)), r[8] + V((0.004, 0, 0.02))], 0.026, 7, 'pl_white', 'body')
        for r in (F.ring(4.02), F.ring(4.98)):  # the door
            e = V((0, 0.006, 0))
            ring = [r[k] + V((0.003, 0, 0)) for k in (4, 5, 6, 7)]
            for p, q in zip(ring, ring[1:]):
                M.nface([(c, (1, 0, 0)) for c in (p - e, q - e, q + e, p + e)], 'pl_dark', 'body')
        rbox(M, F.ring(4.85)[6] + V((0.012, 0, 0.1)), (0.13, 0.03, 0.03), RX(1), 'pl_metal', 'body', seg=(3, 2), e=0.5)
        quick_seat(M, 0.26, -1.05, 1.1)
        quick_seat(M, 0.26, -0.02, 1.12)
        tube(M, [(0.26, -1.62, 1.42), (0.26, -1.42, 1.46)], 0.018, 8, 'pl_black', 'body')  # yokes
        tube(M, [(0.14, -1.42, 1.55), (0.16, -1.41, 1.44), (0.26, -1.41, 1.42), (0.36, -1.41, 1.44), (0.38, -1.42, 1.55)], 0.014, 8, 'pl_black', 'body')
        tube(M, [(0.32, -2.05, 1.95), (0.34, -1.72, 2.42)], 0.012, 6, 'pl_white', 'body')
    rbox(M, (0, -1.78, 1.52), (0.96, 0.42, 0.18), RB, 'pl_black', 'body', seg=(6, 3), e=0.3)  # the panel, its dials
    for k in range(6):
        for z in (1.45, 1.6):
            spin(M, (-0.35 + k * 0.14, -1.688, z), (0, 1, 0), [(0, 0.052), (0.006, 0.05), (0.006, 0.042), (0.002, 0)], 14, ['pl_metal', 'pl_metal', 'pl_dark'], 'body', both=False)
    skin(M, [[(x, y, 0.86) for x in (-0.5, 0, 0.5)] for y in (-2.2, -0.5, 1.0)], 'pl_dark', 'body', out=(0, 0, 1))
    skin(M, [[(x, y, z) for x in (-0.42, 0, 0.42)] for y, z in ((1.12, 0.95), (1.16, 1.95))], 'pl_seat', 'body', out=(0, -1, 0))
    nav(M, (0, 4.24, 2.45), 'pl_lamp')
    beacon(M, (0, 3.85, 2.8), 0.035, 'pl_red', 'body')
    tube(M, [(0.22, -3.0, 0.78), (0.24, -2.85, 0.66), (0.26, -2.6, 0.62)], 0.032, 10, 'pl_metal', 'body')
    for t in (1.0, 3.0):
        ring_line(M, F, t, 0.008)
    tube(M, [(0, 1.3, 2.2), (0, 1.45, 2.55)], 0.007, 5, 'pl_white', 'body')
    tube(M, [(0, -0.6, 2.74), (0, -0.5, 2.98)], 0.007, 5, 'pl_white', 'body')


def cessna_prop(M):
    spin(M, (0, 0, 0), (0, -1, 0), [(-0.12, 0.15), (-0.02, 0.15), (0.06, 0.125), (0.14, 0.075), (0.19, 0.0)], 22, ['pl_white', 'pl_white', 'pl_blue', 'pl_blue'], 'body', both=False)
    prop_blades(M, 2, 0.1, 0.95, 0.15)


def duster(M):
    st = [dict(y=-4.92, w=0.27, zb=1.5, zs=1.86, zw=1.92, zt=2.06, e=0.85), dict(y=-4.7, w=0.4, zb=1.32, zs=1.9, zw=2.0, zt=2.2, e=0.8), dict(y=-3.7, w=0.5, zb=1.08, zs=1.95, zw=2.1, zt=2.36), dict(y=-2.6, w=0.56, zb=0.98, zs=2.0, zw=2.2, zt=2.5),
          dict(y=-1.32, w=0.55, zb=0.96, zs=2.1, zw=2.28, zt=2.5), dict(y=-0.92, w=0.52, zb=0.96, zs=2.16, zw=2.78, zt=3.0, ww=0.4), dict(y=0.32, w=0.48, zb=0.97, zs=2.12, zw=2.76, zt=2.98, ww=0.38), dict(y=1.3, w=0.4, zb=0.98, zs=1.95, zw=2.1, zt=2.3), dict(y=3.0, w=0.24, zb=1.0, zs=1.55, zw=1.62, zt=1.76), dict(y=4.95, w=0.07, zb=1.03, zs=1.26, zw=1.28, zt=1.32)]
    def m(t, j):
        if 4 < t < 5 and j >= 7:
            return 'pl_glass'
        if 5 < t < 6 and j == 7:
            return 'pl_glass'
        if t < 4 and j > 9:
            return 'pl_black'  # anti-glare
        return 'pl_black' if j == 5 else 'pl_yellow'
    F = Fuse(M, st, m, stripe=(0.6, 0.72), steps=4, caps=('pl_yellow', 'pl_yellow'), breaks=(4, 5, 6))
    W = [((0, -2.95, 1.16), (0, -0.95, 1.14), 0.34), ((3.2, -2.9, 1.24), (3.2, -0.98, 1.22), 0.3), ((7.85, -2.75, 1.42), (7.85, -1.1, 1.42), 0.16)]
    H = [((0.02, 4.0, 1.34), (0.02, 5.05, 1.32), 0.12), ((2.3, 4.22, 1.36), (2.3, 4.98, 1.34), 0.07)]
    for sx in ((1,) if not M.lo else (1, -1)):
        A = lambda secs: [(V((sx * a[0], *a[1:])), V((sx * b[0], *b[1:])), h) for a, b, h in secs]
        for _ in (M.sides() if not M.lo else (1,)):
            f = Foil(M, A(W), lambda t, x: 'pl_black' if t > 0.96 else 'pl_yellow', tip=0.5)
            g = Foil(M, A(H), 'pl_yellow', sym=True)
            f.line(M, (0.2, 0.7), (1.0, 0.72))
            f.line(M, (1.05, 0.74), (1.95, 0.74))
            for t in (0.2, 1.02, 1.95):
                f.line(M, (t, 0.72), (t, 1.0))
            g.line(M, (0.06, 0.56), (0.97, 0.56))
            Foil(M, A([((0.03, 4.15, 2.35), (0.03, 4.25, 2.35), 0.03), ((1.5, 4.4, 1.38), (1.5, 4.5, 1.38), 0.03)]), 'pl_yellow', up=(0.55 * sx, 0, 0.83), sym=True, tip=0)
            # spring legs, big soft tyres
            tube(M, [(sx * 0.42, -2.55, 1.06), (sx * 0.8, -2.5, 0.92), (sx * 1.34, -2.42, 0.47)], 0.06, 10 if not M.lo else 4, 'pl_yellow', 'body')
            tyre(M, (sx * 1.47, -2.42, 0.42), 0.42, 0.24, 'pl_metal')
            # spray booms behind the wing
            tube(M, [(sx * 0.55, -0.72, 0.98), (sx * 6.9, -0.82, 1.2)], 0.028, 8 if not M.lo else 3, 'pl_metal', 'body')
            if M.lo:
                tube(M, [(sx * 0.47, -4.2, 1.6), (sx * 0.62, -3.75, 1.55)], 0.11, 5, 'pl_metal', 'body')
    fin = Foil(M, [((0, 2.9, 1.7), (0, 5.15, 1.15), 0.05), ((0, 3.75, 1.9), (0, 5.22, 1.6), 0.13), ((0, 4.4, 3.0), (0, 5.3, 3.0), 0.08)], lambda t, x: 'pl_black' if 0.72 < t < 0.8 else 'pl_yellow', up=(1, 0, 0), sym=True)
    fin.line(M, (0.9, 0.62), (1.95, 0.5))
    tube(M, [(0, 4.55, 1.05), (0, 4.95, 0.42), (0, 5.02, 0.18)], 0.035, 8, 'pl_metal', 'body')
    tyre(M, (0, 5.02, 0.16), 0.16, 0.1, 'pl_metal', both=False, n=18)
    if M.lo:
        return
    for sx in M.sides():
        # turboprop: chin inlet, two fat exhaust stacks a side, louvres
        tube(M, [(0.42, -4.35, 1.72), (0.56, -4.2, 1.7), (0.63, -3.8, 1.64)], 0.1, 16, 'pl_metal', 'body')
        spin(M, (0.633, -3.79, 1.639), (0.15, 0.98, -0.12), [(0.0, 0.085), (-0.05, 0.08), (-0.05, 0.0)], 16, ['pl_black'] * 2, 'body')
        for k in range(5):
            chamfer(M, F.ring(2.0)[6] + V((0.0, 0.16 + k * 0.1, 0.02)), (0.05, 0.2, 0.03), RX(1), 'pl_dark', 'body', 0.008)
        for k in range(17):  # nozzles, hangers
            x = 0.9 + k * 0.36
            y, z = lerp(-0.72, -0.82, (x - 0.55) / 6.35), lerp(0.98, 1.2, (x - 0.55) / 6.35)
            cyl(M, (x, y, z), (x, y + 0.05, z - 0.09), 0.013, 7, 'pl_black', 'body')
        for x in (1.6, 3.3, 5.0, 6.6):
            y, z = lerp(-0.72, -0.82, (x - 0.55) / 6.35), lerp(0.98, 1.2, (x - 0.55) / 6.35)
            tube(M, [(x, y, z), (x, y - 0.35, z + 0.08)], 0.013, 6, 'pl_metal', 'body')
        nav(M, (7.95, -2.6, 1.42), 'pl_lamp')
        rbox(M, (3.6, -2.93, 1.25), (0.2, 0.14, 0.05), RF, 'pl_lamp', 'body', seg=(4, 3), e=0.5)
        for t in (5.0, 6.0):  # canopy posts, roll frame
            r = F.ring(t)
            tube(M, [r[7] + V((0.003, 0, -0.02)), r[8], r[9], r[10], r[11], r[12]], 0.026, 7, 'pl_yellow', 'body')
        tube(M, [(0.3, -0.62, 2.22), (0.28, -0.42, 2.2)], 0.01, 6, 'pl_black', 'body')
        tube(M, [(0.5, -2.0, 2.42), (0.5, -1.4, 2.5), (0.42, -1.05, 2.62)], 0.011, 6, 'pl_metal', 'body')
        for z in (1.35, 1.62):  # steps up to the cockpit
            tube(M, [(0.5, 0.42, z), (0.6, 0.42, z), (0.6, 0.66, z), (0.48, 0.66, z)], 0.012, 6, 'pl_metal', 'body')
    quick_seat(M, 0, -0.18, 1.98, 0.5)
    rbox(M, (0, -0.98, 2.3), (0.7, 0.3, 0.16), RB, 'pl_black', 'body', seg=(6, 3), e=0.3)
    for k in range(4):
        spin(M, (-0.22 + k * 0.147, -0.898, 2.33), (0, 1, 0), [(0, 0.05), (0.006, 0.048), (0.006, 0.04), (0.002, 0)], 14, ['pl_metal', 'pl_metal', 'pl_dark'], 'body', both=False)
    tube(M, [(0, -0.6, 1.75), (0, -0.56, 2.12)], 0.016, 8, 'pl_black', 'body')
    skin(M, [[(x, y, 1.8) for x in (-0.4, 0, 0.4)] for y in (-1.2, 0.3)], 'pl_dark', 'body', out=(0, 0, 1))
    skin(M, [[(x, 0.33, z) for x in (-0.33, 0, 0.33)] for z in (1.8, 2.74)], 'pl_dark', 'body', out=(0, -1, 0))
    rbox(M, (0, -4.98, 1.62), (0.3, 0.13, 0.08), RF, 'pl_black', 'body', seg=(5, 3), e=0.6)
    chamfer(M, (0, -2.1, 2.515), (0.5, 0.62, 0.05), RU, 'pl_dark', 'body', 0.015)  # the hopper's lid
    pod(M, [(-1.5, 0.95, 0.12, 0.05, 0.14, 0.7), (-1.1, 0.93, 0.13, 0.05, 0.16, 0.6), (-0.8, 0.93, 0.1, 0.05, 0.1, 0.7)], 'pl_metal', 'body', n=16, steps=2)
    beacon(M, (0, 4.8, 3.06), 0.04, 'pl_red', 'body')
    for t in (1.0, 2.0, 4.0):
        ring_line(M, F, t, 0.01, j1=9)


def duster_prop(M):
    spin(M, (0, 0, 0), (0, -1, 0), [(-0.12, 0.24), (0.02, 0.24), (0.14, 0.2), (0.27, 0.12), (0.34, 0.0)], 24, ['pl_metal'] * 4, 'body', both=False)
    prop_blades(M, 3, 0.15, 1.35, 0.23, th=0.05, tip='pl_yellow')


roots, stats = [], {}
for name, body, prop, hub in (('cessna', cessna, cessna_prop, (0, -4.2, 1.3)), ('cropduster', duster, duster_prop, (0, -5.05, 1.8))):
    root = bpy.data.objects.new(name, None)
    link(root)
    for lod in (False, True):
        M = Mesh(lod)
        body(M)
        o = out_obj(M, name + ('_lo' if lod else '_hi'), parent=root)
        stats[o.name] = tris(o)
    P = Mesh()
    prop(P)
    o = out_obj(P, name + '_prop', parent=root, at=hub)
    stats[o.name] = tris(o)
    roots.append(root)
print('PLANES', stats, export_glb('planes', roots))
