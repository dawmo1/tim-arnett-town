# The Rhythm Ditty Casino Resort (the real Rhythm City, 7077 Elmore Ave, Davenport: 2016) -> assets/models/landmarks/rhythm.glb
# and its roadside sign rhythmsign.glb. Uses the landmark kit (landmarks.py). Headless:
#   TAT_ROOT=$PWD/ blender -b -P assets/src/rhythm.py      then fix-zfight, pack-glb, fix-zfight, gz-glb (tools/)
# References: docs/landmarks-references.md. Built square to its own axes: X = u (along the building, east), -Y = v (towards
# Elmore Avenue); the game turns it (src/rhythmsite.js H). Origin = the middle of the front, at the doors' ground height.
# Nodes: rhythm_lod0, rhythm_lod1, rhythm_led (always drawn: the LED lines; its colours are data for the shader in
# rhythmsite.js: r = place along the run, g = height up a tube, b = 0 roof lines, 0.5 the equaliser wall, 1 canopy ceiling).
exec(open(__import__('os').environ.get('TAT_ROOT', './') + 'assets/src/landmarks.py').read(), globals())
NAME = ('RHYTHM DITTY', 'CASINO RESORT')

white, off, grey, pale = lin('#eef0ef'), lin('#d9dcdc'), lin('#a9adb0'), lin('#c9c7c1')
tan, tan2, navy, slate, blue, steel = lin('#b89f78'), lin('#9c845f'), lin('#141d33'), lin('#39435c'), lin('#22304f'), lin('#5b6680')
dark, roofc, brick = lin('#26282c'), lin('#8d8c88'), lin('#7b4a38')
glass = lin('#2b4152')
warm, cool = lin('#ffe2b0'), lin('#dfeaf4')

SF_ = lambda v0: (lambda u, h, d: (u, -(v0 + d), h))           # a wall facing south (towards the road) at v0, u = u
NF_ = lambda v0: (lambda u, h, d: (-u, -(v0 - d), h))          # facing north; u runs backwards (pass -u)
EF_ = lambda u0: (lambda u, h, d: (u0 + d, u, h))              # facing east; u = -v
WF_ = lambda u0: (lambda u, h, d: (u0 - d, -u, h))             # facing west; u = v
P2 = lambda pts: ccw([(u, -v) for u, v in pts])


# the letters: Outfit Bold (Google Fonts, SIL Open Font License), kept with the sources
LETTERS = bpy.data.fonts.load(ROOT + 'assets/src/fonts/Outfit-Bold.ttf')


SIGNW = (0.42, 0.44, 0.5)  # white letters: lower than white, or the glow at night eats their edges


def words(K, s, L, u, h, d, size, col, depth=0.2, res=2, front=False, align='CENTER'):
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body, cu.font, cu.size, cu.extrude, cu.resolution_u, cu.align_x, cu.space_character = s, LETTERS, size * 1.36, depth / 2, res, align, 1.05
    ob = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(ob)
    ev_ = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = ev_.to_mesh()
    for p in me.polygons:
        if p.normal.z < -0.9 or (front and p.normal.z < 0.9):
            continue
        K.face([L(u + me.vertices[i].co.x, h + me.vertices[i].co.y, d - depth / 2 + me.vertices[i].co.z) for i in p.vertices], col if p.normal.z > 0.9 else scale(col, 0.55), NEON)
    ev_.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)


def note(K, L, u, h, s, col, d=0.12, m=NEON):
    """a pair of beamed eighth notes, s metres tall, standing in frame L with its middle at u and its foot at h"""
    def poly(pts, d0, d1):
        ctr = Vector(L(u, h + s / 2, (d0 + d1) / 2))
        K.face([L(a, b, d1) for a, b in pts], col, m)
        n = len(pts)
        for i in range(n):
            (a, b), (c, e) = pts[i], pts[(i + 1) % n]
            K.face([L(a, b, d0), L(c, e, d0), L(c, e, d1), L(a, b, d1)], scale(col, 0.55), m)
    w = s * 0.62
    for x, y in ((u - w / 2, h + s * 0.16), (u + w / 2, h + s * 0.26)):
        rx, ry, t = s * 0.185, s * 0.125, 0.42
        poly([(x + math.cos(a) * rx * math.cos(t) - math.sin(a) * ry * math.sin(t), y + math.cos(a) * rx * math.sin(t) + math.sin(a) * ry * math.cos(t)) for a in [2 * math.pi * i / 16 for i in range(16)]], 0, d)
        sx = x + rx * 0.82
        top = h + s * (0.86 if x < u else 0.96)
        poly([(sx - s * 0.035, y), (sx + s * 0.035, y + s * 0.03), (sx + s * 0.035, top), (sx - s * 0.035, top)], 0, d)
    a, b = u - w / 2 + s * 0.185 * 0.82 - s * 0.035, u + w / 2 + s * 0.185 * 0.82 + s * 0.035
    poly([(a, h + s * 0.72), (b, h + s * 0.82), (b, h + s), (a, h + s * 0.9)], 0, d)


