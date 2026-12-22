# E-bike and bike-share dock: a step-through city e-bike (battery on the down tube, rear hub motor,
# front basket, rack, fenders, lights) plus the "Arnett Bike" docking station, in assets/models/ebike.glb.
# Kept out of cars.py so the car models can be rebuilt on their own. src/ebikemodel.js reads it.
#   car_ebike: root empty with children body (frame, paint), crank (chainring + arms + pedals, spins
#              round its origin at the bottom bracket), empties w_F, w_R (axles, z = wheel radius),
#              seat_D (saddle top), bb (bottom bracket), grip_L / grip_R, lamp_head_L, lamp_tail_L
#   ebike_wheel: one bicycle wheel (axle along X, origin at the hub), cloned for both wheels
#   ebike_dock: the docking station: a kiosk at +X and a rail of 5 posts; bikes stand at x = -1.5 .. 1.5,
#               y = 0, facing -Y with their front wheels in the posts
# Blender axes: Z up, the bike faces -Y, its left side is +X. Metres.
# Material names the game recognises: paint (bike colour), paint2, trim, chrome, tire, rim, lamp_head,
# lamp_tail, interior; the dock keeps its own colours (dock_*).
# Built with cars.py's toolkit and wings.py (cars.py runs up to its build section first).
# Run: TAT_ROOT=$PWD/ blender -b -P assets/src/ebike.py   (from the repo root)
import math, os
_R = os.environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/') + 'assets/src/'
exec(open(_R + 'cars.py').read().split('# ---------------------------------------------------------------- build + export')[0], globals())
exec(open(_R + 'wings.py').read(), globals())
V = Vector
reset()
MAT.update({
    'paint': mat('paint', (0.1, 0.35, 0.75), 0.3, 0.4),
    'paint2': mat('paint2', (0.06, 0.06, 0.07), 0.4, 0.2),
    'trim': mat('trim', (0.04, 0.04, 0.045), 0.6),
    'chrome': mat('chrome', (0.8, 0.8, 0.82), 0.15, 1.0),
    'tire': mat('tire', (0.03, 0.03, 0.03), 0.9),
    'rim': mat('rim', (0.55, 0.56, 0.58), 0.3, 0.9),
    'lamp_head': mat('lamp_head', (0.9, 0.9, 0.85), 0.1),
    'lamp_tail': mat('lamp_tail', (0.6, 0.02, 0.02), 0.2),
    'interior': mat('interior', (0.12, 0.11, 0.1), 0.85),
    'dock_paint': mat('dock_paint', (0.07, 0.33, 0.72), 0.35, 0.3),
    'dock_metal': mat('dock_metal', (0.42, 0.44, 0.46), 0.35, 0.8),
    'dock_screen': mat('dock_screen', (0.05, 0.08, 0.1), 0.1, 0.3),
    'dock_white': mat('dock_white', (0.88, 0.88, 0.86), 0.5),
    'dock_concrete': mat('dock_concrete', (0.45, 0.44, 0.41), 0.9),
})

R = 0.35          # wheel radius (27.5" with tyre)
YF, YR = -0.58, 0.54   # axles
BB = (0, 0.04, 0.29)
BY, BZ = -0.66, 0.84  # the basket


def oval(M, pts, m, part='body', n=14):
    """a frame tube that changes section along its way: pts = [(point, half width x, half depth)]"""
    P = [V(p) for p, _, _ in pts]
    K = (len(pts) - 1) * 4
    rows = []
    at = lambda t: V([curve([(i, p[a]) for i, p in enumerate(P)], t) for a in range(3)])
    for i in range(K + 1):
        t = i / 4
        d = (at(min(len(P) - 1, t + 0.05)) - at(max(0, t - 0.05))).normalized()
        u = V((1, 0, 0))
        v = d.cross(u).normalized()
        a, b = (curve([(k, q[j]) for k, q in enumerate(pts)], t) for j in (1, 2))
        rows.append([at(t) + u * (math.cos(2 * math.pi * k / n) * a) + v * (math.sin(2 * math.pi * k / n) * b) for k in range(n)])
    skin(M, rows, m, part, close=True)


