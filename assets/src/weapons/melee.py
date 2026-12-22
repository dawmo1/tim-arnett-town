# Things to swing, and a fist (run by ../weapons.py).


@build
def bat():
    # an ash bat: knob, taped handle, a long taper to a rounded barrel with a cupped end
    L = [(0.071, 0), (0.0705, 0.018), (0.066, 0.0245), (0.058, 0.0262), (0.052, 0.0235), (0.046, 0.0165), (0.0, 0.0148), (-0.12, 0.0152), (-0.25, 0.0185), (-0.38, 0.0245), (-0.5, 0.0305), (-0.62, 0.0345), (-0.76, 0.0355), (-0.82, 0.0348), (-0.84, 0.032), (-0.849, 0.025), (-0.85, 0.018), (-0.845, 0.013), (-0.84, 0)]
    p = [lathe(L, 'ash', n=30)]
    for i in range(17):  # the tape, one turn over the next
        y = 0.04 - i * 0.0102
        r = 0.0162 + max(0, -y - 0.09) * 0.012
        q = lathe([(y + 0.0056, r - 0.0004), (y + 0.005, r + 0.0009), (y - 0.005, r + 0.0002), (y - 0.0056, r - 0.0008)], 'tape', n=18)
        p.append(move(q, rz=0.05, piv=(0, y, 0)))
    p += [rod(-0.139, -0.1345, 0.0174, 'red', n=20), rod(-0.44, -0.434, 0.0278, 'hole', n=30, c=0.0006), rod(-0.452, -0.446, 0.0284, 'red', n=30, c=0.0006)]
    for s in (-1, 1):
        p += [move(label('RIVER BANDIT', 0.026, (0, 0, 0), 'hole', s, 0.0006), (s * 0.0349, -0.66, 0.0)), move(label('DAVENPORT  IOWA', 0.0105, (0, 0, 0), 'hole', s, 0.0006), (s * 0.0342, -0.655, -0.0195), ry=s * 0.55, piv=(0, 0, 0))]

    for i, (y, a) in enumerate(((-0.72, 0.8), (-0.79, 2.4), (-0.7, 4.0), (-0.77, 5.3))):  # scuffs from use
        q = plate(slot(y, 0, 0.022, 0.0045, 3, 0.4 * i), 0.0006, 'putty', bev=0, x=0.0355)
        q.data.transform(Matrix.Rotation(a, 4, 'Y'))
        p.append(q)
    weapon('bat', p, (0, -0.85, 0), ao=0.03)


@build
def knife():
    # a clip-point fighting knife: fuller, sawback, ground edge, stacked grip
    w = 0.0052
    p = [plate([(-0.052, 0.0145), (-0.15, 0.0148), (-0.168, 0.0135, 0.01), (-0.205, 0.0025), (-0.222, -0.0095), (-0.205, -0.0085, 0.02), (-0.18, -0.0105, 0.03), (-0.13, -0.0115), (-0.052, -0.0105)], w, 'blade', bev=0.0012)]
    # the ground edge: a wedge under the flat
    e = [(-0.06, -0.010), (-0.13, -0.0112), (-0.18, -0.0102), (-0.206, -0.0082), (-0.2215, -0.0094)]
    f = [(-0.06, -0.0172), (-0.13, -0.0185), (-0.18, -0.0172), (-0.206, -0.0133), (-0.2215, -0.0098)]
    V = [(s * w * 0.46, *a) for s in (-1, 1) for a in e] + [(0, *a) for a in f]
    F = []
    for i in range(4):
        F += [(i, i + 1, 10 + i + 1, 10 + i), (5 + i, 10 + i, 10 + i + 1, 5 + i + 1)]
    p += [_mesh('edge', V, F + [(0, 10, 5)], 'edge')]
    p += [plate(slot(-0.112, 0.0075, 0.095, 0.0042, 4), w + 0.0004, 'dark', bev=0)]
    b = p[0]
    for i in range(9):
        cut(b, plate([(-0.068 - i * 0.0068, 0.0165), (-0.0715 - i * 0.0068, 0.0112), (-0.0745 - i * 0.0068, 0.0165)], 0.02, 'hole', bev=0))
    p += [plate([(-0.056, 0.026, 0.006), (-0.046, 0.026, 0.004), (-0.046, -0.026, 0.004), (-0.056, -0.026, 0.006)], 0.0165, 'dark', bev=0.003, seg=2)]
    p += [loft([(-0.046, 0, 0.0175, 0.0265, 0.0085), (-0.02, 0, 0.0205, 0.0305, 0.0098), (0.01, 0, 0.0198, 0.0285, 0.0095), (0.034, 0, 0.0205, 0.0305, 0.0098), (0.05, 0, 0.0185, 0.0275, 0.009)], 'walnut', n=5, sub=3)]
    p += [loft([(y - 0.0014, 0, 0.0208 , 0.0302, 0.0098), (y + 0.0014, 0, 0.0208, 0.0302, 0.0098)], 'dark', n=5, cap=0.0008) for y in [-0.038 + i * 0.0105 for i in range(9)]]
    p += [loft([(0.05, 0, 0.02, 0.0295, 0.0095), (0.062, 0, 0.021, 0.0305, 0.0098)], 'dark', n=5, cap=0.0025), rod(0.062, 0.067, 0.005, 'steel', n=12), screw(0.0105, 0.056, 0, 0.0032)]
    weapon('knife', p, (0, -0.22, 0), ao=0.015)


