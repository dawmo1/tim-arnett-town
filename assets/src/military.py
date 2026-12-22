# Rock Island Arsenal hardware: a generic modern fighter jet and a main battle tank (original designs), in
# assets/models/military.glb (manifest 'military'). src/military.js reads it.
#   mil_jet: root empty with children
#     jet_hi / jet_lo   the airframe at high / low detail (the game swaps them by camera distance)
#     jet_gearN, jet_gearL, jet_gearR   landing gear legs + wheels + doors, origin at the hinge (retracts by turning)
#     jet_flame         the afterburner plume, origin at the nozzle (scaled and shown while it burns)
#     jet_msl_1 .. 4    the four missiles on the wing pylons (hidden one by one as they're fired)
#   mil_tank: root empty with children
#     tank_hi / tank_lo hull, running gear and skirts at high / low detail
#     tank_trackL / R   the track belts: a ribbon whose U runs along the belt (the game scrolls a tread texture on it)
#     tank_turret       origin on the turret ring (turns about the vertical), with child tank_gun (origin on the
#                       trunnions, elevates) whose muzzle is the empty tank_muzzle
# Blender axes: Z up, the vehicle faces -Y, its left side is +X. Metres. Wheels touch z = 0.
# Built with cars.py's toolkit and wings.py (cars.py runs up to its build section first).
# Run: TAT_ROOT=$PWD/ blender -b -P assets/src/military.py   (from the repo root; TAT_PREVIEW=/path/x.png renders looks)
import math, os
_R = os.environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/') + 'assets/src/'
exec(open(_R + 'cars.py').read().split('# ---------------------------------------------------------------- build + export')[0], globals())
exec(open(_R + 'wings.py').read(), globals())
lin = lambda h: tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5))
V = Vector
reset()
MAT.update({
    # jet: air-superiority grey, darker radome, joints and walkways, gold-tinted canopy
    'jet_paint': mat('jet_paint', lin('#8a939c'), 0.42, 0.2),
    'jet_dark': mat('jet_dark', lin('#5c636b'), 0.5, 0.25),
    'jet_radome': mat('jet_radome', lin('#4a4f55'), 0.55, 0.1),
    'jet_glass': mat('jet_glass', lin('#3b3424'), 0.06, 0.6),
    'jet_metal': mat('jet_metal', lin('#6d6a64'), 0.32, 0.9),
    'jet_black': mat('jet_black', lin('#121314'), 0.8),
    'jet_white': mat('jet_white', lin('#e8e8e4'), 0.45),
    'jet_flame': mat('jet_flame', (1.0, 0.45, 0.08), 0.5, 0.0, emit=(1.0, 0.5, 0.12)),
    # tank: army green, darker track guards and grilles, steel, rubber
    'tank_paint': mat('tank_paint', lin('#5b6239'), 0.72, 0.1),
    'tank_dark': mat('tank_dark', lin('#3c4128'), 0.8, 0.1),
    'tank_steel': mat('tank_steel', lin('#4d4c48'), 0.45, 0.8),
    'tank_rubber': mat('tank_rubber', lin('#151515'), 0.9),
    'tank_track': mat('tank_track', lin('#2a2927'), 0.7, 0.6),
    'tank_glass': mat('tank_glass', lin('#1d2a33'), 0.1, 0.5),
    'tank_lamp': mat('tank_lamp', lin('#e6e0c8'), 0.2),
})


def mk(name, bm, m):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    link(o)
    me.materials.append(MAT[m])
    return o


# ---------------------------------------------------------------- the fighter
JZ = 2.05  # fuselage centreline height
# fuselage stations: y, half width, height of the widest line, up, down, roundness above / below (1 = oval, less = boxier)
FUS = [(-8.1, 0.015, -0.06, 0.015, 0.015, 1, 1), (-7.9, 0.1, -0.06, 0.09, 0.09, 1, 1), (-7.4, 0.22, -0.05, 0.2, 0.18, 1, 0.95), (-6.6, 0.37, -0.02, 0.33, 0.31, 1, 0.9), (-5.6, 0.52, 0.0, 0.48, 0.43, 0.95, 0.85),
       (-4.5, 0.62, 0.03, 0.55, 0.52, 0.9, 0.8), (-3.3, 0.68, 0.05, 0.62, 0.62, 0.9, 0.7), (-2.0, 0.78, 0.04, 0.68, 0.7, 0.95, 0.65), (-0.5, 0.96, 0.02, 0.66, 0.7, 1.0, 0.6), (1.5, 1.02, 0.0, 0.62, 0.68, 1.0, 0.62),
       (3.5, 0.94, 0.0, 0.6, 0.64, 0.95, 0.72), (5.2, 0.8, 0.0, 0.58, 0.6, 0.95, 0.85), (6.4, 0.66, 0.0, 0.56, 0.56, 1, 0.95), (7.02, 0.57, 0.0, 0.53, 0.53, 1, 1)]


def fus(t):
    q = [curve([(i, s[k]) for i, s in enumerate(FUS)], t) for k in range(7)]
    y, w, zc, u, d, eu, ed = q
    r = []
    for k in range(17):
        a = -math.pi / 2 + math.pi * k / 16
        c, z = sq(a, eu if a > 0 else ed)
        r.append(V((c * w if 0 < k < 16 else 0, y, JZ + zc + z * (u if a > 0 else d))))
    return r


def jet_line(M, pts, n, w=0.012, m='jet_dark'):
    """a panel joint: a thin strip along pts, n = the way it faces at each"""
    if M.lo:
        return
    for i in range(len(pts) - 1):
        p, q = V(pts[i]), V(pts[i + 1])
        a, b = V(n[i]).normalized(), V(n[i + 1]).normalized()
        c = (q - p).cross(a + b).normalized() * (w / 2)
        M.nface([(p + a * 0.004 - c, a), (q + b * 0.004 - c, b), (q + b * 0.004 + c, b), (p + a * 0.004 + c, a)], m, 'body')


def ring_joint(M, t, k0=0, k1=16):
    r = fus(t)
    c = V((0, r[0].y, JZ))
    nn = []
    for k in range(17):
        e = r[min(16, k + 1)] - r[max(0, k - 1)]
        q = V((e.z, 0, -e.x))
        nn.append(q if q.dot(r[k] - c + V((1e-4, 0, 0))) > 0 else -q)
    for sx in M.sides():
        jet_line(M, r[k0:k1 + 1], nn[k0:k1 + 1])


