# Cars, part two (assets/models/cars2.glb): the vehicle types added in the 2026-12-08 overhaul. Same parts contract as
# cars.py (read its header): every vehicle is a root empty car_<key> holding <key>__<part> empties with <part>_hi and
# <part>_lo meshes, plus w_* wheel, seat_* and lamp_* empties. The game uses cars.glb's shared wheel for these too.
# This file reuses cars.py's builders (the loft, lamps, interiors, truck bodies) by running cars.py up to its
# "build + export" section, so cars.py itself stays untouched. Material names are cars.py's, plus:
#   decal2      the second decal atlas (carmodel.js decals2(): school bus, sheriff, parcel van, ice cream, DOE badges)
#   implement   farm-machine yellow (rims, frames, headers); keeps this file's colour
# Run: TAT_ROOT=$PWD/ /opt/blender-dl/blender -b -P assets/src/cars2.py   then   cd tools && node pack-glb.mjs ../assets/models/cars2.glb
# ONLY=key,key builds just those (EXPORT=0: no export, for test renders).
import math, os
_src = open(os.environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/') + 'assets/src/cars.py').read()
exec(_src.split('# ---------------------------------------------------------------- build + export')[0], globals())

_base_mats = make_mats


def make_mats():
    _base_mats()
    MAT.update({
        'decal2': mat('decal2', (1, 1, 1), 0.4),
        'implement': mat('implement', (0.95, 0.72, 0.05), 0.45, 0.1),
        'canvas': mat('canvas', (0.16, 0.17, 0.19), 0.85),
        'rubber': mat('rubber', (0.05, 0.05, 0.05), 0.9),
    })


V3 = Vector
RS = (V3((1, 0, 0)), V3((0, 1, 0)), V3((0, 0, 1)))  # box axes = world axes (size = x, y, z)


def bx(M, x0, x1, y0, y1, z0, z1, m, part, mats=None):
    """axis-aligned box from corners"""
    box(M, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), RS, m, part, mats)


def decal(M, c, R, w, h, part, uv, m='decal2'):
    panel(M, c, R, w, h, m, part, uv=uv)


# atlas 2 regions (u0, v0, u1, v1): carmodel.js decals2() draws the same boxes
UV_SCHOOLBUS = (0.0, 0.875, 1.0, 1.0)      # SCHOOL BUS, black on yellow
UV_SHERIFF = (0.0, 0.75, 1.0, 0.875)       # SHERIFF, gold on green
UV_PARCEL = (0.0, 0.625, 1.0, 0.75)        # PDQ PARCEL
UV_SCOOPS = (0.0, 0.5, 0.5, 0.625)         # Mr. Scoops
UV_CONE = (0.5, 0.5, 0.75, 0.625)          # ice cream menu
UV_DOE = (0.75, 0.5, 1.0, 0.625)           # DOE leaping-deer badge
UV_POLICE = (0.0, 0.375, 1.0, 0.5)         # POLICE, white on black
UV_DISTRICT = (0.0, 0.25, 1.0, 0.375)      # DAVENPORT COMMUNITY SCHOOLS
UV_STOP = (0.0, 0.0, 0.25, 0.25)           # STOP sign (octagon)
UV_RV = (0.25, 0.0, 1.0, 0.125)            # WANDERLUST swoosh
UV_SLOW = (0.25, 0.125, 0.5, 0.25)         # slow-moving-vehicle triangle


def door_text(M, S, Sf, lo, uv, part_l='doorL', part_r='doorR', z=None, t0=None, t1=None, h=0.2):
    """a word along both front doors (projected onto the panels)"""
    if lo:
        return
    d0, d1 = S['doors'][0]
    if t0 is not None:
        d0, d1 = t0, t1
    zz = z if z is not None else lerp(curve(S['sill'], 0.5), curve(S['belt'], 0.5), 0.55)
    for sx, part in ((1, part_l), (-1, part_r)):
        ya, yb = y_of(S, d0 + 0.012), y_of(S, d1 - 0.012)
        if sx > 0:
            cs = [(sx * 3, ya, zz - h / 2), (sx * 3, yb, zz - h / 2), (sx * 3, yb, zz + h / 2), (sx * 3, ya, zz + h / 2)]
        else:
            cs = [(sx * 3, yb, zz - h / 2), (sx * 3, ya, zz - h / 2), (sx * 3, ya, zz + h / 2), (sx * 3, yb, zz + h / 2)]
        patch(M, Sf, cs, (-sx, 0, 0), 8, 1, 0.004, 'decal2', part, uvbox=uv)


def light_bar(M, S, lo, t=None, wide=1.25):
    """the police light bar (cars.py police_kit's bar only, for a different car)"""
    C = S['cabin']
    t = t if t is not None else (C['r1'] + C['r2']) / 2 - 0.03
    z = C['roof'] + C.get('crown', 0.035) + 0.005
    y = y_of(S, t)
    Rf = RF
    if lo:
        box(M, (0, y, z + 0.06), (wide - 0.05, 0.3, 0.1), Rf, 'trim', 'details')
        for sx, nm in ((1, 'lamp_tail'), (-1, 'lamp_head')):
            box(M, (sx * wide * 0.24, y, z + 0.08), (wide * 0.42, 0.26, 0.08), Rf, nm, 'details')
        return
    for sx in (1, -1):
        box(M, (sx * wide * 0.4, y, z + 0.02), (0.05, 0.12, 0.04), Rf, 'trim', 'details')
    rbox(M, (0, y, z + 0.045), (wide, 0.04, 0.3), Rf, 'trim', 'details', seg=(6, 2), e=0.3)
    for sx, nm in ((1, 'lamp_tail'), (-1, 'lamp_head')):
        rbox(M, (sx * wide * 0.265, y, z + 0.09), (wide * 0.45, 0.075, 0.27), Rf, nm, 'details', seg=(6, 2), e=0.3)
    rbox(M, (0, y, z + 0.09), (0.1, 0.07, 0.25), Rf, 'chrome', 'details', seg=(2, 2), e=0.4)


def spare_tire(M, c, r, w, lo, part='trunk'):
    """a spare wheel standing on its tread face to the rear (c = centre, facing +y)"""
    n = 12 if lo else 32
    ri = r * 0.6
    spin(M, c, (0, 1, 0), [(-w / 2, ri), (-w / 2, r * 0.92), (-w / 2 + 0.03, r * 0.985), (-w / 2 + 0.05, r), (w / 2 - 0.05, r), (w / 2 - 0.03, r * 0.985), (w / 2, r * 0.9), (w / 2 - 0.004, ri * 1.04), (w / 2 - 0.02, ri)], n, ['tire'] * 8, part)
    if lo:
        spin(M, c, (0, 1, 0), [(w / 2 - 0.02, ri), (w / 2 - 0.02, 0)], n, ['rim'], part)
        return
    spin(M, c, (0, 1, 0), [(w / 2 - 0.02, ri), (w / 2 - 0.012, ri * 0.94), (w / 2 - 0.05, ri * 0.88), (w / 2 - 0.06, ri * 0.4), (w / 2 - 0.025, ri * 0.32), (w / 2 - 0.02, 0)], n, ['rim', 'rim', 'trim', 'rim', 'rim'], part)
    for k in range(6):
        a = 2 * math.pi * k / 6
        d, t = V3((math.cos(a), 0, math.sin(a))), V3((-math.sin(a), 0, math.cos(a)))
        rbox(M, V3(c) + V3((0, w / 2 - 0.042, 0)) + d * ri * 0.62, (ri * 0.26, 0.03, ri * 0.66), (t, V3((0, 1, 0)), t.cross(V3((0, 1, 0)))), 'rim', part, seg=(3, 3), e=0.4)


def lathe_y(M, prof, n, m, part, c):
    """revolve (y, r) profile points about the Y axis through c"""
    rings = []
    for y, r in prof:
        rings.append([M.vert((c[0] + math.cos(2 * math.pi * k / n) * r, c[1] + y, c[2] + math.sin(2 * math.pi * k / n) * r)) for k in range(n)])
    for A, B in zip(rings, rings[1:]):
        for k in range(n):
            k2 = (k + 1) % n
            M.quad(A[k], B[k], B[k2], A[k2], m, part)
    return rings


# ================================================================ lofted cars
def derive(src, **kw):
    d = dict(SPECS[src] if isinstance(src, str) else src)
    st = dict(d.get('st') or {})
    # a lamp / grille outline drawn for the parent goes when this car has lamps or a grille of its own
    for k, dead in (('head', ('lampF', 'pj0', 'pjd', 'lampr')), ('tail', ('lampR', 'lampRr')), ('grille', ('grilleP', 'badgez')), ('intake', ('intakeP', 'split'))):
        if k in kw:
            for q in dead:
                st.pop(q, None)
    if 'plan' in kw or 'L' in kw:
        st.pop('vents', None)
    st.update(kw.pop('st', None) or {})
    d.update(kw)
    d['st'] = st
    return d


# --- city car (Fiat 500 / Mini class, 3 doors): 3.62 x 1.68 x 1.50 m, wheelbase 2.32 m
spec('compact', **base_spec(3.62, 1.68, 1.5, 2.32, 0.64, 0.3, 1.44,
    belt=[(0, 0.6), (0.02, 0.72), (0.06, 0.8), (0.14, 0.86), (0.24, 0.9), (0.33, 0.95), (0.6, 0.98), (0.9, 1.0), (0.97, 0.99), (0.995, 0.92), (1, 0.86)],
    sill=[(0, 0.33), (0.07, 0.25), (0.16, 0.18), (0.84, 0.18), (0.93, 0.27), (1, 0.4)],
    plan=[(0, 0.82), (0.03, 0.91), (0.09, 0.97), (0.2, 0.995), (0.5, 1), (0.82, 0.995), (0.94, 0.97), (0.99, 0.92), (1, 0.88)],
    shdrop=[(0, 0.06), (0.15, 0.09), (1, 0.09)], tumble=0.06, rr=0.07, noseb=0.09, tailb=0.04, lean_f=0.2, lean_r=0.04, flare=0.02,
    cabin=dict(a=0.3, r1=0.46, r2=0.86, c=0.985, roof=1.5, roofw=0.8, crown=0.04, rcurve=1.4, wcurve=1.4),
    doors=[(0.36, 0.64)], sideglass=[(0.33, 0.63), (0.65, 0.83)], cpillar='paint', rear_seat=True,
    hood=(0.035, 0.31), trunk=(0.983, 1.0), gate=True, bumpers=((0.07, 0.6), (0.95, 0.62)),
    head=dict(round=[(0.6, 0.72, 0.085)], wrap=0.35, housing='trim'),
    tail=dict(x0=0.5, x1=0.8, z0=0.86, z1=1.0, wrap=0.5, part='body'),
    grille=dict(z0=0.48, z1=0.56, w=0.28, bars=1), intake=dict(z0=0.3, z1=0.44, w=0.5, fog=(0.58, 0.38)),
    plateF=(0.42, 'bumpF'), plateR=(0.74, 'trunk'), exhaust=[(-0.45, 0.03)], seat_t=0.5, rear_t=0.72, roof_m='paint2'))

# --- two-door coupe (4 Series / Accord coupe class): 4.7 x 1.83 x 1.38 m, wheelbase 2.81 m
spec('coupe', **base_spec(4.7, 1.83, 1.38, 2.81, 0.92, 0.34, 1.58,
    belt=[(0, 0.6), (0.015, 0.69), (0.04, 0.75), (0.1, 0.8), (0.2, 0.84), (0.33, 0.89), (0.5, 0.93), (0.8, 0.96), (0.9, 0.97), (0.96, 0.95), (0.99, 0.88), (1, 0.79)],
    sill=[(0, 0.3), (0.05, 0.21), (0.13, 0.15), (0.87, 0.15), (0.95, 0.23), (1, 0.34)],
    plan=[(0, 0.8), (0.02, 0.89), (0.06, 0.96), (0.16, 0.995), (0.5, 0.99), (0.78, 1.0), (0.95, 0.96), (0.99, 0.89), (1, 0.84)],
    shdrop=[(0, 0.07), (0.15, 0.1), (1, 0.11)], tumble=0.06, rr=0.06, noseb=0.07, tailb=0.04, lean_f=0.25, flare=0.025,
    cabin=dict(a=0.33, r1=0.5, r2=0.63, c=0.86, roof=1.38, roofw=0.74, crown=0.035, rcurve=1.3, wcurve=1.3),
    doors=[(0.37, 0.63)], sideglass=[(0.35, 0.622), (0.635, 0.735)], cpillar='paint', rear_seat=True,
    hood=(0.03, 0.32), trunk=(0.865, 0.975), bumpers=((0.055, 0.58), (0.95, 0.64)),
    head=dict(x0=0.4, x1=0.82, z0=0.6, z1=0.68, slant=0.02, wrap=0.45),
    tail=dict(x0=0.45, x1=0.86, z0=0.78, z1=0.86, wrap=0.6),
    grille=dict(z0=0.44, z1=0.58, w=0.28, bars=3, surround='chrome'), intake=dict(z0=0.26, z1=0.4, w=0.62),
    plateF=(0.4, 'bumpF'), plateR=(0.6, 'bumpR'), exhaust=[(-0.55, 0.04), (0.55, 0.04)],
    floor=0.22, hip=0.44, seat_t=0.47, rear_t=0.7, recline=20,
    st=dict(lampF=[(0.42, 0.575), (0.9, 0.6), (1.24, 0.7), (1.0, 0.705), (0.44, 0.645)], lampR=[(0.42, 0.74), (0.96, 0.76), (1.12, 0.86), (0.42, 0.825)], quarter=0.1)))

# --- station wagon (V90 / Outback class): 4.94 x 1.88 x 1.5 m, wheelbase 2.94 m
spec('wagon', **derive('sedan', L=4.94, W=1.88, H=1.5, wb=2.94, fo=0.96, r=0.345, track=1.6,
    belt=[(0, 0.62), (0.015, 0.72), (0.04, 0.79), (0.1, 0.85), (0.2, 0.89), (0.3, 0.93), (0.5, 0.97), (0.8, 0.99), (0.96, 0.99), (0.995, 0.93), (1, 0.86)],
    sill=[(0, 0.35), (0.05, 0.26), (0.13, 0.2), (0.87, 0.2), (0.95, 0.28), (1, 0.4)],
    cabin=dict(a=0.3, r1=0.46, r2=0.95, c=0.985, roof=1.5, roofw=0.8, crown=0.03, rcurve=1.15),
    doors=[(0.36, 0.55), (0.55, 0.73)], sideglass=[(0.325, 0.542), (0.562, 0.715), (0.735, 0.93)], cpillar='trim',
    hood=(0.035, 0.29), trunk=(0.983, 1.0), gate=True, bumpers=((0.06, 0.6), (0.95, 0.62)),
    tail=dict(x0=0.55, x1=0.92, z0=0.84, z1=1.02, wrap=0.7, part='body'),
    plateR=(0.74, 'trunk'), clad=0.42, rocker='trim', lip=0.025, flare=0.02,
    seat_t=0.46, rear_t=0.65, extra=roof_rails))

