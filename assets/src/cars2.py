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
        patch(M, Sf, cs, (-sx, 0, 0), 14, 2, 0.0065, 'decal2', part, uvbox=uv)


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
    yr = y_of(S, S['cabin']['r2'])  # the engine's air scoop on the roof
    y0, z0 = yr - 0.3, B.R(0, yr - 0.3)
    pod(M, [(y0, z0 - 0.01, 0.17, 0.085, 0.02, 0.55), (y0 + 0.16, z0 - 0.015, 0.18, 0.09, 0.02, 0.6), (y0 + 0.34, z0 - 0.03, 0.15, 0.06, 0.02, 0.7), (y0 + 0.5, z0 - 0.05, 0.1, 0.02, 0.02, 0.8)], 'paint', 'cabin', n=24, steps=4, cap=(0.0, 0.3))
    rbox(M, (0, y0 - 0.001, z0 + 0.03), (0.3, 0.066, 0.02), RF, 'tire', 'cabin', seg=(5, 3), e=0.4)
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
    hood=(0.02, 0.26), trunk=(0.865, 0.985), bumpers=((0.05, 0.42), (0.95, 0.62)),
    head=dict(x0=0.5, x1=0.88, z0=0.4, z1=0.44, slant=0.04, wrap=0.6, proj=2),
    tail=dict(x0=0.3, x1=0.9, z0=0.74, z1=0.78, wrap=0.5, bar=True),
    grille=dict(z0=0.2, z1=0.3, w=0.3, bars=1), intake=dict(z0=0.14, z1=0.3, w=0.82),
    plateF=None, plateR=(0.475, 'bumpR'), exhaust=[(-0.12, 0.05), (0.12, 0.05)],
    st=dict(lampF=[(0.6, 0.45), (1.0, 0.47), (1.42, 0.6), (1.2, 0.6), (0.72, 0.505)], pj0=0.22, pjd=0.15, split=True, grilleP=[(0.2, 0.17), (0.28, 0.2), (0.2, 0.25)],
            intakeP=[(0.94, 0.16), (0.98, 0.33), (0.62, 0.35), (0.34, 0.2), (0.36, 0.165)], grillS='mesh', ring=False, badgez=0.42, quarter=0.1, scoop=0.03, crease=0.9, lowR=0.21, bulge=-0.022, hoodedge=0.03,
            cuts=[(0.29, 0.4, 0.6, 0.2, 0.045, 1, 0.2), (0.66, 0.66, 0.97, 0.71, 0.018, -1, 0.14)],
            lampR=[(0.0, 0.685), (1.0, 0.68), (1.22, 0.765), (0.0, 0.735)], plateRec=False,
            tailpanel=dict(P=[(0.6, 0.35), (0.8, 0.44), (0.76, 0.6)], part='bumpR', slats=5, rev=[(0.46, 0.6, 0.41, 0.435)]), vents=[([(0.585, 0.3), (0.655, 0.38), (0.668, 0.72), (0.6, 0.62)], 'body')]),
    floor=0.15, hip=0.33, seat_x=0.4, recline=28, roof_m='trim', apillar='trim', noantenna=True, extra=supercar_extra))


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
spec('interceptor', **derive('muscle', two_tone=True, stripes=False, extra=interceptor_extra, exhaust=[(-0.6, 0.048), (0.6, 0.048)]))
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


exec(open(os.environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/') + 'assets/src/machines2.py').read(), globals())  # buses, vans, farm machines, small vehicles, boats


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