def jet_airframe(M):
    lo, N = M.lo, len(FUS) - 1
    k = 1 if lo else 3
    ts = [i / k for i in range(N * k + 1)]
    rows = [fus(t)[::(4 if lo else 1)] for t in ts]
    dark = lambda i, j: 'jet_radome' if ts[i] < 3.3 else 'jet_dark' if not lo and 3.3 <= ts[i] < 4.0 and j >= 13 else 'jet_paint'
    for sx in M.sides():
        skin(M, rows, dark, 'body', out=lambda p: V((p.x + 1e-3, 0, p.z - JZ)))
        # the intake trunks: a raked, sharp-lipped mouth standing off the body, fairing into it behind
        st = [(-2.95, 1.0, -0.3, 0.33, 0.4, 0.3), (-2.2, 1.02, -0.29, 0.36, 0.42, 0.32), (-0.8, 1.02, -0.24, 0.36, 0.42, 0.4), (0.9, 0.98, -0.16, 0.32, 0.4, 0.5), (2.6, 0.86, -0.08, 0.22, 0.34, 0.7), (4.0, 0.76, 0.0, 0.08, 0.2, 0.9)]
        m = 8 if lo else 28
        def ring(q, g=0.0, y=None):
            out = []
            for i in range(m):
                c, z = sq(2 * math.pi * i / m, q[5])
                out.append(V((q[1] + c * (q[3] - g), (y if y is not None else q[0]) - (z * 0.28 if q[0] < -2.9 else 0), JZ + q[2] + z * (q[4] - g))))
            return out
        steps = 1 if lo else 3
        P = [ring([curve([(i, s[a]) for i, s in enumerate(st)], t / steps) for a in range(6)]) for t in range((len(st) - 1) * steps + 1)]
        skin(M, P, 'jet_paint', 'body', close=True)
        if lo:
            M.face([M.vert(p) for p in P[0]], 'jet_black', 'body')
        else:
            q = st[0]
            skin(M, [P[0], ring(q, 0.012, q[0] - 0.012), ring(q, 0.03)], 'jet_dark', 'body', close=True, out=(0, -1, 0))
            I = [ring(q, 0.03), ring(q, 0.05, q[0] + 0.45), ring(q, 0.1, q[0] + 1.3)]
            skin(M, I, 'jet_black', 'body', close=True, flip=False, out=lambda p: V((q[1] - p.x, 0, JZ + q[2] - p.z)))
            M.nface([(p, (0, -1, 0)) for p in I[-1]], 'jet_black', 'body')
        # leading-edge extension, wing, stabilator
        Foil(M, [((0.5, -4.75, JZ + 0.12), (0.5, 0.2, JZ + 0.1), 0.07), ((0.86, -3.5, JZ + 0.08), (0.86, 0.3, JZ + 0.06), 0.09), ((1.3, -1.75, JZ + 0.0), (1.3, 0.3, JZ - 0.02), 0.12)], 'jet_paint', sym=True, tip=0.02)
        W = Foil(M, [((0.85, -1.75, JZ - 0.06), (0.85, 3.7, JZ - 0.1), 0.26), ((2.6, 0.05, JZ - 0.12), (2.6, 3.78, JZ - 0.14), 0.17), ((5.0, 2.4, JZ - 0.21), (5.0, 3.9, JZ - 0.21), 0.07)], 'jet_paint', tip=0.05)
        H = Foil(M, [((0.68, 4.75, JZ - 0.13), (0.68, 7.05, JZ - 0.13), 0.13), ((3.4, 6.62, JZ - 0.2), (3.4, 7.5, JZ - 0.2), 0.045)], 'jet_paint', sym=True, tip=0.1)
        ca, sa = math.cos(0.26), math.sin(0.26)
        T = Foil(M, [((0.72, 3.7, JZ + 0.4), (0.72, 6.65, JZ + 0.4), 0.15), ((0.78 + sa * 0.9, 4.75, JZ + 0.4 + ca * 0.95), (0.78 + sa * 0.9, 6.78, JZ + 0.4 + ca * 0.95), 0.1), ((0.78 + sa * 2.68, 5.95, JZ + 0.4 + ca * 2.68), (0.78 + sa * 2.68, 7.02, JZ + 0.4 + ca * 2.68), 0.05)], lambda t, x: 'jet_dark' if t > 0.93 else 'jet_paint', up=(ca, 0, -sa), sym=True, tip=0.1)
        if not lo:
            # flaps, ailerons, leading-edge flaps, rudder; joints on the body
            for F, a, b in ((W, (0.12, 0.79), (1.08, 0.75)), (W, (1.1, 0.75), (1.95, 0.7)), (W, (0.2, 0.13), (1.95, 0.17)), (T, (0.5, 0.7), (1.6, 0.68))):
                F.line(M, a, b, 0.018, 'jet_dark')
                if F is not W or a[1] > 0.5:
                    for q in (a, b):
                        F.line(M, q, (q[0], 0.985), 0.014, 'jet_dark')
            for a, b in (((0.55, 0.15), (0.6, 0.76)), ((1.35, 0.17), (1.38, 0.74)), ((0.58, 0.45), (1.36, 0.45))):
                W.line(M, a, b, 0.01, 'jet_dark')
            H.line(M, (0.12, 0.3), (0.95, 0.36), 0.01, 'jet_dark')
            # wingtip rail, its missile; pylons
            pod(M, [(2.05, JZ - 0.21, 0.02, 0.02, 0.02, 1), (2.3, JZ - 0.21, 0.05, 0.055, 0.055, 0.6), (3.9, JZ - 0.21, 0.05, 0.055, 0.055, 0.6), (4.1, JZ - 0.21, 0.03, 0.03, 0.03, 0.8)], 'jet_dark', 'body', n=14, steps=2, cx=5.06)
            for x in (2.6, 3.8):
                zt = JZ - 0.17 - (x - 2.6) * 0.03
                block(M, [(x - 0.04, 0.95, JZ - 0.4), (x + 0.04, 0.95, JZ - 0.4), (x + 0.04, 2.6, JZ - 0.4), (x - 0.04, 2.6, JZ - 0.4)], [(x - 0.04, 0.6 + (x - 2.6) * 0.8, zt), (x + 0.04, 0.6 + (x - 2.6) * 0.8, zt), (x + 0.04, 3.0, zt), (x - 0.04, 3.0, zt)], 'jet_paint', 'body', 0.014)
                cuboid(M, (x, 1.75, JZ - 0.395), (0.06, 1.5, 0.04), 'jet_dark', 'body', 0.008)
            # splitter plate beside the mouth, an air scoop, the gear bay doors' outline, formation strips, blade aerials
            block(M, [(0.69, -3.25, JZ - 0.62), (0.71, -3.25, JZ - 0.62), (0.71, -2.5, JZ - 0.66), (0.69, -2.5, JZ - 0.66)], [(0.65, -3.3, JZ + 0.04), (0.67, -3.3, JZ + 0.04), (0.71, -2.5, JZ + 0.06), (0.69, -2.5, JZ + 0.06)], 'jet_dark', 'body', 0.004)
            for y, x, z in ((-6.0, 0.482, JZ + 0.12), (4.7, 0.868, JZ + 0.1)):
                cuboid(M, (x, y, z), (0.012, 0.62, 0.07), 'jet_white', 'body', 0.004, (V((1, -0.13 if y < 0 else 0.07, 0)).normalized(), V((0.13 if y < 0 else -0.07, 1, 0)).normalized(), V((0, 0, 1))))
            cuboid(M, (0.42, -4.75, JZ + 0.45), (0.16, 0.62, 0.05), 'jet_black', 'body', 0.012, (V((0.8, 0, -0.6)), V((0, 1, 0)), V((0.6, 0, 0.8))))  # the gun's port
        # canopy: a long bubble with its bow and sills
        K = [(-6.0, 0.0, 0.02), (-5.75, 0.2, 0.17), (-5.3, 0.36, 0.37), (-4.6, 0.46, 0.56), (-3.8, 0.49, 0.62), (-3.0, 0.45, 0.55), (-2.4, 0.36, 0.41), (-1.9, 0.24, 0.27)]
        cz = lambda y: JZ + curve([(-6.0, 0.4), (-5.3, 0.44), (-4.5, 0.46), (-3.3, 0.5), (-1.9, 0.56)], y)
        def can(t, g=0.0):
            y, w, h = (curve([(i, q[a]) for i, q in enumerate(K)], t) for a in range(3))
            return [V(((w + g) * math.cos(a), y, cz(y) - 0.06 + (h + 0.06 + g) * math.sin(a) ** 0.85)) for a in [math.pi / 2 * i / (3 if lo else 9) for i in range(4 if lo else 10)]]
        kk = 1 if lo else 4
        skin(M, [can(i / kk) for i in range((len(K) - 1) * kk + 1)], 'jet_glass', 'body', out=lambda p: V((p.x + 1e-3, 0, p.z - cz(p.y))))
        if not lo:
            for t, w in ((2.55, 0.05), (5.6, 0.035)):  # the bows
                a, b = can(t - w, 0.012), can(t + w, 0.012)
                skin(M, [can(t - w, -0.004), a, b, can(t + w, -0.004)], 'jet_dark', 'body', out=lambda p: V((p.x + 1e-3, 0, p.z - cz(p.y))), rcut=(1, 2))
            for i in range(24):
                p, q = can(0.6 + i * 0.25)[0], can(0.85 + i * 0.25)[0]
                chamfer_bar(M, p + V((0.012, 0, 0.055)), q + V((0.012, 0, 0.055)), 0.03, 0.035, 'jet_dark', 'body')
    if lo:
        return cyl(M, (0, 6.95, JZ), (0, 7.75, JZ), 0.54, 8, 'jet_metal', 'body', r1=0.47)
    # spine fairing behind the canopy
    pod(M, [(-2.5, JZ + 0.6, 0.2, 0.2, 0.2, 0.8), (-1.5, JZ + 0.58, 0.24, 0.24, 0.2, 0.7), (1.0, JZ + 0.52, 0.22, 0.19, 0.2, 0.7), (3.6, JZ + 0.45, 0.14, 0.16, 0.2, 0.8), (5.2, JZ + 0.44, 0.06, 0.1, 0.2, 1)], 'jet_paint', 'body', n=20, steps=4, cap=(0.2, 0.2))
    # nozzle: overlapping petals, the hot liner, a flame-holder ring
    c = V((0, 7.0, JZ))
    spin(M, c, (0, 1, 0), [(-0.05, 0.565), (0.1, 0.56), (0.14, 0.545), (0.45, 0.535), (0.78, 0.475), (0.785, 0.46), (0.5, 0.45), (-0.1, 0.42), (-0.6, 0.42), (-0.6, 0)], 32, ['jet_dark', 'jet_dark', 'jet_metal', 'jet_metal', 'jet_metal', 'jet_black', 'jet_black', 'jet_black', 'jet_black'], 'body', both=False)
    for i in range(16):
        a = 2 * math.pi * (i + 0.5) / 16
        o, s = V((math.cos(a), 0, math.sin(a))), V((-math.sin(a), 0, math.cos(a)))
        L = [c + o * 0.547 + V((0, 0.16, 0)), c + o * 0.539 + V((0, 0.45, 0)), c + o * 0.48 + V((0, 0.77, 0))]
        skin(M, [[p + s * x + o * h for x, h in ((-w, -0.004), (-w * 0.9, 0.009), (w * 0.9, 0.009), (w, -0.004))] for p, w in zip(L, (0.07, 0.07, 0.058))], 'jet_metal', 'body', out=lambda p: p - V((0, p.y, JZ)), cut=(1, 2))
    spin(M, c + V((0, -0.45, 0)), (0, 1, 0), [(0, 0.3), (0.05, 0.27), (0, 0.24)], 20, ['jet_metal'] * 2, 'body', both=False)
    spin(M, c + V((0, -0.5, 0)), (0, 1, 0), [(0, 0.12), (0.16, 0.05), (0.18, 0)], 14, ['jet_metal'] * 2, 'body', both=False)
    for t in (3.25, 4.6, 7.4, 9.5, 11.3, 12.4):
        ring_joint(M, t, 0, 16)
    # pitot, blade aerials, belly walkway, arrestor hook
    tube(M, [(0, -8.05, JZ - 0.06), (0, -8.45, JZ - 0.06)], 0.022, 10, 'jet_metal', 'body')
    tube(M, [(0, -8.4, JZ - 0.06), (0, -8.88, JZ - 0.06)], 0.011, 8, 'jet_metal', 'body')
    for y, z, sg in ((-0.9, JZ + 0.86, 1), (0.2, JZ - 0.72, -1), (-5.0, JZ - 0.5, -1)):
        Foil(M, [((0, y, z - sg * 0.08), (0, y + 0.3, z - sg * 0.08), 0.03), ((0, y + 0.12, z + sg * 0.2), (0, y + 0.28, z + sg * 0.2), 0.02)], 'jet_dark', up=(1, 0, 0), sym=True, tip=0.2)
    tube(M, [(0, 4.2, JZ - 0.66), (0, 6.7, JZ - 0.62)], 0.03, 10, 'jet_metal', 'body')
    cuboid(M, (0, 6.75, JZ - 0.62), (0.09, 0.16, 0.08), 'jet_dark')
    for x in (-0.22, 0.22):
        jet_line(M, [(x, -5.55, JZ - 0.455), (x, -4.0, JZ - 0.56)], [(0, 0, -1)] * 2, 0.014)