@build
def crowbar():
    # hexagonal bar: a gooseneck with a nail slot in front, a bent chisel behind
    r = 0.0108
    path = [(0, 0.045, 0), (0, -0.5, 0)] + arc_pts(-0.52, 0.045, 0.045, -H + 2 * math.pi, -H - 2.35 + 2 * math.pi, 12)
    p = [tube(path, r, 'red', n=6)]
    t = Vector(path[-1])
    d = (t - Vector(path[-2])).normalized()
    # claws
    for s in (-1, 1):
        q = [tuple(t - d * 0.006 + Vector((s * 0.0022, 0, 0))), tuple(t + d * 0.016 + Vector((s * 0.0075, 0, 0))), tuple(t + d * 0.042 + Vector((s * 0.0105, 0, 0)))]
        a = Vector((0, -d.z, d.y))
        V, F = [], []
        for i, (c, wx, th) in enumerate(((q[0], 0.0085, 0.018), (q[1], 0.0095, 0.0115), (q[2], 0.007, 0.002))):
            for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                V.append(Vector(c) + Vector((u * wx / 2, 0, 0)) + a * v * th / 2)
        for i in range(2):
            F += [(i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k) for k in range(4)]
        p.append(_mesh('claw', V, F + [(3, 2, 1, 0), (8, 9, 10, 11)], 'steel'))
    # the chisel end
    c = tube([(0, 0.04, 0), (0, 0.07, -0.004), (0, 0.09, -0.012)], r, 'red', n=6)
    V = [(sx * r * 0.98, 0.0885 + 0.003 * sz, -0.0118 + sz * r * 0.92) for sx in (-1, 1) for sz in (-1, 1)] + [(sx * 0.0145, 0.131, -0.031 + sz * 0.001) for sx in (-1, 1) for sz in (-1, 1)]
    p += [c, _mesh('chisel', V, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], 'steel')]
    p += [label('FORGED  DAVENPORT', 0.0085, (0.0095, -0.28, 0), 'dark', 1, 0.0002)]
    p += [tube([(0, y, 0), (0, y - 0.014, 0)], r + 0.0002, 'steel', n=6) for y in (-0.36, -0.12, -0.45)]  # paint worn through
    weapon('crowbar', p, (0, -0.62, 0.06), ao=0.03)


@build
def machete():
    w = 0.0032
    top = [(-0.055, 0.013), (-0.28, 0.0145), (-0.42, 0.016, 0.03), (-0.478, 0.006, 0.03), (-0.503, -0.0165)]
    bot = [(-0.4935, -0.0285, 0.012), (-0.46, -0.0385, 0.03), (-0.36, -0.042, 0.05), (-0.2, -0.033), (-0.055, -0.0255)]
    b = plate(top + bot, w, 'blade', bev=0.0008)
    # the ground edge: a wedge along the belly, thin at both ends
    e = [Vector((0, *q[:2])) for q in [(-0.5025, -0.0165)] + [(v.x, v.y) for v in arcs(bot, n=4)]]
    n = len(e)
    V = [v + Vector((s * w * 0.45, 0, 0)) for s in (-1, 1) for v in e]
    for i, v in enumerate(e):
        t = (e[min(n - 1, i + 1)] - e[max(0, i - 1)]).normalized()
        V.append(v + Vector((0, t.z, -t.y)) * 0.0062 * min(1, i / 2, (n - 1 - i) / 1.5 + 0.35))
    F = [f for i in range(n - 1) for f in ((i, i + 1, 2 * n + i + 1, 2 * n + i), (n + i, 2 * n + i, 2 * n + i + 1, n + i + 1))]
    p = [b, _mesh('edge', V, F, 'edge'), plate([(-0.09, 0.0075), (-0.4, 0.0095), (-0.41, 0.0065), (-0.4, 0.004), (-0.09, 0.002)], w + 0.0003, 'dark', bev=0)]
    p += [label('CORNFIELD CUTLERY', 0.012, (s * 0.00165, -0.2, -0.015), 'dark', s, 0.0001) for s in (-1, 1)]
    # two riveted scales with a hooked butt, a lanyard hole and cord
    for s in (-1, 1):
        p += [plate([(-0.062, 0.0165, 0.004), (0.045, 0.0155, 0.01), (0.077, 0.0125, 0.008), (0.084, -0.018, 0.006), (0.073, -0.0335, 0.006), (0.058, -0.0225, 0.012), (0.02, -0.0165, 0.02), (-0.025, -0.0195, 0.02), (-0.05, -0.0255, 0.006), (-0.062, -0.0225, 0.004)], 0.0095, 'poly', bev=0.003, seg=2, x=s * 0.006)]
        p += [lathe([(s * 0.0095, 0.0042), (s * 0.0112, 0.0042), (s * 0.0118, 0.0032), (s * 0.0118, 0)], 'brass', axis='x', y=y, z=-0.0015, n=14) for y in (0.05, 0.0, -0.045)]
        p += [plate(slot(0.0245, -0.001, 0.03, 0.019, 4), 0.0012, 'rubber', bev=0.0004, x=s * 0.0107), plate(slot(-0.0225, -0.0015, 0.024, 0.021, 4), 0.0012, 'rubber', bev=0.0004, x=s * 0.0107)]
    p += [tube([(0.004, 0.073, -0.012), (0.012, 0.085, -0.028), (0.006, 0.09, -0.05), (-0.006, 0.086, -0.05), (-0.012, 0.082, -0.028), (-0.004, 0.073, -0.012)], 0.0016, 'cloth', n=5)]
    weapon('machete', p, (0, -0.5, -0.02), ao=0.02)