def fender(M, y, z, r, a0, a1, w, m='paint'):
    """a mudguard: a thin crowned strip round the axle, angles from +Y toward +Z"""
    rows = []
    for i in range(19):
        a = math.radians(lerp(a0, a1, i / 18))
        k = min(1, min(i, 18 - i) / 1.5 + 0.55)
        rows.append([(x * w * k, y + math.cos(a) * (r + h), z + math.sin(a) * (r + h)) for x, h in ((-0.5, -0.014), (-0.36, 0.002), (0, 0.008), (0.36, 0.002), (0.5, -0.014))])
    skin(M, rows, m, 'body', out=lambda p: V((0, p.y - y, p.z - z)))
    skin(M, [[V(p) - (V(p) - V((0, y, z))).normalized() * 0.003 for p in q] for q in rows], 'trim', 'body', out=lambda p: V((0, y - p.y, z - p.z)))


def bike(M):
    b = 'body'
    # one swooping main tube from the head down to the cranks, the battery built into it; seat tube, slim stays
    oval(M, [((0, -0.445, 0.70), 0.028, 0.04), ((0, -0.36, 0.55), 0.036, 0.055), ((0, -0.2, 0.36), 0.04, 0.055), ((0, -0.05, 0.285), 0.038, 0.042), ((0, 0.05, 0.29), 0.032, 0.036)], 'paint')
    spin(M, (0, -0.43, 0.6), (0, -0.164, 0.986), [(-0.03, 0.03), (-0.01, 0.036), (0.24, 0.032), (0.262, 0.036), (0.275, 0.028)], 16, ['trim', 'paint', 'trim', 'trim'], b, both=False)
    oval(M, [((0, 0.045, 0.3), 0.03, 0.03), ((0, 0.12, 0.55), 0.021, 0.027), ((0, 0.2, 0.82), 0.019, 0.02)], 'paint')
    spin(M, (0, 0.192, 0.8), (0, 0.285, 0.958), [(-0.01, 0.022), (0, 0.027), (0.035, 0.027), (0.04, 0.018)], 14, ['trim'] * 3, b, both=False)
    for sx in M.sides():
        tube(M, [(0.026, 0.075, 0.3), (0.05, 0.2, 0.315), (0.066, YR, R)], 0.013, 9, 'paint', b)
        tube(M, [(0.016, 0.17, 0.73), (0.045, 0.27, 0.62), (0.066, YR, R)], 0.01, 9, 'paint', b)
        tube(M, [(0.028, -0.425, 0.62), (0.05, -0.45, 0.56), (0.055, YF + 0.02, 0.38), (0.055, YF, R)], 0.0165, 10, 'paint', b)
        cuboid(M, (0.06, YR, R), (0.012, 0.07, 0.05), 'trim', b, 0.004)
        spin(M, (0.07, YR, R), (1, 0, 0), [(0, 0.013), (0.012, 0.012), (0.018, 0)], 8, ['chrome'] * 2, b)
        spin(M, (0.068, YF, R), (1, 0, 0), [(0, 0.013), (0.012, 0.012), (0.018, 0)], 8, ['chrome'] * 2, b)
        # the bars sweep back to shaped grips, brake levers and cables
        tube(M, [(0, -0.4, 1.03), (0.07, -0.402, 1.032), (0.2, -0.38, 1.042), (0.3, -0.333, 1.04)], 0.0115, 9, 'trim', b)
        spin(M, (0.243, -0.362, 1.0415), (0.9, 0.43, 0), [(0, 0.012), (0.001, 0.02), (0.006, 0.0165), (0.05, 0.018), (0.09, 0.0165), (0.097, 0.012), (0.098, 0)], 12, ['interior'] * 6, b)
        cuboid(M, (0.205, -0.39, 1.036), (0.03, 0.03, 0.03), 'trim', b, 0.006)
        tube(M, [(0.215, -0.41, 1.034), (0.25, -0.425, 1.028), (0.31, -0.39, 1.022)], 0.0055, 7, 'chrome', b)
        tube(M, [(0.19, -0.4, 1.034), (0.1, -0.49, 1.03), (0.03, -0.49, 0.93), (0.02, -0.47, 0.74)], 0.004, 5, 'trim', b)
        # rack rails and struts, stays of the mudguards
        tube(M, [(0.05, 0.24, 0.765), (0.065, 0.42, 0.765), (0.065, 0.74, 0.765), (0.04, 0.775, 0.765), (0, 0.78, 0.765)], 0.008, 8, 'trim', b)
        tube(M, [(0.065, 0.72, 0.765), (0.07, YR + 0.01, R + 0.03)], 0.0065, 6, 'trim', b)
        tube(M, [(0.034, 0.885, 0.52), (0.066, YR, R)], 0.0035, 5, 'trim', b)
        tube(M, [(0.034, -0.245, 0.55), (0.057, YF, R)], 0.0035, 5, 'trim', b)
        # the basket: a wire net between two rims, a moulded floor
        w0, w1, d0, d1, h = 0.13, 0.17, 0.095, 0.13, 0.17
        P = lambda u, k: V((lerp(w0, w1, k) * u[0], BY + lerp(d0, d1, k) * u[1], BZ + h * k))
        for k, r in ((0, 0.0055), (1, 0.0075), (0.36, 0.003), (0.68, 0.003)):
            tube(M, [P((0, -1), k), P((0.8, -1), k), P((1, -0.8), k), P((1, 0.8), k), P((0.8, 1), k), P((0, 1), k)], r, 6 if r > 0.004 else 4, 'trim', b)
        for u in [(x, s) for x in (0.0, 0.2, 0.4, 0.6, 0.8) for s in (-1, 1)] + [(1, y) for y in (-0.75, -0.45, -0.15, 0.15, 0.45, 0.75)]:
            cyl(M, P(u, 0), P(u, 1), 0.0026, 4, 'trim', b, caps=False)
    # battery pack with its lock, key and charge lights; the hub motor
    pod(M, [(-0.335, 0.505, 0.012, 0.02, 0.02, 0.7), (-0.32, 0.51, 0.037, 0.03, 0.03, 0.4), (-0.17, 0.36, 0.041, 0.032, 0.03, 0.4), (-0.15, 0.345, 0.012, 0.02, 0.02, 0.7)], 'paint2', b, n=16, steps=2, along=True)
    for i in range(4):
        cuboid(M, (0.043, -0.27 + i * 0.012, 0.462 - i * 0.012), (0.004, 0.007, 0.007), 'lamp_head', b, 0.001)
    spin(M, (0, YR, R), (1, 0, 0), [(-0.05, 0.02), (-0.045, 0.05), (-0.032, 0.076), (-0.02, 0.082), (0.02, 0.082), (0.032, 0.076), (0.045, 0.05), (0.05, 0.02)], 22, ['paint2'] * 7, b, both=False)
    # seatpost, a sprung city saddle
    cyl(M, (0, 0.2, 0.82), (0, 0.23, 0.92), 0.0135, 12, 'chrome', b)
    rows = []
    for y, w, z, h in ((0.1, 0.018, 0.948, 0.012), (0.115, 0.027, 0.952, 0.02), (0.17, 0.034, 0.957, 0.026), (0.23, 0.055, 0.96, 0.032), (0.29, 0.088, 0.964, 0.036), (0.34, 0.095, 0.968, 0.036), (0.368, 0.078, 0.964, 0.028), (0.38, 0.03, 0.955, 0.012)):
        rows.append([(math.cos(a) * w, y, z + (math.sin(a) * h * 0.45 if a < math.pi else math.sin(a) * h)) for a in [2 * math.pi * k / 16 for k in range(16)]])
    skin(M, rows, lambda i, j: 'interior' if j < 8 else 'trim', b, close=True, cut=(0, 8))
    for r in (rows[0], rows[-1]):
        M.face([M.vert(p) for p in r], 'trim', b)
    for x in (-0.05, 0.05):  # springs
        spin(M, (x, 0.32, 0.9), (0, 0, 1), [(k * 0.007, 0.012 + 0.004 * (k % 2)) for k in range(8)], 9, ['chrome'] * 7, b, both=False)
        tube(M, [(x * 0.5, 0.14, 0.935), (x * 0.5, 0.24, 0.915), (x, 0.32, 0.9)], 0.004, 5, 'chrome', b)
    # stem, display, bell
    tube(M, [(0, -0.47, 0.86), (0, -0.462, 0.99), (0, -0.44, 1.022), (0, -0.4, 1.03)], 0.0155, 12, 'trim', b)
    cuboid(M, (0.065, -0.408, 1.062), (0.062, 0.042, 0.02), 'paint2', b, 0.006, (V((1, 0, 0)), V((0, 0.85, 0.5)), V((0, -0.5, 0.85))))
    spin(M, (-0.12, -0.394, 1.048), (0, 0, 1), [(0, 0.021), (0.01, 0.021), (0.02, 0.016), (0.026, 0.006), (0.027, 0)], 14, ['chrome'] * 4, b, both=False)
    cuboid(M, (0, BY, BZ), (0.25, 0.18, 0.008), 'trim', b, 0.003)
    tube(M, [(0, -0.6, BZ - 0.01), (0, -0.52, 0.81), (0, -0.462, 0.78)], 0.012, 8, 'trim', b)
    for y in (0.4, 0.52, 0.64):
        tube(M, [(-0.065, y, 0.765), (0.065, y, 0.765)], 0.006, 6, 'trim', b)
    skin(M, [[(x, y, 0.775) for x in (-0.05, 0.05)] for y in (0.36, 0.73)], 'trim', b, out=(0, 0, 1))
    fender(M, YF, R, R + 0.03, 22, 152, 0.072)
    fender(M, YR, R, R + 0.03, 14, 168, 0.076)
    # chain in its guard on the right, kickstand along the left stay
    pod(M, [(-0.085, 0.292, 0.007, 0.05, 0.06, 0.7), (-0.02, 0.292, 0.008, 0.105, 0.105, 0.8), (0.06, 0.295, 0.008, 0.108, 0.108, 0.8), (0.16, 0.31, 0.008, 0.085, 0.085, 0.7), (0.4, 0.335, 0.008, 0.062, 0.058, 0.7), (0.5, 0.345, 0.006, 0.04, 0.035, 0.8)], 'paint', b, n=18, steps=3, cx=-0.072)
    tube(M, [(0.05, 0.13, 0.275), (0.062, 0.2, 0.245), (0.075, 0.38, 0.2)], 0.0085, 7, 'trim', b)
    # lamps: a round head lamp under the basket's lip in its shell, a slim tail lamp on the rack; reflector
    c = V((0, -0.8, 0.88))
    spin(M, c, (0, -1, 0), [(-0.035, 0.0), (-0.034, 0.018), (-0.01, 0.036), (0.03, 0.038), (0.034, 0.033), (0.026, 0.031)], 18, ['trim'] * 5, b, both=False)
    spin(M, c, (0, -1, 0), [(0.026, 0.031), (0.036, 0.02), (0.04, 0)], 18, ['lamp_head'] * 2, b, both=False)
    rbox(M, (0, 0.784, 0.76), (0.08, 0.034, 0.026), RB, 'lamp_tail', b, seg=(5, 3), e=0.5)
    cuboid(M, (0, -0.483, 0.76), (0.026, 0.006, 0.05), 'chrome', b, 0.002)


