# 931 Robin Ct, Geneseo (Flynn and Tim's house in story mode) -> assets/models/regions/geneseo/931-robin-ct.glb
# Rebuilt 2026-12-14 (Dain: "all of flynns house needs completely redone and fixed to be better to walk through and
# better for camera work"). It replaces Dain's uploaded model (no source) with the same house on the same spot: a
# two-storey colonial with the brick front gable, the covered porch, the attached two-car garage on the north side,
# the breakfast nook out the back, the fenced back yard with the pool and the shed.
#   TAT_ROOT=$PWD/ blender -b --factory-startup -P assets/src/regions/geneseo/robin-ct.py [-- render]
# then: node tools/fix-zfight.mjs <glb> && node tools/pack-glb.mjs <glb>, and the region entry (collision boxes and
# walk-in floors, which match this model exactly) is written to <scratch>/robin-ct-entry.json for src/regions/geneseo.js.
#
# Model frame (what this script works in): x = the house's left-right (+x north, toward the garage), y up, z = front
# (+z east, toward Robin Ct). The model's origin is the region anchor (36319.12, 6345.55), heading 1.57. Blender
# X = x, Blender Y = -z, Z = y (glTF y-up puts it back).
#
# The rooms (walls 0.2 m outside, 0.12 m inside; ceilings 2.7 m; every doorway 1.2 m or wider and open):
#   ground (floor 0.5): living room (front, south: the TV on the south wall, the couch facing it), foyer (front door,
#     the straight stair up the north wall), kitchen (back, south) with the breakfast nook out the back, half bath and
#     mudroom (back, north; the mudroom door steps down into the garage)
#   upstairs (floor 3.5): Flynn's room (front: blue bed, TV on the north wall, gaming chair, desk, posters), Tim's room
#     (south, the whole depth), the bathroom and the open loft nook (back), the hall between them
#   garage (floor 0.05): both doors rolled up, the south bay clear for a car, the Christmas boxes in the back north corner
import sys, os, math, json
ROOT = os.environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/')
exec(open(ROOT + 'assets/src/landmarks.py').read(), globals())

NAME = '931-robin-ct'
AX, AZ, HEAD = 36319.12, 6345.55, 1.57  # the region entry's anchor and heading (unchanged)
GLB = OUT + 'regions/geneseo/' + NAME + '.glb'
SCR = os.environ.get('TAT_SCRATCH', '/tmp/')
RENDER = 'render' in sys.argv

# ---------------------------------------------------------------- colours
C = {k: lin(v) for k, v in dict(
    siding='#d9d5c9', siding2='#c9c5b9', trim='#f3f1ea', brick='#8d4636', brick2='#7c3b2e', found='#9b978e',
    shingle='#4b5058', shingle2='#3f444b', shutter='#1e2125', door='#24344c', soffit='#e9e6dc', gutter='#ecebe6',
    deck='#8b8a86', deck2='#7d7c78', conc='#b9b5ac', conc2='#aaa69d', glassf='#20262c',
    wall='#ece6d9', wall_k='#efe7d2', wall_f='#a9b9c9', wall_t='#d8cdbb', wall_b='#dfe9e7', wall_g='#d5d2ca', ceil='#f5f3ee',
    wood='#8a5f3e', wood2='#7d5536', tile='#d2cdc2', tile2='#c2bdb2', btile='#e7e6e1', btile2='#d9d8d2', carpet='#8c877d',
    carpet_f='#6f7580', carpet_t='#a39a8c', gfloor='#a3a098', gfloor2='#999690', base='#f6f4ee',
    cab='#f1efe8', counter='#3b3d40', steel='#b9bcbf', dark='#1b1c1e', black='#0f1012', screen='#0a0c10',
    sofa='#5b6470', sofa2='#4f5762', rug='#9a8466', rug2='#7e6a50', walnut='#5d4030', oak='#b08a5e',
    blue='#2f5fb3', blue2='#24498c', navy='#1f2f55', white='#f4f4f2', grey='#808387', red='#b3282d', green='#2f7d3c',
    cardb='#b48a57', lamp='#fff1c8', plant='#3f7a3a', pot='#a65e3a', water='#3aa6c9', water2='#2f8fb3', grass='#5c7f3a',
    bark='#5b4330', leaf='#3d6b2f', leaf2='#4f7f37', pine='#2f5a34', fence='#f2f1ec', mulch='#4a3426', redgame='#c0262c',
).items()}

K = {'ext': Kit(1, ao=0), 'int': Kit(2, ao=0)}
SOLID = []   # collision boxes, model frame: [cx, cz, hx, hz, height, base]
NOTES = []


def P(p):
    return (p[0], -p[2], p[1])


def face(kit, pts, col, m=BODY):
    K[kit].face([P(p) for p in pts], col, m)


def box(kit, x0, x1, y0, y1, z0, z1, col, m=BODY, skip='-y', cols=None, stripe=None):
    """axis box in the model frame; cols: per face ('+x', '-x', '+y', '-y', '+z', '-z'); stripe: {face: (period, col2)}"""
    if x1 - x0 < 1e-4 or y1 - y0 < 1e-4 or z1 - z0 < 1e-4:
        return
    F = {'+z': [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], '-z': [(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)],
         '+x': [(x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)], '-x': [(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)],
         '+y': [(x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)], '-y': [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)]}
    for k, q in F.items():
        if k in skip.split():
            continue
        c = (cols or {}).get(k, col)
        if c is None:
            continue
        st = (stripe or {}).get(k)
        if st and k[1] in 'xz':
            vstripes(kit, q, c, st, m)
        else:
            face(kit, q, c, m)


def vstripes(kit, q, c, st, m):
    """a vertical quad cut into horizontal bands (siding laps, brick courses): (period, col2[, base y, base col])"""
    per, c2 = st[0], st[1]
    by, bc = (st[2], st[3]) if len(st) > 2 else (-1e9, None)
    y0, y1 = q[0][1], q[2][1]
    cuts = sorted(set([y0, y1] + [math.floor(y0 / per) * per + per * i for i in range(int((y1 - y0) / per) + 3)] + ([by] if y0 < by < y1 else [])))
    cuts = [y for y in cuts if y0 <= y <= y1]
    for a, b in zip(cuts, cuts[1:]):
        if b - a < 1e-4:
            continue
        mid = (a + b) / 2
        col = bc if mid < by else (c2 if int(math.floor(mid / per)) % 2 else c)
        face(kit, [(q[0][0], a, q[0][2]), (q[1][0], a, q[1][2]), (q[2][0], b, q[2][2]), (q[3][0], b, q[3][2])], col, m)


def quad_strips(kit, a, b, c, d, col, col2, n, m=BODY):
    """quad a-b (bottom) c-d (top, d over a), cut into n strips from a-b to d-c, alternating colours"""
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        L = lambda p, q, t: tuple(p[k] + (q[k] - p[k]) * t for k in range(3))
        face(kit, [L(a, d, t0), L(b, c, t0), L(b, c, t1), L(a, d, t1)], col2 if i % 2 else col, m)