@build
def golfclub():
    # a driver: ribbed rubber grip, chrome shaft, a big rounded head at its lie angle
    p = [lathe([(0.0735, 0), (0.073, 0.012), (0.07, 0.0146), (0.064, 0.0148), (-0.19, 0.0104), (-0.193, 0.009)], 'rubber', n=20), rod(0.0728, 0.0745, 0.007, 'red', n=16, c=0.0005)]
    for i in range(22):
        y = 0.055 - i * 0.011
        r = 0.0148 - (0.064 - y) * 0.0173
        p.append(lathe([(y + 0.0028, r), (y + 0.002, r + 0.0006), (y - 0.002, r + 0.0006), (y - 0.0028, r - 0.0001)], 'rubber' if i % 6 else 'red', n=20))
    p += [lathe([(-0.19, 0.0074), (-0.45, 0.0072), (-0.4505, 0.0068), (-0.72, 0.0064), (-0.7205, 0.006), (-1.03, 0.0054)], 'steel', n=16), lathe([(-1.0, 0.0056), (-1.002, 0.0072), (-1.032, 0.0084), (-1.034, 0.0078)], 'dark', n=16), rod(-0.996, -1.002, 0.0074, 'red', n=16)]
    # the head: a squashed ball, its face cut flat at -X with score lines
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=20, radius=1)
    for v in bm.verts:
        x, y, z = v.co
        k = 1 - 0.18 * max(0, z)
        v.co = Vector((max(-0.026, x * 0.058), y * 0.031 * (1 if y > 0 else 0.82) * k, z * 0.064))
    me = bpy.data.meshes.new('head')
    bm.to_mesh(me)
    bm.free()
    h = bpy.data.objects.new('head', me)
    bpy.context.scene.collection.objects.link(h)
    assign(h, bpy.data.materials['blued'])
    hd = [h]
    for i in range(9):
        z = -0.032 + i * 0.008
        hd.append(block(0.0012, 0.026 * math.sqrt(max(0.1, 1 - (z / 0.058) ** 2)), 0.0011, (-0.0264, 0.0, z), 'steel', 0))
    hd += [plate([(p_ * 0.018, q * 0.027) for p_, q in [(math.cos(i * math.pi / 10), math.sin(i * math.pi / 10)) for i in range(20)]], 0.0012, 'steel', bev=0.0004, x=-0.0258) , plate([(0.0305, -0.003), (0.0322, 0), (0.0305, 0.003)], 0.02, 'white', bev=0, x=0.012), rod(-0.024, -0.0285, 0.006, 'brass', axis='y', x=0.02, z=0.0, n=14)]
    for q in hd:
        move(q, (0.027, -1.065 + 0.56 * 0.05, 0.83 * 0.05), rx=math.radians(-34))
    p += hd + [tube([(0, -1.03, 0), (0.006, -1.042, 0.008), (0.012, -1.045, 0.016)], 0.0082, 'blued', n=12)]
    weapon('golfclub', p, (0.027, -1.037, 0.042), ao=0.03)