def gear(M, x, y, z_top, r, w, main):
    """an oleo leg: the casing, the bright piston, torque links, a drag brace, the wheel and the bay door"""
    leg = V((x - (0.17 if main > 0 else -0.17) if main else x, y, 0))
    bo = 'body'
    cyl(M, (x, y, z_top), (x, y, z_top - 0.52), 0.075, 14, 'jet_white', bo)
    cyl(M, (x, y, z_top - 0.5), (x, y, r + 0.18), 0.048, 14, 'jet_metal', bo)
    cyl(M, (x, y, z_top - 0.5), (x, y, z_top - 0.56), 0.085, 14, 'jet_metal', bo)
    for a, b in (((x, y + 0.07, z_top - 0.5), (x, y + 0.24, (z_top + r) / 2 - 0.1)), ((x, y + 0.24, (z_top + r) / 2 - 0.1), (x, y + 0.05, r + 0.22))):
        chamfer_bar(M, V(a), V(b), 0.05, 0.03, 'jet_white', bo)
    chamfer_bar(M, V((x, y - 0.05, z_top - 0.42)), V((x, y - 0.75, z_top + 0.04)), 0.05, 0.05, 'jet_white', bo)
    tube(M, [(x + 0.06, y - 0.03, z_top), (x + 0.075, y - 0.05, z_top - 0.4), (x + 0.055, y - 0.05, r + 0.2)], 0.01, 6, 'jet_black', bo)
    if main:
        sg = 1 if main > 0 else -1
        cyl(M, (x - sg * 0.02, y, r + 0.2), (x - sg * 0.02, y, r - 0.03), 0.055, 12, 'jet_white', bo)
        cyl(M, (x - sg * 0.02, y, r), (x + sg * 0.12, y, r), 0.045, 12, 'jet_metal', bo)
        tyre(M, (x + sg * 0.17, y, r), r, w * 0.85, 'jet_white', 'jet_black', bo, both=False, n=30)
        cuboid(M, (x + sg * 0.31, y, z_top - 0.27), (0.025, 1.15, 0.58), 'jet_paint', bo, 0.01, (V((1, 0, -0.16 * sg)).normalized(), V((0, 1, 0)), V((0.16 * sg, 0, 1)).normalized()))
        chamfer_bar(M, V((x + sg * 0.06, y, z_top - 0.3)), V((x + sg * 0.29, y, z_top - 0.24)), 0.025, 0.025, 'jet_metal', bo)
    else:
        cyl(M, (x - w / 2 - 0.05, y, r), (x + w / 2 + 0.05, y, r), 0.03, 10, 'jet_metal', bo)
        for sd in (-1, 1):
            chamfer_bar(M, V((x + sd * (w / 2 + 0.035), y, r - 0.02)), V((x + sd * 0.035, y, r + 0.36)), 0.035, 0.05, 'jet_white', bo)
            cuboid(M, (x + sd * 0.23, y, z_top - 0.2), (0.022, 0.95, 0.4), 'jet_paint', bo, 0.008, (V((1, 0, -0.2 * sd)).normalized(), V((0, 1, 0)), V((0.2 * sd, 0, 1)).normalized()))
        tyre(M, (x, y, r), r, w * 0.9, 'jet_white', 'jet_black', bo, both=False, n=28)
        spin(M, (x, y - 0.1, z_top - 0.34), (0, -1, 0), [(0, 0.03), (0.02, 0.065), (0.05, 0.07), (0.055, 0.06), (0.04, 0)], 18, ['jet_metal', 'jet_metal', 'jet_metal', 'jet_white'], bo, both=False)  # taxi lamp