def crank(M):
    b = 'body'
    # a toothed ring on a spider, two tapered arms, pedals with grip pads
    n = 34
    for r0, r1, x0, x1 in ((0.078, 0.094, -0.066, -0.062),):
        q = [(math.cos(2 * math.pi * (k + f) / n) * r, math.sin(2 * math.pi * (k + f) / n) * r) for k in range(n) for f, r in ((0.0, r1 - 0.004), (0.3, r1 + 0.003), (0.55, r1 + 0.003))]
        L = len(q)
        for sg, x in ((-1, x0), (1, x1)):
            for k in range(L):
                (c0, s0), (c1, s1) = q[k], q[(k + 1) % L]
                f = r0 / r1
                M.nface([((x, c * g, s * g), (sg, 0, 0)) for (c, s), g in (((c0, s0), 1), ((c1, s1), 1), ((c1, s1), f), ((c0, s0), f))], 'chrome', b)
    for k in range(5):
        a = 2 * math.pi * k / 5 + 0.3
        chamfer_bar(M, V((-0.064, 0, 0)), V((-0.064, math.cos(a) * 0.084, math.sin(a) * 0.084)), 0.016, 0.006, 'trim', b)
    cyl(M, (-0.085, 0, 0), (0.085, 0, 0), 0.02, 14, 'trim', b)
    for sg in (1, -1):
        x = 0.085 * sg
        block(M, [(x - 0.008, -0.017, 0), (x + 0.008, -0.017, 0), (x + 0.008, 0.017, 0), (x - 0.008, 0.017, 0)], [(x - 0.007, -0.012, 0.178 * sg), (x + 0.007, -0.012, 0.178 * sg), (x + 0.007, 0.012, 0.178 * sg), (x - 0.007, 0.012, 0.178 * sg)], 'trim', b, 0.004)
        cyl(M, (x, 0, 0.17 * sg), (0.185 * sg, 0, 0.17 * sg), 0.007, 8, 'chrome', b)
        for y in (-0.028, 0.028):
            cuboid(M, (0.143 * sg, y, 0.17 * sg), (0.09, 0.02, 0.022), 'paint2', b, 0.004)
        for xx in (0.1, 0.187):
            cuboid(M, (xx * sg, 0, 0.17 * sg), (0.008, 0.07, 0.018), 'paint2', b, 0.003)