# --- full-size luxury sedan (S-Class / 7 Series class): 5.26 x 1.92 x 1.5 m, wheelbase 3.21 m
spec('luxury', **derive('sedan', L=5.26, W=1.92, H=1.5, wb=3.21, fo=0.98, r=0.36, track=1.64,
    belt=[(0, 0.64), (0.015, 0.74), (0.04, 0.81), (0.1, 0.87), (0.2, 0.9), (0.3, 0.95), (0.5, 0.99), (0.8, 1.01), (0.9, 1.02), (0.96, 1.0), (0.99, 0.92), (1, 0.82)],
    cabin=dict(a=0.3, r1=0.46, r2=0.66, c=0.84, roof=1.5, roofw=0.78, crown=0.035, rcurve=1.2),
    doors=[(0.36, 0.555), (0.555, 0.745)], sideglass=[(0.325, 0.546), (0.566, 0.722), (0.732, 0.775)],
    hood=(0.035, 0.29), trunk=(0.845, 0.975), bumper_m=None, belt_m='chrome',
    head=dict(x0=0.4, x1=0.86, z0=0.66, z1=0.74, slant=0.02, wrap=0.4, proj=3, housing='chrome'),
    tail=dict(x0=0.4, x1=0.9, z0=0.84, z1=0.92, wrap=0.55, bar=True),
    grille=dict(z0=0.5, z1=0.68, w=0.34, bars=6, surround='chrome', bar_m='chrome'),
    exhaust=[(-0.62, 0.04), (0.62, 0.04)], rear_t=0.66, recline=22,
    st=dict(lampF=[(0.56, 0.63), (1.02, 0.66), (1.26, 0.755), (1.0, 0.765), (0.56, 0.725)], chrome=True, barw=0.012)))


def supercar_extra(M, S, Sf, lo):
    """the rear wing, engine louvres, a splitter and a diffuser"""
    B = S['_B']
    y = y_of(S, 0.95)
    wing(M, S, y + 0.03, B.H(0, y) + 0.2, S['W'] / 2 - 0.1, chord=0.3, lo=lo, h=0.22)
    if lo:
        return
    slats(M, B, S, [0.888, 0.902, 0.916, 0.93], 0.42)
    z = curve(S['sill'], 0) + 0.004
    for sx in M.sides():
        girdle(M, B, B.X.max() * 0.93, z + 0.05, sec_box(-0.1, 0.05, z - 0.02, z - 0.002, 0.007), 'trim', 'bumpF')
        yt = nose(B, 0.24, 0, True)
        for x in (0.12, 0.34, 0.56):  # the diffuser's fins
            M.face([M.vert((x, yt - 0.42, 0.13)), M.vert((x, yt - 0.05, 0.13)), M.vert((x, yt - 0.03, 0.25)), M.vert((x, yt - 0.2, 0.22))], 'trim', 'bumpR')


# --- mid-engine supercar (Huracan / Aventador class wedge): 4.62 x 2.0 x 1.14 m, wheelbase 2.7 m
spec('supercar', **base_spec(4.62, 2.0, 1.14, 2.7, 1.02, 0.35, 1.7,
    belt=[(0, 0.42), (0.012, 0.47), (0.05, 0.53), (0.15, 0.6), (0.27, 0.67), (0.5, 0.78), (0.75, 0.86), (0.95, 0.87), (0.99, 0.82), (1, 0.74)],
    sill=[(0, 0.16), (0.05, 0.11), (0.13, 0.1), (0.87, 0.1), (0.95, 0.15), (1, 0.28)],
    plan=[(0, 0.74), (0.02, 0.84), (0.08, 0.94), (0.2, 0.98), (0.45, 0.94), (0.72, 1), (0.95, 0.985), (0.99, 0.93), (1, 0.9)],
    shdrop=[(0, 0.05), (0.15, 0.07), (0.5, 0.13), (1, 0.1)], tumble=0.1, rr=0.05, noseb=0.14, tailb=0.02, lean_f=0.7, lean_r=0.05, flare=0.045,
    cabin=dict(a=0.27, r1=0.44, r2=0.54, c=0.86, roof=1.14, roofw=0.6, crown=0.025, rcurve=0.9, wcurve=1.2),
    doors=[(0.3, 0.57)], sideglass=[(0.29, 0.56)], cpillar='paint',
    hood=(0.02, 0.26), trunk=(0.865, 0.985), bumpers=((0.05, 0.42), (0.95, 0.55)),
    head=dict(x0=0.5, x1=0.88, z0=0.4, z1=0.44, slant=0.04, wrap=0.6, proj=2),
    tail=dict(x0=0.3, x1=0.9, z0=0.74, z1=0.78, wrap=0.5, bar=True),
    grille=dict(z0=0.2, z1=0.3, w=0.3, bars=1), intake=dict(z0=0.14, z1=0.3, w=0.82),
    plateF=None, plateR=(0.45, 'bumpR'), exhaust=[(-0.12, 0.05), (0.12, 0.05)],
    st=dict(lampF=[(0.6, 0.45), (1.0, 0.47), (1.42, 0.6), (1.2, 0.6), (0.72, 0.505)], pj0=0.22, pjd=0.15, split=True, grilleP=[(0.2, 0.17), (0.28, 0.2), (0.2, 0.25)],
            intakeP=[(0.94, 0.16), (0.98, 0.33), (0.62, 0.35), (0.34, 0.2), (0.36, 0.165)], grillS='mesh', ring=False, badgez=0.42, quarter=0.1, scoop=0.05, crease=0.9,
            lampR=[(0.4, 0.66), (1.0, 0.67), (1.2, 0.77), (0.4, 0.735)], vents=[([(0.585, 0.3), (0.655, 0.38), (0.668, 0.72), (0.6, 0.62)], 'body')]),
    floor=0.15, hip=0.33, seat_x=0.4, recline=28, extra=supercar_extra))


def classic_extra(M, S, Sf, lo):
    """tail fins with a lamp in each end, chrome side spears, a hood ornament"""
    B = S['_B']
    for sx in M.sides():
        e = fin(M, B, S, 0.66, 0.985, 0.075, 0.15, 0.065, 'paint', 'body')
        if lo:
            continue
        c = V3((e[3].x, e[3].y, e[3].z - 0.085))
        spin(M, c, (0, 1, 0), [(-0.03, 0.05), (0.02, 0.05), (0.03, 0.044)], 18, ['chrome', 'chrome'], 'body')
        spin(M, c, (0, 1, 0), [(0.03, 0.044), (0.045, 0.036), (0.062, 0.016), (0.066, 0)], 18, ['lamp_tail'] * 3, 'body')
        z = lerp(curve(S['sill'], 0.5), curve(S['belt'], 0.5), 0.62)
        P = lambda pts, m=2: B.WY([(y_of(S, t), h) for t, h in dense(pts, 0.02)])
        ribbon(M, B.wrap, P([(0.245, z + 0.02), (0.366, z + 0.016)]), 0.02, 0.009, -0.003, 'chrome', 'body', both=False)
        ribbon(M, B.wrap, P([(0.374, z + 0.016), (0.616, z + 0.008)]), 0.02, 0.009, -0.003, 'chrome', 'doorL', both=False)
        ribbon(M, B.wrap, P([(0.624, z + 0.008), (0.95, z + 0.09)]), 0.018, 0.009, -0.003, 'chrome', 'body', both=False)
        ribbon(M, B.wrap, P([(0.624, z - 0.1), (0.95, z + 0.07)]), 0.014, 0.009, -0.003, 'chrome', 'body', both=False)
    if lo:
        return
    p = B.top.at(0, y_of(S, 0.075))[0]
    rbox(M, p + V3((0, 0.02, 0.02)), (0.03, 0.045, 0.2), RU, 'chrome', 'hood', seg=(3, 4), e=0.6)


# --- 1957 two-door hardtop cruiser (Bel Air class): 5.0 x 1.88 x 1.47 m, wheelbase 2.92 m
spec('classic', **base_spec(5.0, 1.88, 1.47, 2.92, 0.95, 0.36, 1.5,
    belt=[(0, 0.74), (0.02, 0.8), (0.06, 0.84), (0.15, 0.86), (0.3, 0.87), (0.6, 0.88), (0.9, 0.9), (0.98, 0.9), (1, 0.84)],
    sill=[(0, 0.34), (0.05, 0.27), (0.13, 0.24), (0.87, 0.24), (0.95, 0.29), (1, 0.36)],
    plan=[(0, 0.9), (0.02, 0.97), (0.06, 0.995), (0.15, 1), (0.85, 1), (0.97, 0.995), (1, 0.97)],
    shdrop=[(0, 0.06), (0.15, 0.08), (1, 0.08)], tumble=0.03, rr=0.05, noseb=0.04, tailb=0.02, lean_f=-0.05, lean_r=0.02, flare=0.0,
    cabin=dict(a=0.35, r1=0.43, r2=0.68, c=0.77, roof=1.47, roofw=0.8, crown=0.04, rcurve=1.1, wcurve=1.4),
    doors=[(0.37, 0.62)], sideglass=[(0.36, 0.615), (0.63, 0.75)], cpillar='paint2', rear_seat=True,
    hood=(0.03, 0.34), trunk=(0.78, 0.98), bumpers=((0.05, 0.6), (0.96, 0.6)), bumper_m='chrome', belt_m='chrome', roof_m='paint2',
    head=dict(round=[(0.74, 0.74, 0.09)], wrap=0.1),
    tail=None,
    grille=dict(z0=0.48, z1=0.68, w=0.66, bars=4, surround='chrome', bar_m='chrome'),
    plateF=(0.4, 'bumpF'), plateR=(0.5, 'bumpR'), exhaust=[(-0.5, 0.04)], noantenna=False,
    floor=0.36, hip=0.6, seat_t=0.47, rear_t=0.68, screen=False, mirror_m='chrome', handle_m='chrome', extra=classic_extra,
    st=dict(patches=[([(0.625, 0.56), (0.94, 0.72), (0.94, 0.735), (0.625, 0.665)], 'body', 'paint2')], humps=False, plateRec=False)))


def yacht_extra(M, S, Sf, lo):
    """opera windows in the vinyl roof, a hood ornament"""
    if lo:
        return
    B, C = S['_B'], S['cabin']
    p = B.top.at(0, y_of(S, 0.045))[0]
    rbox(M, p + V3((0, 0.0, 0.035)), (0.012, 0.09, 0.05), RU, 'chrome', 'hood', seg=(3, 3), e=0.5)
    rbox(M, p + V3((0, 0.0, 0.004)), (0.05, 0.016, 0.08), RU, 'chrome', 'hood', seg=(3, 2), e=0.5)
    for sx in M.sides():
        u = B.u_at_y(y_of(S, C['r2'] + 0.012), B.gh * 0.55)
        q = [(u + math.cos(2 * math.pi * k / 20) * 0.075, B.gh * 0.52 + math.sin(2 * math.pi * k / 20) * 0.11) for k in range(20)]
        ribbon(M, B.green, q, 0.012, 0.006, -0.003, 'chrome', 'cabin', closed=True, both=False)


# --- 1975 full-size land yacht (Continental / Caprice class): 5.85 x 2.03 x 1.42 m, wheelbase 3.3 m
spec('landyacht', **base_spec(5.85, 2.03, 1.42, 3.3, 1.1, 0.37, 1.62,
    belt=[(0, 0.76), (0.02, 0.8), (0.05, 0.82), (0.3, 0.85), (0.6, 0.86), (0.95, 0.86), (1, 0.84)],
    sill=[(0, 0.32), (0.04, 0.27), (0.12, 0.24), (0.88, 0.24), (0.96, 0.28), (1, 0.33)],
    plan=[(0, 0.94), (0.015, 0.985), (0.05, 1), (0.95, 1), (0.99, 0.99), (1, 0.97)],
    shdrop=[(0, 0.04), (0.1, 0.06), (1, 0.06)], tumble=0.02, rr=0.03, noseb=0.01, tailb=0.0, lean_f=-0.02, lean_r=0.0, flare=0.0,
    cabin=dict(a=0.37, r1=0.46, r2=0.7, c=0.78, roof=1.42, roofw=0.8, crown=0.025, rcurve=0.9, wcurve=1.0),
    doors=[(0.38, 0.555), (0.555, 0.72)], sideglass=[(0.37, 0.548), (0.565, 0.69)], cpillar='trim', roof_m='trim',
    hood=(0.025, 0.36), trunk=(0.79, 0.985), bumpers=((0.04, 0.58), (0.97, 0.58)), bumper_m='chrome', belt_m='chrome',
    head=dict(x0=0.5, x1=0.9, z0=0.6, z1=0.7, wrap=0.05, proj=2, housing='chrome', drl=False),
    tail=dict(x0=0.55, x1=0.98, z0=0.62, z1=0.74, wrap=0.2, bar=True),
    grille=dict(z0=0.48, z1=0.76, w=0.36, bars=8, surround='chrome', bar_m='chrome'),
    plateF=(0.42, 'bumpF'), plateR=(0.48, 'bumpR'), exhaust=[(-0.6, 0.04)], screen=False, mirror_m='chrome', handle_m='chrome',
    floor=0.36, hip=0.6, seat_t=0.43, rear_t=0.63, extra=yacht_extra))