def missile(M):
    r = 0.075
    spin(M, (0, 0, 0), (0, -1, 0), [(-1.5, 0), (-1.49, r * 0.6), (-1.5, r), (0.7, r), (1.2, r), (1.22, r * 0.97), (1.4, r * 0.93), (1.56, r * 0.72), (1.68, r * 0.4), (1.73, 0)], 18, ['jet_black', 'jet_metal', 'jet_white', 'jet_white', 'jet_dark', 'jet_dark', 'jet_dark', 'jet_dark', 'jet_dark'], 'body', both=False)
    for y in (-0.62, 0.35):
        spin(M, (0, y, 0), (0, -1, 0), [(-0.03, r), (-0.03, r + 0.003), (0.03, r + 0.003), (0.03, r)], 18, ['jet_dark'] * 3, 'body', both=False)
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        o, u = V((math.cos(a), 0, math.sin(a))), V((-math.sin(a), 0, math.cos(a)))
        for y0, y1, y2, y3, s, h in ((0.98, 1.42, 1.22, 1.44, 0.2, 0.02), (-1.05, -0.78, -0.88, -0.78, 0.13, 0.014)):
            Foil(M, [(o * r * 0.9 + V((0, y0, 0)), o * r * 0.9 + V((0, y1, 0)), h), (o * (r + s) + V((0, y2, 0)), o * (r + s) + V((0, y3, 0)), h * 0.6)], 'jet_white', up=u, sym=True, tip=0.05, steps=1)


def build_jet():
    root = bpy.data.objects.new('mil_jet', None)
    link(root)
    kids = []
    for lo in (False, True):
        M = Mesh(lo)
        jet_airframe(M)
        kids.append(out_obj(M, 'jet_lo' if lo else 'jet_hi', parent=root, sharp=40))
    for name, x, y, z, r, w, main in (('jet_gearN', 0, -4.7, JZ - 0.5, 0.3, 0.16, 0), ('jet_gearL', 1.35, 1.1, JZ - 0.45, 0.4, 0.26, 1), ('jet_gearR', -1.35, 1.1, JZ - 0.45, 0.4, 0.26, -1)):
        M = Mesh()
        gear(M, x, y, z, r, w, main)
        kids.append(out_obj(M, name, origin=(x, y, z), parent=root))
    M = Mesh()
    spin(M, (0, 7.8, JZ), (0, 1, 0), [(0, 0.44), (0.5, 0.42), (1.3, 0.3), (2.2, 0.14), (2.8, 0.0)], 16, ['jet_flame'] * 4, 'body', both=False)
    kids.append(out_obj(M, 'jet_flame', origin=(0, 7.8, JZ), parent=root))
    i = 0
    for sd in (1, -1):
        for x in (3.8, 2.6):
            i += 1
            M = Mesh()
            missile(M)
            kids.append(out_obj(M, 'jet_msl_%d' % i, parent=root, at=(sd * x, 1.75, JZ - 0.49)))
    return root


# ---------------------------------------------------------------- the tank
TW = 1.5      # track centre x
TRW = 0.62    # track width
RW = 0.38     # road wheel radius
WHEELS = [-2.55, -1.55, -0.55, 0.45, 1.45, 2.45]
IDLER = (-3.35, 0.78, 0.34)   # (y, z, r)
SPROCKET = (3.4, 0.86, 0.4)
TZ = 1.86


def bolts(M, pts, n, r=0.016, part='body', m='tank_dark'):
    for p in pts:
        spin(M, V(p), n, [(0, r), (0.01, r), (0.012, r * 0.8), (0.012, 0)], 6, [m] * 3, part)