def wheel(M):
    b = 'body'
    spin(M, (0, 0, 0), (1, 0, 0), [(-0.017, 0.292), (-0.026, 0.305), (-0.0275, 0.324), (-0.02, 0.342), (-0.009, 0.35), (-0.005, 0.348), (0.005, 0.348), (0.009, 0.35), (0.02, 0.342), (0.0275, 0.324), (0.026, 0.305), (0.017, 0.292)], 40, ['tire'] * 11, b, both=False)
    spin(M, (0, 0, 0), (1, 0, 0), [(0.0165, 0.297), (0.0175, 0.29), (0.014, 0.277), (0.0, 0.27), (-0.014, 0.277), (-0.0175, 0.29), (-0.0165, 0.297)], 40, ['rim'] * 6, b, both=False)
    spin(M, (0, 0, 0), (1, 0, 0), [(-0.04, 0), (-0.04, 0.014), (-0.032, 0.026), (-0.028, 0.026), (-0.024, 0.016), (0.024, 0.016), (0.028, 0.026), (0.032, 0.026), (0.04, 0.014), (0.04, 0)], 16, ['chrome'] * 9, b, both=False)
    for k in range(28):  # crossed spokes
        a = k * 2 * math.pi / 28
        x, off = (0.028, 0.42) if k % 2 else (-0.028, 0.42)
        off = off if k % 4 < 2 else -off
        cyl(M, (x, math.cos(a + off) * 0.024, math.sin(a + off) * 0.024), (0, math.cos(a) * 0.273, math.sin(a) * 0.273), 0.0016, 3, 'chrome', b, caps=False)
    spin(M, (0, math.cos(0.11) * 0.255, math.sin(0.11) * 0.255), (0, math.cos(0.11), math.sin(0.11)), [(-0.02, 0), (-0.02, 0.003), (0.018, 0.003)], 6, ['trim'] * 2, b, both=False)