def offroad_extra(M, S, Sf, lo):
    """spare wheel on the tailgate, steel bumpers, a snorkel, a roof rack"""
    B, C = S['_B'], S['cabin']
    yR = nose(B, 1.0, 0, True)
    spare_tire(M, (0, yR + 0.16, 1.0), 0.39, 0.25, lo)
    if lo:
        return
    rbox(M, (0, yR + 0.02, 1.0), (0.3, 0.3, 0.08), RB, 'trim', 'trunk', seg=(3, 3), e=0.25)
    zz = lambda x, y: B.roof.at(x, y)[0].z
    ya, yb = y_of(S, C['r1'] + 0.03), y_of(S, C['r2'] - 0.05)
    z = max(zz(0, ya), zz(0, (ya + yb) / 2), zz(0, yb)) + 0.055
    for sx in M.sides():
        tube(M, [(0.66, ya - 0.05, z + 0.05), (0.66, ya, z), (0.66, yb, z), (0.66, yb + 0.05, z + 0.05)], 0.016, 8, 'trim', 'cabin')
        tube(M, [(0.66, ya - 0.05, z + 0.05), (0.66, yb + 0.05, z + 0.05)], 0.012, 6, 'trim', 'cabin')
        for k in range(4):
            y = lerp(ya + 0.08, yb - 0.08, k / 3)
            tube(M, [(0.66, y, z + 0.05), (0.66, y, zz(0.68, y) - 0.005)], 0.012, 6, 'trim', 'cabin')
    for k in range(9):
        y = lerp(ya, yb, k / 8)
        rbox(M, (0, y, z), (1.32, 0.05, 0.016), RU, 'trim', 'cabin', seg=(3, 2), e=0.3)
    # a snorkel up the right-hand pillar
    p0, p1 = B.wpos(B.s_of_y(y_of(S, 0.2)), B.V0[8]), B.gpos(B.gl[1], 0.0)
    pt = B.gpos(B.gl[1], B.gh * 0.9)
    tube(M, [(-p0.x + 0.05, p0.y, p0.z), (-p0.x - 0.03, p0.y + 0.05, p0.z + 0.03), (-p0.x - 0.035, p1.y - 0.09, p1.z + 0.02), (-pt.x - 0.05, pt.y - 0.07, pt.z - 0.05), (-pt.x - 0.05, pt.y - 0.07, pt.z + 0.05)], 0.036, 10, 'trim', 'body')
    rbox(M, (-pt.x - 0.05, pt.y - 0.09, pt.z + 0.09), (0.09, 0.13, 0.12), RU, 'trim', 'body', seg=(3, 3), e=0.3)
    # a steel bar bumper with a winch and two lamps
    zb = 0.6
    yF = nose(B, zb)
    for sx in M.sides():
        girdle(M, B, S['W'] / 2 - 0.12, zb, sec_box(-0.05, 0.1, zb - 0.09, zb + 0.07, 0.035), 'trim', 'bumpF')
        tube(M, [(0.42, yF - 0.05, zb + 0.06), (0.42, yF - 0.07, zb + 0.2), (0.34, yF - 0.07, zb + 0.27), (0, yF - 0.07, zb + 0.27)], 0.022, 8, 'trim', 'bumpF')
        spin(M, (0.55, yF - 0.05, zb + 0.13), (0, -1, 0), [(-0.05, 0.03), (-0.03, 0.058), (0.02, 0.06), (0.024, 0.052)], 16, ['trim', 'trim', 'chrome'], 'bumpF')
        spin(M, (0.55, yF - 0.05, zb + 0.13), (0, -1, 0), [(0.02, 0.054), (0.03, 0.03), (0.032, 0)], 16, ['lamp_head'] * 2, 'bumpF')
        rbox(M, (0.3, yF - 0.115, zb - 0.02), (0.035, 0.08, 0.05), RF, 'lamp_tail', 'bumpF', seg=(2, 3), e=0.4)
    rbox(M, (0, yF - 0.1, zb), (0.3, 0.08, 0.02), RF, 'chrome', 'bumpF', seg=(3, 2), e=0.3)


# --- off-road 4x4 (Wrangler / Bronco 4-door class): 4.88 x 1.94 x 1.86 m, wheelbase 3.01 m, 33 in tyres
spec('offroad', **base_spec(4.68, 1.94, 1.86, 3.01, 0.78, 0.42, 1.62,
    belt=[(0, 0.98), (0.01, 1.04), (0.03, 1.07), (0.25, 1.1), (0.27, 1.13), (1, 1.14)],
    sill=[(0, 0.56), (0.04, 0.5), (0.12, 0.47), (0.88, 0.47), (0.96, 0.5), (1, 0.56)],
    plan=[(0, 0.88), (0.01, 0.95), (0.04, 0.985), (0.12, 1), (0.98, 1), (1, 0.98)],
    shdrop=[(0, 0.06), (0.1, 0.06), (1, 0.06)], tumble=0.0, rr=0.03, noseb=0.0, tailb=0.0, lean_f=0.0, lean_r=0.0, flare=0.07,
    cabin=dict(a=0.27, r1=0.31, r2=0.965, c=0.985, roof=1.86, roofw=0.92, crown=0.01, rcurve=0.7, wcurve=0.8),
    doors=[(0.33, 0.53), (0.53, 0.7)], sideglass=[(0.315, 0.525), (0.54, 0.69), (0.71, 0.95)], cpillar='paint', roof_m='trim',
    hood=(0.015, 0.26), trunk=(0.983, 1.0), gate=True, bumpers=((0.04, 0.7), (0.96, 0.68)), bumper_m='trim',
    clad=0.62, rocker='trim', lip=0.07, lip_m='trim',
    head=dict(round=[(0.66, 0.92, 0.1)], wrap=0.0, housing='trim'),
    tail=dict(x0=0.78, x1=0.94, z0=0.72, z1=1.0, wrap=0.2, part='body'),
    grille=dict(z0=0.8, z1=1.04, w=0.48, bars=7, surround='trim'),
    plateF=(0.56, 'bumpF'), plateR=(0.62, 'bumpR'), exhaust=[(-0.6, 0.04)],
    floor=0.6, hip=0.92, seat_t=0.44, rear_t=0.62, extra=offroad_extra))


def lifted_extra(M, S, Sf, lo):
    pickup_bed(M, S, Sf, lo)
    B, C = S['_B'], S['cabin']
    # LED light bar on the roof, a roll bar in the bed
    y = y_of(S, C['r1'] + 0.02)
    z = B.roof.at(0, y)[0].z + 0.075
    if lo:
        box(M, (0, y, z), (1.24, 0.1, 0.07), RF, 'trim', 'cabin')
        return
    rbox(M, (0, y, z), (1.24, 0.075, 0.085), RF, 'trim', 'cabin', seg=(6, 3), e=0.25)
    for k in range(12):
        x = (k - 5.5) * 0.098
        box(M, (x, y - 0.043, z), (0.085, 0.05, 0.006), RF, 'lamp_head', 'cabin')
    xb, y0, y1 = B.bed
    yb = y0 + 0.22
    zt = B.H(xb, yb)
    for sx in M.sides():
        tube(M, [(0.55, y, z), (0.6, y + 0.03, z - 0.03), (0.62, y + 0.05, B.roof.at(0.62, y + 0.05)[0].z)], 0.012, 6, 'trim', 'cabin')
        tube(M, [(xb - 0.03, yb + 0.5, zt - 0.02), (xb - 0.06, yb + 0.1, zt + 0.3), (xb - 0.08, yb, zt + 0.36), (xb - 0.13, yb, zt + 0.4), (0, yb, zt + 0.4)], 0.032, 10, 'trim', 'body')
        tube(M, [(xb - 0.035, yb, zt - 0.02), (xb - 0.08, yb, zt + 0.35)], 0.03, 10, 'trim', 'body')
        rbox(M, (xb - 0.035, yb + 0.25, zt + 0.004), (0.09, 0.7, 0.03), RU, 'trim', 'body', seg=(2, 4), e=0.3)
        for x in (0.2, 0.52):
            spin(M, (x, yb - 0.02, zt + 0.49), (0, -1, 0), [(-0.06, 0.03), (-0.035, 0.066), (0.02, 0.07), (0.026, 0.06)], 16, ['trim', 'trim', 'chrome'], 'body')
            spin(M, (x, yb - 0.02, zt + 0.49), (0, -1, 0), [(0.022, 0.062), (0.034, 0.034), (0.037, 0)], 16, ['lamp_head'] * 2, 'body')
    # a skid plate
    yF = nose(B, curve(S['sill'], 0) + 0.06)
    for sx in M.sides():
        M.face([M.vert(p) for p in ((0, yF + 0.02, 0.6), (0.36, yF + 0.03, 0.6), (0.3, yF + 0.34, 0.46), (0, yF + 0.34, 0.46))], 'chrome', 'bumpF')


# --- lifted desert-runner pickup (Raptor class): 5.9 x 2.2 x 2.12 m, wheelbase 3.7 m, 35 in tyres
spec('lifted', **derive('pickup', L=5.9, W=2.2, H=2.12, r=0.45, track=1.86,
    belt=[(0, 1.16), (0.012, 1.24), (0.04, 1.29), (0.1, 1.32), (0.2, 1.35), (0.29, 1.38), (0.5, 1.42), (0.7, 1.44), (0.98, 1.44), (1, 1.4)],
    sill=[(0, 0.66), (0.04, 0.58), (0.1, 0.56), (0.9, 0.56), (0.96, 0.61), (1, 0.68)],
    plan=[(0, 0.86), (0.02, 0.93), (0.06, 0.97), (0.15, 0.975), (0.98, 0.975), (1, 0.96)],
    cabin=dict(a=0.289, r1=0.382, r2=0.655, c=0.68, roof=2.12, roofw=0.8, crown=0.03, rcurve=1.0),
    bumper_m='trim', flare=0.09, lip=0.08, lip_m='trim', rocker='trim', clad=0.75,
    head=dict(x0=0.5, x1=0.92, z0=1.16, z1=1.25, wrap=0.35),
    tail=dict(x0=0.92, x1=1.06, z0=1.04, z1=1.36, wrap=1.6, part='body'),
    grille=dict(z0=0.9, z1=1.26, w=0.62, bars=1, surround='trim', bar_m='trim'),
    floor=0.72, hip=1.02, bed_floor=1.08, extra=lifted_extra))


def dually_extra(M, S, Sf, lo):
    pickup_bed(M, S, Sf, lo)
    if lo:
        return
    # a gooseneck hitch ball in the bed, cab clearance lamps
    B = S['_B']
    yb, zf = y_of(S, axles(S)[1]), S.get('bed_floor', 0.9) + 0.012
    spin(M, (0, yb, zf), (0, 0, 1), [(-0.03, 0.05), (0.004, 0.05), (0.01, 0.02), (0.035, 0.018), (0.05, 0.034), (0.07, 0.036), (0.09, 0.022), (0.094, 0)], 14, ['chrome'] * 7, 'body')
    y = y_of(S, S['cabin']['r1']) + 0.05
    for x in (-0.5, -0.25, 0, 0.25, 0.5):
        rbox(M, (x, y, B.roof.at(x, y)[0].z + 0.012), (0.1, 0.045, 0.035), RU, 'lamp_amber', 'cabin', seg=(3, 3), e=0.5)


# --- heavy-duty dually crew cab (F-350 / Ram 3500 DRW, 8 ft bed): 6.75 x 2.4 x 2.03 m, wheelbase 4.4 m
spec('dually', **derive('pickup', L=6.75, W=2.4, H=2.03, wb=4.4, fo=1.06, r=0.4, track=1.75,
    belt=[(0, 1.04), (0.012, 1.12), (0.04, 1.17), (0.1, 1.2), (0.2, 1.23), (0.26, 1.26), (0.5, 1.3), (0.7, 1.31), (0.98, 1.31), (1, 1.27)],
    plan=[(0, 0.76), (0.02, 0.81), (0.06, 0.84), (0.12, 0.85), (0.7, 0.85), (0.74, 1.0), (0.88, 1.0), (0.92, 0.85), (1, 0.85)],
    cabin=dict(a=0.252, r1=0.333, r2=0.571, c=0.593, roof=2.03, roofw=0.85, crown=0.03, rcurve=1.0),
    doors=[(0.274, 0.436), (0.436, 0.57)], sideglass=[(0.27, 0.43), (0.443, 0.558)], bed=(0.603, 0.99),
    hood=(0.022, 0.244), bumper_m='chrome',
    head=dict(x0=0.46, x1=0.84, z0=1.02, z1=1.14, wrap=0.35),
    tail=dict(x0=1.02, x1=1.17, z0=0.92, z1=1.24, wrap=1.6, part='body'),
    grille=dict(z0=0.74, z1=1.14, w=0.54, bars=3, bar_m='chrome', surround='chrome'),
    seat_t=0.38, rear_t=0.51, extra=dually_extra, duals=True, mirror_k=1.6))


def policesuv_extra(M, S, Sf, lo):
    light_bar(M, S, lo, wide=1.3)
    push_bar(M, S, lo, 0.36, 0.42, 0.98)
    door_text(M, S, Sf, lo, UV_POLICE, h=0.17)


def interceptor_extra(M, S, Sf, lo):
    muscle_extra(M, S, Sf, lo)
    light_bar(M, S, lo, wide=1.15)
    push_bar(M, S, lo, 0.3, 0.28, 0.74)
    door_text(M, S, Sf, lo, UV_POLICE, h=0.15)


def sheriff_extra(M, S, Sf, lo):
    roof_rails(M, S, Sf, lo)
    light_bar(M, S, lo, wide=1.35)
    push_bar(M, S, lo, 0.38, 0.45, 1.05)
    door_text(M, S, Sf, lo, UV_SHERIFF, h=0.2)


# --- police utility (Explorer Interceptor class): the SUV with the kit
spec('policesuv', **derive('suv', two_tone=True, apillar='paint', extra=policesuv_extra))
# --- pursuit coupe (Mustang / Camaro police package class): the muscle coupe with the kit
spec('interceptor', **derive('muscle', two_tone=True, extra=interceptor_extra, exhaust=[(-0.6, 0.048), (0.6, 0.048)]))
# --- county sheriff (Tahoe PPV class): 5.35 x 2.05 x 1.93 m, wheelbase 2.95 m (+ the longer body)
spec('sheriff', **derive('suv', L=5.35, W=2.05, H=1.93, wb=3.07, fo=0.98, r=0.4, track=1.74, two_tone=True,
    belt=[(0, 0.9), (0.015, 1.0), (0.05, 1.06), (0.12, 1.1), (0.2, 1.13), (0.3, 1.17), (0.6, 1.2), (0.9, 1.22), (0.97, 1.21), (0.995, 1.15), (1, 1.07)],
    sill=[(0, 0.5), (0.05, 0.42), (0.12, 0.37), (0.88, 0.37), (0.95, 0.44), (1, 0.54)],
    cabin=dict(a=0.29, r1=0.42, r2=0.95, c=0.985, roof=1.93, roofw=0.86, crown=0.025, rcurve=1.0),
    doors=[(0.35, 0.54), (0.54, 0.72)], sideglass=[(0.315, 0.533), (0.548, 0.71), (0.73, 0.925)],
    head=dict(x0=0.42, x1=0.9, z0=0.98, z1=1.06, wrap=0.35),
    grille=dict(z0=0.66, z1=1.0, w=0.5, bars=2, bar_m='chrome', surround='chrome'), bumper_m='trim',
    tail=dict(x0=0.72, x1=0.98, z0=1.0, z1=1.2, wrap=0.8, part='body'),
    floor=0.56, hip=0.86, extra=sheriff_extra))


def hearse_extra(M, S, Sf, lo):
    """landau bars on the blanked rear quarters"""
    if lo:
        return
    B = S['_B']
    for sx in M.sides():
        u0, u1, v = B.u_at_y(y_of(S, 0.735), B.gh * 0.45), B.u_at_y(y_of(S, 0.915), B.gh * 0.45), B.gh * 0.45
        P = [(lerp(u0, u1, k / 20), v + 0.075 * math.sin(k / 20 * math.pi * 2)) for k in range(21)]
        ribbon(M, B.green, P, 0.022, 0.014, -0.003, 'chrome', 'cabin', both=False, taper=True)
        p, n = B.green.at((u0 + u1) / 2, v)
        spin(M, p, n, [(0.0, 0.05), (0.016, 0.048), (0.02, 0.036), (0.02, 0)], 18, ['chrome'] * 3, 'cabin', both=False)