def hull(M):
    lo, P, D, S, R = M.lo, 'tank_paint', 'tank_dark', 'tank_steel', 'tank_rubber'
    # the hull between the tracks: nose, long glacis, engine deck
    side = [(-3.42, 0.42), (-3.9, 0.98), (-3.84, 1.14), (-2.55, 1.84), (3.72, 1.84), (3.88, 0.66), (3.45, 0.42)]
    block(M, [(-1.18, y, z) for y, z in side], [(1.18, y, z) for y, z in side], P, 'body', 0.03)
    for sx in M.sides():
        # sponsons over the tracks, their guards curving down at the front and the back
        block(M, [(1.15, -2.75, 1.52), (1.84, -2.75, 1.52), (1.84, 3.72, 1.52), (1.15, 3.72, 1.52)], [(1.15, -2.5, 1.84), (1.8, -2.5, 1.84), (1.8, 3.72, 1.84), (1.15, 3.72, 1.84)], P, 'body', 0.025)
        g = [(-3.98, 1.12), (-3.86, 1.3), (-3.55, 1.45), (-2.7, 1.53)]
        skin(M, [[(x, y, z) for x in (1.2, 1.84)] for y, z in g], P, 'body', out=(0, -0.4, 1))
        if not lo:
            skin(M, [[(x, y + 0.01, z - 0.03) for x in (1.2, 1.84)] for y, z in g], D, 'body', out=(0, 0.4, -1))
            for a, b in zip(g, g[1:]):
                M.nface([(p, (1, 0, 0)) for p in ((1.84, *a), (1.84, *b), (1.84, b[0] + 0.01, b[1] - 0.03), (1.84, a[0] + 0.01, a[1] - 0.03))], P, 'body')
            skin(M, [[(x, -3.99 + 0.02 * (1.12 - z), z) for x in (1.22, 1.82)] for z in (1.13, 0.82)], R, 'body', out=(0, -1, 0))  # mud flap
            skin(M, [[(x, 3.79, z) for x in (1.22, 1.82)] for z in (1.56, 0.98)], R, 'body', out=(0, 1, 0))
        # side skirts: thick plates bolted on edge to edge, a rubber strip under them
        ys = [-3.42 + k * 1.02 for k in range(8)]
        for k in range(7) if not lo else (0,):
            a, b = (ys[k] + 0.012, ys[k + 1] - 0.012) if not lo else (ys[0], ys[7])
            z0 = 0.8 + (0.18 if k == 0 and not lo else 0)
            th = 0.09 if k < 3 else 0.055
            block(M, [(1.86, a, z0), (1.86 + th, a, z0), (1.86 + th, b, 0.8), (1.86, b, 0.8)], [(1.86, a, 1.56), (1.86 + th, a, 1.56), (1.86 + th, b, 1.56), (1.86, b, 1.56)], P, 'body', 0.014)
            if not lo:
                bolts(M, [(1.86 + th, y, z) for y in (a + 0.12, (a + b) / 2, b - 0.12) for z in (1.47,)], (1, 0, 0))
                bolts(M, [(1.86 + th, y, 0.95) for y in (a + 0.14, b - 0.14)], (1, 0, 0))
                skin(M, [[(1.885, y, z) for y in (a, b)] for z in (0.82, 0.62)], R, 'body', out=(1, 0, 0))
        # running gear
        for y in WHEELS:
            if lo:
                cyl(M, (TW - 0.3, y, RW), (TW + 0.3, y, RW), RW, 8, R, 'body')
                continue
            for o in (0.2, -0.2):  # two dished wheels, a tyre each, the track's guide horns run between them
                spin(M, (TW + o, y, RW), (1, 0, 0), [(-0.1, RW * 0.8), (-0.1, RW * 0.94), (-0.085, RW), (0.085, RW), (0.1, RW * 0.94), (0.1, RW * 0.8)], 24, [R] * 5, 'body')
            spin(M, (TW + 0.2, y, RW), (1, 0, 0), [(0.1, RW * 0.8), (0.092, RW * 0.77), (0.03, RW * 0.7), (0.0, RW * 0.4), (0.04, RW * 0.36), (0.1, RW * 0.34), (0.13, RW * 0.28), (0.135, 0)], 22, [P] * 7, 'body')
            bolts(M, [(TW + 0.235, y + math.cos(a) * 0.09, RW + math.sin(a) * 0.09) for a in [k * math.pi / 4 for k in range(8)]], (1, 0, 0), 0.014)
            chamfer_bar(M, V((TW - 0.36, y, RW)), V((TW - 0.36, y - 0.42, 0.72)), 0.09, 0.12, D, 'body')  # its swing arm
        iy, iz, ir = IDLER
        sy, sz, sr = SPROCKET
        if lo:
            cyl(M, (TW - 0.28, iy, iz), (TW + 0.28, iy, iz), ir, 8, S, 'body')
            cyl(M, (TW - 0.28, sy, sz), (TW + 0.28, sy, sz), sr, 8, S, 'body')
            continue
        for o in (0.2, -0.2):
            spin(M, (TW + o, iy, iz), (1, 0, 0), [(-0.08, ir * 0.7), (-0.08, ir), (0.08, ir), (0.08, ir * 0.82), (0.02, ir * 0.74), (0.0, ir * 0.35), (0.09, ir * 0.3), (0.1, 0)], 22, [S] * 3 + [P] * 4, 'body')
        for o in (0.22, -0.22):  # toothed rings
            n = 11
            q = [(math.cos(2 * math.pi * (k + f) / n) * rr, math.sin(2 * math.pi * (k + f) / n) * rr) for k in range(n) for f, rr in ((0.0, sr - 0.03), (0.3, sr - 0.03), (0.42, sr + 0.045), (0.72, sr + 0.045), (0.88, sr - 0.03))]
            for sg in (1, -1):
                for k in range(len(q)):
                    a, b = q[k], q[(k + 1) % len(q)]
                    M.nface([((TW + o + sg * 0.025, sy + c * f, sz + z * f), (sg, 0, 0)) for (c, z), f in ((a, 1), (b, 1), (b, 0.62), (a, 0.62))], S, 'body')
            for k in range(len(q)):
                a, b = q[k], q[(k + 1) % len(q)]
                nn = V((0, b[1] - a[1], a[0] - b[0]))
                nn = nn if nn.dot(V((0, a[0] + b[0], a[1] + b[1]))) >= -1e-6 else -nn
                M.nface([((TW + x, sy + c, sz + z), nn.normalized()) for x, (c, z) in ((o - 0.025, a), (o - 0.025, b), (o + 0.025, b), (o + 0.025, a))], S, 'body')
        spin(M, (TW, sy, sz), (1, 0, 0), [(-0.3, sr * 0.7), (0.26, sr * 0.7), (0.3, sr * 0.55), (0.24, sr * 0.45), (0.3, sr * 0.3), (0.33, 0)], 20, [D] + [P] * 4, 'body')
        for y in (-1.8, 0.0, 1.8):
            spin(M, (TW, y, 1.32), (1, 0, 0), [(-0.24, 0), (-0.24, 0.1), (0.24, 0.1), (0.24, 0.06), (0.26, 0)], 14, [S, R, S, S], 'body')
        # headlamp cluster behind a guard, tow eyes, mirror
        spin(M, (1.0, -3.48, 1.46), (0, -1, 0), [(-0.1, 0.05), (-0.06, 0.09), (0.04, 0.095), (0.045, 0.08), (0.03, 0.078), (0.045, 0.04), (0.05, 0)], 20, [P, P, P, S, 'tank_lamp', 'tank_lamp'], 'body')
        spin(M, (0.82, -3.47, 1.44), (0, -1, 0), [(-0.08, 0.04), (0.02, 0.05), (0.022, 0.04), (0.03, 0)], 14, [P, S, 'tank_glass'], 'body')
        chamfer_bar(M, V((0.91, -3.4, 1.33)), V((0.91, -3.36, 1.42)), 0.3, 0.05, P, 'body')
        for x in (0.72, 1.12):
            tube(M, [(x, -3.42, 1.32), (x, -3.66, 1.46), (x, -3.6, 1.62), (x, -3.2, 1.6)], 0.014, 8, D, 'body')
        tube(M, [(0.72, -3.64, 1.56), (1.12, -3.64, 1.56)], 0.012, 8, D, 'body')
        for y, z in ((-3.86, 0.86), (3.9, 0.95)):
            sg = -1 if y < 0 else 1
            for x in (0.62, 0.74):
                block(M, [(x - 0.02, y - sg * 0.06, z - 0.1), (x + 0.02, y - sg * 0.06, z - 0.1), (x + 0.02, y + sg * 0.12, z - 0.05), (x - 0.02, y + sg * 0.12, z - 0.05)], [(x - 0.02, y - sg * 0.06, z + 0.1), (x + 0.02, y - sg * 0.06, z + 0.1), (x + 0.02, y + sg * 0.12, z + 0.05), (x - 0.02, y + sg * 0.12, z + 0.05)], P, 'body', 0.008)
            tube(M, [(0.68, y + sg * 0.09, z + 0.0), (0.72, y + sg * 0.2, z - 0.05), (0.68, y + sg * 0.26, z - 0.12), (0.64, y + sg * 0.2, z - 0.05), (0.68, y + sg * 0.09, z)], 0.018, 8, S, 'body')
        # tail: lamp boxes, louvred exhaust, stowage along the guard, tow cable and tools
        cuboid(M, (1.0, 3.8, 1.75), (0.26, 0.1, 0.13), D, 'body', 0.012)
        cuboid(M, (0.96, 3.852, 1.75), (0.13, 0.012, 0.08), 'tank_lamp', 'body', 0.004)
        cuboid(M, (1.5, 2.95, 1.98), (0.56, 1.15, 0.28), P, 'body', 0.025)
        for y in (2.62, 3.28):
            cuboid(M, (1.79, y, 2.05), (0.03, 0.06, 0.12), S, 'body', 0.006)
        tube(M, [(1.3, -2.2, 1.88), (1.33, -1.2, 1.87), (1.3, 0.4, 1.87), (1.34, 1.9, 1.88)], 0.022, 8, S, 'body')
        for y in (-2.2, 1.95):
            tube(M, [(1.3, y, 1.88), (1.36, y - 0.1, 1.88), (1.3, y - 0.2, 1.88), (1.24, y - 0.1, 1.88), (1.3, y, 1.88)], 0.024, 8, S, 'body')
        chamfer_bar(M, V((1.62, -2.1, 1.875)), V((1.62, -0.9, 1.875)), 0.035, 0.035, D, 'body')
        cuboid(M, (1.62, -0.78, 1.87), (0.2, 0.26, 0.02), S, 'body', 0.004)
    if lo:
        return cuboid(M, (0, 3.83, 1.45), (1.8, 0.06, 0.4), D)
    # reactive tiles on the glacis, splash board, driver's hatch and periscopes
    a, b = V((0, -3.84, 1.14)), V((0, -2.55, 1.84))
    u = (b - a).normalized()
    nn = V((0, -u.z, u.y))
    for i in range(3):
        for k in range(5):
            if i == 2 and k in (1, 2, 3):
                continue
            c = a + u * (0.24 + i * 0.4) + nn * 0.045
            cuboid(M, c + V((-0.76 + k * 0.38, 0, 0)), (0.36, 0.38, 0.085), P, 'body', 0.014, (V((1, 0, 0)), u, nn)) if not (i == 0 and False) else None
    cuboid(M, (0, -2.12, 1.865), (0.74, 0.72, 0.07), P, 'body', 0.02)
    tube(M, [(0.24, -1.9, 1.9), (0.24, -1.9, 1.95), (0.1, -1.9, 1.95), (0.1, -1.9, 1.9)], 0.012, 8, D, 'body')
    for x in (-0.24, 0, 0.24):
        cuboid(M, (x, -2.5, 1.87), (0.18, 0.12, 0.1), D, 'body', 0.014)
        cuboid(M, (x, -2.566, 1.88), (0.13, 0.01, 0.05), 'tank_glass', 'body', 0.003)
    # engine deck: two grilles of angled louvres in their frames, filler caps; the tail's exhaust louvres
    for x in (-0.58, 0.58):
        cuboid(M, (x, 3.05, 1.85), (0.98, 1.1, 0.03), D, 'body', 0.006)
        for k in range(9):
            cuboid(M, (x, 2.6 + k * 0.113, 1.885), (0.88, 0.07, 0.014), P, 'body', 0.003, (V((1, 0, 0)), V((0, 0.85, 0.52)), V((0, -0.52, 0.85))))
    for x in (-0.8, 0.8):
        spin(M, (x, 2.25, 1.84), (0, 0, 1), [(0, 0.12), (0.03, 0.115), (0.035, 0.1), (0.035, 0)], 18, [P] * 3, 'body', both=False)
    cuboid(M, (0, 3.8, 1.38), (1.7, 0.08, 0.46), D, 'body', 0.01, (V((1, 0, 0)), V((0, 0.99, 0.134)), V((0, -0.134, 0.99))))
    for k in range(6):
        cuboid(M, (0, 3.855 + (1.38 - 1.2 - k * 0.075) * 0.134, 1.2 + k * 0.075), (1.6, 0.07, 0.014), P, 'body', 0.003, (V((1, 0, 0)), V((0, 0.8, -0.6)), V((0, 0.6, 0.8))))