def solid(x0, x1, z0, z1, y0, y1):
    SOLID.append([(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, y1 - y0, y0])


# ---------------------------------------------------------------- the plan
F0, F1, FG = 0.5, 3.5, 0.05     # ground, upstairs and garage floor heights over the anchor's ground
C0, C1, CG = 3.2, 6.2, 2.75     # their ceilings
PLATE = 6.3                     # main wall tops
X0, X1, Z0, Z1 = -9.0, 5.0, -9.0, 0.0   # main block, outside faces
T, TI = 0.2, 0.12
GX1, GZ0, GZ1 = 12.6, -8.5, 0.6          # garage (x 5..12.6)
NB = (-6.6, -2.2, -12.4)                 # breakfast nook: x0, x1, back z
BP = (-4.6, -0.8, 0.6)                   # brick front gable: x0, x1, front z
STAIR = dict(x0=3.4, x1=4.8, zb=-1.2, zt=-5.4, n=16)   # first riser at zb, top riser at zt, n risers
RISE = (F1 - F0) / STAIR['n']
TREAD = (STAIR['zb'] - STAIR['zt']) / (STAIR['n'] - 1)


def room_at(x, z, y):
    """the room a point is in: its wall paint"""
    if y < 0.3 or (x > 5.0 and y < 3.0):
        return C['wall_g']
    if y < 3.35:
        if z < Z0:
            return C['wall_k']                # nook
        if x < -0.4:
            return C['wall'] if z > -4.9 else C['wall_k']
        if z < -6.4:
            return C['wall_b'] if x < 1.6 else C['wall_g']
        return C['wall']
    if x < -4.6:
        return C['wall_t']
    if z > -5.06:
        return C['wall_f'] if x < 3.34 else C['wall']
    if z < -6.76 and x < -0.6:
        return C['wall_b']
    return C['wall']


def ext_wall(axis, c0, c1, a0, a1, y0, y1, holes=(), outside='+', brick=False, out_col=None, base=None, split=(), solidify=True, kitname='ext'):
    """an outside wall: axis 'x' (runs along x, thickness c0..c1 in z) or 'z'. holes: (a0, a1, y0, y1). The outside face
    (outside '+': the face toward +z / +x) gets siding laps (or brick courses), the inside face the room's paint."""
    cuts = sorted(set([a0, a1] + [h[0] for h in holes] + [h[1] for h in holes] + [s for s in split if a0 < s < a1]))
    st = (0.15, C['brick2']) if brick else (0.2, C['siding2'])
    oc = out_col or (C['brick'] if brick else C['siding'])
    if base:
        st = st + (base, C['found'])
    for s0, s1 in zip(cuts, cuts[1:]):
        if s1 - s0 < 1e-4:
            continue
        mid = (s0 + s1) / 2
        spans = [(y0, y1)]
        for h in sorted(holes, key=lambda h: h[2]):   # (a window over a door: both holes)
            if h[0] <= mid <= h[1]:
                spans = sum([[(ya, min(yb, h[2])), (max(ya, h[3]), yb)] if ya < h[3] and yb > h[2] else [(ya, yb)] for ya, yb in spans], [])
        for ya, yb in spans:
            if yb - ya < 1e-4:
                continue
            for (ys, ye) in ((ya, min(yb, 3.35)), (max(ya, 3.35), yb)) if ya < 3.35 < yb else ((ya, yb),):
                ym = (ys + ye) / 2
                sk = ('-y' if ys <= y0 + 1e-6 or abs(ys - 3.35) < 1e-6 else '') + (' +y' if abs(ye - 3.35) < 1e-6 else '')
                if axis == 'x':
                    zin = c0 - 0.05 if outside == '+' else c1 + 0.05
                    inc = room_at(mid, zin, ym)
                    cols = {'+z': oc, '-z': inc} if outside == '+' else {'-z': oc, '+z': inc}
                    box(kitname, s0, s1, ys, ye, c0, c1, oc, cols=cols, skip=sk, stripe={('+z' if outside == '+' else '-z'): st})
                else:
                    xin = c0 - 0.05 if outside == '+' else c1 + 0.05
                    inc = room_at(xin, mid, ym)
                    cols = {'+x': oc, '-x': inc} if outside == '+' else {'-x': oc, '+x': inc}
                    box(kitname, c0, c1, ys, ye, s0, s1, oc, cols=cols, skip=sk, stripe={('+x' if outside == '+' else '-x'): st})
    if solidify:
        # collision: the runs between door holes (a door hole starts at the floor), full height
        dcuts = [a0] + sum([[h[0], h[1]] for h in holes if h[2] <= F0 + 0.06 or h[2] <= FG + 0.06], []) + [a1]
        dcuts = sorted(dcuts)
        for i in range(0, len(dcuts) - 1, 2):
            s0, s1 = dcuts[i], dcuts[i + 1]
            if s1 - s0 > 0.02:
                if axis == 'x':
                    solid(s0, s1, c0, c1, 0, y1)
                else:
                    solid(c0, c1, s0, s1, 0, y1)


def int_wall(axis, c, a0, a1, y0, y1, doors=(), kit='int', col_lo=None, col_hi=None, cap=False, by=None):
    """an inside partition (thickness TI round c), doors: (a0, a1) openings to door height (2.2 m over y0)"""
    c0, c1 = c - TI / 2, c + TI / 2
    dh = y0 + 2.25
    cuts = sorted(set([a0, a1] + [d[0] for d in doors] + [d[1] for d in doors]))
    for s0, s1 in zip(cuts, cuts[1:]):
        mid = (s0 + s1) / 2
        spans = [(y0, dh), (dh, y1)] if any(d[0] <= mid <= d[1] for d in doors) else [(y0, y1)]
        if spans[0][1] == dh and len(spans) == 2:
            spans = [(dh, y1)]
        for ya, yb in spans:
            ym = (ya + yb) / 2
            if axis == 'x':
                cols = {'+z': room_at(mid, c1 + 0.05, ym), '-z': room_at(mid, c0 - 0.05, ym), '+x': C['trim'], '-x': C['trim'], '-y': C['trim'] if ya > y0 else None}
                box(kit, s0, s1, ya, yb, c0, c1, C['wall'], cols=cols, skip='+y' if not cap else '')
            else:
                cols = {'+x': room_at(c1 + 0.05, mid, ym), '-x': room_at(c0 - 0.05, mid, ym), '+z': C['trim'], '-z': C['trim'], '-y': C['trim'] if ya > y0 else None}
                box(kit, c0, c1, ya, yb, s0, s1, C['wall'], cols=cols, skip='+y' if not cap else '')
    # casings round the doorways (white, 0.07 wide, 1.5 cm proud) and the collision runs
    for d in doors:
        for side in (c0 - 0.015, c1):
            if axis == 'x':
                box(kit, d[0] - 0.07, d[0], y0, dh + 0.07, side, side + 0.015, C['trim'], skip='-y')
                box(kit, d[1], d[1] + 0.07, y0, dh + 0.07, side, side + 0.015, C['trim'], skip='-y')
                box(kit, d[0], d[1], dh, dh + 0.07, side, side + 0.015, C['trim'], skip='-y')
            else:
                box(kit, side, side + 0.015, y0, dh + 0.07, d[0] - 0.07, d[0], C['trim'], skip='-y')
                box(kit, side, side + 0.015, y0, dh + 0.07, d[1], d[1] + 0.07, C['trim'], skip='-y')
                box(kit, side, side + 0.015, dh, dh + 0.07, d[0], d[1], C['trim'], skip='-y')
    dc = sorted([a0, a1] + sum([[d[0], d[1]] for d in doors], []))
    for i in range(0, len(dc) - 1, 2):
        if dc[i + 1] - dc[i] > 0.02:
            if axis == 'x':
                solid(dc[i], dc[i + 1], c0, c1, y0, y1)
            else:
                solid(c0, c1, dc[i], dc[i + 1], y0, y1)
    # baseboards both sides
    y0 = by if by is not None else y0
    for s0, s1 in [(dc[i], dc[i + 1]) for i in range(0, len(dc) - 1, 2)]:
        if s1 - s0 < 0.05:
            continue
        if axis == 'x':
            box(kit, s0, s1, y0, y0 + 0.1, c1, c1 + 0.014, C['base'], skip='-y -z')
            box(kit, s0, s1, y0, y0 + 0.1, c0 - 0.014, c0, C['base'], skip='-y +z')
        else:
            box(kit, c1, c1 + 0.014, y0, y0 + 0.1, s0, s1, C['base'], skip='-y -x')
            box(kit, c0 - 0.014, c0, y0, y0 + 0.1, s0, s1, C['base'], skip='-y +x')


def window(axis, wc, outside, a0, a1, y0, y1, shutters=False, kit='ext', inside_y=None, grid=(2, 2), thick=T):
    """frame, glass and muntins in a hole of an outside wall (wall plane at wc = outside face; the wall is `thick` deep)"""
    s = 1 if outside == '+' else -1
    o = wc                     # outside face
    i = wc - s * thick         # inside face
    g = wc - s * thick * 0.45  # the glass plane
    def B(u0, u1, v0, v1, d0, d1, col, m=BODY, kk=kit):
        d0, d1 = min(d0, d1), max(d0, d1)
        if axis == 'x':
            box(kk, u0, u1, v0, v1, d0, d1, col, m, skip='')
        else:
            box(kk, d0, d1, v0, v1, u0, u1, col, m, skip='')
    # glass (one pane, both faces), the sash frame and muntins just outside it
    if axis == 'x':
        face(kit, [(a0, y0, g), (a1, y0, g), (a1, y1, g), (a0, y1, g)][::(1 if s > 0 else -1)], C['glassf'], GLASS)
        face(kit, [(a0, y0, g), (a1, y0, g), (a1, y1, g), (a0, y1, g)][::(-1 if s > 0 else 1)], C['glassf'], GLASS)
    else:
        face(kit, [(g, y0, a1), (g, y0, a0), (g, y1, a0), (g, y1, a1)][::(1 if s > 0 else -1)], C['glassf'], GLASS)
        face(kit, [(g, y0, a1), (g, y0, a0), (g, y1, a0), (g, y1, a1)][::(-1 if s > 0 else 1)], C['glassf'], GLASS)
    f = 0.06
    B(a0, a1, y0, y0 + f, g, g + s * 0.04, C['trim']); B(a0, a1, y1 - f, y1, g, g + s * 0.04, C['trim'])
    B(a0, a0 + f, y0, y1, g, g + s * 0.04, C['trim']); B(a1 - f, a1, y0, y1, g, g + s * 0.04, C['trim'])
    nx, ny = grid
    for k in range(1, nx):
        u = a0 + (a1 - a0) * k / nx
        B(u - 0.02, u + 0.02, y0, y1, g, g + s * 0.03, C['trim'])
    for k in range(1, ny):
        v = y0 + (y1 - y0) * k / ny
        B(a0, a1, v - 0.025, v + 0.025, g, g + s * 0.03, C['trim'])
    # outside casing and sill
    c = 0.1
    B(a0 - c, a0, y0 - 0.02, y1 + c, o, o + s * 0.03, C['trim']); B(a1, a1 + c, y0 - 0.02, y1 + c, o, o + s * 0.03, C['trim'])
    B(a0 - c, a1 + c, y1, y1 + c + 0.04, o, o + s * 0.035, C['trim'])
    B(a0 - c - 0.03, a1 + c + 0.03, y0 - 0.06, y0, o, o + s * 0.06, C['trim'])
    if shutters:
        w = min(0.45, (a1 - a0) * 0.42)
        for u0, u1 in ((a0 - c - w - 0.02, a0 - c - 0.02), (a1 + c + 0.02, a1 + c + w + 0.02)):
            B(u0, u1, y0, y1, o + s * 0.005, o + s * 0.035, C['shutter'])
            for k in range(1, 6):
                v = y0 + (y1 - y0) * k / 6
                B(u0 + 0.03, u1 - 0.03, v - 0.012, v + 0.012, o + s * 0.035, o + s * 0.045, C['shutter'])
    # inside: a stool (sill) and casing, painted trim
    B(a0 - 0.06, a1 + 0.06, y0 - 0.03, y0, i, i - s * 0.05, C['trim'], kk='int')
    B(a0 - 0.06, a0, y0, y1 + 0.06, i, i - s * 0.012, C['trim'], kk='int'); B(a1, a1 + 0.06, y0, y1 + 0.06, i, i - s * 0.012, C['trim'], kk='int')
    B(a0, a1, y1, y1 + 0.06, i, i - s * 0.012, C['trim'], kk='int')


# ================================================================ SHELL
# ground slab edges and the foundation show as the walls' lowest band (base=F0)
GW = [  # ground-floor windows (x: along the front/back; z: along the sides)
]
# front wall (z -0.2..0): living window, the front door, the foyer window; the bump's ends are open into the brick bay
DX0, DX1, DH = 0.65, 1.75, F0 + 2.35   # the front door (1.1 m wide, 1.95 m clear under the transom)
FRONT_G = [(-7.7, -6.1, 1.35, 2.75), (DX0, DX1, F0, DH), (2.35, 3.15, 1.35, 2.75)]
FRONT_U = [(-7.7, -6.1, 4.35, 5.75), (0.25, 1.25, 4.35, 5.75), (1.85, 2.85, 4.35, 5.75), (3.75, 4.45, 4.0, 5.75)]
ext_wall('x', Z1 - T, Z1, X0, BP[0], 0, PLATE, holes=[h for h in FRONT_G + FRONT_U if h[1] <= BP[0]], outside='+', base=F0, split=(-4.6,))
ext_wall('x', Z1 - T, Z1, BP[1], X1, 0, PLATE, holes=[h for h in FRONT_G + FRONT_U if h[0] >= BP[1]], outside='+', base=F0, split=(-0.4, 3.34))
# the brick bay: front face and its two sides (x -4.6..-4.4 and -1.0..-0.8)
BAYW_G, BAYW_U = (-4.05, -1.35, 1.25, 2.85), (-3.25, -2.15, 4.3, 5.85)
ext_wall('x', BP[2] - T, BP[2], BP[0] + T, BP[1] - T, 0, PLATE, holes=[BAYW_G, BAYW_U], outside='+', brick=True, base=F0)
ext_wall('z', BP[0], BP[0] + T, Z1 - T, BP[2], 0, PLATE, outside='-', brick=True, base=F0)
ext_wall('z', BP[1] - T, BP[1], Z1 - T, BP[2], 0, PLATE, outside='+', brick=True, base=F0)
# back wall (z -9..-8.8): kitchen window, the open nook (x -6.4..-2.4), half bath (high), mudroom, upstairs windows
BACK_G = [(0.15, 0.95, 2.05, 2.75), (2.6, 3.6, 1.45, 2.75)]
BACK_U = [(-8.3, -7.1, 4.35, 5.75), (-3.2, -2.3, 4.8, 5.75), (0.9, 2.1, 4.35, 5.75)]
NOOK_OPEN = (NB[0] + T, NB[1] - T, F0, C0 - 0.25)
ext_wall('x', Z0, Z0 + T, X0, X1, 0, PLATE, holes=BACK_G + BACK_U + [NOOK_OPEN], outside='-', base=F0, split=(-4.6, -0.4, -0.6, 1.6))
# south wall (x -9): living (the TV wall: windows either side of it), kitchen over the counter; upstairs Tim's
SOUTH_G = [(-4.45, -3.75, 1.35, 2.75), (-1.25, -0.55, 1.35, 2.75), (-7.6, -6.3, 1.6, 2.75)]
SOUTH_U = [(-7.4, -6.4, 4.35, 5.75), (-1.7, -0.7, 4.35, 5.75)]
ext_wall('z', X0, X0 + T, Z0, Z1, 0, PLATE, holes=SOUTH_G + SOUTH_U, outside='-', base=F0, split=(-4.9,))
# north wall (x 5): the garage below (the mudroom door), the stairwell and the loft upstairs
NORTH_G = [(-7.9, -6.7, F0, F0 + 2.25)]
NORTH_U = [(-8.2, -7.2, 4.35, 5.75), (-3.3, -2.4, 4.6, 5.75)]
ext_wall('z', X1 - T, X1, Z0, Z1, 0, PLATE, holes=NORTH_G + NORTH_U, outside='+', base=F0, split=(-6.4, -5.1))
NOTES.append('mudroom-garage door z -7.9..-6.7')

for h in FRONT_G[:1] + FRONT_G[2:]:
    window('x', Z1, '+', h[0], h[1], h[2], h[3], shutters=True)
for h in FRONT_U:
    window('x', Z1, '+', h[0], h[1], h[2], h[3], shutters=h[0] < 3.5, grid=(2, 2) if h[0] < 3.5 else (1, 3))
window('x', BP[2], '+', *BAYW_G, grid=(4, 2))
window('x', BP[2], '+', *BAYW_U, grid=(2, 3))
for h in BACK_G + BACK_U:
    window('x', Z0, '-', h[0], h[1], h[2], h[3])
for h in SOUTH_G + SOUTH_U:
    window('z', X0, '-', h[0], h[1], h[2], h[3])
for h in NORTH_U:
    window('z', X1, '+', h[0], h[1], h[2], h[3])

# corner boards (white, at the outside corners)
for (x, z, sx, sz) in ((X0, Z1, -1, 1), (X1, Z1, 1, 1), (X0, Z0, -1, -1), (X1, Z0, 1, -1)):
    y0 = 2.9 if (x == X1 and z == Z1) else 0.5
    box('ext', min(x, x + sx * 0.03), max(x, x + sx * 0.03), y0, PLATE, min(z, z - sz * 0.16), max(z, z - sz * 0.16), C['trim'])
    box('ext', min(x - sx * 0.16, x), max(x - sx * 0.16, x), y0, PLATE, min(z, z + sz * 0.03), max(z, z + sz * 0.03), C['trim'])

# breakfast nook (single storey out the back)
NBW = [(-6.2, -5.2, 1.35, 2.75), (-3.6, -2.6, 1.35, 2.75)]
NBD = (-5.0, -3.8, F0, F0 + 2.2)
ext_wall('x', NB[2], NB[2] + T, NB[0], NB[1], 0, 3.5, holes=NBW + [NBD], outside='-', base=F0)
ext_wall('z', NB[0], NB[0] + T, NB[2] + T, Z0, 0, 3.5, holes=[(-11.6, -9.9, 1.35, 2.75)], outside='-', base=F0)
ext_wall('z', NB[1] - T, NB[1], NB[2] + T, Z0, 0, 3.5, holes=[(-11.6, -9.9, 1.35, 2.75)], outside='+', base=F0)
for h in NBW:
    window('x', NB[2], '-', *h, grid=(2, 2))
window('z', NB[0], '-', -11.6, -9.9, 1.35, 2.75, grid=(2, 2))
window('z', NB[1], '+', -11.6, -9.9, 1.35, 2.75, grid=(2, 2))
# French door frame (the doorway stands open; the leaves are folded back flat against the outside wall)
for side in (NB[2] - 0.03, NB[2] + T):
    box('ext', NBD[0] - 0.08, NBD[0], F0, NBD[3] + 0.08, side, side + 0.03, C['trim'])
    box('ext', NBD[1], NBD[1] + 0.08, F0, NBD[3] + 0.08, side, side + 0.03, C['trim'])
    box('ext', NBD[0], NBD[1], NBD[3], NBD[3] + 0.08, side, side + 0.03, C['trim'])
for (u0, u1) in ((NBD[0] - 0.68, NBD[0] - 0.1), (NBD[1] + 0.1, NBD[1] + 0.68)):
    box('ext', u0, u1, F0 + 0.02, NBD[3] - 0.02, NB[2] - 0.08, NB[2] - 0.035, C['trim'])
    face('ext', [(u0 + 0.06, F0 + 0.15, NB[2] - 0.081), (u1 - 0.06, F0 + 0.15, NB[2] - 0.081), (u1 - 0.06, NBD[3] - 0.1, NB[2] - 0.081), (u0 + 0.06, NBD[3] - 0.1, NB[2] - 0.081)][::-1], C['glassf'], GLASS)
# the back step down to the patio
box('ext', NBD[0] - 0.3, NBD[1] + 0.3, 0, 0.25, NB[2] - 0.75, NB[2], C['conc'])

# ---------------------------------------------------------------- floors and ceilings
def floor_quad(kit, x0, x1, z0, z1, y, col, col2=None, plank=None, down=False, m=BODY):
    """a level quad (facing up, or down for a ceiling); plank: strip width along x ('x') or z ('z')"""
    if plank and col2:
        axis, w = plank
        a0, a1 = (x0, x1) if axis == 'x' else (z0, z1)
        k0 = math.floor(a0 / w)
        k = k0
        while k * w < a1 - 1e-6:
            s0, s1 = max(a0, k * w), min(a1, (k + 1) * w)
            c = col2 if k % 2 else col
            if axis == 'x':
                floor_quad(kit, s0, s1, z0, z1, y, c, down=down, m=m)
            else:
                floor_quad(kit, x0, x1, s0, s1, y, c, down=down, m=m)
            k += 1
        return
    q = [(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)]
    face(kit, q[::-1] if down else q, col, m)


def checker(kit, x0, x1, z0, z1, y, c1, c2, s=0.4):
    i = math.floor(x0 / s)
    while i * s < x1 - 1e-6:
        j = math.floor(z0 / s)
        while j * s < z1 - 1e-6:
            floor_quad(kit, max(x0, i * s), min(x1, (i + 1) * s), max(z0, j * s), min(z1, (j + 1) * s), y, c1 if (i + j) % 2 else c2)
            j += 1
        i += 1


XI0, XI1, ZI0, ZI1 = X0 + T, X1 - T, Z0 + T, Z1 - T   # main block inside faces
SX0, SX1, SZB, SZT = STAIR['x0'], STAIR['x1'], STAIR['zb'], STAIR['zt']
# ground floor (lod0: you see it through the windows from any distance)
floor_quad('ext', XI0, -0.4, -4.9, ZI1, F0, C['wood'], C['wood2'], plank=('z', 0.16))      # living
floor_quad('ext', BP[0] + T, BP[1] - T, ZI1, BP[2] - T, F0, C['wood'], C['wood2'], plank=('z', 0.16))  # brick bay
floor_quad('ext', -0.4, XI1, -6.4, ZI1, F0, C['wood'], C['wood2'], plank=('z', 0.16))      # foyer
checker('ext', XI0, -0.4, ZI0, -4.9, F0, C['tile'], C['tile2'])                              # kitchen
checker('ext', NB[0] + T, NB[1] - T, NB[2] + T, ZI0, F0, C['tile'], C['tile2'])              # nook
checker('ext', -0.4, 1.6, ZI0, -6.4, F0, C['btile'], C['btile2'], 0.3)                       # half bath
checker('ext', 1.6, XI1, ZI0, -6.4, F0, C['tile'], C['tile2'], 0.4)                          # mudroom
# ground ceiling (down, at C0) round the stairwell; the slab between the storeys (its edge round the stairwell)
for (x0, x1, z0, z1) in ((XI0, SX0 - 0.06, ZI0, ZI1), (SX0 - 0.06, XI1, ZI0, SZT), (BP[0] + T, BP[1] - T, ZI1, BP[2] - T), (NB[0] + T, NB[1] - T, NB[2] + T, ZI0)):
    floor_quad('ext', x0, x1, z0, z1, C0, C['ceil'], down=True)
# upstairs floors
floor_quad('ext', XI0, -4.6, ZI0, ZI1, F1, C['carpet_t'], C['carpet_t'])                    # Tim's
floor_quad('ext', -4.6, SX0 - 0.06, -5.06, ZI1, F1, C['carpet_f'])                          # Flynn's
floor_quad('ext', BP[0] + T, BP[1] - T, ZI1, BP[2] - T, F1, C['carpet_f'])                  # (his bay)
floor_quad('ext', -4.6, SX0, -6.76, -5.06, F1, C['wood'], C['wood2'], plank=('x', 0.16))    # hall
floor_quad('ext', SX0, XI1, -6.76, SZT, F1, C['wood'], C['wood2'], plank=('x', 0.16))       # the landing at the stair top
checker('ext', -4.6, -0.6, ZI0, -6.76, F1, C['btile'], C['btile2'], 0.3)                    # bath
floor_quad('ext', -0.6, XI1, ZI0, -6.76, F1, C['wood'], C['wood2'], plank=('x', 0.16))     # loft
floor_quad('ext', XI0, XI1, ZI0, ZI1, C1, C['ceil'], down=True)                             # upstairs ceiling
floor_quad('ext', BP[0] + T, BP[1] - T, ZI1, BP[2] - T, C1, C['ceil'], down=True)
# garage slab
floor_quad('ext', X1, GX1 - T, GZ0 + T, GZ1, FG, C['gfloor'], C['gfloor2'], plank=('z', 2.4))
box('ext', X1, GX1, -0.4, FG, GZ1 - T, GZ1 + 0.02, C['conc'], skip='-y +y')

# ---------------------------------------------------------------- inside walls
# ground: living | foyer (a 3.3 m opening), living | kitchen (2.4 m), the half bath / mudroom row along the back
int_wall('z', -0.4, -4.9 - TI / 2, ZI1, F0, C0, doors=[(-4.2, -0.9)])
int_wall('z', -0.4, ZI0, -6.4 + TI / 2, F0, C0)
int_wall('x', -4.9, XI0, -0.4 - TI / 2, F0, C0, doors=[(-4.0, -1.6)])
int_wall('x', -6.4, -0.4 + TI / 2, XI1, F0, C0, doors=[(0.0, 1.25), (2.5, 3.7)])
int_wall('z', 1.6, ZI0, -6.4 - TI / 2, F0, C0, doors=())
# upstairs
int_wall('z', 3.34, SZT + 0.28, ZI1, C0, C1, by=F1)                # Flynn's room | the stairwell (from the slab's underside)
int_wall('x', -5.06, -4.6 + TI / 2, SX0 - TI, F1, C1, doors=[(-3.4, -2.2)])   # Flynn's room | hall
int_wall('z', -4.6, ZI0, ZI1, F1, C1, doors=[(-6.6, -5.4)])    # Tim's room | Flynn's room, hall, bath
int_wall('x', -6.76, -4.6 + TI / 2, -0.6 - TI / 2, F1, C1, doors=[(-3.2, -2.0)])   # bath | hall
int_wall('z', -0.6, ZI0, -6.76 + TI / 2, F1, C1)               # bath | loft
# the outside walls' baseboards (inside faces), each room
def base_run(axis, c, a0, a1, y, sgn):
    if a1 - a0 < 0.05:
        return
    if axis == 'x':
        box('int', a0, a1, y, y + 0.1, min(c, c + sgn * 0.014), max(c, c + sgn * 0.014), C['base'], skip='-y')
    else:
        box('int', min(c, c + sgn * 0.014), max(c, c + sgn * 0.014), y, y + 0.1, a0, a1, C['base'], skip='-y')
for y in (F0, F1):
    base_run('x', ZI1, XI0, BP[0] if y == F0 else -4.66, y, -1)
    base_run('x', ZI0, XI0, NB[0] + T if y == F0 else XI1, y, 1)
    base_run('z', XI0, ZI0, ZI1, y, 1)
base_run('x', ZI0, NB[1] - T, XI1, F0, 1)
base_run('x', ZI1, BP[1], DX0, F0, -1); base_run('x', ZI1, DX1, XI1, F0, -1)
base_run('z', XI1, ZI0, -7.9, F0, -1); base_run('z', XI1, -6.7, ZI1, F0, -1)
base_run('z', XI1, ZI0, SZT, F1, -1)

# ---------------------------------------------------------------- the stair (straight, 1.4 m wide, up toward the back)
for k in range(1, STAIR['n']):
    y = F0 + k * RISE
    za, zb = SZB - (k - 1) * TREAD, SZB - k * TREAD
    box('int', SX0, SX1, y - RISE, y, zb, za, C['oak'], cols={'+z': C['trim'], '+y': C['oak'], '-y': None}, skip='-y')
    box('int', SX0, SX1, y - 0.02, y + 0.012, za - 0.02, za + 0.025, C['oak'], skip='-y')   # nosing
# the last riser up to the landing
box('int', SX0, SX1, F1 - RISE, F1, SZT - 0.01, SZT, C['trim'], cols={'+z': C['trim']}, skip='-y +y -z')
# knee wall on the foyer side, its sloped top and a handrail; the closed underside at the top
sl = lambda z: F0 + (SZB - z) * (RISE / TREAD)   # tread-back line
KW0, KW1 = SX0 - TI, SX0
zc = SZB - (C0 - 0.9 - F0) / (RISE / TREAD)
pts_top = [(SZB + 0.2, F0 + 1.0), (SZB, F0 + 1.0), (zc, C0), (SZT, C0)]
for (za, ya), (zb_, yb) in zip(pts_top, pts_top[1:]):
    face('int', [(KW0, F0, za), (KW0, F0, zb_), (KW0, yb, zb_), (KW0, ya, za)][::-1], C['wall'])   # foyer face (-x)
    face('int', [(KW1, F0, za), (KW1, F0, zb_), (KW1, yb, zb_), (KW1, ya, za)], C['wall'])          # stair face (+x)
    face('int', [(KW0, ya, za), (KW1, ya, za), (KW1, yb, zb_), (KW0, yb, zb_)][::-1], C['oak'])     # cap
face('int', [(KW0, F0, SZB + 0.2), (KW1, F0, SZB + 0.2), (KW1, F0 + 1.0, SZB + 0.2), (KW0, F0 + 1.0, SZB + 0.2)], C['trim'])
box('int', KW0 - 0.04, KW1 + 0.04, F0, F0 + 1.15, SZB + 0.1, SZB + 0.3, C['trim'])             # newel post
box('int', SX0, SX1, F0, C0, SZT - TI, SZT, C['wall'], cols={'-z': C['wall'], '+z': C['wall']}, skip='-y +y')   # under the top
box('int', SX0, SX1, F0, F0 + 0.1, SZT - TI - 0.014, SZT - TI, C['base'], skip='-y')
# wall rail on the north side
for k in range(4):
    za, zb_ = SZB - k * (SZB - SZT) / 4, SZB - (k + 1) * (SZB - SZT) / 4
    ya, yb = sl(za) + 0.9, sl(zb_) + 0.9
    face('int', [(XI1 - 0.06, ya, za), (XI1 - 0.06, yb, zb_), (XI1 - 0.06, yb + 0.05, zb_), (XI1 - 0.06, ya + 0.05, za)][::-1], C['walnut'])
# collision: the knee wall (in steps under its sloped top), the closed top end, and nothing on the treads (a ramp hall)
for k in range(4):
    za, zb_ = SZB + 0.3 - k * (SZB + 0.3 - SZT) / 4, SZB + 0.3 - (k + 1) * (SZB + 0.3 - SZT) / 4
    solid(KW0, KW1, zb_, za, F0, min(C0, max(F0 + 1.1, sl(zb_) + 0.9)))
solid(SX0, SX1, SZT - TI, SZT, F0, C0 - 0.3)

# ---------------------------------------------------------------- the garage (x 5..12.6)
GD = [(5.55, 8.25), (9.15, 11.85)]     # the two door openings (rolled up)
GDH = FG + 2.25
GPLATE = 2.95
ext_wall('x', GZ1 - T, GZ1, X1, GX1, 0, GPLATE, holes=[(a, b, 0, GDH) for a, b in GD], outside='+', base=0.12)
ext_wall('x', GZ0, GZ0 + T, X1, GX1, 0, GPLATE, outside='-', base=0.12)
ext_wall('z', GX1 - T, GX1, GZ0 + T, GZ1 - T, 0, GPLATE, holes=[(-2.0, -1.0, 1.3, 2.3)], outside='+', base=0.12)
window('z', GX1, '+', -2.0, -1.0, 1.3, 2.3)
for a, b in GD:   # door jamb trim and the rolled-up doors on their tracks under the ceiling
    box('ext', a - 0.12, a, 0, GDH + 0.12, GZ1, GZ1 + 0.03, C['trim']); box('ext', b, b + 0.12, 0, GDH + 0.12, GZ1, GZ1 + 0.03, C['trim'])
    box('ext', a, b, GDH, GDH + 0.12, GZ1, GZ1 + 0.03, C['trim'])
    for s in (a + 0.05, b - 0.09):
        box('int', s, s + 0.04, GDH - 0.05, GDH + 0.03, GZ1 - T - 3.0, GZ1 - T, C['steel'], skip='')
    box('int', a + 0.08, b - 0.08, GDH + 0.04, GDH + 0.1, GZ1 - T - 2.45, GZ1 - T - 0.02, C['white'], skip='')
    for k in range(1, 4):
        z = GZ1 - T - 2.45 * k / 4
        box('int', a + 0.08, b - 0.08, GDH + 0.03, GDH + 0.04, z - 0.015, z + 0.015, C['steel'], skip='+y')
    m = (a + b) / 2
    box('int', m - 0.15, m + 0.15, CG - 0.2, CG, -3.4, -3.0, C['dark'], skip='')                 # opener
    box('int', m - 0.03, m + 0.03, CG - 0.08, CG, -3.0, GZ1 - T - 0.1, C['steel'], skip='')     # its rail
floor_quad('int', X1, GX1 - T, GZ0 + T, GZ1 - T, CG, C['ceil'], down=True)
# the step up into the mudroom (three risers) and its landing
for k, (xa, xb) in enumerate(((X1, 5.32), (5.32, 5.62), (5.62, 5.92))):
    y = F0 - k * 0.15
    box('int', xa, xb, FG, y, -8.1, -6.5, C['conc'], cols={'+y': C['conc2']})
solid(5.32, 5.92, -8.1, -6.5, FG, F0 - 0.15 + 0.01)  # (the lower two steps: a kerb you can't walk through, the landing you step onto)
SOLID.pop()   # (left to the drawn steps: modelfloors stands you on them)

# ---------------------------------------------------------------- roofs
OV = 0.4
def gable_roof_x(x0, x1, z0, z1, eave, ridge, kit='ext', ov=OV, rake=0.3, back=True, front=True, chimney=None):
    """a gable roof with its ridge along x over z0..z1 (eaves at `eave` on both sides)"""
    zm = (z0 + z1) / 2
    k = (ridge - eave) / (zm - z0)
    ze0, ze1 = z0 - ov, z1 + ov
    ye = eave - ov * k
    xa, xb = x0 - rake, x1 + rake
    n = 22
    th = 0.18
    if front:
        quad_strips(kit, (xa, ye, ze1), (xb, ye, ze1), (xb, ridge, zm), (xa, ridge, zm), C['shingle'], C['shingle2'], n)
        face(kit, [(xa, ye - th, ze1), (xb, ye - th, ze1), (xb, ye, ze1), (xa, ye, ze1)], C['trim'])   # fascia
        face(kit, [(xb, ye - th, ze1), (xa, ye - th, ze1), (xa, eave - th * 0.5, z1), (xb, eave - th * 0.5, z1)], C['soffit'])  # soffit
        box(kit, xa, xb, ye - th - 0.12, ye - th, ze1, ze1 + 0.12, C['gutter'], skip='')
    if back:
        quad_strips(kit, (xb, ye, ze0), (xa, ye, ze0), (xa, ridge, zm), (xb, ridge, zm), C['shingle'], C['shingle2'], n)
        face(kit, [(xb, ye - th, ze0), (xa, ye - th, ze0), (xa, ye, ze0), (xb, ye, ze0)], C['trim'])
        face(kit, [(xa, ye - th, ze0), (xb, ye - th, ze0), (xb, eave - th * 0.5, z0), (xa, eave - th * 0.5, z0)], C['soffit'])
        box(kit, xa, xb, ye - th - 0.12, ye - th, ze0 - 0.12, ze0, C['gutter'], skip='')
    # ridge cap, rake boards, the gable ends (siding triangles)
    box(kit, xa, xb, ridge - 0.02, ridge + 0.08, zm - 0.12, zm + 0.12, C['shingle2'], skip='')
    for x, s in ((xa, -1), (xb, 1)):
        for (za, ya, zb_, yb) in ((ze1, ye, zm, ridge), (ze0, ye, zm, ridge)):
            face(kit, [(x, ya - th, za), (x, yb - th, zb_), (x, yb + 0.02, zb_), (x, ya + 0.02, za)][::(1 if (s > 0) == (za > zm) else -1)], C['trim'])
    return k


# main roof: ridge along x, gable ends at x -9 (south) and x 5 (north)
RIDGE = PLATE + 4.5 * 0.68
gable_roof_x(X0, X1, Z0, Z1, PLATE, RIDGE)
for x, sgn in ((X0, -1), (X1, 1)):
    tri = [(x, PLATE, Z1), (x, PLATE, Z0), (x, RIDGE, (Z0 + Z1) / 2)]
    # the gable end in laps (strips)
    n = 15
    for i in range(n):
        y0, y1 = PLATE + (RIDGE - PLATE) * i / n, PLATE + (RIDGE - PLATE) * (i + 1) / n
        w0, w1 = 4.5 * (1 - i / n), 4.5 * (1 - (i + 1) / n)
        zm = (Z0 + Z1) / 2
        q = [(x, y0, zm + w0), (x, y0, zm - w0), (x, y1, zm - w1), (x, y1, zm + w1)]
        face('ext', q if sgn > 0 else q[::-1], C['siding2'] if i % 2 else C['siding'])
    # a louvred vent in each gable
    box('ext', min(x, x + sgn * 0.04), max(x, x + sgn * 0.04), RIDGE - 1.6, RIDGE - 0.8, -4.9, -4.1, C['trim'])
# the brick gable over the bay: steeper, its ridge along z, running back into the main roof
BX0, BX1, BXm = BP[0], BP[1], (BP[0] + BP[1]) / 2
BRIDGE = PLATE + 1.9 * 0.95
def front_gable(x0, x1, zf, zback, eave, ridge, wall_col, brick=False, ov=0.25, kit='ext', ovl=None, zwall=None):
    xm = (x0 + x1) / 2
    k = (ridge - eave) / (xm - x0)
    ovl = ov if ovl is None else ovl
    xa, xb, ye = x0 - ovl, x1 + ov, eave - ov * k
    yea = eave - ovl * k
    zf2 = zf + 0.3
    n = 10
    quad_strips(kit, (xa, yea, zback), (xa, yea, zf2), (xm, ridge, zf2), (xm, ridge, zback), C['shingle'], C['shingle2'], n)
    quad_strips(kit, (xb, ye, zf2), (xb, ye, zback), (xm, ridge, zback), (xm, ridge, zf2), C['shingle'], C['shingle2'], n)
    th = 0.18
    face(kit, [(xa, yea - th, zf2), (xm, ridge - th, zf2), (xm, ridge + 0.02, zf2), (xa, yea + 0.02, zf2)], C['trim'])
    face(kit, [(xm, ridge - th, zf2), (xb, ye - th, zf2), (xb, ye + 0.02, zf2), (xm, ridge + 0.02, zf2)], C['trim'])
    face(kit, [(xa, yea - th, zback), (xa, yea - th, zf2), (xm, ridge - th, zf2), (xm, ridge - th, zback)][::-1], C['soffit'])
    face(kit, [(xm, ridge - th, zback), (xm, ridge - th, zf2), (xb, ye - th, zf2), (xb, ye - th, zback)][::-1], C['soffit'])
    box(kit, xm - 0.1, xm + 0.1, ridge - 0.02, ridge + 0.07, zback, zf2, C['shingle2'], skip='')
    # the gable triangle on the wall
    n = 12
    for i in range(n):
        y0, y1 = eave + (ridge - eave) * i / n, eave + (ridge - eave) * (i + 1) / n
        w0, w1 = (xm - x0) * (1 - i / n), (xm - x0) * (1 - (i + 1) / n)
        col = (C['brick2'] if i % 2 else C['brick']) if brick else (C['siding2'] if i % 2 else wall_col)
        face(kit, [(xm - w0, y0, zf), (xm + w0, y0, zf), (xm + w1, y1, zf), (xm - w1, y1, zf)], col)
        if zwall is not None:   # the back gable end too
            face(kit, [(xm - w0, y0, zwall), (xm + w0, y0, zwall), (xm + w1, y1, zwall), (xm - w1, y1, zwall)][::-1], col)
    if zwall is not None:
        face(kit, [(xa, yea - th, zback), (xm, ridge - th, zback), (xm, ridge + 0.02, zback), (xa, yea + 0.02, zback)][::-1], C['trim'])
        face(kit, [(xm, ridge - th, zback), (xb, ye - th, zback), (xb, ye + 0.02, zback), (xm, ridge + 0.02, zback)][::-1], C['trim'])
front_gable(BX0, BX1, BP[2], -2.7, PLATE, BRIDGE, C['brick'], brick=True)
# a round-top accent over the bay's upstairs window (keystone and arch trim)
for i in range(8):
    a0, a1 = math.pi * i / 8, math.pi * (i + 1) / 8
    cx, cy, r0, r1 = -2.7, 5.85, 0.62, 0.72
    face('ext', [(cx + math.cos(a0) * r0, cy + math.sin(a0) * r0, BP[2] + 0.03), (cx + math.cos(a0) * r1, cy + math.sin(a0) * r1, BP[2] + 0.03),
                 (cx + math.cos(a1) * r1, cy + math.sin(a1) * r1, BP[2] + 0.03), (cx + math.cos(a1) * r0, cy + math.sin(a1) * r0, BP[2] + 0.03)][::-1], C['trim'])
# the chimney (brick, through the south slope)
box('ext', -8.2, -7.3, 6.5, RIDGE + 1.1, -5.6, -4.8, C['brick'], stripe={'+z': (0.15, C['brick2']), '-z': (0.15, C['brick2']), '+x': (0.15, C['brick2']), '-x': (0.15, C['brick2'])})
box('ext', -8.3, -7.2, RIDGE + 1.1, RIDGE + 1.22, -5.7, -4.7, C['found'], skip='')
# garage: a front gable, the ridge along z, eaves on the north side and against the house on the south
GXm = (X1 + GX1) / 2
GRIDGE = GPLATE + (GXm - X1) * 0.62
front_gable(X1, GX1, GZ1, GZ0 - 0.3, GPLATE, GRIDGE, C['siding'], ovl=0.0, zwall=GZ0)
# (the gable's south half dies into the house wall: no overhang there to poke through)
for i in range(7):   # a half-round louvred window in the garage gable
    a0, a1 = math.pi * i / 7, math.pi * (i + 1) / 7
    cx, cy = GXm, GPLATE + 0.35
    face('ext', [(cx, cy, GZ1 + 0.02), (cx + math.cos(a0) * 0.8, cy + math.sin(a0) * 0.8, GZ1 + 0.02), (cx + math.cos(a1) * 0.8, cy + math.sin(a1) * 0.8, GZ1 + 0.02)], C['glassf'], GLASS)
    face('ext', [(cx + math.cos(a0) * 0.8, cy + math.sin(a0) * 0.8, GZ1 + 0.03), (cx + math.cos(a0) * 0.92, cy + math.sin(a0) * 0.92, GZ1 + 0.03),
                 (cx + math.cos(a1) * 0.92, cy + math.sin(a1) * 0.92, GZ1 + 0.03), (cx + math.cos(a1) * 0.8, cy + math.sin(a1) * 0.8, GZ1 + 0.03)][::-1], C['trim'])
box('ext', GXm - 0.92, GXm + 0.92, cy - 0.06, cy, GZ1, GZ1 + 0.05, C['trim'])
# nook: a shed roof off the back wall
def shed_roof(x0, x1, zhi, zlo, yhi, ylo, kit='ext', ov=0.3):
    k = (yhi - ylo) / (zhi - zlo)
    zl = zlo - ov if zlo < zhi else zlo + ov
    yl = ylo - ov * k
    xa, xb = x0 - ov, x1 + ov
    pts = [(xa, yl, zl), (xb, yl, zl), (xb, yhi, zhi), (xa, yhi, zhi)]
    if zlo < zhi:
        pts = [(xb, yl, zl), (xa, yl, zl), (xa, yhi, zhi), (xb, yhi, zhi)]
    quad_strips(kit, *pts, C['shingle'], C['shingle2'], 8)
    th = 0.16
    face(kit, [(p[0], p[1] - th, p[2]) for p in pts][::-1], C['soffit'])
    a, b = pts[0], pts[1]
    face(kit, [(a[0], a[1] - th, a[2]), (b[0], b[1] - th, b[2]), (b[0], b[1], b[2]), (a[0], a[1], a[2])], C['trim'])
    for e0, e1 in ((pts[3], pts[0]), (pts[1], pts[2])):
        face(kit, [(e0[0], e0[1] - th, e0[2]), (e1[0], e1[1] - th, e1[2]), (e1[0], e1[1], e1[2]), (e0[0], e0[1], e0[2])], C['trim'])
        face(kit, [(e0[0], e0[1], e0[2]), (e1[0], e1[1], e1[2]), (e1[0], e1[1] - th, e1[2]), (e0[0], e0[1] - th, e0[2])], C['trim'])
    box(kit, min(a[0], b[0]), max(a[0], b[0]), a[1] - th - 0.12, a[1] - th, min(a[2], a[2] + (0.12 if zlo > zhi else -0.12)), max(a[2], a[2] + (0.12 if zlo > zhi else -0.12)), C['gutter'], skip='')
shed_roof(NB[0], NB[1], Z0, NB[2], 4.3, 3.5)
# the nook's wall tops up to the roof (siding triangles along its sides)
for x, s in ((NB[0], -1), (NB[1], 1)):
    q = [(x, 3.5, NB[2]), (x, 3.5, Z0), (x, 4.3, Z0)]
    face('ext', q if s < 0 else q[::-1], C['siding'])

# ---------------------------------------------------------------- the porch
PX0, PX1, PZ = -0.8, X1, 2.0
PY = 0.45
box('ext', PX0, PX1, 0, PY, Z1, PZ, C['deck'], cols={'+z': C['found'], '-x': C['found'], '+x': C['found']}, skip='-y +y -z')
floor_quad('ext', PX0, PX1, Z1, PZ, PY, C['deck'], C['deck2'], plank=('z', 0.14))
for k in range(3):   # the steps down the front (0.15 each)
    box('ext', 0.3, 2.1, 0, PY - (k + 1) * 0.15, PZ + k * 0.3, PZ + (k + 1) * 0.3, C['conc'], cols={'+y': C['conc2']})
POST = [-0.6, 0.15, 2.25, 4.8]
PRH = 3.3
for x in POST:
    box('ext', x - 0.11, x + 0.11, PY, PRH, PZ - 0.32, PZ - 0.1, C['trim'])
    box('ext', x - 0.15, x + 0.15, PY, PY + 0.25, PZ - 0.36, PZ - 0.06, C['trim'])
    box('ext', x - 0.15, x + 0.15, PRH - 0.18, PRH, PZ - 0.36, PZ - 0.06, C['trim'])
box('ext', PX0 - 0.05, PX1, PRH, PRH + 0.28, PZ - 0.36, PZ - 0.06, C['trim'])   # the beam
for (a, b) in ((-0.5, 0.05), (2.35, 4.7)):     # rails between the posts (not at the steps)
    box('ext', a, b, PY + 0.85, PY + 0.92, PZ - 0.26, PZ - 0.16, C['trim'])
    box('ext', a, b, PY + 0.08, PY + 0.14, PZ - 0.26, PZ - 0.16, C['trim'])
    n = int((b - a) / 0.13)
    for i in range(n):
        u = a + (b - a) * (i + 0.5) / n
        box('ext', u - 0.02, u + 0.02, PY + 0.14, PY + 0.85, PZ - 0.23, PZ - 0.19, C['trim'], skip='-y +y')
shed_roof(PX0 - 0.05, PX1, Z1, PZ - 0.06, 3.95, PRH + 0.28, ov=0.25)
# front door: the leaf stands open against its hinge side, in the foyer; frame, transom, coach lamps
# (DX0, DX1, DH: by FRONT_G)
for side in (Z1, -T - 0.02):
    box('ext', DX0 - 0.12, DX0, F0, DH + 0.12, side, side + 0.02, C['trim'])
    box('ext', DX1, DX1 + 0.12, F0, DH + 0.12, side, side + 0.02, C['trim'])
    box('ext', DX0, DX1, DH, DH + 0.12, side, side + 0.02, C['trim'])
box('ext', DX0 - 0.2, DX1 + 0.2, DH + 0.12, DH + 0.2, Z1, Z1 + 0.06, C['trim'])
face('ext', [(DX0, DH - 0.4, -0.1), (DX1, DH - 0.4, -0.1), (DX1, DH, -0.1), (DX0, DH, -0.1)], C['glassf'], GLASS)
face('ext', [(DX0, DH - 0.4, -0.1), (DX1, DH - 0.4, -0.1), (DX1, DH, -0.1), (DX0, DH, -0.1)][::-1], C['glassf'], GLASS)
box('ext', DX0, DX1, DH - 0.45, DH - 0.4, -0.13, -0.07, C['trim'])
box('int', DX1 + 0.01, DX1 + 0.06, F0 + 0.01, DH - 0.46, -T - 1.08, -T - 0.03, C['door'])     # the leaf, open
box('int', DX1 + 0.06, DX1 + 0.09, F0 + 1.0, F0 + 1.06, -T - 0.92, -T - 0.86, C['steel'])
solid(DX1 + 0.01, DX1 + 0.06, -T - 1.08, -T - 0.03, F0, DH - 0.46)
box('ext', 0.3, 2.1, PY, PY + 0.02, Z1, Z1 + 0.6, C['rug2'], skip='-y')       # door mat
for x in (DX0 - 0.35, DX1 + 0.35):
    box('ext', x - 0.08, x + 0.08, 1.75, 2.15, Z1, Z1 + 0.18, C['black'])
    box('ext', x - 0.05, x + 0.05, 1.8, 2.05, Z1 + 0.05, Z1 + 0.15, C['lamp'], LIT)
for x in (GD[0][0] - 0.35, GD[1][1] + 0.35, (GD[0][1] + GD[1][0]) / 2):
    box('ext', x - 0.08, x + 0.08, 1.85, 2.25, GZ1, GZ1 + 0.18, C['black'])
    box('ext', x - 0.05, x + 0.05, 1.9, 2.15, GZ1 + 0.05, GZ1 + 0.15, C['lamp'], LIT)
# house number by the door
box('ext', 2.0, 2.5, 2.0, 2.2, Z1, Z1 + 0.02, C['black'])
K['ext'].text('931', lambda u, h, d: P((u, h, d)), 2.25, 2.04, Z1 + 0.03, 0.14, C['white'], BODY, depth=0.01, front=True)

# downspouts
for (x, z) in ((X0 + 0.1, Z1 + 0.32), (X0 + 0.1, Z0 - 0.32), (X1 - 0.1, Z0 - 0.32), (GX1 - 0.1, GZ1 + 0.25)):
    top = PLATE if abs(x - GX1) > 1 else GPLATE
    box('ext', x - 0.05, x + 0.05, 0, top - 0.3, z - 0.05, z + 0.05, C['gutter'])

# ================================================================ FURNITURE
def fbox(x0, x1, y0, y1, z0, z1, col, m=BODY, cols=None, skip='-y', kit='int', block=False, by=None):
    box(kit, x0, x1, y0, y1, z0, z1, col, m, skip=skip, cols=cols)
    if block:
        solid(x0, x1, z0, z1, by if by is not None else y0, y1)


def lamp_ceiling(x, z, y, r=0.22):
    fbox(x - r, x + r, y - 0.06, y - 0.005, z - r, z + r, C['trim'], skip='+y')
    fbox(x - r * 0.75, x + r * 0.75, y - 0.075, y - 0.06, z - r * 0.75, z + r * 0.75, C['lamp'], LIT, skip='+y')


def frame_art(axis, c, sgn, a0, a1, y0, y1, col, col2=None):
    """a framed picture / poster flat on a wall (sgn: which way it faces)"""
    d0, d1 = (c, c + sgn * 0.03)
    d0, d1 = min(d0, d1), max(d0, d1)
    if axis == 'x':
        fbox(a0, a1, y0, y1, d0, d1, C['black'], skip='')
        fbox(a0 + 0.04, a1 - 0.04, y0 + 0.04, y1 - 0.04, min(d0, d1) - 0.004 if sgn < 0 else d1, max(d0, d1) + 0.004 if sgn > 0 else d0, col, skip='')
    else:
        fbox(d0, d1, y0, y1, a0, a1, C['black'], skip='')
        fbox(min(d0, d1) - 0.004 if sgn < 0 else d1, max(d0, d1) + 0.004 if sgn > 0 else d0, y0 + 0.04, y1 - 0.04, a0 + 0.04, a1 - 0.04, col, skip='')
    if col2:
        if axis == 'x':
            m = (a0 + a1) / 2
            fbox(m - (a1 - a0) * 0.25, m + (a1 - a0) * 0.25, y0 + (y1 - y0) * 0.35, y0 + (y1 - y0) * 0.7, d1 if sgn > 0 else d0 - 0.008, d1 + 0.008 if sgn > 0 else d0, col2, skip='')
        else:
            m = (a0 + a1) / 2
            fbox(d1 if sgn > 0 else d0 - 0.008, d1 + 0.008 if sgn > 0 else d0, y0 + (y1 - y0) * 0.35, y0 + (y1 - y0) * 0.7, m - (a1 - a0) * 0.25, m + (a1 - a0) * 0.25, col2, skip='')


def rug(x0, x1, z0, z1, y, col, col2):
    fbox(x0, x1, y, y + 0.012, z0, z1, col2, skip='-y')
    fbox(x0 + 0.12, x1 - 0.12, y + 0.012, y + 0.016, z0 + 0.12, z1 - 0.12, col, skip='-y')


def sofa(x0, x1, z0, z1, y, face_dir, col, col2):
    """a sofa in the box, its back on the side away from face_dir ('-x', '+x', '-z', '+z')"""
    fbox(x0, x1, y, y + 0.1, z0, z1, C['dark'])
    fbox(x0, x1, y + 0.1, y + 0.42, z0, z1, col)
    d = 0.22
    if face_dir == '-x':
        fbox(x1 - d, x1, y + 0.42, y + 0.88, z0, z1, col2); fbox(x0, x1 - d, y + 0.42, y + 0.62, z0, z0 + 0.2, col2); fbox(x0, x1 - d, y + 0.42, y + 0.62, z1 - 0.2, z1, col2)
        n = 3; L = (z1 - z0 - 0.4) / n
        for i in range(n):
            fbox(x0 + 0.05, x1 - d, y + 0.42, y + 0.52, z0 + 0.2 + i * L + 0.02, z0 + 0.2 + (i + 1) * L - 0.02, col, skip='-y')
            fbox(x1 - d - 0.14, x1 - d, y + 0.52, y + 0.82, z0 + 0.2 + i * L + 0.04, z0 + 0.2 + (i + 1) * L - 0.04, col, skip='-y')
    elif face_dir == '+x':
        fbox(x0, x0 + d, y + 0.42, y + 0.88, z0, z1, col2); fbox(x0 + d, x1, y + 0.42, y + 0.62, z0, z0 + 0.2, col2); fbox(x0 + d, x1, y + 0.42, y + 0.62, z1 - 0.2, z1, col2)
    solid(x0, x1, z0, z1, y, y + 0.88)


def chair(x, z, y, h, col, seat=0.45, back='-x', w=0.44):
    fbox(x - w / 2, x + w / 2, y + seat - 0.05, y + seat, z - w / 2, z + w / 2, col)
    for dx in (-1, 1):
        for dz in (-1, 1):
            fbox(x + dx * (w / 2 - 0.04) - 0.02, x + dx * (w / 2 - 0.04) + 0.02, y, y + seat - 0.05, z + dz * (w / 2 - 0.04) - 0.02, z + dz * (w / 2 - 0.04) + 0.02, col, skip='-y +y')
    if back == '-x':
        fbox(x - w / 2, x - w / 2 + 0.05, y + seat, y + h, z - w / 2, z + w / 2, col)
    elif back == '+x':
        fbox(x + w / 2 - 0.05, x + w / 2, y + seat, y + h, z - w / 2, z + w / 2, col)
    elif back == '-z':
        fbox(x - w / 2, x + w / 2, y + seat, y + h, z - w / 2, z - w / 2 + 0.05, col)
    else:
        fbox(x - w / 2, x + w / 2, y + seat, y + h, z + w / 2 - 0.05, z + w / 2, col)


def table(x0, x1, z0, z1, y, h, col, leg=None, block=True):
    fbox(x0, x1, y + h - 0.04, y + h, z0, z1, col)
    lc = leg or col
    for x in (x0 + 0.05, x1 - 0.09):
        for z in (z0 + 0.05, z1 - 0.09):
            fbox(x, x + 0.04, y, y + h - 0.04, z, z + 0.04, lc, skip='-y +y')
    if block:
        solid(x0, x1, z0, z1, y, y + max(h, 0.45))


def cabinet_run(x0, x1, z0, z1, y, front, upper=True, h=0.9, top=C['counter'], body=C['cab'], uz=None, sink=None, block=True):
    """base cabinets with a counter (front: the face doors are on), uppers along the wall behind"""
    fbox(x0, x1, y, y + 0.1, z0, z1, C['dark'])
    fbox(x0, x1, y + 0.1, y + h - 0.04, z0, z1, body)
    ox = {'-x': (x0 - 0.02, 0, 0), '+x': (x1 + 0.02, 0, 0)}
    fbox(x0 - (0.03 if front == '-x' else 0), x1 + (0.03 if front == '+x' else 0), y + h - 0.04, y + h, z0 - (0.03 if front == '-z' else 0), z1 + (0.03 if front == '+z' else 0), top)
    # door lines
    if front in ('+z', '-z'):
        zf = z1 if front == '+z' else z0
        n = max(1, int((x1 - x0) / 0.6))
        for i in range(1, n):
            u = x0 + (x1 - x0) * i / n
            fbox(u - 0.006, u + 0.006, y + 0.12, y + h - 0.06, min(zf, zf + (0.004 if front == '+z' else -0.004)), max(zf, zf + (0.004 if front == '+z' else -0.004)), C['grey'], skip='')
        fbox(x0 + 0.02, x1 - 0.02, y + h - 0.2, y + h - 0.19, min(zf, zf + (0.004 if front == '+z' else -0.004)), max(zf, zf + (0.004 if front == '+z' else -0.004)), C['grey'], skip='')
    else:
        xf = x1 if front == '+x' else x0
        n = max(1, int((z1 - z0) / 0.6))
        for i in range(1, n):
            u = z0 + (z1 - z0) * i / n
            fbox(min(xf, xf + (0.004 if front == '+x' else -0.004)), max(xf, xf + (0.004 if front == '+x' else -0.004)), y + 0.12, y + h - 0.06, u - 0.006, u + 0.006, C['grey'], skip='')
        fbox(min(xf, xf + (0.004 if front == '+x' else -0.004)), max(xf, xf + (0.004 if front == '+x' else -0.004)), y + h - 0.2, y + h - 0.19, z0 + 0.02, z1 - 0.02, C['grey'], skip='')
    if sink:
        sx, sz = sink
        fbox(sx - 0.4, sx + 0.4, y + h - 0.005, y + h + 0.002, sz - 0.25, sz + 0.25, C['steel'], skip='-y')
        fbox(sx - 0.03, sx + 0.03, y + h, y + h + 0.32, sz - 0.03 + (0.2 if front == '+z' else -0.2 if front == '-z' else 0), sz + 0.03 + (0.2 if front == '+z' else -0.2 if front == '-z' else 0), C['steel'], skip='-y')
    if block:
        solid(x0, x1, z0, z1, y, y + h)
    if upper:
        if front in ('+z', '-z'):
            za, zb_ = (z0, z0 + 0.35) if front == '+z' else (z1 - 0.35, z1)
            fbox(x0, x1, y + 1.45, y + 2.25, za, zb_, body, skip='')
        else:
            xa, xb = (x0, x0 + 0.35) if front == '+x' else (x1 - 0.35, x1)
            fbox(xa, xb, y + 1.45, y + 2.25, z0, z1, body, skip='')


def bed(x0, x1, z0, z1, y, head, cover, cover2, frame=C['walnut'], pillows=C['white']):
    """head: the side the headboard is on"""
    fbox(x0, x1, y, y + 0.3, z0, z1, frame)
    fbox(x0 + 0.03, x1 - 0.03, y + 0.3, y + 0.52, z0 + 0.03, z1 - 0.03, C['white'])
    if head in ('-x', '+x'):
        hx0, hx1 = (x0, x0 + 0.07) if head == '-x' else (x1 - 0.07, x1)
        fbox(hx0, hx1, y, y + 1.1, z0 - 0.02, z1 + 0.02, frame)
        cx0, cx1 = (x0 + 0.55, x1 + 0.02) if head == '-x' else (x0 - 0.02, x1 - 0.55)
        fbox(cx0, cx1, y + 0.52, y + 0.6, z0 - 0.02, z1 + 0.02, cover)
        fbox(cx0, cx1, y + 0.25, y + 0.52, z0 - 0.025, z0, cover2, skip='')
        fbox(cx0, cx1, y + 0.25, y + 0.52, z1, z1 + 0.025, cover2, skip='')
        px0, px1 = (x0 + 0.1, x0 + 0.48) if head == '-x' else (x1 - 0.48, x1 - 0.1)
        n = 2 if z1 - z0 > 1.3 else 1
        for i in range(n):
            fbox(px0, px1, y + 0.52, y + 0.66, z0 + 0.08 + i * (z1 - z0 - 0.16) / n + 0.02, z0 + 0.08 + (i + 1) * (z1 - z0 - 0.16) / n - 0.02, pillows)
    solid(x0, x1, z0, z1, y, y + 0.6)


def tv(axis, c, sgn, mid, yc, w=1.72, h=1.02, kit='int'):
    """a flat TV on a wall (c: the wall face; sgn: the way the screen faces)"""
    d0, d1 = sorted((c, c + sgn * 0.07))
    if axis == 'z':   # on a wall facing +-x
        fbox(d0, d1, yc - h / 2, yc + h / 2, mid - w / 2, mid + w / 2, C['black'], skip='')
        f = d1 + 0.002 if sgn > 0 else d0 - 0.002
        face(kit, [(f, yc - h / 2 + 0.03, mid + w / 2 - 0.03), (f, yc - h / 2 + 0.03, mid - w / 2 + 0.03), (f, yc + h / 2 - 0.03, mid - w / 2 + 0.03), (f, yc + h / 2 - 0.03, mid + w / 2 - 0.03)][::(1 if sgn > 0 else -1)], C['screen'])
    else:
        fbox(mid - w / 2, mid + w / 2, yc - h / 2, yc + h / 2, d0, d1, C['black'], skip='')


def plant(x, z, y, h=1.1):
    fbox(x - 0.18, x + 0.18, y, y + 0.35, z - 0.18, z + 0.18, C['pot'])
    fbox(x - 0.3, x + 0.3, y + 0.35, y + h, z - 0.3, z + 0.3, C['plant'], skip='-y')
    solid(x - 0.2, x + 0.2, z - 0.2, z + 0.2, y, y + h)


# ---------------- living room (x -8.8..-0.46, z -4.84..-0.2): the TV on the south wall, the couch facing it
LIV_TV = (XI0, -2.5, F0 + 1.35)   # wall face x, centre z, centre height
rug(-7.6, -4.4, -4.1, -0.9, F0, C['rug'], C['rug2'])
fbox(XI0, XI0 + 0.45, F0, F0 + 0.55, -3.6, -1.4, C['walnut'], block=True)                    # media console
fbox(XI0 + 0.45, XI0 + 0.455, F0 + 0.1, F0 + 0.5, -3.55, -1.45, C['wood2'], skip='')
tv('z', XI0, 1, LIV_TV[1], LIV_TV[2])
fbox(XI0 + 0.1, XI0 + 0.22, F0 + 0.56, F0 + 0.64, -3.0, -2.0, C['black'])                   # soundbar
sofa(-5.6, -4.7, -3.75, -1.25, F0, '-x', C['sofa'], C['sofa2'])
table(-7.2, -6.3, -3.0, -2.0, F0, 0.45, C['walnut'])                                         # coffee table
fbox(-7.0, -6.6, F0 + 0.45, F0 + 0.5, -2.7, -2.4, C['red'], skip='-y')                     # (a book)
chair(-7.0, -4.2, F0, 0.95, C['sofa2'], seat=0.42, back='-z', w=0.8)                         # armchair
solid(-7.4, -6.6, -4.6, -3.8, F0, F0 + 0.95)
plant(-8.4, -0.6, F0)
fbox(-1.2, -0.8, F0, F0 + 1.6, -4.7, -4.4, C['walnut'], block=True)                          # bookshelf by the kitchen
for i in range(4):
    fbox(-1.18, -0.82, F0 + 0.3 + i * 0.38, F0 + 0.32 + i * 0.38, -4.69, -4.41, C['wood'])
    fbox(-1.15, -0.85, F0 + 0.32 + i * 0.38, F0 + 0.55 + i * 0.38, -4.68, -4.5, [C['blue'], C['red'], C['green'], C['cardb']][i])
frame_art('x', -4.9 + TI / 2, 1, -7.6, -6.4, F0 + 1.4, F0 + 2.2, C['oak'], C['blue2'])       # art on the kitchen wall
frame_art('x', ZI1, -1, -8.4, -7.9, F0 + 1.5, F0 + 2.1, C['green'])
fbox(-3.3, -2.8, F0, F0 + 1.55, -0.55, -0.4, C['black'])                                     # floor lamp (in the bay)
fbox(-3.35, -2.75, F0 + 1.45, F0 + 1.75, -0.6, -0.35, C['lamp'], LIT)
lamp_ceiling(-4.6, -2.5, C0)
# ---------------- foyer
rug(0.4, 2.0, -4.6, -0.6, F0, C['rug2'], C['rug'])
fbox(-0.34, -0.02, F0, F0 + 0.8, -5.9, -4.8, C['walnut'], block=True)                         # console table (on the wall past the living room opening)
fbox(-0.3, -0.06, F0 + 0.8, F0 + 1.2, -5.6, -5.3, C['white'])                                # (a lamp)
frame_art('z', -0.34, 1, -5.8, -4.9, F0 + 1.45, F0 + 2.15, C['blue2'], C['white'])
lamp_ceiling(1.3, -2.4, C0)
lamp_ceiling(1.3, -5.5, C0)
# ---------------- kitchen (x -8.8..-0.46, z -8.8..-4.96) and the nook
cabinet_run(XI0, XI0 + 0.62, -8.8, -5.2, F0, '+x', sink=(XI0 + 0.31, -6.95), upper=False)
fbox(XI0, XI0 + 0.35, F0 + 1.45, F0 + 2.25, -6.15, -5.2, C['cab'], skip='')               # along the south wall (sink under the window)
cabinet_run(XI0 + 0.62, NB[0] + T - 0.02, ZI0, ZI0 + 0.62, F0, '+z', upper=False)                       # back wall, south of the nook
fbox(XI0 + 0.05, XI0 + 0.6, F0 + 0.9, F0 + 0.92, -8.4, -7.8, C['dark'], skip='-y')          # cooktop (in the corner run)
cabinet_run(NB[1] - T + 0.02, -2.0, ZI0, ZI0 + 0.62, F0, '+z', upper=False)                   # back wall, north of the nook
fbox(-1.95, -0.6, F0, F0 + 1.85, ZI0, ZI0 + 0.72, C['steel'], block=True)                     # fridge (by the hall)
fbox(-1.3, -1.28, F0 + 0.5, F0 + 1.6, ZI0 + 0.72, ZI0 + 0.74, C['dark'], skip='')
fbox(-1.95, -0.6, F0 + 1.85, C0, ZI0, ZI0 + 0.4, C['cab'])
fbox(XI0, XI0 + 0.5, F0 + 1.6, F0 + 2.1, -8.6, -7.6, C['steel'], skip='')                   # hood
# island with stools
cabinet_run(-5.8, -3.4, -7.4, -6.5, F0, '+z', upper=False, top=C['white'])
for x in (-5.3, -4.6, -3.9):
    fbox(x - 0.18, x + 0.18, F0 + 0.62, F0 + 0.68, -6.25, -5.9, C['dark'])
    fbox(x - 0.03, x + 0.03, F0, F0 + 0.62, -6.1, -6.04, C['steel'], skip='-y +y')
solid(-5.5, -3.7, -6.3, -5.85, F0, F0 + 0.68)
for x in (-5.4, -3.8):   # pendants over the island
    fbox(x - 0.01, x + 0.01, C0 - 0.75, C0, -6.97, -6.93, C['black'], skip='')
    fbox(x - 0.15, x + 0.15, C0 - 0.95, C0 - 0.75, -7.1, -6.8, C['black'])
    fbox(x - 0.1, x + 0.1, C0 - 0.96, C0 - 0.95, -7.05, -6.85, C['lamp'], LIT, skip='+y')
lamp_ceiling(-2.2, -6.9, C0)
# nook: the dining table, four chairs, a light over it
table(-6.35, -5.05, -11.3, -10.3, F0, 0.76, C['oak'], leg=C['walnut'], block=False)   # (on the west side: the walk to the patio door stays clear)
for (x, z, b) in ((-6.0, -11.65, '-z'), (-5.4, -11.65, '-z'), (-6.0, -9.95, '+z'), (-5.4, -9.95, '+z')):
    chair(x, z, F0, 0.95, C['walnut'], back=b)
solid(-6.4, -4.95, -11.95, -9.65, F0, F0 + 0.95)
lamp_ceiling(-5.7, -10.8, C0, 0.3)
# ---------------- half bath (x -0.34..1.54, z -8.8..-6.46)
fbox(-0.3, 0.45, F0, F0 + 0.85, ZI0, ZI0 + 0.5, C['white'], block=True)                     # vanity
fbox(-0.2, 0.35, F0 + 0.85, F0 + 0.88, ZI0 + 0.08, ZI0 + 0.42, C['steel'], skip='-y')
fbox(-0.25, 0.4, F0 + 1.1, F0 + 1.9, ZI0, ZI0 + 0.025, C['glassf'], GLASS, skip='')
fbox(0.85, 1.3, F0, F0 + 0.42, ZI0, ZI0 + 0.7, C['white'], block=True)                       # toilet
fbox(0.85, 1.3, F0 + 0.42, F0 + 0.8, ZI0, ZI0 + 0.2, C['white'])
lamp_ceiling(0.6, -7.6, C0, 0.16)
# ---------------- mudroom (x 1.66..4.8, z -8.8..-6.46): washer, dryer, a bench and coat hooks
fbox(1.75, 2.4, F0, F0 + 0.9, ZI0, ZI0 + 0.65, C['white'], block=True)
fbox(2.45, 3.1, F0, F0 + 0.9, ZI0, ZI0 + 0.65, C['white'], block=True)
for x in (2.075, 2.775):
    fbox(x - 0.2, x + 0.2, F0 + 0.3, F0 + 0.7, ZI0 + 0.65, ZI0 + 0.66, C['grey'], skip='')
fbox(1.75, 3.1, F0 + 1.5, F0 + 2.1, ZI0, ZI0 + 0.35, C['cab'], skip='')
fbox(3.9, 4.75, F0, F0 + 0.45, -6.9, -6.5, C['oak'])
solid(3.9, 4.75, -6.9, -6.5, F0, F0 + 0.45)
for i in range(4):
    fbox(3.95 + i * 0.22, 4.0 + i * 0.22, F0 + 1.6, F0 + 1.65, -6.5, -6.42, C['black'], skip='')
lamp_ceiling(3.2, -7.6, C0, 0.16)

# ---------------- upstairs: Flynn's room (x -4.54..3.28, z -5.0..-0.2): blue bed, TV on the north wall, gaming chair
FLYNN_TV = (SX0 - TI, -2.6, F1 + 1.55)
rug(-1.2, 1.8, -4.2, -1.2, F1, C['grey'], C['navy'])
tv('z', FLYNN_TV[0], -1, FLYNN_TV[1], FLYNN_TV[2])
fbox(FLYNN_TV[0] - 0.4, FLYNN_TV[0], F1, F1 + 0.5, -3.4, -1.8, C['black'], block=True)        # TV stand / console under it
fbox(FLYNN_TV[0] - 0.32, FLYNN_TV[0] - 0.05, F1 + 0.5, F1 + 0.58, -2.4, -2.0, C['white'])    # (the console)
bed(-4.5, -2.4, -2.05, -0.5, F1, '-x', C['blue'], C['blue2'], frame=C['dark'], pillows=C['navy'])
fbox(-4.5, -4.05, F1, F1 + 0.55, -2.6, -2.15, C['dark'], block=True)                          # nightstand
fbox(-4.4, -4.2, F1 + 0.55, F1 + 0.9, -2.5, -2.3, C['lamp'], LIT)
for i in range(5):   # energy drink cans under the bed's foot (Tim found them)
    fbox(-2.5 + i * 0.09, -2.45 + i * 0.09, F1, F1 + 0.12, -0.42, -0.37, [C['green'], C['white'], C['green'], C['blue'], C['white']][i])
# gaming chair (black and red, racing style) turned toward the TV
GC = (0.3, -1.45)
fbox(GC[0] - 0.3, GC[0] + 0.3, F1, F1 + 0.08, GC[1] - 0.3, GC[1] + 0.3, C['black'])
fbox(GC[0] - 0.03, GC[0] + 0.03, F1 + 0.08, F1 + 0.42, GC[1] - 0.03, GC[1] + 0.03, C['steel'], skip='-y +y')
fbox(GC[0] - 0.27, GC[0] + 0.27, F1 + 0.42, F1 + 0.55, GC[1] - 0.27, GC[1] + 0.27, C['black'])
fbox(GC[0] - 0.32, GC[0] - 0.22, F1 + 0.55, F1 + 1.35, GC[1] - 0.27, GC[1] + 0.27, C['black'])
fbox(GC[0] - 0.33, GC[0] - 0.32, F1 + 0.7, F1 + 1.25, GC[1] - 0.12, GC[1] + 0.12, C['redgame'], skip='')
fbox(GC[0] - 0.3, GC[0] - 0.2, F1 + 0.6, F1 + 1.3, GC[1] - 0.3, GC[1] - 0.27, C['redgame'], skip='')
fbox(GC[0] - 0.3, GC[0] - 0.2, F1 + 0.6, F1 + 1.3, GC[1] + 0.27, GC[1] + 0.3, C['redgame'], skip='')
fbox(GC[0] - 0.2, GC[0] + 0.2, F1 + 0.65, F1 + 0.7, GC[1] - 0.32, GC[1] - 0.26, C['black']); fbox(GC[0] - 0.2, GC[0] + 0.2, F1 + 0.65, F1 + 0.7, GC[1] + 0.26, GC[1] + 0.32, C['black'])
solid(GC[0] - 0.33, GC[0] + 0.3, GC[1] - 0.3, GC[1] + 0.3, F1, F1 + 1.35)
# desk with a monitor and a PC on the back wall; a dresser next to it
fbox(-1.6, 0.2, F1 + 0.72, F1 + 0.76, -5.0, -4.35, C['white'])
for x in (-1.58, 0.16):
    fbox(x, x + 0.04, F1, F1 + 0.72, -4.98, -4.37, C['white'], skip='-y +y')
fbox(-1.1, -0.3, F1 + 0.95, F1 + 1.4, -4.92, -4.88, C['black'], skip='')
fbox(-0.72, -0.68, F1 + 0.76, F1 + 0.95, -4.92, -4.86, C['black'], skip='')
fbox(-1.5, -1.25, F1, F1 + 0.48, -4.95, -4.5, C['dark'])
fbox(-1.49, -1.48, F1 + 0.1, F1 + 0.4, -4.6, -4.52, C['blue'], LIT, skip='')
chair(-0.7, -4.0, F1, 1.0, C['dark'], back='+z')
solid(-1.6, 0.2, -5.0, -4.35, F1, F1 + 0.76)
fbox(0.7, 2.3, F1, F1 + 0.95, -5.0, -4.5, C['oak'], block=True)                               # dresser
for i in range(3):
    fbox(0.75, 2.25, F1 + 0.1 + i * 0.28, F1 + 0.12 + i * 0.28, -4.5, -4.49, C['wood2'], skip='')
fbox(1.6, 2.1, F1 + 0.95, F1 + 1.05, -4.9, -4.6, C['redgame'])                               # (a hat)
fbox(-4.4, -3.6, F1, F1 + 0.5, -4.85, -4.05, C['cardb'], block=True)                          # laundry hamper corner
fbox(1.0, 1.9, F1, F1 + 0.12, -0.9, -0.35, C['grey'])                                        # bean bag by the window
fbox(1.1, 1.8, F1 + 0.12, F1 + 0.42, -0.85, -0.4, C['navy'])
solid(1.0, 1.9, -0.9, -0.35, F1, F1 + 0.45)
# posters
frame_art('z', -4.6 + TI / 2, 1, -2.0, -0.7, F1 + 1.25, F1 + 2.05, C['redgame'], C['white'])      # over the bed
frame_art('z', -4.6 + TI / 2, 1, -4.3, -3.1, F1 + 1.3, F1 + 2.2, C['green'], C['black'])
frame_art('x', -5.06 + TI / 2, 1, 0.8, 1.9, F1 + 1.35, F1 + 2.25, C['blue'], C['redgame'])       # back wall, over the dresser
frame_art('x', -5.06 + TI / 2, 1, -1.5, -0.5, F1 + 1.55, F1 + 2.2, C['cardb'], C['black'])
frame_art('x', ZI1, -1, -0.95, -0.15, F1 + 1.3, F1 + 2.3, C['black'], C['green'])                # front wall between the windows
frame_art('z', FLYNN_TV[0], -1, -4.6, -3.8, F1 + 1.3, F1 + 2.2, C['white'], C['blue'])
lamp_ceiling(-0.6, -2.6, C1, 0.26)
# ---------------- Tim's room (x -8.8..-4.66, z -8.8..-0.2)
rug(-8.2, -5.4, -5.6, -2.2, F1, C['carpet'], C['rug2'])
bed(-8.75, -6.6, -4.9, -2.9, F1, '-x', C['white'], C['grey'], frame=C['walnut'])
for z in (-5.5, -2.3):
    fbox(-8.75, -8.25, F1, F1 + 0.6, z - 0.25, z + 0.25, C['walnut'], block=True)
    fbox(-8.6, -8.4, F1 + 0.6, F1 + 0.95, z - 0.1, z + 0.1, C['lamp'], LIT)
fbox(-5.25, -4.66, F1, F1 + 1.0, -4.8, -3.0, C['walnut'], block=True)                          # dresser (east wall)
fbox(-4.7, -4.68, F1 + 1.2, F1 + 2.0, -4.4, -3.4, C['glassf'], GLASS, skip='')
fbox(-5.3, -4.66, F1, F1 + 2.1, -8.7, -7.0, C['white'], block=True)                             # wardrobe (east wall)
fbox(-5.31, -5.3, F1 + 0.1, F1 + 2.0, -7.86, -7.84, C['grey'], skip='')
chair(-5.6, -1.0, F1, 0.95, C['sofa'], seat=0.42, back='+z', w=0.8)                            # armchair by the window
solid(-6.0, -5.2, -1.4, -0.6, F1, F1 + 0.95)
frame_art('z', XI0, 1, -4.6, -3.2, F1 + 1.3, F1 + 1.95, C['oak'], C['green'])
lamp_ceiling(-6.7, -4.4, C1, 0.26)
# ---------------- bathroom (x -4.54..-0.66, z -8.8..-6.82)
fbox(-4.54, -2.84, F1, F1 + 0.55, ZI0, ZI0 + 0.78, C['white'], block=True)                     # tub
fbox(-4.44, -2.94, F1 + 0.5, F1 + 0.551, ZI0 + 0.1, ZI0 + 0.68, C['water'], skip='-y')
fbox(-4.54, -2.84, C1 - 0.42, C1 - 0.4, ZI0 + 0.78, ZI0 + 0.8, C['steel'], skip='')
fbox(-4.5, -3.6, F1 + 0.6, C1 - 0.45, ZI0 + 0.79, ZI0 + 0.8, C['white'], skip='')                # shower curtain (drawn back)
fbox(-2.5, -1.9, F1, F1 + 0.42, ZI0, ZI0 + 0.68, C['white'], block=True)                        # toilet
fbox(-2.5, -1.9, F1 + 0.42, F1 + 0.8, ZI0, ZI0 + 0.2, C['white'])
fbox(-1.6, -0.7, F1, F1 + 0.85, ZI0, ZI0 + 0.55, C['walnut'], block=True)                       # vanity
fbox(-1.4, -0.9, F1 + 0.85, F1 + 0.88, ZI0 + 0.08, ZI0 + 0.45, C['white'], skip='-y')
fbox(-1.55, -0.75, F1 + 1.1, F1 + 1.9, ZI0, ZI0 + 0.025, C['glassf'], GLASS, skip='')
lamp_ceiling(-2.6, -7.8, C1, 0.18)
# ---------------- loft nook (x -0.54..4.8, z -8.8..-6.7, open to the hall): desk, bookshelf, reading chair
fbox(0.4, 2.4, F1 + 0.72, F1 + 0.76, ZI0, ZI0 + 0.6, C['oak'])
for x in (0.42, 2.34):
    fbox(x, x + 0.04, F1, F1 + 0.72, ZI0 + 0.02, ZI0 + 0.58, C['oak'], skip='-y +y')
solid(0.4, 2.4, ZI0, ZI0 + 0.6, F1, F1 + 0.76)
fbox(1.0, 1.6, F1 + 0.76, F1 + 0.78, ZI0 + 0.1, ZI0 + 0.45, C['dark'])                          # (a laptop)
chair(1.4, -7.85, F1, 1.0, C['walnut'], back='+z')
fbox(3.2, 4.75, F1, F1 + 1.9, ZI0, ZI0 + 0.4, C['walnut'], block=True)                          # bookshelf
for i in range(5):
    fbox(3.25, 4.7, F1 + 0.3 + i * 0.35, F1 + 0.32 + i * 0.35, ZI0 + 0.4, ZI0 + 0.401, C['wood'], skip='')
    fbox(3.3, 4.65, F1 + 0.32 + i * 0.35, F1 + 0.58 + i * 0.35, ZI0 + 0.3, ZI0 + 0.405, [C['blue'], C['red'], C['green'], C['cardb'], C['white']][i], skip='')
plant(-0.2, -7.0, F1)
lamp_ceiling(2.0, -7.7, C1, 0.2)
# ---------------- upstairs hall
rug(-3.8, 2.6, -6.3, -5.5, F1, C['rug2'], C['rug'])
frame_art('x', -5.06 - TI / 2, -1, 2.4, 3.2, F1 + 1.4, F1 + 2.0, C['blue2'], C['white'])
lamp_ceiling(-1.5, -5.9, C1, 0.18); lamp_ceiling(4.1, -5.9, C1, 0.18)
lamp_ceiling(4.1, -2.5, C1, 0.2)   # over the stair

# ---------------- garage: the Christmas boxes (back north corner), shelves, workbench, bins, a mower
XMAS = [  # x0, x1, y0, y1, z0, z1, body, lid
    (10.7, 11.5, FG, FG + 0.45, -8.25, -7.6, C['red'], C['green']), (11.55, 12.35, FG, FG + 0.45, -8.25, -7.6, C['green'], C['red']),
    (10.7, 11.5, FG + 0.45, FG + 0.9, -8.25, -7.6, C['green'], C['red']), (11.55, 12.35, FG + 0.45, FG + 0.9, -8.25, -7.6, C['red'], C['green']),
    (10.8, 11.45, FG + 0.9, FG + 1.3, -8.2, -7.65, C['red'], C['green']), (11.6, 12.3, FG + 0.9, FG + 1.25, -8.2, -7.65, C['cardb'], C['cardb']),
    (10.75, 11.6, FG, FG + 0.5, -7.55, -6.9, C['cardb'], C['cardb']), (11.65, 12.35, FG, FG + 0.4, -7.55, -6.95, C['green'], C['red']),
    (11.7, 12.3, FG + 0.4, FG + 0.75, -7.5, -7.0, C['red'], C['green']),
]
for (x0, x1, y0, y1, z0, z1, body, lid) in XMAS:
    fbox(x0, x1, y0, y1 - 0.05, z0, z1, body)
    fbox(x0 - 0.015, x1 + 0.015, y1 - 0.05, y1, z0 - 0.015, z1 + 0.015, lid)
fbox(9.9, 10.55, FG, FG + 1.6, -8.25, -7.9, C['cardb'])                                         # the tree's long box on end
fbox(9.9, 10.55, FG + 1.0, FG + 1.25, -7.899, -7.898, C['green'], skip='')
solid(9.85, 12.38, -8.3, -6.85, FG, FG + 1.6)
# metal shelving on the north wall with paint cans and bins
for y in (0.35, 0.9, 1.45, 2.0):
    fbox(11.95, 12.38, FG + y - 0.03, FG + y, -6.3, -2.6, C['steel'])
for z in (-6.3, -4.45, -2.6):
    fbox(11.95, 11.99, FG, FG + 2.0, z - 0.02, z + 0.02, C['steel'], skip='-y')
    fbox(12.34, 12.38, FG, FG + 2.0, z - 0.02, z + 0.02, C['steel'], skip='-y')
for i, (y, col) in enumerate(((0.35, C['white']), (0.9, C['blue']), (1.45, C['grey']), (0.35, C['red']))):
    z = -5.9 + i * 0.9
    fbox(12.0, 12.32, FG + y, FG + y + 0.3, z, z + 0.5, col)
solid(11.95, 12.4, -6.32, -2.58, FG, FG + 2.0)
# workbench on the back wall in the south bay (the bay itself stays clear for a car)
fbox(6.4, 8.6, FG + 0.86, FG + 0.92, GZ0 + T, GZ0 + T + 0.65, C['oak'])
for x in (6.42, 8.52):
    fbox(x, x + 0.06, FG, FG + 0.86, GZ0 + T + 0.02, GZ0 + T + 0.63, C['steel'], skip='-y +y')
fbox(6.4, 8.6, FG + 1.1, FG + 1.9, GZ0 + T, GZ0 + T + 0.02, C['found'], skip='')                # pegboard
fbox(7.0, 7.5, FG + 0.92, FG + 1.1, GZ0 + T + 0.1, GZ0 + T + 0.4, C['red'])
solid(6.4, 8.6, GZ0 + T, GZ0 + T + 0.65, FG, FG + 0.92)
for (x, z) in ((11.85, -1.3), (11.85, -0.55)):   # bins by the north door jamb
    fbox(x - 0.32, x + 0.32, FG, FG + 1.05, z - 0.33, z + 0.33, C['dark'] if z < -1 else C['blue2'])
solid(11.5, 12.4, -1.65, -0.2, FG, FG + 1.05)
fbox(9.4, 10.0, FG, FG + 0.4, -2.2, -1.4, C['green'])                                          # lawn mower
fbox(9.6, 9.65, FG + 0.4, FG + 1.0, -2.2, -2.15, C['dark'], skip='')
solid(9.4, 10.0, -2.2, -1.4, FG, FG + 0.6)
for z in (-6.0, -2.0):   # fluorescent tubes
    fbox(7.0, 8.4, CG - 0.06, CG, z - 0.08, z + 0.08, C['trim'], skip='+y')
    fbox(7.05, 8.35, CG - 0.07, CG - 0.06, z - 0.05, z + 0.05, C['lamp'], LIT, skip='+y')
    fbox(10.0, 11.4, CG - 0.06, CG, z - 0.08, z + 0.08, C['trim'], skip='+y')
    fbox(10.05, 11.35, CG - 0.07, CG - 0.06, z - 0.05, z + 0.05, C['lamp'], LIT, skip='+y')
fbox(5.0, 5.03, FG + 1.1, FG + 1.6, -5.0, -4.6, C['grey'], skip='')                           # electric panel on the house wall

# ================================================================ YARD
def slab(x0, x1, z0, z1, y, col, col2=None, joint=None, kit='ext'):
    box(kit, x0, x1, y - 0.4, y, z0, z1, col, cols={'+y': None}, skip='-y')
    if joint and col2:
        floor_quad(kit, x0, x1, z0, z1, y, col, col2, plank=joint)
    else:
        floor_quad(kit, x0, x1, z0, z1, y, col)


def tree(x, z, h=8.0, r=2.6, kind='leaf'):
    t = 0.18 if kind == 'leaf' else 0.14
    box('ext', x - t, x + t, 0, h * (0.45 if kind == 'leaf' else 0.25), z - t, z + t, C['bark'])
    solid(x - 0.25, x + 0.25, z - 0.25, z + 0.25, 0, 3.0)
    if kind == 'leaf':
        for (dy, rr, ox, oz, c) in ((0.42, 1.0, 0, 0, C['leaf']), (0.62, 0.85, 0.3, -0.2, C['leaf2']), (0.78, 0.6, -0.25, 0.25, C['leaf']), (0.55, 0.7, -0.45, -0.3, C['leaf2'])):
            cx, cz, cy = x + ox * r, z + oz * r, h * dy
            K['ext'].cyl(cx, -cz, rr * r, cy - rr * r * 0.55, cy, c, BODY, seg=9, r1=rr * r * 0.95, top=False)
            K['ext'].cyl(cx, -cz, rr * r * 0.95, cy, cy + rr * r * 0.55, c, BODY, seg=9, r1=rr * r * 0.35)
    else:
        for i in range(4):
            y0 = h * (0.2 + i * 0.19)
            rr = r * (1 - i * 0.22)
            K['ext'].cyl(x, -z, rr, y0, y0 + h * 0.32, C['pine'], BODY, seg=8, r1=0.05)


def shrub(x, z, r=0.45, col=None):
    K['ext'].cyl(x, -z, r, 0, r * 0.9, col or C['leaf2'], BODY, seg=7, r1=r * 0.95, top=False)
    K['ext'].cyl(x, -z, r * 0.95, r * 0.9, r * 1.5, col or C['leaf2'], BODY, seg=7, r1=r * 0.3)


# driveway (to the sidewalk line), the walk from the porch steps, flower beds
slab(X1, GX1 - 0.2, GZ1, 10.7, 0.03, C['conc'], C['conc2'], ('z', 2.5))
slab(0.5, 1.9, 2.9, 4.2, 0.03, C['conc'], C['conc2'], ('z', 0.65))
slab(1.9, X1, 3.0, 4.1, 0.03, C['conc'], C['conc2'], ('x', 0.8))
for (x0, x1, z0, z1) in ((-8.9, -4.7, 0.1, 1.2), (-0.7, 0.2, 2.05, 2.8), (2.2, 4.9, 2.05, 2.8), (-4.5, -0.9, 0.7, 1.5)):
    box('ext', x0, x1, -0.3, 0.06, z0, z1, C['mulch'], cols={'+y': C['mulch']})
    n = max(1, int((x1 - x0) / 0.9))
    for i in range(n):
        shrub(x0 + (x1 - x0) * (i + 0.5) / n, (z0 + z1) / 2, 0.38 if z1 - z0 < 1 else 0.45, C['leaf2'] if i % 2 else C['leaf'])
for x in (-4.0, -3.2, -2.4, -1.6):   # red flowers in the bay bed
    box('ext', x - 0.12, x + 0.12, 0.06, 0.32, 1.0, 1.24, C['red'])
# the mailbox at the kerb
box('ext', 4.55, 4.65, 0, 1.0, 10.6, 10.8, C['trim'])
box('ext', 4.38, 4.82, 1.0, 1.32, 10.45, 10.95, C['black'])
solid(4.38, 4.82, 10.45, 10.95, 0, 1.39)
# trees: the big one out front, pines down the south side, the back corners
tree(-3.0, 6.0, 9.0, 3.0)
tree(15.0, -1.5, 8.0, 2.6)
for z in (-1.0, -4.5, -8.0):
    tree(-12.5, z, 8.5, 1.6, 'pine')
tree(-12.0, -26.0, 9.0, 2.8)
tree(3.0, -27.0, 8.0, 2.4)
shrub(13.0, -4.5, 0.4)
# back yard: the patio, the pool with its coping, the shed in the back north corner, a grill and a table
slab(-7.2, 3.0, -16.5, -9.0, 0.06, C['conc'], C['conc2'], ('x', 1.7))
box('ext', -6.2, 2.2, -0.4, 0.1, -23.5, -18.0, C['conc'], cols={'+y': None})
for (x0, x1, z0, z1) in ((-6.2, 2.2, -18.4, -18.0), (-6.2, 2.2, -23.5, -23.1), (-6.2, -5.8, -23.1, -18.4), (1.8, 2.2, -23.1, -18.4)):
    floor_quad('ext', x0, x1, z0, z1, 0.1, C['white'])
floor_quad('ext', -5.8, 1.8, -23.1, -18.4, 0.02, C['water'], C['water2'], plank=('z', 0.6))
for (x0, x1, z0, z1) in ((-5.8, 1.8, -18.4, -18.4 + 0.0001), ):
    pass
face('ext', [(-5.8, 0.02, -18.4), (1.8, 0.02, -18.4), (1.8, 0.1, -18.4), (-5.8, 0.1, -18.4)][::-1], C['white'])
face('ext', [(-5.8, 0.02, -23.1), (1.8, 0.02, -23.1), (1.8, 0.1, -23.1), (-5.8, 0.1, -23.1)], C['white'])
face('ext', [(-5.8, 0.02, -23.1), (-5.8, 0.02, -18.4), (-5.8, 0.1, -18.4), (-5.8, 0.1, -23.1)][::-1], C['white'])
face('ext', [(1.8, 0.02, -23.1), (1.8, 0.02, -18.4), (1.8, 0.1, -18.4), (1.8, 0.1, -23.1)], C['white'])
for x in (-4.5, -3.0):   # loungers
    box('ext', x - 0.35, x + 0.35, 0.1, 0.4, -17.5, -15.6, C['white'])
    box('ext', x - 0.35, x + 0.35, 0.4, 0.8, -15.75, -15.6, C['white'])
    box('ext', x - 0.3, x + 0.3, 0.4, 0.45, -17.4, -15.8, C['blue'])
    solid(x - 0.35, x + 0.35, -17.5, -15.6, 0, 0.8)
box('ext', 1.4, 2.2, 0.06, 1.0, -11.0, -10.4, C['black'])                                       # grill
box('ext', 1.35, 2.25, 1.0, 1.15, -11.05, -10.35, C['dark'])
solid(1.35, 2.25, -11.05, -10.35, 0, 1.15)
table(-1.2, 0.0, -14.4, -13.2, 0.06, 0.74, C['white'], leg=C['white'])                          # patio table and umbrella
box('ext', -0.62, -0.58, 0.8, 2.4, -13.82, -13.78, C['white'])
K['ext'].cyl(-0.6, 13.8, 1.3, 2.2, 2.5, C['white'], BODY, seg=8, r1=0.05)
K['ext'].cyl(-0.6, 13.8, 1.3, 2.18, 2.2, C['white'], BODY, seg=8, top=False)
# the shed
SH = (8.48, 11.92, -27.07, -24.13)
box('ext', SH[0], SH[1], 0, 2.4, SH[2], SH[3], C['siding'], stripe={'+z': (0.2, C['siding2']), '-z': (0.2, C['siding2']), '+x': (0.2, C['siding2']), '-x': (0.2, C['siding2'])})
box('ext', 9.6, 10.8, 0.05, 2.0, SH[3], SH[3] + 0.03, C['trim'])
box('ext', 9.65, 10.75, 0.1, 1.95, SH[3] + 0.03, SH[3] + 0.04, C['siding2'])
shm = (SH[0] + SH[1]) / 2
for (xa, xb) in ((SH[0] - 0.2, shm), (shm, SH[1] + 0.2)):
    hi = 3.2
    lo = 2.3
    if xa < shm:
        pts = [(xa, lo, SH[3] + 0.2), (xb, hi, SH[3] + 0.2), (xb, hi, SH[2] - 0.2), (xa, lo, SH[2] - 0.2)]
        face('ext', pts, C['shingle'])
    else:
        pts = [(xa, hi, SH[3] + 0.2), (xb, lo, SH[3] + 0.2), (xb, lo, SH[2] - 0.2), (xa, hi, SH[2] - 0.2)]
        face('ext', pts, C['shingle'])
for z, s in ((SH[3], 1), (SH[2], -1)):
    q = [(SH[0], 2.4, z), (SH[1], 2.4, z), (shm, 3.2, z)]
    face('ext', q if s > 0 else q[::-1], C['siding'])
solid(SH[0], SH[1], SH[2], SH[3], 0, 3.2)
# the AC unit by the garage's north wall
box('ext', 12.6, 13.4, 0, 0.82, -6.9, -6.1, C['grey'])
box('ext', 12.7, 13.3, 0.82, 0.84, -6.8, -6.2, C['dark'])
solid(12.6, 13.4, -6.9, -6.1, 0, 0.82)
# the white picket fence round the back yard (a gate gap on the south side)
FENCE = [((-15.0, -9.0), (-13.3, -9.0)), ((-12.1, -9.0), (X0, -9.0)), ((-15.0, -29.0), (-15.0, -9.0)), ((-15.0, -29.0), (12.8, -29.0)), ((12.8, -29.0), (12.8, -8.5)), ((12.6, -8.5), (12.8, -8.5))]
for (a, b) in FENCE:
    (xa, za), (xb, zb_) = a, b
    along_x = abs(xb - xa) > abs(zb_ - za)
    L = abs(xb - xa) if along_x else abs(zb_ - za)
    if L < 0.05:
        continue
    for y in (0.25, 0.9):
        if along_x:
            box('ext', min(xa, xb), max(xa, xb), y, y + 0.08, za - 0.03, za + 0.03, C['fence'])
        else:
            box('ext', xa - 0.03, xa + 0.03, y, y + 0.08, min(za, zb_), max(za, zb_), C['fence'])
    n = max(1, int(L / 0.16))
    for i in range(n + 1):
        t = i / n
        x, z = xa + (xb - xa) * t, za + (zb_ - za) * t
        post = i % 12 == 0 or i == n
        w = 0.06 if post else 0.04
        hgt = 1.25 if post else 1.15
        box('ext', x - w, x + w, 0, hgt, z - w, z + w, C['fence'], skip='-y')
    if along_x:
        solid(min(xa, xb), max(xa, xb), za - 0.06, za + 0.06, 0, 1.2)
    else:
        solid(xa - 0.06, xa + 0.06, min(za, zb_), max(za, zb_), 0, 1.2)

# ================================================================ BUILD, EXPORT
reset()
lod0 = K['ext'].obj(NAME + '_lod0')
intr = K['int'].obj(NAME + '_int')
for o in (lod0, intr):
    for mm in o.data.materials:
        mm.use_backface_culling = True
# GLB (vertex colours as COLOR_0, no normals: the game shades flat), then the colour repack
os.makedirs(os.path.dirname(GLB), exist_ok=True)
for o in bpy.context.scene.objects:
    o.select_set(o in (lod0, intr))
import io, contextlib, logging
logging.disable(logging.INFO)
with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
    bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_texcoords=False, export_normals=False, export_materials='EXPORT', export_animations=False,
                              export_extras=False, export_cameras=False, export_lights=False, export_vertex_color='ACTIVE')