# --- funeral coach (a long-roof conversion of the luxury sedan): 6.1 x 2.0 x 1.62 m, wheelbase 3.95 m
spec('hearse', **derive('luxury', L=6.1, W=2.0, H=1.62, wb=3.95, fo=1.0, r=0.37, track=1.66, step=0.24,
    belt=[(0, 0.66), (0.012, 0.76), (0.035, 0.83), (0.09, 0.88), (0.17, 0.92), (0.26, 0.97), (0.5, 1.0), (0.8, 1.02), (0.96, 1.02), (0.995, 0.95), (1, 0.86)],
    plan=[(0, 0.84), (0.015, 0.92), (0.05, 0.975), (0.13, 0.998), (0.87, 0.998), (0.96, 0.975), (0.995, 0.93), (1, 0.9)],
    cabin=dict(a=0.255, r1=0.395, r2=0.975, c=0.99, roof=1.62, roofw=0.84, crown=0.03, rcurve=1.0),
    doors=[(0.31, 0.47)], sideglass=[(0.28, 0.465), (0.48, 0.7)], cpillar='paint', gate=True, trunk=(0.988, 1.0),
    hood=(0.03, 0.25), belt_m='chrome', roof_m='trim', rear_seat=False,
    tail=dict(x0=0.6, x1=0.94, z0=0.84, z1=1.04, wrap=0.6, part='body'), plateR=(0.72, 'trunk'),
    seat_t=0.405, extra=hearse_extra))


# ================================================================ custom bodies
def wheels_at(root, fl, rl, track, r, rtrack=None, rr=None, duals=None, bike=False):
    """wheel empties: front axle y, rear axle y. duals: inner rear wheel offset"""
    if bike:
        E(root, 'w_F', (0, fl, r))
        E(root, 'w_R', (0, rl, rr or r))
        return
    rt = rtrack or track
    E(root, 'w_FL', (track / 2, fl, r))
    E(root, 'w_FR', (-track / 2, fl, r))
    E(root, 'w_RL', (rt / 2, rl, rr or r))
    E(root, 'w_RR', (-rt / 2, rl, rr or r))
    if duals:
        E(root, 'w_RL2', (rt / 2 - duals, rl, rr or r))
        E(root, 'w_RR2', (-rt / 2 + duals, rl, rr or r))


def new_root(key):
    root = bpy.data.objects.new('car_' + key, None)
    link(root)
    return root


def shell(M, W, z0, z1, y0, y1, rr, seg, m, part, rb=0.05, caps=(True, True), mats=None):
    """rounded-rect tube along y (bus / van bodies): rr top corner radius, rb bottom"""
    pts = []
    for (cx, cz, a0, rad) in ((W / 2 - rb, z0 + rb, -90, rb), (W / 2 - rr, z1 - rr, 0, rr), (-W / 2 + rr, z1 - rr, 90, rr), (-W / 2 + rb, z0 + rb, 180, rb)):
        for k in range(seg + 1):
            a = math.radians(a0 + 90 * k / seg)
            pts.append((cx + math.cos(a) * rad, cz + math.sin(a) * rad))
    A = [M.vert((x, y0, z)) for x, z in pts]
    B = [M.vert((x, y1, z)) for x, z in pts]
    n = len(pts)
    for k in range(n):
        k2 = (k + 1) % n
        mm = m
        if mats:
            zm = (pts[k][1] + pts[k2][1]) / 2
            if zm < z0 + rb * 0.5:
                mm = mats.get('bottom', m)
            elif zm > z1 - rr * 0.3:
                mm = mats.get('top', m)
        M.quad(A[k], B[k], B[k2], A[k2], mm, part)
    if caps[0]:
        M.face(A, (mats or {}).get('front', m), part)
    if caps[1]:
        M.face(B[::-1], (mats or {}).get('rear', m), part)


def window_band(M, sx, x, y0, y1, z0, z1, n, part, lo, frame='trim', post=0.07):
    """side windows: one glass band with n panes divided by posts"""
    panel(M, (sx * x, (y0 + y1) / 2, (z0 + z1) / 2), RX(sx), y1 - y0, z1 - z0, 'glass', part)
    if lo:
        return
    for k in range(n + 1):
        y = y0 + (y1 - y0) * k / n
        panel(M, (sx * (x + 0.003), y, (z0 + z1) / 2), RX(sx), post, z1 - z0 + 0.02, frame, part)
    panel(M, (sx * (x + 0.003), (y0 + y1) / 2, z0 - 0.02), RX(sx), y1 - y0 + 0.06, 0.04, frame, part)
    panel(M, (sx * (x + 0.003), (y0 + y1) / 2, z1 + 0.02), RX(sx), y1 - y0 + 0.06, 0.04, frame, part)


def arch_cut(M, sx, x, ya, r, z0, part, m='trim', n=8):
    """a dark wheel-well arch painted on a flat side at axle ya"""
    pts = []
    for k in range(n + 1):
        a = math.radians(-90 + 180 * k / n)
        pts.append((ya + math.sin(a) * (r + 0.08), r + math.cos(a) * (r + 0.08)))
    vs = [M.vert((sx * x, y, max(z0, z))) for y, z in pts]
    bt = [M.vert((sx * x, y, z0)) for y, z in pts]
    for k in range(n):
        f = [bt[k], bt[k + 1], vs[k + 1], vs[k]]
        M.face(f if sx < 0 else f[::-1], m, part)


def seat_block(M, c, w, lo, face=-1, part='interior', back=0.55):
    """a simple seat: cushion top centre c, facing -y (forward) or +y"""
    x, y, z = c
    rbox(M, (x, y, z - 0.06), (w, 0.12, 0.48), RF, 'interior', part, seg=(2, 2), e=0.3)
    if not lo:
        rbox(M, (x, y - face * 0.26, z + back / 2 - 0.02), (w, back, 0.12), RF, 'interior', part, seg=(2, 2), e=0.3)
    else:
        box(M, (x, y - face * 0.26, z + back / 2 - 0.02), (w, 0.12, back), RS, 'interior', part)


def steering(M, c, r, tilt, lo, part='interior'):
    """a steering wheel centred at c, tilted back by `tilt` radians from vertical"""
    c = V3(c)
    Rw = frame_from(-V3((0, -math.cos(tilt), math.sin(tilt))), (0, 0, 1))
    n = 8 if lo else 14
    ring = [tuple(c + Rw[0] * math.cos(2 * math.pi * k / n) * r + Rw[1] * math.sin(2 * math.pi * k / n) * r) for k in range(n)]
    tube(M, ring, 0.016, 4, 'trim', part, closed=True)
    if not lo:
        for a in (0, math.pi, -math.pi / 2):
            tube(M, [tuple(c), tuple(c + Rw[0] * math.cos(a) * r * 0.9 + Rw[1] * math.sin(a) * r * 0.9)], 0.012, 4, 'trim', part)
    cyl(M, c, c + Rw[2] * 0.5, 0.03, 6, 'trim', part, caps=False)


# ---------------------------------------------------------------- school bus (Type C conventional, 48 passengers)
def build_schoolbus(key):
    L, W, H = 10.4, 2.44, 3.2
    yF, yR = -L / 2, L / 2
    yW = yF + 1.75  # windshield base: the hood sits ahead of it
    fl, rl, r, track = yF + 0.85, yF + 0.85 + 5.6, 0.5, 2.06
    root = new_root(key)
    Mh, Ml = Mesh(), Mesh()
    for M, lo in ((Mh, False), (Ml, True)):
        seg = 1 if lo else 3
        z0, z1 = 0.62, H
        # body: from the windshield to the tail, rounded roof corners
        shell(M, W, z0, z1, yW, yR - 0.05, 0.26, seg, 'paint', 'body', rb=0.04, mats={'bottom': 'trim'})
        # roof cap white (reflects heat)
        if not lo:
            panel(M, (0, (yW + yR) / 2, z1 + 0.004), RU, W - 0.6, yR - yW - 0.2, 'paint2', 'body')
        # windshield and its frame: the body's front face is the windshield wall
        panel(M, (0, yW - 0.005, 2.12), RF, W - 0.24, 1.15, 'glass', 'body')
        if not lo:
            panel(M, (0, yW - 0.008, 2.12), RF, 0.06, 1.15, 'trim', 'body')
            # SCHOOL BUS header with red / amber warning lamps
            decal(M, (0, yW - 0.006, 2.95), RF, 1.5, 0.28, 'body', UV_SCHOOLBUS)
        for sx in (1, -1):
            for xx, nm in ((0.95, 'lamp_tail'), (0.72, 'lamp_amber')):
                ring = [M.vert((sx * xx + math.cos(2 * math.pi * i / 10) * 0.085, yW - 0.012, 2.95 + math.sin(2 * math.pi * i / 10) * 0.085)) for i in range(10)]
                disk(M, ring, (sx * xx, yW - 0.012, 2.95), nm, 'body', flip=True)
        # hood (narrower than the body), fenders and grille
        hw = 0.92
        slab(M, -hw, hw, yF + 0.15, yW, 0.75, 1.55, 'paint', 'hood', r=0.12 if not lo else 0, seg=seg, caps=(True, False))
        for sx in (1, -1):
            xa, xb = sorted((sx * 0.55, sx * (W / 2 - 0.04)))
            slab(M, xa, xb, fl - 0.65, fl + 0.62, 1.02, 1.2, 'paint', 'body', r=0.08 if not lo else 0, seg=seg)
            if not lo:
                slab(M, xa, xb, fl + 0.62, yW, 0.62, 1.2, 'paint', 'body', caps=(True, False))
        panel(M, (0, yF + 0.147, 1.12), RF, 1.3, 0.62, 'trim', 'hood')
        if not lo:
            for k in range(6):
                panel(M, (0, yF + 0.144, 0.86 + k * 0.1), RF, 1.24, 0.025, 'chrome', 'hood')
        for sx in (1, -1):
            box(M, (sx * 0.78, yF + 0.13, 1.08), (0.24, 0.04, 0.2), RF, 'lamp_head', 'hood')
            if not lo:
                box(M, (sx * 0.78, yF + 0.12, 1.32), (0.2, 0.04, 0.08), RF, 'lamp_amber', 'hood')
        # bumpers (black), stripes ('rub rails'), skirts
        slab(M, -W / 2 + 0.05, W / 2 - 0.05, yF - 0.05, yF + 0.17, 0.42, 0.7, 'trim', 'bumpF', r=0.04 if not lo else 0, seg=1)
        slab(M, -W / 2 + 0.05, W / 2 - 0.05, yR - 0.1, yR + 0.12, 0.42, 0.7, 'trim', 'bumpR', r=0.04 if not lo else 0, seg=1)
        for sx in (1, -1):
            for z in ((1.32, 1.72, 2.62) if not lo else (1.32,)):
                panel(M, (sx * (W / 2 + 0.004), (yW + yR) / 2, z), RX(sx), yR - yW - 0.15, 0.06, 'trim', 'body')
            arch_cut(M, sx, W / 2 + 0.003, rl, r, z0, 'body')
            # side windows: 10 split panes (the right side starts behind the entry door)
            y0 = yW + (0.25 if sx > 0 else 1.05)
            window_band(M, sx, W / 2 + 0.002, y0, yR - 0.55, 1.95, 2.55, 10 if sx > 0 else 9, 'body', lo)
            if not lo:
                decal(M, (sx * (W / 2 + 0.006), (yW + yR) / 2 + 0.3, 2.82), RX(sx), 4.2, 0.24, 'body', UV_DISTRICT)
                # warning lamps on the rear corners
                box(M, (sx * (W / 2 - 0.25), yR - 0.04, 2.95), (0.2, 0.04, 0.2), RB, 'lamp_tail', 'body')
                box(M, (sx * (W / 2 - 0.5), yR - 0.04, 2.95), (0.2, 0.04, 0.2), RB, 'lamp_amber', 'body')
        # entry door (right, -x) with glass, the stop arm (left, +x)
        panel(M, (-(W / 2 + 0.006), yW + 0.5, 1.65), RX(-1), 0.85, 2.0, 'trim', 'body')
        panel(M, (-(W / 2 + 0.009), yW + 0.5, 1.85), RX(-1), 0.75, 1.4, 'glass', 'body')
        if not lo:
            sa = (W / 2 + 0.04, yW + 0.55, 2.2)
            ring = [M.vert((sa[0], sa[1] + math.cos(math.pi / 8 + k * math.pi / 4) * 0.23, sa[2] + math.sin(math.pi / 8 + k * math.pi / 4) * 0.23)) for k in range(8)]
            uvs = [(UV_STOP[0] + (UV_STOP[2] - UV_STOP[0]) * (0.5 + 0.5 * math.cos(math.pi / 8 + k * math.pi / 4)), UV_STOP[1] + (UV_STOP[3] - UV_STOP[1]) * (0.5 + 0.5 * math.sin(math.pi / 8 + k * math.pi / 4))) for k in range(8)]
            M.face(ring[::-1], 'decal2', 'body', uvs[::-1])
            M.face(ring, 'lamp_tail', 'body')
            # crossing arm on the front bumper (folded)
            tube(M, [(W / 2 - 0.2, yF - 0.06, 0.62), (0.2, yF - 0.06, 0.62)], 0.02, 5, 'paint', 'bumpF')
            # mirrors on long arms, crossview mirrors on the fenders
            for sx in (1, -1):
                tube(M, [(sx * (W / 2 - 0.05), yW + 0.2, 2.4), (sx * (W / 2 + 0.25), yW - 0.2, 2.45), (sx * (W / 2 + 0.25), yW - 0.3, 2.1)], 0.018, 5, 'trim', 'body')
                rbox(M, (sx * (W / 2 + 0.25), yW - 0.32, 1.95), (0.24, 0.4, 0.06), RF, 'trim', 'body', seg=(2, 2), e=0.5)
                tube(M, [(sx * 0.95, yF + 0.5, 1.2), (sx * 1.05, yF + 0.1, 1.75)], 0.014, 4, 'trim', 'body')
                rbox(M, (sx * 1.05, yF + 0.08, 1.82), (0.2, 0.08, 0.2), RF, 'chrome', 'body', seg=(2, 2), e=0.5)
            # emergency door at the back with a window, plate, SCHOOL BUS header
            panel(M, (0, yR - 0.044, 1.75), RB, 1.0, 1.95, 'trim', 'body')
            panel(M, (0, yR - 0.04, 2.25), RB, 0.85, 0.7, 'glass', 'body')  # (the window and the plate 4 mm out from the door: they used to sit behind it)
            decal(M, (0, yR - 0.046, 2.95), RB, 1.3, 0.26, 'body', UV_SCHOOLBUS)
            panel(M, (0, yR - 0.04, 1.0), RB, 0.305, 0.152, 'plate', 'body', uv=(0.0, 0.0, 0.5, 0.25))
            for sx in (1, -1):
                panel(M, (sx * 0.95, yR - 0.046, 2.25), RB, 0.25, 0.7, 'glass', 'body')
        for sx in (1, -1):
            box(M, (sx * 0.95, yR - 0.04, 1.2), (0.2, 0.04, 0.2), RB, 'lamp_tail', 'body')
        # interior: rows of brown bench seats, the driver's seat and a big wheel
        if not lo:
            for k in range(10):
                y = yW + 1.3 + k * 0.78
                for sx in (1, -1):
                    seat_block(M, (sx * 0.66, y, 1.15), 0.95, lo, back=0.65)
            seat_block(M, (0.6, yW + 0.5, 1.15), 0.5, lo)
            steering(M, (0.6, yW + 0.05, 1.75), 0.24, 0.7, lo)
            rbox(M, (0, yW + 0.2, 1.45), (W - 0.3, 0.35, 0.3), RF, 'interior', 'interior', seg=(3, 2), e=0.3)
            M.face([M.vert((W / 2 - 0.05, yW, 0.9)), M.vert((-W / 2 + 0.05, yW, 0.9)), M.vert((-W / 2 + 0.05, yR - 0.1, 0.9)), M.vert((W / 2 - 0.05, yR - 0.1, 0.9))], 'interior', 'interior')
        # chassis under the body
        slab(M, -0.45, 0.45, yF + 0.3, yR - 0.3, 0.45, 0.65, 'trim', 'body', caps=(False, False))
    assemble(key, root, Mh, Ml, None, pivots={'bumpF': (0, yF, 0.55), 'bumpR': (0, yR, 0.55), 'hood': (0, yW, 1.55)})
    wheels_at(root, fl, rl, track, r, duals=0.3)
    E(root, 'seat_D', (0.6, yW + 0.5, 1.15))
    E(root, 'seat_P', (-0.66, yW + 1.3, 1.15))
    E(root, 'seat_RL', (0.66, yW + 2.08, 1.15))
    E(root, 'seat_RR', (-0.66, yW + 2.08, 1.15))
    E(root, 'lamp_head_L', (0.78, yF + 0.09, 1.08))
    E(root, 'lamp_head_R', (-0.78, yF + 0.09, 1.08))
    E(root, 'lamp_tail_L', (0.95, yR, 1.2))
    E(root, 'lamp_tail_R', (-0.95, yR, 1.2))
    return root