def track_points():
    """the belt's centre line in (y, z): the convex hull round the road wheels, idler and sprocket, resampled evenly"""
    pts = []
    circles = [(y, RW, RW) for y in WHEELS] + [IDLER, SPROCKET, (-1.8, 1.32, 0.1), (0.0, 1.32, 0.1), (1.8, 1.32, 0.1)]
    th = 0.06
    for (y, z, r) in circles:
        for k in range(48):
            a = 2 * math.pi * k / 48
            pts.append((y + math.cos(a) * (r + th), z + math.sin(a) * (r + th)))
    pts = sorted(set(pts))
    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lower, upper = [], []
    for q in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], q) <= 0:
            lower.pop()
        lower.append(q)
    for q in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], q) <= 0:
            upper.pop()
        upper.append(q)
    hull = lower[:-1] + upper[:-1]
    # resample to even steps
    L = [0.0]
    for i in range(len(hull)):
        a, b = hull[i], hull[(i + 1) % len(hull)]
        L.append(L[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    total = L[-1]
    N = 96
    out = []
    j = 0
    for k in range(N):
        s = total * k / N
        while L[j + 1] < s:
            j += 1
        a, b = hull[j], hull[(j + 1) % len(hull)]
        t = (s - L[j]) / max(1e-6, L[j + 1] - L[j])
        out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out, total


def build_track(name, sd):
    pts, total = track_points()
    n = len(pts)
    # centroid, to push the inner face inward
    cy = sum(p[0] for p in pts) / n
    cz = sum(p[1] for p in pts) / n
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    x0, x1 = sd * TW - TRW / 2, sd * TW + TRW / 2
    outer, inner = [], []
    for (y, z) in pts:
        dy, dz = y - cy, z - cz
        l = math.hypot(dy, dz) or 1
        iy, iz = y - dy / l * 0.07, z - dz / l * 0.07
        outer.append((bm.verts.new((x0, y, z)), bm.verts.new((x1, y, z))))
        inner.append((bm.verts.new((x0, iy, iz)), bm.verts.new((x1, iy, iz))))
    seg = total / n
    for k in range(n):
        a, b = k, (k + 1) % n
        u0, u1 = k * seg, (k + 1) * seg
        for ring, flip in ((outer, False), (inner, True)):
            vs = [ring[a][0], ring[a][1], ring[b][1], ring[b][0]]
            uvs = [(u0, 0), (u0, 1), (u1, 1), (u1, 0)]
            if flip:
                vs, uvs = vs[::-1], uvs[::-1]
            f = bm.faces.new(vs)
            for lp, q in zip(f.loops, uvs):
                lp[uv].uv = q
        for side in (0, 1):  # the belt's edges
            vs = [outer[a][side], inner[a][side], inner[b][side], outer[b][side]]
            if side == 1:
                vs = vs[::-1]
            f = bm.faces.new(vs)
            for lp, q in zip(f.loops, [(u0, 0), (u0, 0.05), (u1, 0.05), (u1, 0)]):
                lp[uv].uv = q
    bm.normal_update()
    o = mk(name, bm, 'tank_track')
    # make the outer face point away from the wheels
    o.data.update()
    return o


def turret(M):
    P, D, S, G, p = 'tank_paint', 'tank_dark', 'tank_steel', 'tank_glass', 'tur'
    T = TZ + 0.86
    cyl(M, (0, 0.2, TZ - 0.02), (0, 0.2, TZ + 0.07), 1.25, 32, D, p)
    # the shell: a low wedge with a flat roof, thick cheek and side modules hung on it, a gap round each
    lo_ = [(-0.9, -1.75), (0.9, -1.75), (1.45, -1.0), (1.5, 1.2), (1.38, 2.5), (-1.38, 2.5), (-1.5, 1.2), (-1.45, -1.0)]
    hi_ = [(-0.82, -1.5), (0.82, -1.5), (1.36, -0.85), (1.42, 1.15), (1.3, 2.45), (-1.3, 2.45), (-1.42, 1.15), (-1.36, -0.85)]
    block(M, [(x, y, TZ + 0.05) for x, y in lo_], [(x, y, T) for x, y in hi_], P, p, 0.03)
    for sx in M.sides():
        block(M, [(0.6, -2.1, TZ + 0.14), (0.62, -1.7, TZ + 0.1), (1.42, -0.88, TZ + 0.1), (1.72, -1.15, TZ + 0.14)], [(0.6, -1.78, T - 0.02), (0.62, -1.42, T + 0.01), (1.36, -0.7, T + 0.01), (1.62, -0.98, T - 0.02)], P, p, 0.035)
        for y0, y1 in ((-0.82, 0.18), (0.21, 1.2)):
            block(M, [(1.46, y0, TZ + 0.12), (1.74, y0, TZ + 0.14), (1.76, y1, TZ + 0.14), (1.46, y1, TZ + 0.12)], [(1.38, y0, T - 0.02), (1.62, y0, T - 0.06), (1.64, y1, T - 0.06), (1.38, y1, T - 0.02)], P, p, 0.025)
            bolts(M, [(1.735, y0 + 0.1, TZ + 0.22), (1.742, y1 - 0.1, TZ + 0.22), (1.65, y0 + 0.1, T - 0.14), (1.656, y1 - 0.1, T - 0.14)], (1, 0, 0.17), 0.018, p)
        # smoke dischargers: two rows of tubes on a bracket
        cuboid(M, (1.62, 1.55, TZ + 0.42), (0.12, 0.62, 0.3), P, p, 0.02)
        for k in range(4):
            for z in (0.34, 0.52):
                c = V((1.68, 1.33 + k * 0.145, TZ + z))
                q = V((0.8, -0.45, 0.4)).normalized()
                spin(M, c, q, [(0, 0.055), (0.17, 0.055), (0.175, 0.045), (0.12, 0.043), (0.12, 0)], 14, [D, D, S, S], p)
        # lifting eye, aerial with its base spring
        tube(M, [(1.2, -0.6, T - 0.01), (1.2, -0.56, T + 0.07), (1.2, -0.46, T + 0.07), (1.2, -0.42, T - 0.01)], 0.02, 8, P, p)
        spin(M, (1.15, 2.25, T), (0, 0, 1), [(0, 0.07), (0.05, 0.065), (0.07, 0.04), (0.2, 0.03), (0.22, 0.012), (2.1, 0.006), (2.1, 0)], 10, [D] * 6, p)
        # the bustle rack's rails, on uprights
        for z in (0.2, 0.45, 0.72):
            tube(M, [(1.34, 2.3, TZ + z), (1.5, 2.45, TZ + z), (1.5, 3.05, TZ + z), (1.42, 3.12, TZ + z), (0, 3.12, TZ + z)], 0.017, 8, D, p)
        for x, y in ((1.5, 2.6), (1.5, 3.0), (1.05, 3.12), (0.52, 3.12)):
            tube(M, [(x, y, TZ + 0.2), (x, y, TZ + 0.74)], 0.014, 8, D, p)
        pod(M, [(2.62, TZ + 0.38, 0.32, 0.16, 0.16, 0.6), (2.85, TZ + 0.39, 0.34, 0.18, 0.17, 0.55), (3.04, TZ + 0.38, 0.32, 0.15, 0.16, 0.6)], D, p, n=18, steps=2, cx=0.98)
    skin(M, [[(x, y, TZ + 0.2) for x in (-1.48, 0, 1.48)] for y in (2.4, 3.1)], D, p, out=(0, 0, 1))
    cyl(M, (-0.55, 2.8, TZ + 0.36), (0.55, 2.8, TZ + 0.36), 0.15, 16, P, p)  # a rolled tarp, a box
    for x in (-0.3, 0.3):
        spin(M, (x, 2.8, TZ + 0.36), (1, 0, 0), [(-0.02, 0.15), (-0.02, 0.156), (0.02, 0.156), (0.02, 0.15)], 16, [D] * 3, p, both=False)
    # the commander's cupola: a ring of eight vision blocks, the hatch laid back off it (the roof gun's mount sits here)
    c = V((0.75, 0.55, T))
    spin(M, c, (0, 0, 1), [(0, 0.5), (0.05, 0.49), (0.06, 0.45), (0.22, 0.42), (0.27, 0.4), (0.27, 0.34), (0.3, 0.33), (0.31, 0.29), (0.31, 0)], 28, [P] * 7 + [D], p, both=False)
    for k in range(8):
        a = 2 * math.pi * (k + 0.5) / 8
        o, s = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
        cuboid(M, c + o * 0.435 + V((0, 0, 0.15)), (0.2, 0.09, 0.12), P, p, 0.012, (s, o, V((0, 0, 1))))
        cuboid(M, c + o * 0.482 + V((0, 0, 0.15)), (0.15, 0.008, 0.07), G, p, 0.002, (s, o, V((0, 0, 1))))
    # the loader's hatch with its hinge and handle, a machine gun on a skate rail
    c = V((-0.72, 0.45, T))
    spin(M, c, (0, 0, 1), [(0, 0.42), (0.04, 0.41), (0.05, 0.37), (0.075, 0.355), (0.085, 0.32), (0.085, 0)], 26, [P] * 5, p, both=False)
    cuboid(M, c + V((0, 0.4, 0.05)), (0.3, 0.12, 0.08), P, p, 0.015)
    tube(M, [c + V(q) for q in ((-0.1, -0.12, 0.08), (-0.1, -0.12, 0.13), (0.1, -0.12, 0.13), (0.1, -0.12, 0.08))], 0.012, 8, D, p)
    q = c + V((-0.1, -0.5, 0.0))
    cyl(M, q, q + V((0, 0, 0.26)), 0.03, 10, D, p)
    cuboid(M, q + V((0, 0.06, 0.31)), (0.09, 0.42, 0.13), S, p, 0.015)
    cyl(M, q + V((0, -0.14, 0.32)), q + V((0, -0.42, 0.32)), 0.032, 12, D, p)
    cyl(M, q + V((0, -0.4, 0.32)), q + V((0, -0.82, 0.32)), 0.015, 10, S, p)
    cuboid(M, q + V((-0.13, 0.04, 0.28)), (0.14, 0.24, 0.17), D, p, 0.012)
    # the gunner's sight in its armoured box, doors open; the commander's panoramic sight; wind sensor
    cuboid(M, (0.62, -0.95, T + 0.15), (0.52, 0.6, 0.34), P, p, 0.03)
    cuboid(M, (0.62, -1.252, T + 0.16), (0.36, 0.012, 0.2), G, p, 0.003)
    for sd in (-1, 1):
        cuboid(M, (0.62 + sd * 0.29, -1.33, T + 0.16), (0.02, 0.2, 0.24), P, p, 0.006)
    cyl(M, (-0.38, -0.7, T), (-0.38, -0.7, T + 0.16), 0.17, 20, P, p, r1=0.15)
    pod(M, [(-0.9, T + 0.32, 0.12, 0.15, 0.15, 0.5), (-0.7, T + 0.32, 0.15, 0.17, 0.16, 0.5), (-0.52, T + 0.32, 0.12, 0.15, 0.15, 0.5)], P, p, n=18, steps=2, cx=-0.38)
    cuboid(M, (-0.38, -0.925, T + 0.33), (0.17, 0.012, 0.19), G, p, 0.003)
    spin(M, (0, 2.0, T), (0, 0, 1), [(0, 0.05), (0.05, 0.03), (0.42, 0.014), (0.44, 0.03), (0.5, 0.03), (0.51, 0)], 10, [D] * 5, p, both=False)
    for x in (-0.55, 0.55):  # blow-off panels over the bustle
        cuboid(M, (x, 1.85, T + 0.006), (0.92, 0.95, 0.03), P, p, 0.01)
        bolts(M, [(x + a * 0.4, 1.85 + b * 0.42, T + 0.02) for a in (-1, 0, 1) for b in (-1, 1)], (0, 0, 1), 0.02, p)


def gun(M):
    P, D, S, p = 'tank_paint', 'tank_dark', 'tank_steel', 'gun'
    gy, gz = -1.95, TZ + 0.45
    block(M, [(-0.5, gy - 0.42, gz - 0.22), (0.5, gy - 0.42, gz - 0.22), (0.52, gy + 0.3, gz - 0.3), (-0.52, gy + 0.3, gz - 0.3)], [(-0.46, gy - 0.32, gz + 0.24), (0.46, gy - 0.32, gz + 0.24), (0.5, gy + 0.3, gz + 0.32), (-0.5, gy + 0.3, gz + 0.32)], P, p, 0.05)
    # a rubber boot, the thermal sleeve in clamped lengths, the fume extractor, the muzzle collar and reference mirror
    prof = [(0.3, 0.24), (0.42, 0.235), (0.46, 0.2), (0.62, 0.165), (0.64, 0.135)]
    m = [D] * 4
    def add(q, mm):
        prof.append(q)
        m.append(mm)
    def clamp_(y, r):
        for q in ((y - 0.03, r), (y - 0.028, r + 0.012), (y + 0.028, r + 0.012), (y + 0.03, r)):
            add(q, D if q[1] > r or q[0] > y else P)
    for y in (1.05, 1.5, 1.95):
        clamp_(y, 0.128)
    for q in ((2.3, 0.128), (2.4, 0.168), (2.46, 0.178), (2.86, 0.178), (2.94, 0.165), (3.02, 0.122)):
        add(q, P)
    for y in (3.5, 4.0, 4.5):
        clamp_(y, 0.118)
    for q in ((5.05, 0.114), (5.07, 0.135), (5.24, 0.135), (5.265, 0.125), (5.265, 0.066)):
        add(q, P if q[0] < 5.06 else D)
    add((4.9, 0.066), 'tank_rubber')
    add((4.9, 0), 'tank_rubber')
    spin(M, (0, gy, gz), (0, -1, 0), prof, 26, m, p, both=False)
    cuboid(M, (0, gy - 5.15, gz + 0.16), (0.07, 0.1, 0.06), D, p, 0.01)
    spin(M, (0.36, gy - 0.36, gz + 0.05), (0, -1, 0), [(0, 0.06), (0.05, 0.055), (0.055, 0.03), (0.02, 0.028), (0.02, 0)], 14, [P, S, 'tank_rubber', 'tank_rubber'], p, both=False)
    bolts(M, [(x, gy - 0.4, gz + z) for x in (-0.42, 0.42) for z in (-0.16, 0.14)], (0, -1, 0.1), 0.02, p)


def build_tank():
    root = bpy.data.objects.new('mil_tank', None)
    link(root)
    for lo in (False, True):
        M = Mesh(lo)
        hull(M)
        out_obj(M, 'tank_lo' if lo else 'tank_hi', parent=root)
    for o in (build_track('tank_trackL', 1), build_track('tank_trackR', -1)):
        o.parent = root
    gy, gz = -1.95, TZ + 0.45
    M = Mesh()
    turret(M)
    tur = out_obj(M, 'tank_turret', 'tur', origin=(0, 0.2, TZ), parent=root)
    M = Mesh()
    gun(M)
    g = out_obj(M, 'tank_gun', 'gun', origin=(0, gy, gz), parent=tur, at=(0, gy - 0.2, gz - TZ))
    empty('tank_muzzle', (0, -5.3, 0), g)
    return root


jet, tank = build_jet(), build_tank()
print('MILITARY', {c.name: tris(c) for r in (jet, tank) for c in r.children_recursive if c.type == 'MESH'}, export_glb('military', [jet, tank]))