def rhythm(render=True):
    K, E = Kit(716, ao=4.0), Kit(2, ao=0)
    H, HE, HL = 10.8, 14.6, 13.0
    pi = math.pi

    def led(pts, r0, r1, b, dbl=False):  # one LED quad; pts along the run first (a0, a1, b1, b0)
        E.faces.append(([Vector(p) for p in pts], None, NEON, (r0, r1, b)))

    # ------------------------------------------------ the casino hall: tan precast, reveals, piers, a grey cap
    hall = P2([(-42.6, -102), (63.1, -103), (63.1, -87), (73.8, -87), (73.8, 2.4), (16.6, 2.4), (16.6, -27.5), (-42.6, -27.5)])
    for i, L, Ln, mid in sides(hall):
        south = abs(mid[1] + 2.4) < 0.1
        K.quad(L, 0, Ln, -3, 3.0, 0.12, tan)
        K.quad(L, 0, Ln, 3.0, H, 0, navy if south else off)
        K.obox(L, 0, Ln, 3.0, 3.18, -0.05, 0.2, tan2, BODY, ('d-', 'u-', 'u+'))
        K.obox(L, -0.1, Ln + 0.1, H - 0.7, H + 0.7, -0.35, 0.22, grey, BODY, ('h-',))
        if south or Ln < 3:
            continue
        for h in (5.6, 8.0):
            K.quad(L, 0, Ln, h, h + 0.07, 0.02, scale(off, 0.6))
        n = max(1, round(Ln / 9))
        for k in range(1, n):
            K.quad(L, Ln * k / n - 0.05, Ln * k / n + 0.05, 3.2, H - 0.7, 0.02, scale(off, 0.6))
            if k % 2:
                K.obox(L, Ln * k / n + 3, Ln * k / n + 3.5, 4.6, 4.95, 0, 0.35, dark, BODY, ('d-',))  # wall packs
                K.quad(L, Ln * k / n + 3.05, Ln * k / n + 3.45, 4.62, 4.72, 0.36, warm, LIT)
    roof(K, hall, H, roofc)
    # ------------------------------------------------ the event centre rising behind (Ditty Hall)
    ev = P2([(50, -56), (98.7, -54.5), (98.7, -6), (50, -6)])
    for i, L, Ln, mid in sides(ev):
        K.quad(L, 0, Ln, -3, 3.4, 0.1, tan)
        K.quad(L, 0, Ln, 3.4, HE, 0, white if i % 2 else off)
        K.obox(L, -0.1, Ln + 0.1, HE - 0.6, HE + 0.8, -0.35, 0.2, grey, BODY, ('h-',))
        for h in (6.2, 9.0, 11.8):
            K.quad(L, 0, Ln, h, h + 0.07, 0.02, grey)
        for k in range(1, round(Ln / 6)):
            c = Ln * k / round(Ln / 6)
            K.quad(L, c - 0.04, c + 0.04, 3.4, HE - 0.6, 0.02, grey)
    roof(K, ev, HE, roofc)
    LE = EF_(98.7)
    words(K, 'DITTY HALL', LE, 24, 10.0, 0.35, 2.4, SIGNW, 0.2)
    words(K, 'LIVE MUSIC', LE, 24, 8.2, 0.3, 1.1, lin('#59c8ff'), 0.15)
    note(K, LE, 9.5, 8.6, 4.2, lin('#ff4fa3'))
    # its doors: a lit glass front under a flat canopy
    K.quad(LE, 14, 34, 0, 3.4, 0.14, warm, LIT)
    for k in range(11):
        K.obox(LE, 14 + 2 * k - 0.06, 14 + 2 * k + 0.06, 0, 3.4, 0.14, 0.26, dark, BODY, ('d-', 'h-'))
    K.obox(LE, 12.5, 35.5, 3.6, 4.1, 0, 3.6, white, BODY, ('d-',))
    K.quad(LE, 12.7, 35.3, 3.72, 3.98, 3.63, warm, LIT)
    for u in (13, 24, 35):
        K.obox(LE, u - 0.2, u + 0.2, -3, 3.6, 3.0, 3.4, white, BODY, ('h-', 'h+'))

    # ------------------------------------------------ the front wall: dark fins with an LED tube between each pair
    LS = SF_(2.4)
    n = 90
    for k in range(n + 1):
        u = 17.0 + (71.2 - 17.0) * k / n
        if k % 2 == 0:
            K.obox(LS, u - 0.05, u + 0.05, 3.18, H - 0.7, 0, 0.42, blue, BODY, ('d-', 'h-', 'h+'))
        if k < n:
            c = u + (71.2 - 17.0) / n / 2
            for (a, da), (b, db) in (((c - 0.06, 0.06), (c - 0.05, 0.2)), ((c - 0.05, 0.2), (c + 0.05, 0.2)), ((c + 0.05, 0.2), (c + 0.06, 0.06))):
                E.faces.append(([Vector(LS(a, 3.5, da)), Vector(LS(b, 3.5, db)), Vector(LS(b, 9.7, db)), Vector(LS(a, 9.7, da))], [(k / 255, 0, 0.5), (k / 255, 0, 0.5), (k / 255, 1, 0.5), (k / 255, 1, 0.5)], NEON))
    # ------------------------------------------------ the wave corner: layered wavy panels round a rounded corner
    path = [(71.2, 6.3)] + [(71.2 + 1.35 * k, 6.3) for k in range(1, 12)]
    r = 6.0
    path += [(86.3 + r * math.sin(pi / 2 * k / 9), 6.3 - r + r * math.cos(pi / 2 * k / 9)) for k in range(0, 10)] + [(92.3, -0.6 - 1.35 * k) for k in range(0, 5)]
    HW = 9.6
    K.prism(P2(path + [(71.2, -6)]), HW - 0.2, HW, roofc, sides=False)
    cum = [0]
    for i in range(1, len(path)):
        cum.append(cum[-1] + math.dist(path[i - 1], path[i]))
    wv = [lambda s: 2.4 + 0.0 * s, lambda s: 4.4 + 0.75 * math.sin(s * 0.27 + 0.4), lambda s: 5.9 + 0.8 * math.sin(s * 0.21 + 2.2), lambda s: 7.5 + 0.5 * math.sin(s * 0.3 + 4.0), lambda s: HW]
    cols = [slate, steel, navy, slate, navy]

    def strip(P, C, lo, hi, d, col, seam=False):
        for i in range(len(P) - 1):
            L, Ln = frame((P[i][0], -P[i][1]), (P[i + 1][0], -P[i + 1][1]))
            a0, a1, b0, b1 = lo(C[i]), lo(C[i + 1]), hi(C[i]), hi(C[i + 1])
            K.face([L(0, a0, d), L(Ln, a1, d), L(Ln, b1, d), L(0, b0, d)], col)
            K.face([L(0, b0, d), L(Ln, b1, d), L(Ln, b1, 0), L(0, b0, 0)], scale(col, 1.3))
            if seam:
                K.quad(L, -0.02, 0.02, max(a0, 0), min(b0, HW) - 0.02, d + 0.012, scale(col, 0.45))
    strip(path, cum, lambda s: -3, wv[0], 0.34, tan)
    for j in range(4):
        strip(path, cum, wv[j], wv[j + 1], [0.12, 0.28, 0.1, 0.24][j], cols[j], True)
    strip(path, cum, lambda s: HW, lambda s: HW + 0.45, 0.4, grey)
    K.quad(WF_(71.2), 2.4, 6.3, -3, HW, 0, navy)
    K.quad(NF_(-6), -92.3, -71.2, H - 1.5, HW, 0, slate)
    # up-lights washing the tan base
    for i in (3, 7, 11, 16, 20):
        L, Ln = frame((path[i][0], -path[i][1]), (path[i + 1][0], -path[i + 1][1]))
        K.obox(L, 0, 0.35, 1.9, 2.15, 0.34, 0.75, dark, BODY, ('d-',))
        K.quad(L, 0.04, 0.31, 1.88, 1.89, 0.7, warm, LIT)
        K.face([L(0.04, 1.895, 0.4), L(0.04, 1.895, 0.7), L(0.31, 1.895, 0.7), L(0.31, 1.895, 0.4)], warm, LIT)

    # ------------------------------------------------ the entry lobby: tall white portal, two storeys of lit glass
    lob = P2([(-16.1, -30), (16.6, -30), (16.6, 0), (-16.1, 0)])
    K.prism(lob, HL - 0.2, HL, roofc, sides=False)
    LF = SF_(0)
    for i, L, Ln, mid in sides(lob):
        if mid[1] > -0.5 and abs(mid[1]) < 0.1:  # the front
            continue
        K.quad(L, 0, Ln, -3, HL, 0, white)
        for h in (4.2, 8.4):
            K.quad(L, 0, Ln, h, h + 0.08, 0.02, grey)
    K.quad(LF, -16.1, -12.6, -3, HL, 0, white)
    K.quad(LF, 13.1, 16.6, -3, HL, 0, white)
    K.quad(LF, -12.6, 13.1, 10.6, HL, 0, white)
    K.quad(LF, -12.6, 13.1, -3, 0.35, -0.3, tan)
    for a, c in ((-12.6, 1), (13.1, -1)):
        K.face([LF(a, -1, 0), LF(a, 10.6, 0), LF(a, 10.6, -0.3), LF(a, -1, -0.3)][::c], scale(white, 0.7))
    K.face([LF(-12.6, 10.6, 0), LF(13.1, 10.6, 0), LF(13.1, 10.6, -0.3), LF(-12.6, 10.6, -0.3)][::-1], scale(white, 0.5))
    nb = 13
    for k in range(nb):
        a, b = -12.6 + 25.7 * k / nb, -12.6 + 25.7 * (k + 1) / nb
        for j, (z0, z1) in enumerate(((0.35, 3.9), (4.1, 7.2), (7.4, 10.6))):
            K.quad(LF, a + 0.06, b - 0.06, z0, z1, -0.28, warm if K.rnd.random() < 0.75 else cool, LIT)
    for k in range(nb + 1):
        c = -12.6 + 25.7 * k / nb
        K.obox(LF, c - 0.05, c + 0.05, 0.35, 10.6, -0.28, -0.08, dark, BODY, ('d-', 'h-', 'h+'))
    for z in (4.0, 7.3):
        K.obox(LF, -12.6, 13.1, z - 0.1, z + 0.1, -0.28, -0.05, dark, BODY, ('d-', 'u-', 'u+'))
    for i, L, Ln, mid in sides(lob):
        K.obox(L, -0.15, Ln + 0.15, HL - 0.1, HL + 0.9, -0.35, 0.25, grey, BODY, ('h-',))
    # the vestibule: a glass box with the doors
    vx = (-5.0, 7.0)
    LV = SF_(6.0)
    K.box(vx[0] - 0.3, vx[1] + 0.3, -6.3, 0, 4.0, 4.55, white, BODY, ())
    for u in vx:
        L = WF_(u) if u < 0 else EF_(u)
        a, b = (0.0, 6.0) if u < 0 else (-6.0, 0.0)
        K.quad(L, a, b, -3, 0.12, 0, tan)
        for k in range(3):
            K.quad(L, a + 2 * k + 0.05, a + 2 * k + 1.95, 0.12, 4.0, -0.02, warm, LIT)
            K.obox(L, a + 2 * k - 0.05, a + 2 * k + 0.05, 0.12, 4.0, -0.02, 0.06, dark, BODY, ('d-', 'h-', 'h+'))
    K.quad(LV, vx[0], vx[1], -3, 0.04, 0, tan)
    for k in range(8):
        a = vx[0] + 1.5 * k
        K.quad(LV, a + 0.05, a + 1.45, 0.12, 2.65, -0.03, warm, LIT)
        K.quad(LV, a + 0.05, a + 1.45, 2.75, 4.0, -0.03, cool, LIT)
        K.obox(LV, a - 0.05, a + 0.05, 0.04, 4.0, -0.04, 0.07, dark, BODY, ('d-', 'h-', 'h+'))
        K.obox(LV, a + (1.28 if k % 2 == 0 else 0.16), a + (1.34 if k % 2 == 0 else 0.22), 0.75, 1.75, 0.0, 0.09, lin('#d7d9da'), BODY, ('d-',))
    K.obox(LV, vx[1] - 0.05, vx[1] + 0.05, 0.04, 4.0, -0.04, 0.07, dark, BODY, ('d-', 'h-', 'h+'))
    K.obox(LV, vx[0], vx[1], 2.65, 2.75, -0.04, 0.06, dark, BODY, ('d-',))
    K.obox(LV, vx[0], vx[1], 0.04, 0.12, -0.04, 0.05, dark, BODY, ('d-', 'h-'))

    # ------------------------------------------------ canopies: a leaf-shaped plate rising to points at its ends
    def plate(u0, u1, back, front, z, thick, tag, nu=30, edge=0.62, ceil=None):
        """back(u) / front(u): its edges in v; z(u): its soffit; thick(u) in the middle, `edge` at the front lip"""
        us = [u0 + (u1 - u0) * k / nu for k in range(nu + 1)]
        rows = []
        for u in us:
            b, f, zz, t = back(u), front(u), z(u), thick(u)
            m = b + (f - b) * 0.55
            rows.append([(u, -b, zz), (u, -m, zz - 0.05), (u, -f, zz + 0.12), (u, -f, zz + 0.12 + edge), (u, -m, zz + t), (u, -b, zz + t)])
        for i in range(nu):
            A, B_ = rows[i], rows[i + 1]
            K.face([A[0], B_[0], B_[1], A[1]], (white[0] * 0.95, white[1] * 0.78, white[2] * 0.93))  # (a touch of rose: the ground's green light on it comes out white)
            K.face([A[1], B_[1], B_[2], A[2]], (white[0], white[1] * 0.82, white[2] * 0.98))
            K.face([A[2], B_[2], B_[3], A[3]], white)
            K.face([A[3], B_[3], B_[4], A[4]], off)
            K.face([A[4], B_[4], B_[5], A[5]], off)
            K.face([A[5], B_[5], B_[0], A[0]], white)
            # the LED line under the lip
            p, q = A[2], B_[2]
            led([(p[0], p[1] - 0.03, p[2] + 0.08), (q[0], q[1] - 0.03, q[2] + 0.08), (q[0], q[1] - 0.03, q[2] + 0.2), (p[0], p[1] - 0.03, p[2] + 0.2)], (p[0] + 110) / 220, (q[0] + 110) / 220, 0)
            if ceil:
                for j, w in enumerate(ceil):  # wavy lines on the ceiling
                    pt = lambda u, off_: (lambda b, f, zz: (u, -(b + (f - b) * (w + 0.035 * math.sin(u * 0.33 + j * 0.9)) + off_), zz - 0.075))(back(u), front(u), z(u))
                    if back(us[i]) + 2.0 > front(us[i]) or back(us[i + 1]) + 2.0 > front(us[i + 1]):
                        continue
                    led([pt(us[i], 0.07), pt(us[i], -0.07), pt(us[i + 1], -0.07), pt(us[i + 1], 0.07)], (us[i] + 110) / 220 + j * 0.07, (us[i + 1] + 110) / 220 + j * 0.07, 1)
        for r_, s in ((rows[0], -1), (rows[-1], 1)):
            K.oface([Vector(p) for p in r_], Vector((0, r_[0][1], 0)) if s > 0 else Vector((r_[0][0] + 10, r_[0][1], r_[0][2])), white)
        return rows

    zc = lambda u: 5.9 + 1.5 * (abs(u - 2) / 36) ** 1.7
    back = lambda u: 1.5 + (3.5 if abs(u - 1) < 19 else 3.5 + 8.0 * ((abs(u - 1) - 19) / 17) ** 1.6) - (0 if abs(u - 1) < 19 else 0)
    front = lambda u: 26.5 - 8.5 * (abs(u - 1) / 36) ** 2.2
    plate(-34, 36, back, front, zc, lambda u: 1.35 - 0.55 * (abs(u - 1) / 36), 'c', nu=34, ceil=(0.14, 0.27, 0.4, 0.53, 0.66, 0.79, 0.91))
    # can lights between the lines
    for i in range(10):
        for j in range(4):
            u = -25 + 5.8 * i
            b, f = back(u), front(u)
            v = b + (f - b) * (0.2 + 0.26 * j)
            z = zc(u) - 0.085
            K.face([(u + 0.28 * math.cos(a), -v + 0.28 * math.sin(a), z) for a in [-2 * pi * k / 8 for k in range(8)]], warm, LIT)
    # the upper tier over the glass
    plate(-24, 21, lambda u: 0.1, lambda u: 4.4 + 2.0 * math.cos((u + 1.5) / 46 * pi), lambda u: 10.75 + 1.1 * (abs(u + 1) / 24) ** 1.6, lambda u: 0.95 - 0.35 * abs(u + 1) / 24, 't', nu=20)
    # tapered white pillars on stone plinths (clear of the drive: it runs v 13-18 between u -20 and 24)
    for u, v in ((-15, 9.0), (-9.2, 9.0), (11.2, 9.0), (17, 9.0), (-13, 22.6), (-4.4, 23.4), (4.2, 23.6), (12.8, 23.0)):
        t = zc(u) - 0.05
        K.box(u - 0.75, u + 0.75, -v - 0.75, -v + 0.75, -3, 0.5, tan2)
        lo, hi = 0.5, 0.78
        for (ax, ay), (bx, by) in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
            K.face([(u + ax * lo, -v + ay * lo, 0.5), (u + bx * lo, -v + by * lo, 0.5), (u + bx * hi, -v + by * hi, t), (u + ax * hi, -v + ay * hi, t)], white)
        K.box(u - 0.66, u + 0.66, -v - 0.66, -v + 0.66, 0.5, 0.56, warm, LIT)

    # ------------------------------------------------ the name on the roof of the lobby: letters on a navy band
    LR = SF_(-3.0)
    K.obox(LR, -17.0, 18.0, HL + 1.0, HL + 6.6, -0.7, 0, navy, BODY, ())
    for u in range(-15, 18, 6):
        K.rod((u, 3.7, HL), (u, 7.2, HL), 0.08, dark)
        K.rod((u, 3.7, HL + 5.6), (u, 7.2, HL + 0.1), 0.09, dark)
    words(K, NAME[0], LR, 2.6, HL + 3.0, 0.3, 3.35, SIGNW, 0.3)
    words(K, NAME[1], LR, 2.6, HL + 1.45, 0.25, 1.25, lin('#59c8ff'), 0.2)
    note(K, LR, -14.3, HL + 1.5, 4.6, lin('#ff4fa3'), 0.35)
    for (u0, h0, u1, h1) in ((-17.1, HL + 0.9, 18.1, HL + 0.9), (18.1, HL + 0.9, 18.1, HL + 6.7), (18.1, HL + 6.7, -17.1, HL + 6.7), (-17.1, HL + 6.7, -17.1, HL + 0.9)):
        horiz = h0 == h1
        for k in range(8):
            f0, f1 = k / 8, (k + 1) / 8
            a, b = (u0 + (u1 - u0) * f0, h0 + (h1 - h0) * f0), (u0 + (u1 - u0) * f1, h0 + (h1 - h0) * f1)
            q = [LR(a[0], a[1], 0.06), LR(b[0], b[1], 0.06), LR(b[0] + (0 if horiz else -0.18), b[1] + (0.18 if horiz else 0), 0.06), LR(a[0] + (0 if horiz else -0.18), a[1] + (0.18 if horiz else 0), 0.06)]
            nrm = (Vector(q[1]) - Vector(q[0])).cross(Vector(q[2]) - Vector(q[1]))
            pr = ((a[0] + a[1] + 40) / 120, (b[0] + b[1] + 40) / 120)
            if nrm.y > 0:
                q, pr = [q[1], q[0], q[3], q[2]], pr[::-1]
            led(q, *pr, 0)

    # ------------------------------------------------ the hotel: brick ground floor, five white floors, the wave roof
    u0, u1, v0, v1 = -106.5, -32.3, -45.4, -22.3
    G0, FH, NF = 6.0, 3.3, 5
    top = G0 + FH * NF
    hot = P2([(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    for i, L, Ln, mid in sides(hot):
        long_ = Ln > 50
        K.quad(L, 0, Ln, -3, G0 - 0.35, 0, brick)
        K.obox(L, -0.25, Ln + 0.25, G0 - 0.35, G0, -0.05, 0.3, white, BODY, ('d-',))
        nb = round(Ln / 3.7)
        glz = 7.4 if long_ and mid[1] < 30 else 0  # the glazed corner by the lobby (its south side)
        a, b = 0.6, Ln - 0.6 - glz
        for k in range(int((b - a) / 7.4)):  # ground-floor windows
            c = a + 3.7 + 7.4 * k
            if c + 2 < b:
                K.quad(L, c - 2, c + 2, 3.2, 5.2, 0.03, warm if K.rnd.random() < 0.6 else glass, LIT if K.rnd.random() < 0.6 else GLASS)
                K.obox(L, c - 2.15, c + 2.15, 3.0, 3.2, 0, 0.14, tan, BODY, ('d-', 'u-', 'u+'))
        bays = round((b - a) / 3.7)
        windows(K, L, a, b, G0, FH, NF, bays, white, wf=0.68, hf=0.56, rec=0.22, lit=0.42, glass=glass, litc=warm, pair=True)
        if glz:
            K.quad(L, b + 0.6, Ln, G0, top, 0, glass, GLASS)
            for f in range(NF * 2):
                K.obox(L, b + 0.6, Ln, G0 + f * FH / 2 - 0.05, G0 + f * FH / 2 + 0.05, 0, 0.1, white if f % 2 == 0 else dark, BODY, ('d-', 'u-', 'u+'))
            for k in range(5):
                c = b + 0.6 + (Ln - b - 0.6) * k / 4
                K.obox(L, c - 0.05, c + 0.05, G0, top, 0, 0.12, dark, BODY, ('d-', 'h-', 'h+'))
            K.quad(L, b + 0.8, Ln - 0.2, 0.4, G0 - 0.5, 0.04, warm, LIT)
        for f in range(1, NF):  # slab lines, and a dark ribbon between the paired windows
            K.obox(L, 0, Ln, G0 + f * FH - 0.14, G0 + f * FH + 0.14, 0, 0.16, off, BODY, ('d-',))
        for k in range(0, bays + 1, 4):
            c = a + (b - a) * k / bays
            K.obox(L, c - 0.16, c + 0.16, G0, top, 0, 0.34, white, BODY, ('d-', 'h-', 'h+'))
    # the wave roof: a plate over the slab, rising and falling along its length, its lip lit
    zr = lambda u: top + 1.35 + 1.25 * math.sin((u - u0) / 74.2 * 2 * pi * 1.25 + 0.6)
    nu = 40
    us = [u0 - 2.6 + (u1 - u0 + 5.2) * k / nu for k in range(nu + 1)]
    for i in range(nu):
        a, b = us[i], us[i + 1]
        za, zb = zr(a), zr(b)
        S0, N0 = -(v1 + 2.2), -(v0 - 2.2)
        K.face([(a, N0, za), (b, N0, zb), (b, S0, zb), (a, S0, za)], scale(white, 0.75))                        # soffit
        K.face([(a, S0, za + 0.55), (b, S0, zb + 0.55), (b, N0, zb + 0.55), (a, N0, za + 0.55)], roofc)          # top
        K.face([(a, S0, za), (b, S0, zb), (b, S0, zb + 0.55), (a, S0, za + 0.55)], white)
        K.face([(b, N0, zb), (a, N0, za), (a, N0, za + 0.55), (b, N0, zb + 0.55)], white)
        for y, s in ((S0 - 0.03, 1), (N0 + 0.03, -1)):
            q = [(a, y, za + 0.12), (b, y, zb + 0.12), (b, y, zb + 0.34), (a, y, za + 0.34)]
            r0, r1 = (a + 110) / 220, (b + 110) / 220
            if s < 0:
                q, r0, r1 = [q[1], q[0], q[3], q[2]], r1, r0
            led(q, r0, r1, 0)
        # the wall from the top floor up to the soffit
        a2, b2 = max(a, u0), min(b, u1)
        if b2 > a2:
            K.face([(a2, -v1, top), (b2, -v1, top), (b2, -v1, zr(b2)), (a2, -v1, zr(a2))], white)
            K.face([(b2, -v0, top), (a2, -v0, top), (a2, -v0, zr(a2)), (b2, -v0, zr(b2))], white)
    for u, L, a, b, ue, s in ((u0, WF_(u0), v0, v1, us[0], -1), (u1, EF_(u1), -v1, -v0, us[-1], 1)):
        K.quad(L, a, b, top, zr(u), 0, white)
        z = zr(ue)
        LL = WF_(ue) if s < 0 else EF_(ue)
        K.quad(LL, a - 2.2, b + 2.2, z, z + 0.55, 0, white)
        for k in range(6):
            p, q = a - 2.2 + (b - a + 4.4) * k / 6, a - 2.2 + (b - a + 4.4) * (k + 1) / 6
            led([LL(p, z + 0.12, 0.03), LL(q, z + 0.12, 0.03), LL(q, z + 0.34, 0.03), LL(p, z + 0.34, 0.03)], (ue + 110 + p * 0.3) / 260, (ue + 110 + q * 0.3) / 260, 0)
    # the name on the hotel's west end, and on the north side for the interstate
    LW = WF_(u0)
    K.obox(LW, -42.0, -25.7, top - 3.1, top - 0.5, 0.36, 0.55, navy, BODY, ('d-',))
    words(K, NAME[0], LW, -33.85, top - 2.55, 0.75, 2.0, SIGNW, 0.18)
    LN = NF_(-102.6)
    words(K, NAME[0], LN, -18, 5.7, 0.7, 3.4, SIGNW, 0.25)
    words(K, NAME[1], LN, 14, 6.1, 0.65, 2.2, lin('#59c8ff'), 0.2)
    note(K, LN, -35.5, 5.2, 4.6, lin('#ff4fa3'), 0.6)
    # the glass link between the hotel and the lobby
    link = P2([(-32.3, -44), (-16.1, -44), (-16.1, -27.5), (-32.3, -27.5)])
    K.prism(link, -3, 0.3, tan, top=False)
    LK = SF_(-27.5)
    K.quad(LK, -32.3, -16.1, 0.3, 7.6, 0, warm, LIT)
    for k in range(9):
        c = -32.3 + 16.2 * k / 8
        K.obox(LK, c - 0.06, c + 0.06, 0.3, 7.6, 0, 0.16, dark, BODY, ('d-', 'h-', 'h+'))
    K.obox(LK, -32.3, -16.1, 3.7, 3.9, 0, 0.18, dark, BODY, ('d-', 'u-', 'u+'))
    K.obox(LK, -32.3, -16.1, 7.6, 9.0, -0.3, 0.5, white, BODY, ('d-', 'u-', 'u+'))
    roof(K, link, 8.8, roofc)
    # ------------------------------------------------ roofs: air handlers in rows, ducts, hatches; the hotel's lift house
    rnd = K.rnd
    for i in range(5):
        for j in range(3):
            u, v = -30 + 19 * i + rnd.uniform(-1, 1), -90 + 20 * j
            K.box(u - 3.2, u + 3.2, -v - 1.3, -v + 1.3, H + 0.35, H + 2.5, lin('#b9bcbb'))
            K.box(u - 3.0, u + 3.0, -v - 1.1, -v + 1.1, H, H + 0.35, dark)
            for k in (-1, 1):
                K.cyl(u + 1.6 * k, -v, 0.75, H + 2.5, H + 2.75, dark, seg=10)
            K.box(u + 3.2, u + 7.0, -v - 0.4, -v + 0.4, H + 0.6, H + 1.5, lin('#c6c8c6'))
    for i in range(4):
        u = 57 + 10.5 * i
        K.box(u - 2.4, u + 2.4, 28, 31, HE, HE + 2.0, lin('#b9bcbb'))
    # ------------------------------------------------ the back: loading docks and a service yard
    LB = NF_(-103.0)
    for k in range(4):
        c = -30 - 5.2 * k
        K.obox(LB, c - 1.7, c + 1.7, 1.2, 4.6, 0.0, 0.16, dark, BODY, ('d-', 'h-'))
        for q in range(6):
            K.quad(LB, c - 1.5, c + 1.5, 1.3 + q * 0.53, 1.3 + q * 0.53 + 0.48, 0.18, lin('#c9ccca'))
        K.obox(LB, c - 1.9, c + 1.9, 4.7, 5.0, 0, 1.4, dark, BODY, ('d-',))
    lod0 = K.obj('rhythm_lod0')

    # ------------------------------------------------ the far version
    F = Kit(9, ao=4.0)
    F.prism(hall, -3, H + 0.6, off, topcol=roofc)
    F.prism(ev, -3, HE + 0.8, white, topcol=roofc)
    F.quad(LS, 16.6, 71.2, 3.1, H, 0.06, navy)
    F.quad(LS, 16.6, 71.2, -3, 3.1, 0.08, tan)
    fp = path[::3] + [path[-1]]
    F.prism(P2(fp + [(71.2, -6)]), 2.4, HW + 0.4, slate, topcol=roofc)
    F.prism(P2(fp + [(71.2, -6)]), -3, 2.4, tan, top=False)
    F.prism(lob, -3, HL + 0.9, white, topcol=roofc)
    F.quad(LF, -12.6, 13.1, 0.35, 10.6, 0.05, warm, LIT)
    F.box(vx[0], vx[1], -6, 0, -3, 4.5, warm, LIT)
    F.box(vx[0] - 0.3, vx[1] + 0.3, -6.3, 0, 4.5, 4.7, white)
    F.obox(LR, -17.0, 18.0, HL + 0.9, HL + 6.6, -0.7, 0, navy, BODY, ())
    words(F, NAME[0], LR, 2.6, HL + 3.0, 0.2, 3.35, SIGNW, 0.1, 1, True)
    words(F, NAME[1], LR, 2.6, HL + 1.45, 0.2, 1.25, lin('#59c8ff'), 0.1, 1, True)
    note(F, LR, -14.3, HL + 1.5, 4.6, lin('#ff4fa3'), 0.2)
    words(F, NAME[0], LN, -18, 5.7, 0.5, 3.4, SIGNW, 0.1, 1, True)
    words(F, NAME[1], LN, 14, 6.1, 0.5, 2.2, lin('#59c8ff'), 0.1, 1, True)
    lod1_bands(F, hot, G0, NF, FH, white, hf=0.5)
    F.prism(P2([(u0 - 0.15, v0 - 0.15), (u1 + 0.15, v0 - 0.15), (u1 + 0.15, v1 + 0.15), (u0 - 0.15, v1 + 0.15)]), -3, G0, brick, topcol=white)
    for i in range(0, nu, 4):
        a, b = us[i], us[i + 4]
        za, zb = zr(a), zr(b)
        S0, N0 = -(v1 + 2.2), -(v0 - 2.2)
        F.face([(a, S0, za + 0.55), (b, S0, zb + 0.55), (b, N0, zb + 0.55), (a, N0, za + 0.55)], roofc)
        F.face([(a, N0, za), (b, N0, zb), (b, S0, zb), (a, S0, za)], scale(white, 0.75))
        for y, s in ((S0, 1), (N0, -1)):
            q = [(a, y, za), (b, y, zb), (b, y, zb + 0.55), (a, y, za + 0.55)]
            F.face(q[::s], white)
            q = [(a, y - s * (-2.2), top - 0.1), (b, y - s * (-2.2), top - 0.1), (b, y - s * (-2.2), zb), (a, y - s * (-2.2), za)]
            F.face(q[::s], white)
    F.prism(link, -3, 9, warm, LIT, topcol=white)
    for (a0, b0, bk, fr, zz) in ((-34, 36, back, front, zc), (-24, 21, lambda u: 0.1, lambda u: 6.0, lambda u: 10.8)):
        ks = [a0 + (b0 - a0) * k / 8 for k in range(9)]
        for a, b in zip(ks, ks[1:]):
            A = [(a, -bk(a), zz(a)), (b, -bk(b), zz(b)), (b, -fr(b), zz(b)), (a, -fr(a), zz(a))]
            F.face(A, warm if zz is zc else white, LIT if zz is zc else BODY)
            U = [(x, y, z + 0.6) for x, y, z in A]
            F.face(U[::-1], off)
            F.face([A[3], A[2], U[2], U[3]], white)
    for u, v in ((-15, 9.0), (-9.2, 9.0), (11.2, 9.0), (17, 9.0), (-13, 22.6), (-4.4, 23.4), (4.2, 23.6), (12.8, 23.0)):
        F.box(u - 0.65, u + 0.65, -v - 0.65, -v + 0.65, -3, zc(u), white)
    lod1 = F.obj('rhythm_lod1')

    # ------------------------------------------------ the LED node (vertex colours are data, see the top)
    Kd = Kit(3, ao=0)
    bm = bmesh.new()
    col = bm.loops.layers.float_color.new('Col')
    for f in E.faces:
        if f[1] is None:
            (r0, r1, b), cs = f[3], None
            cs = [(r0, 0, b), (r1, 0, b), (r1, 1, b), (r0, 1, b)] if b != 1 else [(r0, 0, b), (r0, 1, b), (r1, 1, b), (r1, 0, b)]
        else:
            cs = f[1]
        fc = bm.faces.new([bm.verts.new(p) for p in f[0]])
        fc.material_index = NEON
        for lp, c in zip(fc.loops, cs):
            lp[col] = (min(1, c[0]), c[1], c[2], 1)
    me = bpy.data.meshes.new('rhythm_led')
    bm.to_mesh(me)
    bm.free()
    me.color_attributes.active_color = me.color_attributes['Col']
    lo = bpy.data.objects.new('rhythm_led', me)
    link_ = globals()['link']
    link_(lo)
    for mn in MATS:
        me.materials.append(lm_mat(mn))
    if render:
        for i, (t, d, yaw, pit) in enumerate((((0, -5, 6), 95, 22, 9), ((20, 20, 0), 260, 200, 28), ((-60, 30, 8), 130, -35, 14), ((60, -5, 5), 75, 30, 8), ((1, -14, 4), 34, 5, 4))):
            for o in (lod1,):
                o.hide_render = True
            lm_preview(os.environ.get('SHOTS', '/tmp/') + 'rh_%d.png' % i, t, d, yaw, pit, (1100, 620), 32)
            bpy.ops.render.render(write_still=True)
        lod1.hide_render, lod0.hide_render, lo.hide_render = False, True, True
        lm_preview(os.environ.get('SHOTS', '/tmp/') + 'rh_far.png', (0, 0, 6), 160, 22, 12, (1100, 620), 32)
        bpy.ops.render.render(write_still=True)
        lod0.hide_render = lo.hide_render = False
    return finish('rhythm', [lod0, lod1, lo], (0, 0))


def rhythmsign(render=True):
    """the roadside pylon on the entry drive's median: a stone base, two white blades with a wave between them, the name
    and a video board both ways (the board's faces are the node rhythmsign_screen, uv from its colours: rhythmsite.js)"""
    K, S = Kit(4, ao=3), Kit(5, ao=0)
    K.box(-3.6, 3.6, -1.1, 1.1, -2, 0.9, tan2)
    K.box(-3.75, 3.75, -1.25, 1.25, 0.9, 1.05, white, BODY, ())
    for s in (-1, 1):
        K.box(s * 3.3 - 0.3, s * 3.3 + 0.3, -0.5, 0.5, 1.05, 15.0 if s < 0 else 12.6, white, BODY)
    K.box(-3.0, 3.0, -0.38, 0.38, 2.2, 6.4, dark, BODY, ())
    K.box(-3.0, 3.0, -0.42, 0.42, 6.9, 12.2, navy, BODY, ())
    # the swoosh over the top
    n = 16
    for k in range(n):
        a, b = -4.6 + 9.2 * k / n, -4.6 + 9.2 * (k + 1) / n
        z = lambda u: 13.6 - 0.16 * u + 0.8 * math.sin(u * 0.75 + 2.2)
        for y, s in ((-0.6, 1), (0.6, -1)):
            q = [(a, y, z(a)), (b, y, z(b)), (b, y, z(b) + 0.4), (a, y, z(a) + 0.4)]
            K.face(q[::s], white)
            q = [(a, y - s * 0.02, z(a) + 0.12), (b, y - s * 0.02, z(b) + 0.12), (b, y - s * 0.02, z(b) + 0.28), (a, y - s * 0.02, z(a) + 0.28)]
            K.face(q[::s], lin('#59c8ff') if k % 2 else lin('#ff4fa3'), NEON)
        K.face([(a, -0.6, z(a) + 0.4), (b, -0.6, z(b) + 0.4), (b, 0.6, z(b) + 0.4), (a, 0.6, z(a) + 0.4)], white)
        K.face([(a, 0.6, z(a)), (b, 0.6, z(b)), (b, -0.6, z(b)), (a, -0.6, z(a))], off)
    for L in ((lambda u, h, d: (u, -0.42 - d, h)), (lambda u, h, d: (-u, 0.42 + d, h))):
        words(K, 'RHYTHM', L, 0.98, 10.1, 0.16, 0.8, SIGNW, 0.12)
        words(K, 'DITTY', L, 0.98, 8.95, 0.16, 0.8, SIGNW, 0.12)
        words(K, NAME[1], L, 0, 7.35, 0.13, 0.56, lin('#59c8ff'), 0.08)
        note(K, L, -2.3, 8.95, 1.85, lin('#ff4fa3'), 0.18)
        q = [L(-2.8, 2.4, -0.02), L(2.8, 2.4, -0.02), L(2.8, 6.2, -0.02), L(-2.8, 6.2, -0.02)]
        S.faces.append(([Vector(p) for p in q], None, NEON))
    lod0 = K.obj('rhythmsign_lod0')
    bm = bmesh.new()
    col = bm.loops.layers.float_color.new('Col')
    for pts, _, m in S.faces:
        f = bm.faces.new([bm.verts.new(p) for p in pts])
        f.material_index = m
        for lp, c in zip(f.loops, ((0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0))):
            lp[col] = (*c, 1)
    me = bpy.data.meshes.new('rhythmsign_screen')
    bm.to_mesh(me)
    bm.free()
    me.color_attributes.active_color = me.color_attributes['Col']
    so = bpy.data.objects.new('rhythmsign_screen', me)
    link(so)
    for mn in MATS:
        me.materials.append(lm_mat(mn))
    if render:
        lm_preview(os.environ.get('SHOTS', '/tmp/') + 'rh_sign.png', (0, 0, 7), 24, 25, 6, (600, 700), 32)
        bpy.ops.render.render(write_still=True)
    return finish('rhythmsign', [lod0, so], (0, 0))


if bpy.app.background and os.environ.get('RHYTHM', '1') == '1':
    bpy.context.scene.name = LM_SCENE
    B['rhythm'], B['rhythmsign'] = rhythm, rhythmsign
    for nm in ('rhythm', 'rhythmsign'):
        print('RESULT', nm, build(nm, bool(os.environ.get('SHOTS'))))