# ---------------------------------------------------------------- step van (parcel van) and the ice cream truck on it
def build_stepvan(key, icecream=False):
    L, W, H = 7.0 if not icecream else 6.4, 2.34, 2.95
    yF, yR = -L / 2, L / 2
    r, track = 0.4, 1.85
    fl, rl = yF + 0.95, yF + 0.95 + (3.9 if not icecream else 3.5)
    yN = yF + 0.55  # top of the sloping nose / base of the windshield
    root = new_root(key)
    Mh, Ml = Mesh(), Mesh()
    for M, lo in ((Mh, False), (Ml, True)):
        seg = 1 if lo else 3
        z0 = 0.55
        shell(M, W, z0, H, yN, yR, 0.12, seg, 'paint', 'body', rb=0.03, mats={'bottom': 'trim', 'top': 'paint2' if icecream else 'paint'})
        # sloping nose: from the bumper up to the windshield base
        ns = [(yF + 0.12, 0.6), (yF + 0.1, 1.05), (yN, 1.25)]
        for sx in (1, -1):
            vs = [M.vert((sx * (W / 2 - 0.02), y, z)) for y, z in ns] + [M.vert((sx * (W / 2 - 0.02), yN, 0.6))]
            M.face(vs if sx < 0 else vs[::-1], 'paint', 'body')
        for (ya, za), (yb, zb) in zip(ns, ns[1:]):
            M.quad(M.vert((W / 2 - 0.02, ya, za)), M.vert((-W / 2 + 0.02, ya, za)), M.vert((-W / 2 + 0.02, yb, zb)), M.vert((W / 2 - 0.02, yb, zb)), 'paint', 'body')
        M.quad(M.vert((-W / 2 + 0.02, ns[0][0], 0.6)), M.vert((-W / 2 + 0.02, ns[0][0], ns[0][1])), M.vert((W / 2 - 0.02, ns[0][0], ns[0][1])), M.vert((W / 2 - 0.02, ns[0][0], 0.6)), 'paint', 'body')
        # windshield (two panes), grille, lamps
        Rw = (V3((1, 0, 0)), V3((0, -0.12, 1)).normalized(), V3((0, -1, -0.12)).normalized())
        panel(M, (0, yN - 0.04, 1.85), Rw, W - 0.2, 1.1, 'glass', 'body')
        if not lo:
            panel(M, (0, yN - 0.045, 1.85), Rw, 0.06, 1.1, 'trim', 'body')
        panel(M, (0, yF + 0.11, 0.85), RF, 0.9, 0.38, 'trim', 'body')
        for sx in (1, -1):
            box(M, (sx * 0.78, yF + 0.1, 0.88), (0.26, 0.04, 0.2), RF, 'lamp_head', 'body')
            if not lo:
                box(M, (sx * 1.0, yF + 0.1, 0.88), (0.1, 0.04, 0.2), RF, 'lamp_amber', 'body')
        slab(M, -W / 2 + 0.02, W / 2 - 0.02, yF - 0.02, yF + 0.16, 0.38, 0.6, 'trim', 'bumpF', r=0.03 if not lo else 0, seg=1)
        slab(M, -W / 2 + 0.02, W / 2 - 0.02, yR - 0.05, yR + 0.15, 0.38, 0.58, 'trim', 'bumpR', r=0.03 if not lo else 0, seg=1)
        # doorway openings on both sides (step-in, no doors: the classic parcel van)
        for sx in (1, -1):
            panel(M, (sx * (W / 2 + 0.003), yN + 0.55, 1.5), RX(sx), 0.8, 1.85, 'trim', 'body')
            if not lo:
                panel(M, (sx * (W / 2 + 0.005), yN + 0.55, 1.95), RX(sx), 0.6, 0.6, 'glass', 'body')
            arch_cut(M, sx, W / 2 + 0.003, fl, r, z0, 'body')
            arch_cut(M, sx, W / 2 + 0.003, rl, r, z0, 'body')
            box(M, (sx * (W / 2 - 0.1), yR + 0.004, 1.0), (0.16, 0.02, 0.3), RB, 'lamp_tail', 'body')
            if not lo:
                box(M, (sx * (W / 2 - 0.1), yR + 0.004, 0.75), (0.16, 0.02, 0.12), RB, 'lamp_amber', 'body')
                for y in (yN + 0.1, yR - 0.1):
                    box(M, (sx * (W / 2 + 0.005), y, H - 0.08), (0.12, 0.06, 0.02), RX(sx), 'lamp_amber', 'body')
                # mirrors on arms
                tube(M, [(sx * (W / 2 - 0.02), yN + 0.1, 1.9), (sx * (W / 2 + 0.22), yN - 0.15, 1.95), (sx * (W / 2 + 0.22), yN - 0.2, 1.7)], 0.016, 5, 'trim', 'body')
                rbox(M, (sx * (W / 2 + 0.22), yN - 0.2, 1.6), (0.2, 0.32, 0.05), RF, 'trim', 'body', seg=(2, 2), e=0.5)
        if not icecream:
            if not lo:
                for sx in (1, -1):
                    decal(M, (sx * (W / 2 + 0.006), (yN + 1.1 + yR) / 2, 2.1), RX(sx), 3.6, 0.45, 'body', UV_PARCEL)
                # rear roll-up door slats
                for k in range(10):
                    panel(M, (0, yR + 0.004, 0.75 + k * 0.2), RB, W - 0.3, 0.012, 'trim', 'body')
                panel(M, (0, yR + 0.008, 0.7), RB, 0.305, 0.152, 'plate', 'body', uv=(0.0, 0.0, 0.5, 0.25))  # (over the slats)
        else:
            # serving window on the curb side (right, -x) with an awning, menu boards, a giant cone on the roof
            yc = yN + 2.6
            if lo:
                panel(M, (-(W / 2 + 0.004), yc, 1.75), RX(-1), 1.6, 0.85, 'glass', 'body')
            else:  # (the near model has only the outer pane: two panes 4 mm apart, a frame 2 mm between them, flickered)
                panel(M, (-(W / 2 + 0.005), yc, 1.75), RX(-1), 1.7, 0.95, 'chrome', 'body')
                panel(M, (-(W / 2 + 0.008), yc, 1.75), RX(-1), 1.6, 0.85, 'glass', 'body')
                Ra = (V3((0, -1, 0)), V3((-0.6, 0, 0.8)).normalized(), V3((-0.8, 0, -0.6)).normalized())
                box(M, (-(W / 2 + 0.25), yc, 2.38), (1.9, 0.55, 0.02), Ra, 'paint2', 'body')
                slab(M, -(W / 2 + 0.3), -(W / 2), yc - 0.85, yc + 0.85, 1.25, 1.3, 'chrome', 'body')
                for sx in (1, -1):
                    decal(M, (sx * (W / 2 + 0.006), yN + 1.4 if sx > 0 else yN + 1.25, 2.46), RX(sx), 1.6, 0.4, 'body', UV_SCOOPS)  # (clear of the windows)
                    decal(M, (sx * (W / 2 + 0.007), yR - 0.75, 1.75), RX(sx), 0.95, 0.95, 'body', UV_CONE)
                decal(M, (0, yR + 0.006, 2.2), RB, 1.6, 0.4, 'body', UV_SCOOPS)
                panel(M, (0, yR + 0.005, 0.7), RB, 0.305, 0.152, 'plate', 'body', uv=(0.0, 0.0, 0.5, 0.25))
            # the cone: a waffle cone and a strawberry scoop
            cc = V3((0, yN + 1.0, H))
            cyl(M, cc + V3((0, 0, 0.0)), cc + V3((0, 0, 0.7)), 0.04, 8 if not lo else 5, 'implement', 'body', r1=0.24)
            sph = 10 if not lo else 6
            rbox(M, (0, cc.y, cc.z + 0.86), (0.5, 0.42, 0.5), RS, 'lamp_tail', 'body', seg=(sph // 2, sph // 3), e=1.0)
            rbox(M, (0, cc.y, cc.z + 0.74), (0.56, 0.1, 0.56), RS, 'paint2', 'body', seg=(sph // 2, 1), e=1.0)
        # interior: driver seat, dash, wheel
        if not lo:
            seat_block(M, (0.6, yN + 0.6, 1.15), 0.5, lo)
            steering(M, (0.6, yN + 0.15, 1.7), 0.22, 0.95, lo)
            rbox(M, (0, yN + 0.05, 1.35), (W - 0.2, 0.3, 0.25), RF, 'interior', 'interior', seg=(3, 2), e=0.3)
            M.face([M.vert((W / 2 - 0.05, yN, 0.75)), M.vert((-W / 2 + 0.05, yN, 0.75)), M.vert((-W / 2 + 0.05, yR - 0.1, 0.75)), M.vert((W / 2 - 0.05, yR - 0.1, 0.75))], 'interior', 'interior')
            slab(M, -W / 2 + 0.1, W / 2 - 0.1, yN + 1.05, yN + 1.12, 0.75, H - 0.05, 'interior', 'interior')
        slab(M, -0.45, 0.45, yF + 0.3, yR - 0.3, 0.42, 0.58, 'trim', 'body', caps=(False, False))
    assemble(key, root, Mh, Ml, None, pivots={'bumpF': (0, yF, 0.5), 'bumpR': (0, yR, 0.5)})
    wheels_at(root, fl, rl, track, r, duals=0.28)
    E(root, 'seat_D', (0.6, yN + 0.6, 1.15))
    E(root, 'seat_P', (-0.6, yN + 0.6, 1.15))
    E(root, 'lamp_head_L', (0.78, yF + 0.07, 0.88))
    E(root, 'lamp_head_R', (-0.78, yF + 0.07, 0.88))
    E(root, 'lamp_tail_L', (W / 2 - 0.1, yR + 0.02, 1.0))
    E(root, 'lamp_tail_R', (-W / 2 + 0.1, yR + 0.02, 1.0))
    return root


# ---------------------------------------------------------------- motorhome (Class C on the cutaway van cab)
def rv_body(M, S, total, yc, yR, lo):
    W = 2.44
    y0 = yc - 1.05  # the over-cab bunk reaches over the cab roof
    yb = yc + 0.02  # bunk back / main box front
    chassis(M, S, yc - 0.3, yR - 0.3, lo, fuel=False)
    seg = 1 if lo else 3
    shell(M, W, 0.72, 3.25, yb, yR, 0.14, seg, 'paint2', 'cargo', rb=0.03, mats={'bottom': 'trim'})
    # the bunk over the cab: a rounded nose
    slab(M, -W / 2, W / 2, y0, yb + 0.01, 2.32, 3.25, 'paint2', 'cargo', r=0.25 if not lo else 0, seg=seg, caps=(True, False))
    for sx in (1, -1):
        # swoosh stripes, windows, the entry door (right, -x)
        decal(M, (sx * (W / 2 + 0.004), (yb + yR) / 2, 1.35), RX(sx), yR - yb - 0.4, 0.55, 'cargo', UV_RV)
        panel(M, (sx * (W / 2 + 0.003), (y0 + yb) / 2 + 0.2, 2.8), RX(sx), 0.55, 0.3, 'glass', 'cargo')
        panel(M, (sx * (W / 2 + 0.004), yb + 1.0, 2.25), RX(sx), 1.2, 0.6, 'glass', 'cargo')
        panel(M, (sx * (W / 2 + 0.004), yR - 1.3, 2.25), RX(sx), 0.9, 0.55, 'glass', 'cargo')
        if not lo:
            for (yy, w) in ((yb + 1.0, 1.2), (yR - 1.3, 0.9)):
                panel(M, (sx * (W / 2 + 0.002), yy, 2.25), RX(sx), w + 0.08, 0.68, 'trim', 'cargo')
            box(M, (sx * (W / 2 + 0.01), yR - 0.1, 3.1), (0.12, 0.05, 0.03), RX(sx), 'lamp_tail', 'cargo')
            box(M, (sx * (W / 2 + 0.01), yb + 0.1, 3.1), (0.12, 0.05, 0.03), RX(sx), 'lamp_amber', 'cargo')
    panel(M, (-(W / 2 + 0.006), yb + 2.3, 1.65), RX(-1), 0.68, 1.85, 'trim', 'cargo')
    if not lo:
        panel(M, (-(W / 2 + 0.008), yb + 2.3, 2.1), RX(-1), 0.4, 0.4, 'glass', 'cargo')
        # awning roll along the right side, roof A/C pod, ladder, spare-free rear wall
        cyl(M, (-(W / 2 + 0.08), yb + 0.4, 3.0), (-(W / 2 + 0.08), yR - 0.4, 3.0), 0.07, 8, 'canvas', 'cargo')
        rbox(M, (0, yb + 1.8, 3.38), (0.75, 0.9, 0.26), RU, 'paint2', 'cargo', seg=(3, 2), e=0.4)
        for x in (0.75, 0.45):
            cyl(M, (x, yR + 0.08, 0.9), (x, yR + 0.08, 3.2), 0.015, 4, 'chrome', 'cargo')
        for k in range(8):
            z = 1.0 + k * 0.3
            cyl(M, (0.75, yR + 0.08, z), (0.45, yR + 0.08, z), 0.012, 4, 'chrome', 'cargo', caps=False)
        panel(M, (-0.3, yR + 0.004, 2.25), RB, 1.0, 0.6, 'glass', 'cargo')
        panel(M, (0, yR + 0.004, 0.95), RB, 0.305, 0.152, 'plate', 'cargo', uv=(0.0, 0.0, 0.5, 0.25))
        # interior bits seen through the windows: a dinette and the bunk mattress
        rbox(M, (0.6, yb + 1.0, 1.25), (0.9, 1.1, 0.5), RU, 'interior', 'cargo', seg=(2, 2), e=0.3)
        rbox(M, (0, (y0 + yb) / 2, 2.4), (W - 0.2, yb - y0 - 0.1, 0.15), RU, 'interior', 'cargo', seg=(3, 2), e=0.3)
    for sx in (1, -1):
        box(M, (sx * 0.95, yR + 0.02, 1.05), (0.22, 0.04, 0.3), RB, 'lamp_tail', 'cargo')
    slab(M, -W / 2 + 0.1, W / 2 - 0.1, yR, yR + 0.12, 0.62, 0.74, 'trim', 'cargo')
    return {'lamp_tail_L': (0.95, yR + 0.04, 1.05), 'lamp_tail_R': (-0.95, yR + 0.04, 1.05)}


BODY['rv'] = rv_body


# ---------------------------------------------------------------- semi tractor (Class 8 conventional with a sleeper)
def semi_body(M, S, total, yc, yR, lo):
    W = 2.48
    seg = 1 if lo else 3
    ys = yc + 1.9  # end of the sleeper
    chassis(M, S, yc - 0.6, yR - 0.15, lo, fuel=False)
    # sleeper box and roof fairing over cab + sleeper
    shell(M, W - 0.04, 1.15, 3.55, yc - 0.05, ys, 0.18, seg, 'paint', 'cargo', rb=0.04, mats={'bottom': 'trim'})
    croof = S['cabin']['roof']
    yf0 = yc - 1.6
    if not lo:
        # side extenders and fuel tanks under the cab
        for sx in (1, -1):
            slab(M, sx * (W / 2 - 0.02) - 0.02, sx * (W / 2 - 0.02) + 0.02, ys - 0.02, ys + 0.45, 1.3, 3.4, 'paint', 'cargo')
            cyl(M, (sx * 0.98, yc - 1.1, 0.78), (sx * 0.98, yc + 0.35, 0.78), 0.32, 14, 'chrome', 'cargo')
            # exhaust stack behind the cab, chrome step boxes
            cyl(M, (sx * 1.12, yc - 0.15, 1.2), (sx * 1.12, yc - 0.15, 4.0), 0.09, 10, 'chrome', 'cargo')
            box(M, (sx * 1.12, yc - 0.15, 3.0), (0.2, 0.2, 0.9), RS, 'chrome', 'cargo')
            window_band(M, sx, W / 2 - 0.01, yc + 0.6, yc + 1.2, 2.3, 2.6, 1, 'cargo', lo)
            for y in (yc + 0.2, ys - 0.15):
                box(M, (sx * (W / 2 - 0.015), y, 3.5), (0.1, 0.06, 0.02), RX(sx), 'lamp_amber', 'cargo')
    # fifth wheel plate, deck plate, mud flaps
    slab(M, -0.6, 0.6, yR - 2.0, yR - 0.9, 1.05, 1.15, 'trim', 'cargo')
    if not lo:
        cyl(M, (0, yR - 1.45, 1.15), (0, yR - 1.45, 1.2), 0.5, 16, 'trim', 'cargo')
        slab(M, -0.5, 0.5, ys, ys + 0.6, 1.0, 1.06, 'chrome', 'cargo')
        for sx in (1, -1):
            box(M, (sx * 1.0, yR - 0.05, 0.6), (0.6, 0.02, 0.7), RB, 'trim', 'cargo')
            box(M, (sx * 0.55, yR - 0.02, 1.0), (0.2, 0.04, 0.1), RB, 'lamp_tail', 'cargo')
        # air lines from the cab to the deck
        for sx, m in ((0.1, 'lamp_tail'), (-0.1, 'paint2')):
            tube(M, [(sx, ys, 2.4), (sx, ys + 0.5, 1.9), (sx, ys + 0.6, 1.3)], 0.02, 5, m, 'cargo')
    return {'lamp_tail_L': (0.55, yR, 1.0), 'lamp_tail_R': (-0.55, yR, 1.0)}


BODY['semi'] = semi_body
# conventional long-hood cab (Cascadia / 579 class): the cab part of a 7.4 m tractor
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


# ---------------------------------------------------------------- farm tractor (row-crop, 6R class)
def build_tractor(key):
    root = new_root(key)
    yF, yR = -2.45, 2.45
    fl, rl, rf, rr_ = -1.5, 1.2, 0.55, 0.86
    tf, tr = 1.75, 1.95
    Mh, Ml = Mesh(), Mesh()
    for M, lo in ((Mh, False), (Ml, True)):
        seg = 1 if lo else 3
        # chassis + engine hood: long, narrow, rounded on top
        slab(M, -0.42, 0.42, yF + 0.25, -0.05, 0.75, 1.72, 'paint', 'hood', r=0.18 if not lo else 0, seg=seg)
        slab(M, -0.38, 0.38, yF + 0.05, yF + 0.27, 0.6, 1.65, 'paint', 'hood', r=0.12 if not lo else 0, seg=seg)
        panel(M, (0, yF + 0.04, 1.2), RF, 0.62, 0.8, 'trim', 'hood')  # grille
        if not lo:
            for k in range(7):
                panel(M, (0, yF + 0.035, 0.86 + k * 0.1), RF, 0.58, 0.02, 'chrome', 'hood')
            for sx in (1, -1):
                decal(M, (sx * 0.425, -1.0, 1.35), RX(sx), 0.55, 0.28, 'hood', UV_DOE)
                panel(M, (sx * 0.426, -1.0, 1.05), RX(sx), 1.6, 0.04, 'implement', 'hood')
        # front weights + axle, front fenders
        slab(M, -0.5, 0.5, yF - 0.12, yF + 0.08, 0.45, 0.9, 'trim', 'bumpF')
        if not lo:
            for k in range(6):
                slab(M, -0.48 + k * 0.16, -0.36 + k * 0.16, yF - 0.18, yF - 0.1, 0.5, 0.85, 'trim', 'bumpF')
        slab(M, -tf / 2 + 0.1, tf / 2 - 0.1, fl - 0.08, fl + 0.08, 0.48, 0.62, 'implement', 'body')
        for sx in (1, -1):
            pts = [(fl - 0.65, 0.9), (fl - 0.45, 1.12), (fl, 1.2), (fl + 0.45, 1.12), (fl + 0.6, 0.95)]
            x0, x1 = sorted((sx * (tf / 2 - 0.2), sx * (tf / 2 + 0.2)))
            for (ya, za), (yb, zb) in zip(pts, pts[1:]):
                q = [M.vert((x1, ya, za)), M.vert((x0, ya, za)), M.vert((x0, yb, zb)), M.vert((x1, yb, zb))]
                M.face(q, 'paint', 'body')
                M.face(q[::-1], 'paint', 'body')
        # transmission / rear housing between the big wheels
        slab(M, -0.5, 0.5, -0.1, yR - 0.35, 0.65, 1.55, 'paint', 'body', r=0.08 if not lo else 0, seg=1)
        # rear fenders over the big tyres (yellow-lined), platform
        for sx in (1, -1):
            xa, xb = sorted((sx * 0.55, sx * (tr / 2 + 0.33)))
            n = 4 if lo else 10
            prev = None
            for k in range(n + 1):
                a = math.radians(-70 + 140 * k / n)
                y, z = rl - math.sin(a) * (rr_ + 0.12), rr_ + math.cos(a) * (rr_ + 0.12)
                cur = (M.vert((xa, y, z)), M.vert((xb, y, z)))
                if prev:
                    q = [prev[0], prev[1], cur[1], cur[0]]
                    M.face(q, 'paint', 'body')
                    M.face(q[::-1], 'paint', 'body')
                prev = cur
            slab(M, xa, xb, rl - 0.5, rl + 0.4, 1.55, 1.6, 'trim', 'body')
        slab(M, -0.6, 0.6, -0.2, rl + 0.6, 1.5, 1.6, 'trim', 'body')
        # the cab: four posts, glass all round, white roof with work lamps
        cy0, cy1, cz0, cz1 = -0.15, 1.75, 1.6, 2.85
        cw = 0.82
        panel(M, (0, cy0 - 0.01, (cz0 + cz1) / 2 + 0.1), RF, cw * 2 - 0.1, cz1 - cz0 - 0.2, 'glass', 'cabin')
        panel(M, (0, cy1 + 0.01, (cz0 + cz1) / 2 + 0.1), RB, cw * 2 - 0.1, cz1 - cz0 - 0.2, 'glass', 'cabin')
        for sx in (1, -1):
            panel(M, (sx * cw, (cy0 + cy1) / 2, (cz0 + cz1) / 2 + 0.05), RX(sx), cy1 - cy0 - 0.1, cz1 - cz0 - 0.1, 'glass', 'cabin')
            for y in (cy0, cy1):
                slab(M, sx * cw - 0.04, sx * cw + 0.04, y - 0.04, y + 0.04, cz0, cz1, 'trim', 'cabin')
            if not lo:
                slab(M, sx * cw - 0.03, sx * cw + 0.03, (cy0 + cy1) / 2 - 0.03, (cy0 + cy1) / 2 + 0.03, cz0, cz1, 'trim', 'cabin')
                # steps up to the door (left)
                for k in range(3):
                    box(M, (sx * (cw + 0.12), 0.0, 0.7 + k * 0.32), (0.25, 0.3, 0.03), RU, 'trim', 'body')
        slab(M, -cw - 0.1, cw + 0.1, cy0 - 0.12, cy1 + 0.12, cz1, cz1 + 0.14, 'paint2', 'cabin', r=0.05 if not lo else 0, seg=1)
        if not lo:
            for sx in (1, -1):
                for y, face in ((cy0 - 0.12, RF), (cy1 + 0.12, RB)):
                    box(M, (sx * 0.55, y, cz1 + 0.05), (0.16, 0.06, 0.1), face, 'lamp_head' if face is RF else 'lamp_tail', 'cabin')
            # exhaust stack and air intake in front of the cab
            cyl(M, (0.25, -0.4, 1.7), (0.25, -0.4, 2.9), 0.065, 10, 'trim', 'body')
            cyl(M, (-0.25, -0.4, 1.7), (-0.25, -0.4, 2.5), 0.09, 10, 'trim', 'body')
            # seat, wheel, console inside
            seat_block(M, (0, 0.95, 2.0), 0.5, lo)
            steering(M, (0, 0.45, 2.45), 0.2, 0.5, lo)
            # 3-point hitch + PTO at the back, SMV triangle
            for sx in (1, -1):
                tube(M, [(sx * 0.35, yR - 0.4, 0.75), (sx * 0.45, yR + 0.15, 0.6)], 0.035, 6, 'implement', 'bumpR')
            tube(M, [(0, yR - 0.4, 1.25), (0, yR + 0.1, 1.1)], 0.03, 6, 'implement', 'bumpR')
            cyl(M, (0, yR - 0.35, 0.85), (0, yR - 0.1, 0.85), 0.05, 8, 'chrome', 'bumpR')
            ring = [M.vert((math.cos(math.pi / 2 + 2 * math.pi * k / 3) * 0.2, cy1 + 0.13, 2.3 + math.sin(math.pi / 2 + 2 * math.pi * k / 3) * 0.2)) for k in range(3)]
            M.face(ring, 'decal2', 'cabin', [(0.375, 0.24), (0.27, 0.13), (0.48, 0.13)])
        for sx in (1, -1):
            box(M, (sx * 0.295, yF + 0.04, 1.42), (0.16, 0.04, 0.1), RF, 'lamp_head', 'hood')  # (its side 5 mm inside the hood's)
            box(M, (sx * (tr / 2 + 0.25), rl + 0.4, 1.62), (0.12, 0.04, 0.1), RB, 'lamp_tail', 'body')
    assemble(key, root, Mh, Ml, None, pivots={'bumpF': (0, yF, 0.6), 'bumpR': (0, yR, 0.8), 'hood': (0, -0.05, 1.7)})
    E(root, 'w_FL', (tf / 2, fl, rf))
    E(root, 'w_FR', (-tf / 2, fl, rf))
    E(root, 'w_RL', (tr / 2, rl, rr_))
    E(root, 'w_RR', (-tr / 2, rl, rr_))
    E(root, 'seat_D', (0, 0.95, 2.0))
    E(root, 'seat_P', (0.55, 0.6, 1.95))
    E(root, 'lamp_head_L', (0.3, yF, 1.42))
    E(root, 'lamp_head_R', (-0.3, yF, 1.42))
    E(root, 'lamp_tail_L', (tr / 2 + 0.25, rl + 0.42, 1.62))
    E(root, 'lamp_tail_R', (-tr / 2 - 0.25, rl + 0.42, 1.62))
    return root


# ---------------------------------------------------------------- combine harvester (with a 15 ft grain head)
def build_combine(key):
    root = new_root(key)
    yF, yR = -4.9, 3.9
    fl, rl, rf, rr_ = -1.6, 2.4, 0.88, 0.58
    tf, tr = 2.9, 2.5
    HW = 4.6  # header width
    Mh, Ml = Mesh(), Mesh()
    for M, lo in ((Mh, False), (Ml, True)):
        seg = 1 if lo else 2
        # main body: separator housing, engine deck at the back
        slab(M, -1.25, 1.25, -1.9, yR - 0.2, 1.1, 3.4, 'paint', 'body', r=0.12 if not lo else 0, seg=seg)
        slab(M, -1.2, 1.2, yR - 0.25, yR, 1.3, 2.6, 'paint', 'body', caps=(False, True))
        # grain tank on top with yellow-free walls, the unloading auger folded along the left
        slab(M, -1.45, 1.45, -1.2, 1.9, 3.4, 4.1, 'paint', 'body', r=0.05 if not lo else 0, seg=1)
        tube(M, [(1.55, 2.6, 3.1), (1.55, 2.4, 3.7), (1.55, -1.8, 3.9), (1.55, -2.2, 3.7)], 0.17, 8 if not lo else 5, 'paint', 'body')
        # feeder house down to the header, header with snouts and an auger
        slab(M, -0.6, 0.6, -3.2, -1.85, 0.75, 1.75, 'paint', 'body', r=0.05 if not lo else 0, seg=1)
        hy0, hy1 = yF, yF + 1.55
        slab(M, -HW / 2, HW / 2, hy0 + 0.5, hy1, 0.3, 1.25, 'implement', 'cargo', r=0.1 if not lo else 0, seg=seg)
        for sx in (1, -1):
            box(M, (sx * (HW / 2 - 0.02), (hy0 + hy1) / 2 + 0.2, 0.85), (0.04, hy1 - hy0 - 0.3, 1.0), RS, 'implement', 'cargo')
        n = 6
        for k in range(n):
            x = -HW / 2 + HW * (k + 0.5) / n
            # corn-head snouts: pointed noses between the rows
            cyl(M, (x, hy0 + 0.55, 0.55), (x, hy0, 0.3), 0.26, 6 if not lo else 4, 'implement', 'cargo', r1=0.02)
        if not lo:
            cyl(M, (-HW / 2 + 0.1, hy0 + 0.9, 0.75), (HW / 2 - 0.1, hy0 + 0.9, 0.75), 0.22, 10, 'trim', 'cargo')
            box(M, (0, hy0 + 0.75, 0.7), (0.5, 0.06, 0.25), RF, 'decal2', 'cargo')
        # the cab at the front top: glass box over the feeder house
        cy0, cy1, cz0, cz1 = -2.9, -1.5, 2.25, 3.65
        cw = 0.85
        Rw = (V3((1, 0, 0)), V3((0, -0.25, 1)).normalized(), V3((0, -1, -0.25)).normalized())
        panel(M, (0, cy0 + 0.08, (cz0 + cz1) / 2), Rw, cw * 2, cz1 - cz0, 'glass', 'cabin')
        for sx in (1, -1):
            panel(M, (sx * (cw + 0.003), (cy0 + cy1) / 2 + 0.05, (cz0 + cz1) / 2), RX(sx), cy1 - cy0 - 0.1, cz1 - cz0, 'glass', 'cabin')  # (3 mm out from the back pillar)
            slab(M, sx * cw - 0.04, sx * cw + 0.04, cy0 - 0.04, cy0 + 0.25, cz0, cz1, 'trim', 'cabin')
        slab(M, -cw - 0.1, cw + 0.1, cy0 - 0.15, cy1 + 0.1, cz1, cz1 + 0.16, 'paint2', 'cabin', r=0.05 if not lo else 0, seg=1)
        slab(M, -cw, cw, cy0, cy1, 1.75, cz0, 'paint', 'cabin')
        slab(M, -cw, cw, cy1 - 0.05, cy1, cz0, cz1, 'paint', 'cabin')
        if not lo:
            for sx in (1, -1):
                for x in (0.3, 0.7):
                    box(M, (sx * x, cy0 - 0.16, cz1 + 0.08), (0.18, 0.06, 0.1), RF, 'lamp_head', 'cabin')
                decal(M, (sx * 1.256, 1.0, 2.6), RX(sx), 1.6, 0.8, 'body', UV_DOE)
                panel(M, (sx * 1.257, 0.6, 2.05), RX(sx), 4.6, 0.06, 'implement', 'body')
                # ladder up to the cab platform (left side)
            for k in range(6):
                box(M, (1.4, -1.6, 0.5 + k * 0.3), (0.4, 0.04, 0.03), RU, 'trim', 'body')
            slab(M, 0.85, 1.5, cy1 - 0.1, cy1 + 0.6, 2.2, 2.26, 'trim', 'body')
            seat_block(M, (0, -2.1, 2.55), 0.5, lo)
            steering(M, (0, -2.55, 2.95), 0.2, 0.5, lo)
            # engine cooler grille at the back, chopper
            panel(M, (0, yR + 0.004, 2.0), RB, 2.0, 1.1, 'trim', 'body')
            for k in range(8):
                panel(M, (0, yR + 0.008, 1.5 + k * 0.13), RB, 1.95, 0.02, 'chrome', 'body')
            cyl(M, (0.7, 2.6, 3.4), (0.7, 2.6, 4.2), 0.08, 8, 'trim', 'body')
        for sx in (1, -1):
            box(M, (sx * 1.0, yR + 0.02, 1.5), (0.16, 0.04, 0.12), RB, 'lamp_tail', 'body')
            box(M, (sx * 1.15, cy0 - 0.1, 1.95), (0.18, 0.04, 0.12), RF, 'lamp_head', 'cabin')
        # axles
        slab(M, -tf / 2 + 0.3, tf / 2 - 0.3, fl - 0.2, fl + 0.2, 0.7, 1.15, 'trim', 'body')
        slab(M, -tr / 2 + 0.25, tr / 2 - 0.25, rl - 0.12, rl + 0.12, 0.45, 1.15, 'trim', 'body')
    assemble(key, root, Mh, Ml, None, pivots={})
    E(root, 'w_FL', (tf / 2, fl, rf))
    E(root, 'w_FR', (-tf / 2, fl, rf))
    E(root, 'w_RL', (tr / 2, rl, rr_))
    E(root, 'w_RR', (-tr / 2, rl, rr_))
    E(root, 'seat_D', (0, -2.1, 2.55))
    E(root, 'lamp_head_L', (1.15, -3.1, 1.95))
    E(root, 'lamp_head_R', (-1.15, -3.1, 1.95))
    E(root, 'lamp_tail_L', (1.0, yR + 0.04, 1.5))
    E(root, 'lamp_tail_R', (-1.0, yR + 0.04, 1.5))
    return root


# ---------------------------------------------------------------- ATV (utility quad)
def build_atv(key):
    root = new_root(key)
    fl, rl, r, track = -0.64, 0.64, 0.3, 0.95
    Mh, Ml = Mesh(), Mesh()
    for M, lo in ((Mh, False), (Ml, True)):
        sg = (2, 2) if lo else (5, 3)
        # plastics: front and rear fender pods, the tank / seat ridge
        for y, z, ln in ((fl - 0.05, 0.72, 0.85), (rl + 0.05, 0.74, 0.8)):
            rbox(M, (0, y, z), (1.12, 0.14, ln), RF, 'paint', 'body', seg=sg, e=0.35)
        rbox(M, (0, -0.1, 0.78), (0.42, 0.3, 0.6), RF, 'paint', 'body', seg=sg, e=0.4)
        rbox(M, (0, 0.28, 0.9), (0.36, 0.12, 0.7), RF, 'interior', 'body', seg=sg, e=0.35)  # seat
        rbox(M, (0, 0.0, 0.42), (0.45, 0.35, 0.9), RF, 'trim', 'body', seg=sg, e=0.3)  # engine / frame
        # racks
        for y in (fl - 0.1, rl + 0.1):
            for k in range(3 if lo else 5):
                x = -0.42 + 0.84 * k / (2 if lo else 4)
                cyl(M, (x, y - 0.3, 0.84), (x, y + 0.3, 0.84), 0.012, 4, 'trim', 'details', caps=False)
            for sx in (1, -1):
                cyl(M, (sx * 0.45, y - 0.3, 0.84), (sx * 0.45, y + 0.3, 0.84), 0.016, 5, 'trim', 'details', caps=False)
        # handlebar, headlamps in the front pod, footrests
        cyl(M, (0, -0.42, 0.75), (0, -0.38, 1.0), 0.025, 6, 'trim', 'body')
        tube(M, [(-0.38, -0.38, 1.05), (-0.15, -0.4, 1.0), (0.15, -0.4, 1.0), (0.38, -0.38, 1.05)], 0.014, 5, 'trim', 'body')
        for sx in (1, -1):
            box(M, (sx * 0.22, fl - 0.47, 0.72), (0.16, 0.03, 0.07), RF, 'lamp_head', 'body')
            box(M, (sx * 0.3, rl + 0.45, 0.72), (0.08, 0.03, 0.05), RB, 'lamp_tail', 'body')
            box(M, (sx * 0.33, 0.1, 0.38), (0.22, 0.55, 0.03), RU, 'trim', 'body')
        if not lo:
            cyl(M, (-0.2, 0.3, 0.55), (-0.25, 0.75, 0.6), 0.04, 8, 'chrome', 'body')
            box(M, (0, rl + 0.47, 0.56), (0.17, 0.008, 0.09), RB, 'plate', 'body')
            for sx in (1, -1):
                cyl(M, (sx * 0.38, -0.38, 1.05), (sx * 0.48, -0.36, 1.06), 0.02, 6, 'rubber', 'body')
            tube(M, [(0, fl - 0.42, 0.55), (0, fl - 0.5, 0.45)], 0.03, 5, 'trim', 'bumpF')
            tube(M, [(-0.3, fl - 0.5, 0.45), (0.3, fl - 0.5, 0.45)], 0.025, 5, 'trim', 'bumpF')
    assemble(key, root, Mh, Ml, None)
    wheels_at(root, fl, rl, track, r)
    E(root, 'seat_D', (0, 0.22, 0.95))
    E(root, 'lamp_head_L', (0.22, fl - 0.5, 0.72))
    E(root, 'lamp_head_R', (-0.22, fl - 0.5, 0.72))
    E(root, 'lamp_tail_L', (0.3, rl + 0.47, 0.72))
    E(root, 'lamp_tail_R', (-0.3, rl + 0.47, 0.72))
    return root


# ---------------------------------------------------------------- dirt bike (250 class enduro)
def build_dirtbike(key):
    root = new_root(key)
    wf, wr, rf, rr_ = -0.76, 0.72, 0.37, 0.35
    Mh, Ml = Mesh(), Mesh()
    for M, lo in ((Mh, False), (Ml, True)):
        sg = (2, 2) if lo else (5, 3)
        Rt = (V3((1, 0, 0)), V3((0, math.sin(0.1), math.cos(0.1))), V3((0, -math.cos(0.1), math.sin(0.1))))
        rbox(M, (0, -0.2, 0.98), (0.3, 0.2, 0.42), Rt, 'paint', 'body', seg=sg, e=0.5)  # tank / shrouds
        for sx in (1, -1):
            box(M, (sx * 0.16, -0.27, 0.88), (0.03, 0.36, 0.26), RS, 'paint2', 'body')  # radiator shrouds
        rbox(M, (0, 0.22, 1.0), (0.22, 0.08, 0.7), (V3((1, 0, 0)), V3((0, math.sin(-0.06), math.cos(-0.06))), V3((0, -math.cos(-0.06), math.sin(-0.06)))), 'interior', 'body', seg=sg, e=0.35)  # long flat seat
        rbox(M, (0, 0.62, 1.02), (0.2, 0.05, 0.42), RF, 'paint', 'body', seg=sg, e=0.4)  # rear fender
        rbox(M, (0, -0.02, 0.55), (0.24, 0.3, 0.38), RF, 'trim', 'body', seg=sg, e=0.3)  # engine
        rbox(M, (0, wf + 0.02, rf + 0.28), (0.14, 0.05, 0.5), RF, 'paint', 'body', seg=(3, 2), e=0.4)  # high front fender
        # number plate / headlamp mask
        rbox(M, (0, -0.68, 1.02), (0.24, 0.06, 0.3), (V3((1, 0, 0)), V3((0, -0.35, 0.94)).normalized(), V3((0, -0.94, -0.35)).normalized()), 'paint2', 'body', seg=(2, 2), e=0.5)
        for sx in (1, -1):  # long-travel forks
            cyl(M, (sx * 0.08, wf, rf), (sx * 0.08, -0.55, 1.1), 0.028, 6, 'chrome', 'body')
            tube(M, [(sx * 0.08, 0.0, 0.45), (sx * 0.08, wr, rr_)], 0.025, 5, 'trim', 'body')  # swingarm
        tube(M, [(-0.4, -0.52, 1.17), (-0.12, -0.55, 1.15), (0.12, -0.55, 1.15), (0.4, -0.52, 1.17)], 0.012, 5, 'trim', 'body')
        disk(M, [M.vert((math.cos(2 * math.pi * k / 8) * 0.06, -0.72, 1.02 + math.sin(2 * math.pi * k / 8) * 0.06)) for k in range(8)], (0, -0.725, 1.02), 'lamp_head', 'body', flip=True)
        box(M, (0, 0.85, 1.03), (0.08, 0.03, 0.04), RB, 'lamp_tail', 'body')
        if not lo:
            tube(M, [(0, -0.3, 0.55), (0.1, -0.1, 0.32), (0.14, 0.25, 0.5), (0.15, 0.55, 0.9)], 0.03, 6, 'chrome', 'body')  # high pipe
            cyl(M, (0.15, 0.45, 0.82), (0.15, 0.75, 0.98), 0.055, 10, 'trim', 'body')
            cyl(M, (0, 0.35, 0.55), (0, 0.5, 0.95), 0.03, 6, 'implement', 'body')  # shock
            for sx in (1, -1):
                cyl(M, (sx * 0.32, -0.52, 1.17), (sx * 0.42, -0.52, 1.17), 0.02, 6, 'rubber', 'body')
                box(M, (sx * 0.16, 0.05, 0.42), (0.1, 0.03, 0.03), RF, 'trim', 'body')
            box(M, (0, 0.84, 0.95), (0.16, 0.008, 0.09), RB, 'plate', 'body')
    assemble(key, root, Mh, Ml, None)
    E(root, 'w_F', (0, wf, rf))
    E(root, 'w_R', (0, wr, rr_))
    E(root, 'seat_D', (0, 0.18, 1.02))
    E(root, 'lamp_head_L', (0, -0.73, 1.02))
    E(root, 'lamp_tail_L', (0, 0.87, 1.03))
    return root


# ---------------------------------------------------------------- golf cart (4 seats, canopy)
def build_golfcart(key):
    root = new_root(key)
    fl, rl, r, track = -0.82, 0.83, 0.23, 0.9
    yF, yR = -1.25, 1.25
    Mh, Ml = Mesh(), Mesh()
    for M, lo in ((Mh, False), (Ml, True)):
        sg = (2, 2) if lo else (5, 3)
        # front cowl, floor, rear body under the seats: full width only above the tyres (and clear of the front ones
        # turned to full lock), narrower between the wheels below that
        rbox(M, (0, fl - 0.08, 0.65), (1.12, 0.3, 0.7), RF, 'paint', 'body', seg=sg, e=0.35)
        rbox(M, (0, fl - 0.08, 0.43), (0.5, 0.26, 0.66), RF, 'paint', 'body', seg=sg, e=0.35)
        slab(M, -0.58, 0.58, fl + 0.27, rl - 0.45, 0.25, 0.32, 'trim', 'body')
        rbox(M, (0, 0.55, 0.64), (1.15, 0.28, 1.1), RF, 'paint', 'body', seg=sg, e=0.3)
        rbox(M, (0, 0.55, 0.4), (0.66, 0.3, 1.06), RF, 'paint', 'body', seg=sg, e=0.3)
        # front bench and rear-facing back bench
        seat_block(M, (0, 0.2, 0.74), 1.0, lo, back=0.45)
        seat_block(M, (0, 0.95, 0.74), 1.0, lo, face=1, back=0.38)
        # canopy on four struts, windshield
        for sx in (1, -1):
            for y in (-0.48, 1.1):
                cyl(M, (sx * 0.52, y, 0.7), (sx * 0.52, y + (0.05 if y < 0 else 0), 1.85), 0.022, 6, 'trim', 'cabin')
        rbox(M, (0, 0.3, 1.88), (1.22, 0.05, 1.95), RF, 'paint2', 'cabin', seg=(4, 1), e=0.3)
        Rw = (V3((1, 0, 0)), V3((0, -0.15, 1)).normalized(), V3((0, -1, -0.15)).normalized())
        panel(M, (0, -0.53, 1.35), Rw, 1.02, 0.75, 'glass', 'cabin')
        # steering column, lamps, bag well
        steering(M, (0.3, -0.25, 1.05), 0.16, 0.85, lo)
        for sx in (1, -1):
            box(M, (sx * 0.38, yF + 0.07, 0.62), (0.14, 0.03, 0.08), RF, 'lamp_head', 'body')
            box(M, (sx * 0.45, yR - 0.05, 0.55), (0.1, 0.03, 0.06), RB, 'lamp_tail', 'body')
        if not lo:
            slab(M, -0.5, 0.5, yR - 0.15, yR, 0.3, 0.45, 'trim', 'bumpR')
            slab(M, -0.5, 0.5, yF - 0.02, yF + 0.1, 0.3, 0.4, 'trim', 'bumpF')
            # golf bag in the rear well
            cyl(M, (0.25, 1.2, 0.8), (0.25, 1.3, 1.5), 0.12, 10, 'canvas', 'details')
            for k in range(3):
                cyl(M, (0.2 + k * 0.05, 1.28, 1.5), (0.2 + k * 0.05, 1.3, 1.65), 0.025, 6, 'chrome', 'details')
    assemble(key, root, Mh, Ml, None)
    wheels_at(root, fl, rl, track, r)
    E(root, 'seat_D', (0.27, 0.2, 0.76))
    E(root, 'seat_P', (-0.27, 0.2, 0.76))
    E(root, 'seat_RL', (0.27, 0.95, 0.76))
    E(root, 'seat_RR', (-0.27, 0.95, 0.76))
    E(root, 'lamp_head_L', (0.38, yF + 0.04, 0.62))
    E(root, 'lamp_head_R', (-0.38, yF + 0.04, 0.62))
    E(root, 'lamp_tail_L', (0.45, yR - 0.02, 0.55))
    E(root, 'lamp_tail_R', (-0.45, yR - 0.02, 0.55))
    return root


# ---------------------------------------------------------------- jet ski (3-seat personal watercraft)
def build_jetski(key):
    root = new_root(key)
    L, W = 3.3, 1.22
    Mh, Ml = Mesh(), Mesh()
    for M, lo in ((Mh, False), (Ml, True)):
        N = 6 if lo else 16
        rings = []
        for i in range(N + 1):
            t = i / N
            y = -L / 2 + t * L
            hw = W / 2 * curve([(0, 0.05), (0.15, 0.6), (0.4, 0.98), (0.85, 1.0), (1, 0.9)], t)
            keel = curve([(0, 0.48), (0.2, 0.12), (1, 0.18)], t)
            deck = curve([(0, 0.78), (0.3, 0.76), (0.6, 0.62), (1, 0.6)], t)
            pts = [(0, keel - 0.18), (hw * 0.6, keel - 0.06), (hw, keel + 0.12), (hw * 1.02, deck - 0.12), (hw * 0.92, deck)]
            if lo:
                pts = [pts[0], pts[2], pts[4]]
            ring = [M.vert((x, y, z)) for x, z in pts] + [M.vert((-x, y, z)) for x, z in reversed(pts[1:])]
            rings.append(ring)
        n = len(rings[0])
        npts = (n + 1) // 2
        for r0, r1 in zip(rings, rings[1:]):
            for k in range(n - 1):
                kk = k if k < npts - 1 else n - 2 - k
                m = 'paint2' if kk < (1 if lo else 2) else 'paint'
                M.quad(r0[k], r1[k], r1[k + 1], r0[k + 1], m, 'body')
        # deck top (a ridge from rail to rail), stern
        top = [M.vert((0, -L / 2 + t * L, curve([(0, 0.78), (0.3, 0.76), (0.6, 0.62), (1, 0.6)], t))) for t in [i / N for i in range(N + 1)]]
        for i in range(N):
            M.face([rings[i][npts - 1], rings[i + 1][npts - 1], top[i + 1], top[i]], 'paint', 'body')
            M.face([top[i], top[i + 1], rings[i + 1][npts], rings[i][npts]], 'paint', 'body')
        rr_ = rings[-1]
        c = M.vert((0, L / 2, 0.35))
        for k in range(n - 1):
            M.face([rr_[k], rr_[k + 1], c], 'trim', 'body')
        # seat, steering pod, handlebar, mirrors
        rbox(M, (0, 0.55, 0.82), (0.42, 0.18, 1.3), RF, 'interior', 'body', seg=(3, 2) if lo else (5, 3), e=0.35)
        rbox(M, (0, -0.35, 0.92), (0.55, 0.3, 0.5), (V3((1, 0, 0)), V3((0, 0.4, 0.92)).normalized(), V3((0, -0.92, 0.4)).normalized()), 'paint', 'body', seg=(3, 2) if lo else (5, 3), e=0.4)
        tube(M, [(-0.36, -0.2, 1.12), (0, -0.25, 1.1), (0.36, -0.2, 1.12)], 0.016, 5, 'trim', 'body')
        box(M, (0, -0.6, 0.86), (0.3, 0.05, 0.08), RF, 'lamp_head', 'body')
        if not lo:
            for sx in (1, -1):
                cyl(M, (sx * 0.3, -0.21, 1.12), (sx * 0.4, -0.2, 1.13), 0.022, 6, 'rubber', 'body')
                rbox(M, (sx * 0.38, -0.45, 1.05), (0.12, 0.03, 0.07), RF, 'trim', 'body', seg=(2, 2), e=0.5)
                box(M, (sx * 0.3, 0.6, 0.62), (0.22, 1.1, 0.02), RU, 'trim', 'body')  # footwells
            box(M, (0, L / 2 - 0.02, 0.45), (0.2, 0.12, 0.12), RB, 'trim', 'body')  # jet nozzle
            box(M, (0, L / 2 - 0.05, 0.62), (0.1, 0.03, 0.04), RB, 'lamp_tail', 'body')
    assemble(key, root, Mh, Ml, None)
    E(root, 'seat_D', (0, 0.3, 0.9))
    E(root, 'seat_P', (0, 0.85, 0.9))
    E(root, 'lamp_head_L', (0, -0.65, 0.86))
    E(root, 'lamp_tail_L', (0, L / 2, 0.62))
    return root


# ---------------------------------------------------------------- pontoon boat (22 ft, two logs)
def build_pontoon(key):
    root = new_root(key)
    L, W = 7.0, 2.5
    yF, yR = -L / 2, L / 2
    Mh, Ml = Mesh(), Mesh()
    for M, lo in ((Mh, False), (Ml, True)):
        n = 8 if lo else 14
        for sx in (1, -1):
            x = sx * 0.85
            # the log: a tube with a pointed nose cone
            cyl(M, (x, yF + 0.6, 0.32), (x, yR - 0.15, 0.32), 0.3, n, 'chrome', 'body', caps=False)
            cyl(M, (x, yF + 0.6, 0.32), (x, yF + 0.05, 0.42), 0.3, n, 'chrome', 'body', r1=0.04, caps=False)
            disk(M, [M.vert((x + math.cos(2 * math.pi * k / n) * 0.3, yR - 0.15, 0.32 + math.sin(2 * math.pi * k / n) * 0.3)) for k in range(n)], (x, yR - 0.15, 0.32), 'chrome', 'body')
        # deck (carpet), rub rail, the fence: panels with rails and a gate at the bow
        slab(M, -W / 2, W / 2, yF + 0.15, yR, 0.66, 0.78, 'trim', 'body')
        panel(M, (0, (yF + yR) / 2 + 0.07, 0.785), RU, W - 0.06, L - 0.2, 'interior', 'body')
        for sx in (1, -1):
            panel(M, (sx * (W / 2 - 0.03), (yF + yR) / 2 + 0.25, 1.15), RX(sx), L - 0.9, 0.65, 'paint', 'body')
            panel(M, (sx * (W / 2 - 0.035), (yF + yR) / 2 + 0.25, 1.15), RX(-sx), L - 0.9, 0.65, 'paint', 'body')
            if not lo:
                cyl(M, (sx * (W / 2 - 0.03), yF + 0.4, 1.5), (sx * (W / 2 - 0.03), yR - 0.1, 1.5), 0.02, 5, 'chrome', 'body', caps=False)
                panel(M, (sx * (W / 2 - 0.025), (yF + yR) / 2 + 0.25, 1.03), RX(sx), L - 0.9, 0.08, 'paint2', 'body')
        for y in (yF + 0.4,):
            for sx in (1, -1):
                panel(M, (sx * 0.75, y, 1.15), RF, 0.9, 0.65, 'paint', 'body')
                panel(M, (sx * 0.75, y + 0.005, 1.15), RB, 0.9, 0.65, 'paint', 'body')
        # helm console with a windscreen (right side), wrap-around couches, bimini top on its frame
        slab(M, -1.05, -0.45, -0.6, 0.1, 0.78, 1.45, 'paint2', 'details', r=0.08 if not lo else 0, seg=1)
        Rw = (V3((1, 0, 0)), V3((0, 0.45, 0.9)).normalized(), V3((0, -0.9, 0.45)).normalized())
        box(M, (-0.75, -0.62, 1.6), (0.62, 0.32, 0.01), Rw, 'glass', 'details')
        steering(M, (-0.75, -0.12, 1.45), 0.17, 0.6, lo, 'details')
        seat_block(M, (-0.75, 0.45, 1.25), 0.5, lo, back=0.55)
        if not lo:
            rbox(M, (0.85, -1.6, 1.08), (0.6, 0.12, 1.6), RF, 'interior', 'details', seg=(3, 2), e=0.3)
            rbox(M, (-0.6, -2.55, 1.08), (1.0, 0.12, 0.55), RF, 'interior', 'details', seg=(3, 2), e=0.3)
            rbox(M, (0, 2.6, 1.08), (2.0, 0.12, 0.6), RF, 'interior', 'details', seg=(3, 2), e=0.3)
            rbox(M, (0.85, 1.2, 1.08), (0.6, 0.12, 1.6), RF, 'interior', 'details', seg=(3, 2), e=0.3)
        for sx in (1, -1):
            tube(M, [(sx * (W / 2 - 0.08), -1.0, 1.5), (sx * (W / 2 - 0.1), -0.6, 2.35)], 0.018, 5, 'chrome', 'cabin')
            tube(M, [(sx * (W / 2 - 0.08), 1.6, 1.5), (sx * (W / 2 - 0.1), 1.2, 2.35)], 0.018, 5, 'chrome', 'cabin')
        rbox(M, (0, 0.3, 2.37), (W - 0.15, 0.05, 2.1), RF, 'canvas', 'cabin', seg=(4, 1), e=0.25)
        # outboard
        rbox(M, (0, yR + 0.25, 1.15), (0.42, 0.5, 0.7), RF, 'trim', 'details', seg=(3, 2) if not lo else (2, 1), e=0.4)
        box(M, (0, yR + 0.32, 0.5), (0.12, 0.2, 0.7), RF, 'trim', 'details')
        for sx, nm in ((1, 'lamp_tail'), (-1, 'lamp_head')):
            box(M, (sx * 0.2, yF + 0.2, 0.85), (0.08, 0.05, 0.05), RF, nm, 'details')
    assemble(key, root, Mh, Ml, None)
    E(root, 'seat_D', (-0.75, 0.45, 1.25))
    E(root, 'seat_P', (0.85, -1.6, 1.12))
    E(root, 'seat_RL', (0.85, 1.2, 1.12))
    E(root, 'seat_RR', (0, 2.6, 1.12))
    E(root, 'lamp_head_L', (0.0, yF + 0.3, 0.95))
    E(root, 'lamp_tail_L', (0.0, yR, 1.3))
    return root


# ---------------------------------------------------------------- build + export
def dually_wheels(root):
    """move the rear wheels out and add the inner duals"""
    for c in list(root.children):
        nm = c.name.split('__')[-1].split('.')[0]
        if nm in ('w_RL', 'w_RR'):
            sx = 1 if c.location.x > 0 else -1
            c.location.x = sx * 1.0
            E(root, nm + '2', (sx * 0.71, c.location.y, c.location.z))


LOFT = ['compact', 'coupe', 'wagon', 'luxury', 'supercar', 'classic', 'landyacht', 'offroad', 'lifted', 'dually',
        'policesuv', 'interceptor', 'sheriff', 'hearse']
BUILD = {k: (lambda k: (lambda: build_car(k, SPECS[k])))(k) for k in LOFT}
BUILD['dually'] = lambda: (lambda r: (dually_wheels(r), r)[1])(build_car('dually', SPECS['dually']))
BUILD.update({
    'schoolbus': lambda: build_schoolbus('schoolbus'),
    'stepvan': lambda: build_stepvan('stepvan'),
    'icecream': lambda: build_stepvan('icecream', True),
    'rv': lambda: cab_truck('rv', derive('ambulance'), 7.6, 'rv'),
    'semi': lambda: cab_truck('semi', SPECS['semi'], 7.4, 'semi'),
    'tractor': lambda: build_tractor('tractor'),
    'combine': lambda: build_combine('combine'),
    'atv': lambda: build_atv('atv'),
    'dirtbike': lambda: build_dirtbike('dirtbike'),
    'golfcart': lambda: build_golfcart('golfcart'),
    'jetski': lambda: build_jetski('jetski'),
    'pontoon': lambda: build_pontoon('pontoon'),
})
# vehicle type order (src/vehicles.js TYPES from index 28; carmodel.js KEYS2)
ORDER = LOFT + ['schoolbus', 'stepvan', 'icecream', 'rv', 'semi', 'tractor', 'combine', 'atv', 'dirtbike', 'golfcart', 'jetski', 'pontoon']


def build_all(keys=None):
    reset()
    make_mats()
    BUILT.clear()
    roots = []
    for k in keys or ORDER:
        r = BUILD[k]()
        for c in r.children_recursive:
            base = c.name.split('.')[0]
            if '__' in base:
                base = base.split('__', 1)[1]
            c.name = k + '__' + base
        roots.append(r)
    return roots


ONLY = os.environ.get('ONLY')
roots = build_all(ONLY.split(',') if ONLY else None)
stats = {}
for r in roots:
    hi = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in r.children_recursive if o.type == 'MESH' and o.name.endswith('_hi'))
    lo = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in r.children_recursive if o.type == 'MESH' and o.name.endswith('_lo'))
    stats[r.name[4:]] = (hi, lo)
print('TRIS', stats)
result = {'built': [r.name for r in roots]}
if os.environ.get('EXPORT', '1') == '1':
    objs = [o for o in bpy.data.objects if o.name.startswith('car_')]
    for o in objs:
        o.location = (0, 0, 0)
    result['kb'] = export_glb(os.environ.get('OUTNAME', 'cars2'), objs)
print('RESULT', result)