@build
def fist():
    """A taped-up fist, knuckles forward: only ever photographed (src/weaponthumbs.js), never held."""
    p = []
    # back of the hand / palm, wrist, thumb, four curled fingers; wraps over all but the finger ends
    p += [loft([(0.075, 0.0, 0.052, 0.046, 0.02), (0.045, 0.0, 0.054, 0.05, 0.021), (0.02, 0.0, 0.064, 0.066, 0.024), (-0.01, 0.0, 0.072, 0.082, 0.026), (-0.032, 0.001, 0.07, 0.086, 0.026)], 'skin', n=6, sub=3, cap=0.006), loft([(0.16, 0.0, 0.06, 0.056, 0.025), (0.11, 0.0, 0.056, 0.05, 0.023), (0.07, 0.0, 0.052, 0.046, 0.02)], 'skin', n=6, sub=3)]
    for i in range(4):
        z = 0.0315 - i * 0.0208
        r = (0.0112, 0.0118, 0.0112, 0.0098)[i]
        y = (-0.036, -0.0405, -0.038, -0.032)[i]
        # one finger: over the knuckle, down the front, tucked back into the palm
        pth = [(0.022, y + 0.026, z), (0.0265, y + 0.008, z), (0.0215, y - 0.004, z), (0.004, y - 0.0085, z), (-0.0145, y - 0.006, z), (-0.0265, y + 0.006, z), (-0.0265, y + 0.022, z), (-0.0165, y + 0.03, z)]
        q = []
        for a in range(len(pth) - 1):
            P0, P1, P2, P3 = (Vector(pth[max(0, a - 1)]), Vector(pth[a]), Vector(pth[a + 1]), Vector(pth[min(len(pth) - 1, a + 2)]))
            for k in range(3):
                t = k / 3
                q.append(0.5 * (2 * P1 + (P2 - P0) * t + (2 * P0 - 5 * P1 + 4 * P2 - P3) * t * t + (3 * P1 - P0 - 3 * P2 + P3) * t ** 3))
        q.append(Vector(pth[-1]))
        f = tube([tuple(v) for v in q], r, 'skin', n=12)
        n = len(q)
        for j, v in enumerate(f.data.vertices):  # knuckles swell, the joints between draw in
            ring = j // 12
            k = 1 + 0.10 * math.cos(ring / (n - 1) * math.pi * 6)
            v.co = q[ring] + (v.co - q[ring]) * k
        p.append(f)
    # tuck the wraps round the hand and wrist
    for i in range(9):
        y = 0.108 - i * 0.0128
        w, d = (0.058, 0.052) if y > 0.05 else (0.0585 + (0.05 - y) * 0.27, 0.055 + (0.05 - y) * 0.52)
        q = loft([(y + 0.0074, 0, w + 0.001, d + 0.001, 0.0225), (y - 0.0074, 0, w + 0.0038, d + 0.0038, 0.0245)], 'cloth', n=6, cap=0.0012)
        p.append(move(q, rx=0.10 * (1 if i % 2 else -0.6), piv=(0, y, 0)))
    for i, y in enumerate((-0.012, -0.022)):
        p.append(move(loft([(y + 0.007, 0.0, 0.0765, 0.0905, 0.029), (y - 0.007, 0.0, 0.0775, 0.0925, 0.03)], 'cloth', n=6, cap=0.0012), rx=0.08 * (1 - 2 * i), piv=(0, y, 0)))
    # the thumb across the front of the fingers
    th = [(-0.02, 0.03, 0.036), (-0.036, 0.008, 0.032), (-0.0425, -0.018, 0.022), (-0.0385, -0.038, 0.012), (-0.03, -0.0505, 0.004)]
    q = []
    for a in range(4):
        P0, P1, P2, P3 = (Vector(th[max(0, a - 1)]), Vector(th[a]), Vector(th[a + 1]), Vector(th[min(4, a + 2)]))
        for k in range(3):
            t = k / 3
            q.append(0.5 * (2 * P1 + (P2 - P0) * t + (2 * P0 - 5 * P1 + 4 * P2 - P3) * t * t + (3 * P1 - P0 - 3 * P2 + P3) * t ** 3))
    q.append(Vector(th[-1]))
    t = tube([tuple(v) for v in q], 0.0128, 'skin', n=12)
    for j, v in enumerate(t.data.vertices):
        ring = j // 12
        v.co = q[ring] + (v.co - q[ring]) * (1.15 - 0.03 * ring + (0.1 if ring == 6 else 0) - (0.25 if ring == len(q) - 1 else 0))
    p.append(t)
    o = join(flat(p), 'w_fist')
    empty('muzzle_fist', (0, -0.05, 0), o)
    finish(o, 'gun', ao=0.03, angle=60, wear=0, low=0.25)
    out.append(o)