logging.disable(logging.NOTSET)
repack(GLB)
print('glb', GLB, os.path.getsize(GLB) // 1024, 'KB; tris', {o.name: tris(o) for o in (lod0, intr)}, 'colour_ok', colour_ok(GLB))

# ---------------------------------------------------------------- the region entry: collision boxes and walk-in floors
cH, sH = math.cos(HEAD), math.sin(HEAD)
def W(x, z):
    return [round(AX + x * cH + z * sH, 2), round(AZ - x * sH + z * cH, 2)]
r2 = lambda v: round(v, 2)
solids = [W(b[0], b[1]) + [r2(b[2]), r2(b[3]), r2(b[4]), r2(b[5])] for b in SOLID]
floors = []
def hall(x0, x1, z0, z1, up, ramp=None):
    o = dict(zip(('x', 'z'), W((x0 + x1) / 2, (z0 + z1) / 2)))
    o.update(w=r2(x1 - x0), d=r2(z1 - z0), up=up)
    if ramp:
        o['ramp'] = ramp
    floors.append(o)
hall(X0, X1, Z0, Z1, F0)                                   # ground floor
hall(BP[0], BP[1], Z1, BP[2], F0)                          # the brick bay
hall(NB[0], NB[1], NB[2], Z0, F0)                          # breakfast nook
hall(X0, X1, Z0, BP[2], F1)                                # upstairs
hall(PX0, PX1, Z1, PZ, PY)                                 # porch
hall(X1, GX1, GZ0, GZ1, FG)                                # garage
# the stair as a ramp along the hall's own z (v), from its centre: 0.5 at the first riser up to 3.5 one tread past the
# top riser (the line through the backs of the treads: never over a tread)
rz0, rz1 = SZB, -6.2
rc = (rz0 + rz1) / 2
hall(SX0, SX1, rz1, rz0, F0, ['v', r2(SZB - rc), r2(SZT - TREAD - rc), F0, F1])
spots = {  # model-frame spots the story code uses (m2.js / m3.js), as world x / z
    'LIVING (Tim downstairs)': W(-3.6, -2.5), 'LIV_TV centre': W(LIV_TV[0] + 0.07, LIV_TV[1]), 'LIV_TV from': W(-7.6, LIV_TV[1]),
    'ROOM (Flynn upstairs)': W(1.1, -2.6), 'TIM_UP (Flynn\'s doorway)': W(-2.8, -4.6), 'ROOM_TV face': W(FLYNN_TV[0] - 0.07, FLYNN_TV[1]), 'ROOM_TV from': W(1.6, FLYNN_TV[1]),
    'GARAGE (by the Christmas boxes)': W(10.2, -5.0), 'front door': W(1.2, 0.0), 'inside: x -8.6..3.2, z -4.6..-0.3 corners': [W(-8.6, -4.6), W(3.2, -0.3)],
    'heights': {'F0': F0, 'F1': F1, 'FG': FG, 'LIV_TV y': LIV_TV[2], 'ROOM_TV y': FLYNN_TV[2]},
}
# nolamp keeps the generated street light out from in front of the driveway (Dain, 2026-12-14)
entry = {'clear': [[36314.37, 6347.55, 5.35, 7.6]], 'nolamp': [[36331, 6337, 7]], 'doors': [], 'solid': solids, 'house': {'name': '931 Robin Ct', 'floors': floors}, 'spots': spots}
json.dump(entry, open(SCR + 'robin-ct-entry.json', 'w'))
print('entry', SCR + 'robin-ct-entry.json', len(solids), 'solids', len(floors), 'floors')

if RENDER:
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sh = sc.display.shading
    sh.light, sh.color_type, sh.show_cavity, sh.show_backface_culling = 'STUDIO', 'VERTEX', True, True
    sc.render.resolution_x, sc.render.resolution_y = 1100, 800
    cam = bpy.data.objects.new('_cam', bpy.data.cameras.new('_cam')); sc.collection.objects.link(cam); sc.camera = cam
    def shot(name, loc, tgt, lens=24, ortho=None, clip=(0.05, 400)):
        cam.location = P(loc); cam.rotation_euler = (Vector(P(tgt)) - Vector(P(loc))).to_track_quat('-Z', 'Y').to_euler()
        cam.data.type = 'ORTHO' if ortho else 'PERSP'
        if ortho: cam.data.ortho_scale = ortho
        else: cam.data.lens = lens
        cam.data.clip_start, cam.data.clip_end = clip
        sc.render.filepath = SCR + 'rc_' + name + '.png'; bpy.ops.render.render(write_still=True)
    shot('front', (14, 7, 28), (2, 3, -4))
    shot('front2', (-20, 6, 22), (-1, 3, -4))
    shot('back', (-6, 12, -40), (0, 3, -10))
    shot('top', (2, 60, -9.001), (2, 0, -9), ortho=46)
    shot('plan0', (0, 3.0, -5.001), (0, 0, -5), ortho=24, clip=(0.05, 2.95))
    shot('plan1', (0, 6.0, -5.001), (0, 0, -5), ortho=24, clip=(0.05, 2.95))
    shot('liv', (-1.0, 2.1, -1.5), (-8.0, 1.6, -3.0), lens=18)
    shot('liv2', (-6.6, 2.0, -3.0), (-1.0, 1.4, -1.0), lens=18)
    shot('foyer', (0.5, 2.0, -0.6), (4.0, 2.5, -5.0), lens=18)
    shot('kitchen', (-1.0, 2.0, -5.4), (-6.0, 1.2, -9.5), lens=18)
    shot('flynn', (-3.8, 5.3, -4.6), (2.5, 4.4, -1.5), lens=18)
    shot('flynn2', (0.7, 5.25, -2.2), (3.3, 5.0, -2.6), lens=24)
    shot('tim', (-5.2, 5.3, -1.0), (-8.0, 4.0, -5.5), lens=18)
    shot('hall', (-4.0, 5.2, -5.9), (4.5, 4.2, -6.0), lens=18)
    shot('garage', (8.0, 1.8, 3.5), (11.0, 0.8, -7.5), lens=20)
    shot('garage2', (6.5, 1.9, -1.0), (11.5, 0.8, -7.8), lens=20)