def dock(M):
    b, DP, DM, DS, DW = 'body', 'dock_paint', 'dock_metal', 'dock_screen', 'dock_white'
    cuboid(M, (0.35, -0.55, 0.03), (4.7, 1.1, 0.06), 'dock_concrete', b, 0.015)
    cuboid(M, (0, -0.97, 0.1), (3.9, 0.2, 0.08), DM, b, 0.02)
    for k in range(6):
        x = -1.875 + k * 0.75
        for y in (-0.91, -1.03):
            spin(M, (x, y, 0.14), (0, 0, 1), [(0, 0.014), (0.012, 0.013), (0.014, 0)], 6, [DM] * 2, b, both=False)
    for k in range(5):
        x = -1.5 + k * 0.75
        # a leaning blade of a post, its lock head with the wheel's slot, a light ring, a number plate
        block(M, [(x - 0.05, -1.08, 0.13), (x + 0.05, -1.08, 0.13), (x + 0.05, -0.94, 0.13), (x - 0.05, -0.94, 0.13)], [(x - 0.045, -1.04, 0.74), (x + 0.045, -1.04, 0.74), (x + 0.045, -0.92, 0.74), (x - 0.045, -0.92, 0.74)], DP, b, 0.014)
        pod(M, [(-1.075, 0.79, 0.055, 0.05, 0.05, 0.5), (-1.02, 0.79, 0.072, 0.075, 0.07, 0.42), (-0.92, 0.78, 0.074, 0.08, 0.075, 0.4), (-0.87, 0.77, 0.065, 0.06, 0.06, 0.45)], DM, b, n=22, steps=3, cx=x, cap=(0.3, 0.2))
        for sd in (-1, 1):
            cuboid(M, (x + sd * 0.042, -0.83, 0.73), (0.018, 0.12, 0.11), 'trim', b, 0.006)
        spin(M, (x, -1.05, 0.845), (0, -0.5, 0.87), [(0, 0.024), (0.006, 0.022), (0.008, 0.015), (0.005, 0.014)], 16, [DM, DM, 'lamp_head'], b, both=False)
        cuboid(M, (x, -0.995 - 0.055, 0.5), (0.06, 0.012, 0.09), DW, b, 0.003, (V((1, 0, 0)), V((0, 0.998, -0.06)), V((0, 0.06, 0.998))))
    # the kiosk: a slim totem, screen under a hood, card reader and keypad, the map behind glass, solar cap on a post
    kx = 2.35
    block(M, [(kx - 0.21, -0.91, 0.06), (kx + 0.21, -0.91, 0.06), (kx + 0.21, -0.59, 0.06), (kx - 0.21, -0.59, 0.06)], [(kx - 0.21, -0.89, 1.72), (kx + 0.21, -0.89, 1.72), (kx + 0.21, -0.61, 1.72), (kx - 0.21, -0.61, 1.72)], DP, b, 0.03)
    cuboid(M, (kx, -0.76, 0.08), (0.52, 0.42, 0.05), DM, b, 0.012)
    cuboid(M, (kx, -0.9, 1.35), (0.34, 0.035, 0.28), 'trim', b, 0.012)
    cuboid(M, (kx, -0.918, 1.35), (0.29, 0.008, 0.23), DS, b, 0.003)
    block(M, [(kx - 0.18, -0.96, 1.5), (kx + 0.18, -0.96, 1.5), (kx + 0.18, -0.88, 1.51), (kx - 0.18, -0.88, 1.51)], [(kx - 0.18, -0.955, 1.515), (kx + 0.18, -0.955, 1.515), (kx + 0.18, -0.88, 1.53), (kx - 0.18, -0.88, 1.53)], DM, b, 0.004)
    cuboid(M, (kx - 0.07, -0.915, 1.1), (0.16, 0.03, 0.16), DM, b, 0.008)
    for i in range(3):
        for j in range(4):
            cuboid(M, (kx - 0.11 + i * 0.04, -0.933, 1.155 - j * 0.036), (0.03, 0.01, 0.026), DW, b, 0.003)
    cuboid(M, (kx + 0.11, -0.918, 1.13), (0.09, 0.05, 0.1), 'trim', b, 0.01)
    cuboid(M, (kx + 0.11, -0.945, 1.15), (0.065, 0.004, 0.008), 'lamp_head', b, 0.001)
    cuboid(M, (kx, -0.592, 1.1), (0.37, 0.03, 0.66), DM, b, 0.008)
    cuboid(M, (kx, -0.574, 1.1), (0.33, 0.012, 0.61), DW, b, 0.003)
    cuboid(M, (kx, -0.75, 1.74), (0.46, 0.36, 0.05), DW, b, 0.014)
    cyl(M, (kx, -0.75, 1.75), (kx, -0.75, 1.86), 0.035, 14, DM, b)
    RS = (V((1, 0, 0)), V((0, 0.98, 0.2)), V((0, -0.2, 0.98)))
    cuboid(M, (kx, -0.75, 1.88), (0.62, 0.5, 0.03), DM, b, 0.006, RS)
    for i in range(4):
        for j in range(3):
            cuboid(M, V((kx, -0.75, 1.88)) + RS[0] * (-0.219 + i * 0.146) + RS[1] * (-0.157 + j * 0.157) + RS[2] * 0.0165, (0.136, 0.147, 0.006), DS, b, 0.002, RS)


root = bpy.data.objects.new('car_ebike', None)
link(root)
stats = {}
for name, fn, at in (('body', bike, (0, 0, 0)), ('crank', crank, BB)):
    M = Mesh()
    fn(M)
    o = out_obj(M, 'ebike__' + name, parent=root, at=at, sharp=45)
    stats[name] = tris(o)
for nm, loc in (('w_F', (0, YF, R)), ('w_R', (0, YR, R)), ('seat_D', (0, 0.25, 0.965)), ('bb', BB), ('grip_L', (0.29, -0.335, 1.04)), ('grip_R', (-0.29, -0.335, 1.04)), ('lamp_head_L', (0, -0.85, 0.88)), ('lamp_tail_L', (0, 0.795, 0.76))):
    empty('ebike__' + nm, loc, root)
objs = [root]
for name, fn in (('ebike_wheel', wheel), ('ebike_dock', dock)):
    M = Mesh()
    fn(M)
    objs.append(out_obj(M, name, sharp=45))
    stats[name] = tris(objs[-1])
print('EBIKE', stats, export_glb('ebike', objs))
