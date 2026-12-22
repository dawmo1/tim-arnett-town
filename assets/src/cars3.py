# Cars, part three (assets/models/cars3.glb): the 32 vehicle types added for the 0.8.00 "cars and people" update.
# Same parts contract as cars.py (read its header): every vehicle is a root empty car_<key> holding <key>__<part>
# empties with <part>_hi and <part>_lo meshes, plus w_* wheel, seat_* and lamp_* empties. The game uses cars.glb's
# shared wheel for these too. This file runs cars2.py up to its "build + export" section (which itself runs cars.py's
# builders: the loft, lamps, interiors, truck cabs), so both stay untouched. Material names are cars.py's and cars2.py's,
# plus:
#   decal3      the third decal atlas (carmodel.js decals3(): shuttle, party bus, utility, ready-mix, rally, rust, aggregate)
# Every design is a generic class (no real makes or models); sizes are the real ones for the class each one stands for.
# Run: TAT_ROOT=$PWD/ /opt/blender-dl/blender-5.2.5-linux-x64/blender -b -P assets/src/cars3.py
#      then node tools/fix-zfight.mjs assets/models/cars3.glb && node tools/pack-glb.mjs assets/models/cars3.glb
# ONLY=key,key builds just those (EXPORT=0: no export, for test renders).
import math, os
_src2 = open(os.environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/') + 'assets/src/cars2.py').read()
exec(_src2.rsplit('# ---------------------------------------------------------------- build + export', 1)[0], globals())  # (the last one: cars2.py names the marker itself near the top)

_base_mats2 = make_mats


def make_mats():
    _base_mats2()
    MAT.update({
        'decal3': mat('decal3', (1, 1, 1), 0.45),
        'wood': mat('wood', (0.42, 0.29, 0.17), 0.8),
        'steel': mat('steel', (0.45, 0.46, 0.47), 0.45, 0.7),
    })


# atlas 3 regions (u0, v0, u1, v1): carmodel.js decals3() draws the same boxes
UV_SHUTTLE = (0.0, 0.875, 1.0, 1.0)      # QUAD CITY INTL AIRPORT SHUTTLE band
UV_PARTY = (0.0, 0.75, 1.0, 0.875)       # PARTY BUS, neon on black
UV_POWER = (0.0, 0.625, 1.0, 0.75)       # MIDRIVER POWER & LIGHT
UV_MIX = (0.0, 0.5, 1.0, 0.625)          # BIG RIVER READY MIX
UV_RALLY = (0.0, 0.375, 1.0, 0.5)        # rally livery band with the number roundel
UV_RUST = (0.0, 0.25, 0.5, 0.375)        # a rust patch (transparent-free: brown on the panel colour is drawn as a blob)
UV_AGG = (0.5, 0.25, 1.0, 0.375)         # ROCK RIVER AGGREGATE
UV_CHEVRON = (0.0, 0.125, 0.5, 0.25)     # red / white chevrons (rear of work trucks)
UV_KART = (0.5, 0.125, 1.0, 0.25)        # kart number board
UV_FARM = (0.0, 0.0, 0.5, 0.125)         # FARM PLATE-ish "FARM" door text


def zmap(S, f):
    """apply f(z) to every height in a spec (belt, sill, roof, lamps, plates...): for lifting or lowering a body"""
    S = dict(S)
    for k in ('belt', 'sill'):
        if isinstance(S.get(k), (list, tuple)):
            S[k] = [(t, f(z)) for t, z in S[k]]
        elif S.get(k) is not None:
            S[k] = f(S[k])
    C = dict(S['cabin'])
    C['roof'] = f(C['roof'])
    S['cabin'] = C
    b = S.get('bumpers')
    if b:
        S['bumpers'] = tuple((t, f(z) if t <= 1 else z) for t, z in b)
    for k in ('head', 'tail', 'grille', 'intake'):
        d = S.get(k)
        if not d:
            continue
        d = dict(d)
        for zk in ('z0', 'z1'):
            if zk in d:
                d[zk] = f(d[zk])
        if d.get('round'):
            d['round'] = [(x, f(z), r) for x, z, r in d['round']]
        if d.get('fog'):
            d['fog'] = (d['fog'][0], f(d['fog'][1]))
        S[k] = d
    for k in ('plateF', 'plateR'):
        if S.get(k):
            S[k] = (f(S[k][0]), S[k][1])
    for k in ('floor', 'hip', 'clad', 'bed_floor', 'frame_z'):
        if S.get(k) is not None:
            S[k] = f(S[k])
    st = dict(S.get('st') or {})
    for k in ('lampF', 'lampR', 'grilleP', 'intakeP'):
        if st.get(k):
            st[k] = [(s_, f(z)) for s_, z in st[k]]
    if st.get('badgez'):
        st['badgez'] = f(st['badgez'])
    S['st'] = st
    return S


def zscale(S, k, dz=0.0):
    return zmap(S, lambda z: z * k + dz)


def lift(S, dz):
    return zmap(S, lambda z: z + dz)


def off_doors(S, t0, t1):
    """the stretches of t0..t1 that aren't on a door"""
    out, t = [], t0
    for d0, d1 in sorted(S['doors']):
        if d0 > t:
            out.append((t, min(d0, t1)))
        t = max(t, d1)
    if t < t1:
        out.append((t, t1))
    return [(a, b) for a, b in out if b - a > 0.005]


def proj_panel(M, S, Sf, t0, t1, z0, z1, m, part_fn, uv=None, lo=False, off=0.004):
    """a decal / patch on both flanks between t0..t1, z0..z1 (projected onto the body). part_fn(sx) -> part name"""
    if lo:
        return
    for sx in (1, -1):
        ya, yb = y_of(S, t0), y_of(S, t1)
        if sx > 0:
            cs = [(sx * 3, ya, z0), (sx * 3, yb, z0), (sx * 3, yb, z1), (sx * 3, ya, z1)]
        else:
            cs = [(sx * 3, yb, z0), (sx * 3, ya, z0), (sx * 3, ya, z1), (sx * 3, yb, z1)]
        patch(M, Sf, cs, (-sx, 0, 0), 8, 2, off, m, part_fn(sx), uvbox=uv)


def door_part(S, t, sx):
    for i, (d0, d1) in enumerate(S['doors']):
        if d0 <= t < d1:
            return ('doorL' if sx > 0 else 'doorR') + ('' if i == 0 else '2')
    return 'body'


def scoop(M, S, Sf, t, w, h, part='hood', m='trim'):
    y = y_of(S, t)
    for sx in M.sides():
        swell(M, S['_B'], w / 2, y - 0.18, y + 0.24, h, 'paint', part, front=m)


def roof_wing(M, S, lo, w=None, drop=0.03):
    """a hatch spoiler carrying the roof's line on past the glass (moves with the tailgate)"""
    B = S['_B']
    y = B.rim(3)[1]
    w = (w / 2 if w else B.rim(2.2)[0] * 0.96)
    R = []
    for i in range(7):
        x = w * i / 6
        ye = B.rim(B.q_of(B.gl[3] - 0.001))[1]
        yy = min(y, B.R and y)
        z = B.roof.at(x * 0.98, y - 0.12)[0].z
        d = 0.03 * (i / 6) ** 3
        R.append([(x, y - 0.1, z + 0.006), (x, y + 0.03, z + 0.016 - d), (x, y + 0.17 - d * 2, z + 0.012 - d - drop * 0.3), (x, y + 0.175 - d * 2, z - 0.006 - d - drop * 0.3), (x, y + 0.02, z - 0.034 - d)])
    for sx in M.sides():
        V = [[M.vert(p) for p in r] for r in R]
        for a, b in zip(V, V[1:]):
            for k in range(4):
                M.face([a[k], b[k], b[k + 1], a[k + 1]], 'paint', 'trunk')
        M.face(V[-1], 'paint', 'trunk')


def deck_wing(M, S, lo, t=0.955, hgt=0.22, m='trim'):
    """a rear wing on two posts on the boot lid; a low one is a lip along its edge"""
    B = S['_B']
    y = y_of(S, t)
    if hgt < 0.08:
        for sx in M.sides():
            swell(M, B, min(B.edge(y) - 0.06, S['_wt']), y - 0.1, y + 0.03, hgt + 0.022, m, 'trunk', front=m)
        return
    wing(M, S, y, B.H(0, y) + hgt, S['W'] / 2 - 0.14, chord=0.26, mat=m, lo=lo, h=hgt)


def mud_flaps(M, S, lo, m='rubber'):
    if lo:
        return
    for ta in axles(S):
        y = y_of(S, ta) + S['r'] + S.get('arch_gap', 0.055) + 0.03
        for sx in M.sides():
            rbox(M, (S['track'] / 2 + 0.02, y, S['r'] * 0.62), (0.25, S['r'] * 0.86, 0.012), RB, m, 'body', seg=(2, 2), e=0.2)


def nudge_bar(M, S, lo, w=0.55, z0=0.35, z1=0.75):
    if lo:
        return
    yF = nose(S['_B'], (z0 + z1) / 2) - 0.08
    tube(M, [(-w, yF + 0.15, z0), (-w, yF, z0 + 0.06), (-w, yF, z1), (w, yF, z1), (w, yF, z0 + 0.06), (w, yF + 0.15, z0)], 0.03, 8, 'chrome', 'bumpF')


# ================================================================ lofted cars
# --- hot hatch (three-door performance hatch class): 4.26 x 1.80 x 1.43 m, wheelbase 2.63 m, 235/35R19
def hothatch_extra(M, S, Sf, lo):
    roof_wing(M, S, lo)
    if lo:
        return
    B = S['_B']
    tf, tr = axles(S)
    d = (S['r'] + 0.1) / S['L']
    z = curve(S['sill'], 0.5)
    for sx in M.sides():
        girt(M, S, tf + d, tr - d, 0.035, z + 0.002, z + 0.05, 'trim')
        girdle(M, B, B.X.max() * 0.9, B.knots(0)[5][1] + 0.03, sec_box(-0.08, 0.035, B.knots(0)[5][1] - 0.008, B.knots(0)[5][1] + 0.01, 0.006), 'trim', 'bumpF')


spec('hothatch', **derive('hatch', L=4.26, W=1.8, wb=2.63, fo=0.87, r=0.33, track=1.56, flare=0.03,
    cabin=dict(a=0.31, r1=0.49, r2=0.85, c=0.985, roof=1.43, roofw=0.79, crown=0.035, rcurve=1.2),
    doors=[(0.36, 0.63)], sideglass=[(0.335, 0.62), (0.635, 0.8)], cpillar='paint',
    intake=dict(z0=0.24, z1=0.5, w=0.66, fog=(0.7, 0.36)), exhaust=[(-0.12, 0.045), (0.12, 0.045)],
    head=dict(x0=0.32, x1=0.82, z0=0.68, z1=0.75, slant=0.0, wrap=0.45, proj=2), roof_m='trim',
    seat_t=0.5, rear_t=0.7, rear_seat=True, extra=hothatch_extra,
    st=dict(lampF=[(0.42, 0.64), (0.9, 0.655), (1.16, 0.76), (0.98, 0.775), (0.44, 0.7)], grillS='mesh')))


# --- '90s mid-size sedan (mid-'90s family sedan class): 4.72 x 1.72 x 1.39 m, wheelbase 2.64 m, 195/70R14
def sedan90_extra(M, S, Sf, lo):
    # a black rubbing strip along the flanks, plain look
    if lo:
        return
    z = curve(S['sill'], 0.5) + 0.35
    for sx in M.sides():
        strip(M, S, z, 0.045, 'trim', 0.06, 0.96)


SEDAN90 = base_spec(4.72, 1.72, 1.39, 2.64, 0.93, 0.3, 1.47,
    belt=[(0, 0.62), (0.015, 0.69), (0.04, 0.73), (0.1, 0.77), (0.25, 0.8), (0.32, 0.82), (0.6, 0.84), (0.85, 0.86), (0.97, 0.86), (0.995, 0.81), (1, 0.76)],
    sill=[(0, 0.32), (0.05, 0.24), (0.12, 0.18), (0.88, 0.18), (0.95, 0.25), (1, 0.34)],
    plan=[(0, 0.9), (0.015, 0.96), (0.05, 0.99), (0.12, 1), (0.88, 1), (0.96, 0.99), (0.99, 0.96), (1, 0.93)],
    shdrop=[(0, 0.05), (1, 0.06)], tumble=0.04, rr=0.035, noseb=0.02, tailb=0.01, lean_f=0.05, lean_r=0.05, crown=0.015, flare=0.0,
    cabin=dict(a=0.31, r1=0.45, r2=0.69, c=0.8, roof=1.39, roofw=0.8, crown=0.025, wcurve=1.2, rcurve=1.2),
    doors=[(0.365, 0.55), (0.55, 0.72)], sideglass=[(0.335, 0.543), (0.557, 0.705), (0.715, 0.775)],
    hood=(0.03, 0.3), trunk=(0.81, 0.98), bumpers=((0.05, 0.5), (0.955, 0.52)), bumper_m='trim',
    head=dict(x0=0.3, x1=0.78, z0=0.6, z1=0.69, wrap=0.15, drl=False, proj=0, housing='chrome'),
    tail=dict(x0=0.28, x1=0.82, z0=0.66, z1=0.79, wrap=0.2),
    grille=dict(z0=0.6, z1=0.68, w=0.26, bars=3), intake=dict(z0=0.3, z1=0.38, w=0.45),
    plateF=(0.42, 'bumpF'), plateR=(0.44, 'bumpR'), exhaust=[(-0.5, 0.03)], rocker='trim', noantenna=True,
    floor=0.26, hip=0.5, seat_t=0.47, rear_t=0.66, recline=14, extra=sedan90_extra)
spec('sedan90', **SEDAN90)


# --- rust bucket: a tired late-'80s full-size sedan with a primer door, rust and one tone of paint left (5.2 m)
def beater_extra(M, S, Sf, lo):
    sedan90_extra(M, S, Sf, lo)
    if lo:
        return
    tf, tr = axles(S)
    zs = curve(S['sill'], 0.5)
    # rust round the arches and along the sills, a patch on the trunk lid, a bungee-corded trunk
    for t0, t1, z0, z1 in ((tf - 0.07, tf + 0.08, zs + 0.06, zs + 0.3), (tr - 0.08, tr + 0.07, zs + 0.08, zs + 0.34), (0.36, 0.7, zs + 0.02, zs + 0.12)):
        proj_panel(M, S, Sf, t0, t1, z0, z1, 'decal3', lambda sx, t=(t0 + t1) / 2: door_part(S, t, sx), uv=UV_RUST, off=0.009)
    B = S['_B']
    p, n = B.top.at(0.3, y_of(S, 0.9))
    panel(M, p + n * 0.004, frame_from(n), 0.35, 0.3, 'decal3', 'trunk', uv=UV_RUST)
    yb = nose(B, 0.6, 0, True)
    zt = B.H(0, y_of(S, 0.95))
    tube(M, [(0.0, y_of(S, 0.93), B.H(0, y_of(S, 0.93)) + 0.008), (0.0, yb - 0.05, zt + 0.004), (0.0, yb + 0.012, zt - 0.1), (0.0, yb + 0.014, zt - 0.3)], 0.007, 6, 'lamp_amber', 'trunk')


spec('beater', **derive(zscale(SEDAN90, 1.02), L=5.2, W=1.86, wb=2.9, fo=1.0, r=0.32, track=1.56,
    cabin=dict(a=0.32, r1=0.45, r2=0.68, c=0.79, roof=1.42, roofw=0.8, crown=0.025, wcurve=1.2, rcurve=1.2),
    doors=[(0.36, 0.55), (0.55, 0.72)], sideglass=[(0.33, 0.543), (0.557, 0.7), (0.712, 0.77)],
    bumper_m='chrome', two_tone=True, roof_m='paint2', belt_m='chrome',
    head=dict(x0=0.28, x1=0.8, z0=0.62, z1=0.71, wrap=0.1, drl=False, proj=0, housing='chrome'),
    tail=dict(x0=0.3, x1=0.84, z0=0.67, z1=0.8, wrap=0.15),
    grille=dict(z0=0.6, z1=0.71, w=0.3, bars=4, surround='chrome', bar_m='chrome'), intake=None,
    plateR=(0.6, 'bumpR'), extra=beater_extra))


# --- compact sedan (current compact sedan class): 4.65 x 1.80 x 1.42 m, wheelbase 2.7 m
spec('compsedan', **derive('sedan', L=4.65, W=1.8, wb=2.7, fo=0.93, r=0.32, track=1.56,
    cabin=dict(a=0.31, r1=0.47, r2=0.67, c=0.86, roof=1.42, roofw=0.75, crown=0.035, rcurve=1.4),
    doors=[(0.37, 0.56), (0.56, 0.74)], sideglass=[(0.335, 0.553), (0.567, 0.722), (0.732, 0.79)],
    head=dict(x0=0.4, x1=0.82, z0=0.63, z1=0.69, slant=0.03, wrap=0.45),
    tail=dict(x0=0.42, x1=0.86, z0=0.8, z1=0.86, wrap=0.6), trunk=(0.86, 0.975),
    grille=dict(z0=0.5, z1=0.6, w=0.4, taper=0.05, bars=1), seat_t=0.48, rear_t=0.68,
    st=dict(lampF=[(0.44, 0.595), (0.92, 0.615), (1.2, 0.72), (1.0, 0.725), (0.44, 0.66)], lampR=[(0.42, 0.76), (0.92, 0.775), (1.08, 0.87), (0.42, 0.83)])))


# --- electric fastback sedan: 4.72 x 1.85 x 1.44 m, wheelbase 2.88 m, no grille, no tailpipes, glass roof
spec('evsedan', **derive('sedan', L=4.72, W=1.85, wb=2.88, fo=0.86, r=0.34, track=1.58, noseb=0.1, lean_f=0.3,
    belt=[(0, 0.56), (0.015, 0.66), (0.04, 0.73), (0.1, 0.8), (0.2, 0.85), (0.3, 0.9), (0.5, 0.94), (0.8, 0.97), (0.92, 0.98), (0.97, 0.96), (0.995, 0.89), (1, 0.8)],
    cabin=dict(a=0.29, r1=0.45, r2=0.7, c=0.9, roof=1.44, roofw=0.74, crown=0.04, rcurve=1.5, wcurve=1.3),
    doors=[(0.36, 0.555), (0.555, 0.74)], sideglass=[(0.325, 0.548), (0.562, 0.73), (0.74, 0.8)],
    hood=(0.03, 0.27), trunk=(0.9, 0.98), roof_m='glass', handle_m='trim', exhaust=[],
    head=dict(x0=0.52, x1=0.86, z0=0.6, z1=0.65, slant=0.02, wrap=0.6, proj=1),
    tail=dict(x0=0.12, x1=0.88, z0=0.85, z1=0.9, wrap=0.6, centre=True),
    grille=None, intake=dict(z0=0.26, z1=0.33, w=0.48), seat_t=0.47, rear_t=0.67,
    st=dict(lampF=[(0.56, 0.6), (1.02, 0.635), (1.28, 0.725), (1.06, 0.72), (0.58, 0.65)], chrome=False)))


# --- compact crossover (compact crossover class): 4.62 x 1.86 x 1.68 m, wheelbase 2.66 m, 235/60R18
spec('crossover', **derive(zscale(SPECS['suv'], 0.945), L=4.62, W=1.86, wb=2.66, fo=0.92, r=0.36, track=1.6,
    cabin=dict(a=0.3, r1=0.46, r2=0.88, c=0.985, roof=1.68, roofw=0.8, crown=0.03, rcurve=1.4),
    doors=[(0.36, 0.56), (0.56, 0.75)], sideglass=[(0.325, 0.553), (0.567, 0.74), (0.758, 0.87)], cpillar='paint',
    head=dict(x0=0.44, x1=0.86, z0=0.84, z1=0.9, slant=0.03, wrap=0.5),
    tail=dict(x0=0.58, x1=0.92, z0=0.92, z1=1.02, wrap=0.7, part='body'),
    grille=dict(z0=0.6, z1=0.82, w=0.38, bars=3, taper=0.05),
    st=dict(lampF=[(0.46, 0.79), (0.98, 0.815), (1.22, 0.905), (1.0, 0.915), (0.46, 0.855)], lampR=[(0.56, 0.87), (1.02, 0.875), (1.24, 0.99), (0.56, 0.96)])))


# --- '90s boxy compact SUV (two-box unibody 4x4 class): 4.25 x 1.79 x 1.63 m, wheelbase 2.58 m, 225/75R15
def suv90_extra(M, S, Sf, lo):
    roof_rails(M, S, Sf, lo)
    if lo:
        return
    # a full-size spare on the tailgate
    spare_tire(M, (0.0, nose(S['_B'], 1.0, 0, True) + 0.15, 1.0), 0.36, 0.22, lo)
    rbox(M, (0, nose(S['_B'], 1.0, 0, True) + 0.02, 1.0), (0.25, 0.25, 0.08), RB, 'trim', 'trunk', seg=(3, 3), e=0.25)


spec('suv90', **derive(zscale(SPECS['suv'], 0.93), L=4.25, W=1.79, wb=2.58, fo=0.78, r=0.36, track=1.47, flare=0.0,
    plan=[(0, 0.94), (0.015, 0.98), (0.04, 1), (0.97, 1), (1, 0.98)], tumble=0.02, rr=0.03, noseb=0.0, tailb=0.0, lean_f=0.0, lean_r=0.0,
    belt=[(0, 0.83), (0.015, 0.92), (0.04, 0.96), (0.25, 0.98), (0.3, 1.0), (0.97, 1.02), (1, 0.98)],
    cabin=dict(a=0.32, r1=0.43, r2=0.95, c=0.99, roof=1.63, roofw=0.88, crown=0.015, rcurve=1.0, wcurve=1.0),
    doors=[(0.36, 0.57), (0.57, 0.76)], sideglass=[(0.33, 0.562), (0.578, 0.75), (0.77, 0.94)], cpillar='paint',
    hood=(0.02, 0.31), head=dict(x0=0.48, x1=0.82, z0=0.8, z1=0.88, wrap=0.05, drl=False, proj=0, housing='chrome'),
    tail=dict(x0=0.66, x1=0.92, z0=0.86, z1=1.0, wrap=0.4, part='body'),
    grille=dict(z0=0.72, z1=0.88, w=0.36, bars=4, surround='trim', bar_m='trim'), intake=None,
    clad=0.48, bumper_m='trim', bumpers=((0.04, 0.62), (0.965, 0.66)), plateR=(0.74, 'trunk'),
    exhaust=[(-0.6, 0.035)], noantenna=True, extra=suv90_extra))


# --- full-size SUV (long-wheelbase body-on-frame class): 5.7 x 2.06 x 1.92 m, wheelbase 3.4 m, 275/55R20
def fullsuv_extra(M, S, Sf, lo):
    roof_rails(M, S, Sf, lo)
    if lo:
        return
    tf, tr = axles(S)
    d = (S['r'] + 0.13) / S['L']
    z = curve(S['sill'], 0.5)
    for sx in M.sides():  # running boards
        girt(M, S, tf + d, tr - d, 0.07, z - 0.035, z + 0.012, 'trim')


FULLSUV = derive(zscale(SPECS['suv'], 1.08), L=5.7, W=2.06, wb=3.4, fo=1.0, r=0.4, track=1.74, flare=0.0,
    plan=[(0, 0.88), (0.02, 0.95), (0.06, 0.99), (0.14, 1), (0.9, 1), (0.98, 0.98), (1, 0.95)], noseb=0.03, lean_f=0.03,
    cabin=dict(a=0.3, r1=0.41, r2=0.95, c=0.99, roof=1.92, roofw=0.86, crown=0.025, rcurve=1.0),
    doors=[(0.33, 0.5), (0.5, 0.66)], sideglass=[(0.3, 0.493), (0.507, 0.65), (0.665, 0.94)], cpillar='trim',
    hood=(0.025, 0.28), head=dict(x0=0.48, x1=0.9, z0=0.98, z1=1.06, wrap=0.35),
    tail=dict(x0=0.7, x1=0.94, z0=1.0, z1=1.25, wrap=0.8, part='body'),
    grille=dict(z0=0.66, z1=1.06, w=0.52, bars=3, surround='chrome', bar_m='chrome'),
    bumper_m='trim', clad=None, rocker='paint', floor=0.62, hip=0.9, seat_t=0.42, rear_t=0.6, extra=fullsuv_extra)
spec('fullsuv', **FULLSUV)


# --- stretch SUV limousine (the full-size SUV with a 3.3 m stretch): 9.0 x 2.06 x 1.92 m, wheelbase 6.7 m
def stretch_extra(M, S, Sf, lo):
    roof_rails(M, S, Sf, lo)
    limo_extra(M, S, Sf, lo)
    if lo:
        return
    # chrome strip along the stretch, roof marker lights
    zz = curve(S['belt'], 0.5) - 0.1
    for sx in M.sides():
        strip(M, S, zz, 0.028, 'chrome', 0.2, 0.86)
    B = S['_B']
    for k in range(5):
        y = y_of(S, 0.4 + k * 0.1)
        rbox(M, (0, y, B.roof.at(0, y)[0].z + 0.01), (0.2, 0.05, 0.03), RU, 'lamp_amber', 'cabin', seg=(3, 2), e=0.4)


spec('stretchsuv', **derive(FULLSUV, L=9.0, wb=6.7, fo=1.0, step=0.3, gstep=0.2,
    plan=[(0, 0.88), (0.012, 0.95), (0.04, 0.99), (0.09, 1), (0.94, 1), (0.99, 0.98), (1, 0.95)],
    cabin=dict(a=0.19, r1=0.26, r2=0.97, c=0.995, roof=1.92, roofw=0.86, crown=0.025, rcurve=1.0),
    doors=[(0.21, 0.315), (0.76, 0.85)], sideglass=[(0.19, 0.31), (0.33, 0.5), (0.51, 0.74), (0.77, 0.84), (0.855, 0.96)],
    hood=(0.016, 0.177), bumpers=((0.03, 0.72), (0.975, 0.75)), seat_t=0.27, rear_t=0.8, extra=stretch_extra))


# --- '70s square-body pickup, regular cab, 8 ft bed (half-ton class): 5.45 x 2.0 x 1.84 m, wheelbase 3.33 m
spec('oldpickup', **derive(zscale(SPECS['pickup'], 0.94), L=5.45, W=2.0, wb=3.33, fo=0.86, r=0.38, track=1.66, flare=0.0,
    plan=[(0, 0.95), (0.015, 0.98), (0.04, 1), (0.98, 1), (1, 0.99)], noseb=0.0, lean_f=0.02, tumble=0.02, rr=0.03,
    belt=[(0, 1.0), (0.012, 1.05), (0.03, 1.07), (0.29, 1.1), (0.31, 1.12), (0.98, 1.14), (1, 1.12)],
    cabin=dict(a=0.31, r1=0.37, r2=0.475, c=0.5, roof=1.84, roofw=0.86, crown=0.015, rcurve=1.0, wcurve=1.0),
    doors=[(0.325, 0.485)], sideglass=[(0.315, 0.48)], bed=(0.51, 0.99),
    hood=(0.02, 0.29), head=dict(round=[(0.72, 0.96, 0.09)], wrap=0.0, housing='chrome'),
    tail=dict(x0=0.86, x1=0.96, z0=0.7, z1=0.95, wrap=1.6, part='body'),
    grille=dict(z0=0.82, z1=1.04, w=0.56, bars=2, surround='chrome', bar_m='chrome'),
    bumper_m='chrome', bumpers=((0.035, 0.68), (0.975, 0.7)), plateF=None, plateR=(0.55, 'bumpR'),
    rear_seat=False, floor=0.58, hip=0.86, seat_t=0.41, exhaust=[(-0.7, 0.035)], noantenna=True, lip=0.0, mirror_m='chrome', handle_m='chrome'))


# --- small cargo van (compact van class): 4.82 x 1.83 x 1.86 m, wheelbase 3.06 m
spec('cargovan', **derive(zscale(SPECS['minivan'], 1.05), L=4.82, W=1.83, wb=3.06, fo=0.86, r=0.33, track=1.56,
    cabin=dict(a=0.25, r1=0.42, r2=0.97, c=0.99, roof=1.86, roofw=0.9, crown=0.03, rcurve=1.0, wcurve=1.6),
    doors=[(0.32, 0.5), (0.5, 0.7)], slide=True, sideglass=[(0.29, 0.493)], cargo=True, cargo_rear=True, cpillar='paint',
    hood=(0.03, 0.24), bumper_m='trim', plateR=(0.5, 'bumpR'), rear_seat=False, extra=None,
    tail=dict(x0=0.86, x1=1.0, z0=0.76, z1=1.06, wrap=1.6, part='body')))


# --- high-roof work van (full-size high-roof van class): 5.98 x 2.06 x 2.72 m, wheelbase 3.75 m
def workvan_extra(M, S, Sf, lo):
    if lo:
        return
    # roof rack with a ladder, rear step
    B = S['_B']
    ya, yb = y_of(S, 0.36), y_of(S, 0.96)
    zz = lambda x, y: B.roof.at(x, y)[0].z
    z = max(zz(0, lerp(ya, yb, k / 4)) for k in range(5)) + 0.07
    for sx in M.sides():
        tube(M, [(0.76, ya, z), (0.76, yb, z)], 0.018, 8, 'steel', 'cabin')
        for k in range(4):
            y = lerp(ya + 0.1, yb - 0.1, k / 3)
            tube(M, [(0.76, y, z), (0.77, y, zz(0.77, y) - 0.005)], 0.016, 6, 'steel', 'cabin')
    for k in range(4):
        y = lerp(ya + 0.1, yb - 0.1, k / 3)
        tube(M, [(0.76, y, z), (-0.76, y, z)], 0.016, 8, 'steel', 'cabin')
    for x in (0.25, -0.15):
        rbox(M, (x, (ya + yb) / 2, z + 0.055), (0.03, yb - ya - 0.2, 0.075), RU, 'lamp_amber', 'cabin', seg=(2, 2), e=0.2)
    for k in range(11):
        y = lerp(ya + 0.2, yb - 0.2, k / 10)
        tube(M, [(0.24, y, z + 0.055), (-0.14, y, z + 0.055)], 0.013, 6, 'steel', 'cabin')
    zs = curve(S['sill'], 1) + 0.01
    rbox(M, (0, nose(B, zs + 0.04, 0, True) + 0.07, zs), (1.0, 0.2, 0.045), RU, 'trim', 'bumpR', seg=(4, 2), e=0.2)


spec('workvan', **derive(zscale(SPECS['minivan'], 1.12), L=5.98, W=2.06, wb=3.75, fo=0.95, r=0.37, track=1.72,
    plan=[(0, 0.86), (0.02, 0.94), (0.06, 0.985), (0.14, 1), (0.995, 1), (1, 0.98)],
    belt=[(0, 0.82), (0.015, 0.92), (0.05, 1.0), (0.12, 1.06), (0.2, 1.12), (0.25, 1.16), (0.6, 1.18), (0.97, 1.2), (1, 1.16)],
    sill=[(0, 0.42), (0.05, 0.36), (0.1, 0.33), (0.9, 0.33), (0.96, 0.38), (1, 0.45)],
    cabin=dict(a=0.18, r1=0.3, r2=0.98, c=0.995, roof=2.72, roofw=0.92, crown=0.025, rcurve=1.0, wcurve=1.3),
    doors=[(0.21, 0.36), (0.42, 0.6)], slide=True, sideglass=[(0.195, 0.355)], cargo=True, cargo_rear=True, cpillar='paint',
    hood=(0.03, 0.17), trunk=(0.997, 1.0), gate=False, tg=True, bumpers=((0.04, 0.68), (0.97, 0.66)), bumper_m='trim',
    head=dict(x0=0.5, x1=0.9, z0=0.9, z1=1.0, wrap=0.45, slant=0.03),
    tail=dict(x0=0.86, x1=1.0, z0=0.82, z1=1.3, wrap=1.6, part='body'),
    grille=dict(z0=0.66, z1=0.92, w=0.44, bars=3, surround='trim'), intake=dict(z0=0.36, z1=0.5, w=0.6),
    plateF=(0.5, 'bumpF'), plateR=(0.54, 'bumpR'), chmsl=False, rear_seat=False,
    floor=0.5, hip=0.88, seat_t=0.29, mirror_k=1.35, extra=workvan_extra,
    st=dict(wtop=0.6, dlo_top=0.58)))


# --- '70 muscle hardtop (mid-size two-door hardtop class): 5.2 x 1.92 x 1.33 m, wheelbase 2.97 m, 255/60R15
def muscle70_extra(M, S, Sf, lo):
    muscle_extra(M, S, Sf, lo)
    if lo:
        return
    z = curve(S['sill'], 0.5)
    for sx in M.sides():
        strip(M, S, z + 0.13, 0.018, 'chrome', 0.2, 0.84)


spec('muscle70', **derive(SPECS['muscle'], L=5.2, W=1.92, wb=2.97, fo=0.96, r=0.35, track=1.55, flare=0.01,
    belt=[(0, 0.72), (0.012, 0.77), (0.03, 0.8), (0.1, 0.82), (0.3, 0.84), (0.36, 0.86), (0.7, 0.88), (0.9, 0.89), (0.985, 0.88), (1, 0.84)],
    sill=[(0, 0.3), (0.05, 0.22), (0.13, 0.17), (0.87, 0.17), (0.95, 0.24), (1, 0.32)],
    plan=[(0, 0.95), (0.015, 0.98), (0.05, 1), (0.95, 1), (0.99, 0.98), (1, 0.96)], tumble=0.05, noseb=0.0, lean_f=0.02, lean_r=0.02,
    cabin=dict(a=0.42, r1=0.55, r2=0.67, c=0.81, roof=1.33, roofw=0.74, crown=0.025, rcurve=1.4),
    doors=[(0.43, 0.66)], sideglass=[(0.42, 0.655), (0.665, 0.75)], cpillar='paint',
    hood=(0.02, 0.4), trunk=(0.82, 0.985), bumpers=((0.03, 0.56), (0.97, 0.62)), bumper_m='chrome',
    head=dict(round=[(0.58, 0.66, 0.07), (0.75, 0.66, 0.07)], wrap=0.0, housing='chrome'),
    tail=dict(x0=0.2, x1=0.8, z0=0.66, z1=0.76, wrap=0.1),
    grille=dict(z0=0.56, z1=0.74, w=0.82, bars=3, surround='chrome', bar_m='chrome'), intake=None,
    roof_m='paint2', stripes=True, plateF=(0.45, 'bumpF'), plateR=(0.5, 'bumpR'), noantenna=True,
    exhaust=[(-0.6, 0.042), (0.6, 0.042)], extra=muscle70_extra))


# --- modern pony car fastback (V8 pony car class): 4.79 x 1.92 x 1.38 m, wheelbase 2.72 m, 275/40R19
def pony_extra(M, S, Sf, lo):
    deck_wing(M, S, lo, t=0.962, hgt=0.035, m='paint')
    if lo:
        return
    B = S['_B']
    for sx in M.sides():  # twin heat extractors on the hood
        for k in range(3):
            y = y_of(S, 0.2 + 0.014 * k)
            ribbon(M, B.top, [(0.2 + 0.075 * i, y - 0.02 * i / 3) for i in range(4)], 0.034, 0.005, -0.004, 'trim', 'hood', both=False)


spec('pony', **derive('muscle', L=4.79, W=1.92, wb=2.72, fo=0.95, r=0.35, track=1.6, flare=0.025, noseb=0.06, lean_f=0.1,
    cabin=dict(a=0.38, r1=0.53, r2=0.63, c=0.9, roof=1.38, roofw=0.72, crown=0.03, rcurve=1.8, wcurve=1.4),
    doors=[(0.4, 0.64)], sideglass=[(0.39, 0.632), (0.645, 0.75)], trunk=(0.9, 0.98),
    head=dict(x0=0.48, x1=0.86, z0=0.62, z1=0.68, slant=0.03, wrap=0.6, proj=3),
    tail=dict(x0=0.28, x1=0.82, z0=0.78, z1=0.86, wrap=0.3, bar=True),
    grille=dict(z0=0.42, z1=0.62, w=0.48, taper=0.06, bars=1, surround='trim', bar_m='trim'), intake=dict(z0=0.24, z1=0.36, w=0.7),
    stripes=False, extra=pony_extra,
    st=dict(lampF=[(0.56, 0.58), (1.02, 0.6), (1.26, 0.7), (1.04, 0.71), (0.58, 0.65)], split=False, grillS='mesh', quarter=0.1)))


# --- front-engine grand tourer 2+2 (luxury GT class): 4.75 x 1.95 x 1.29 m, wheelbase 2.85 m
def gt_extra(M, S, Sf, lo):
    deck_wing(M, S, lo, t=0.955, hgt=0.02, m='paint')
    if lo:
        return
    z = curve(S['sill'], 0.5)
    for sx in M.sides():
        strip(M, S, z + 0.13, 0.014, 'chrome', 0.3, 0.72)


spec('gt', **derive('coupe', L=4.75, W=1.95, wb=2.85, fo=0.92, r=0.35, track=1.66, flare=0.03, noseb=0.1, lean_f=0.35,
    belt=[(0, 0.58), (0.015, 0.66), (0.04, 0.71), (0.1, 0.75), (0.2, 0.78), (0.4, 0.82), (0.5, 0.86), (0.8, 0.92), (0.92, 0.93), (0.97, 0.9), (0.995, 0.84), (1, 0.76)],
    sill=[(0, 0.26), (0.05, 0.18), (0.13, 0.14), (0.87, 0.14), (0.95, 0.2), (1, 0.3)],
    cabin=dict(a=0.42, r1=0.56, r2=0.65, c=0.88, roof=1.29, roofw=0.68, crown=0.03, rcurve=1.8, wcurve=1.4),
    doors=[(0.44, 0.68)], sideglass=[(0.43, 0.672), (0.682, 0.78)], hood=(0.02, 0.41), trunk=(0.885, 0.98),
    head=dict(x0=0.5, x1=0.85, z0=0.6, z1=0.66, slant=0.03, wrap=0.6, proj=3),
    tail=dict(x0=0.5, x1=0.88, z0=0.78, z1=0.84, wrap=0.6, bar=True),
    grille=dict(z0=0.38, z1=0.56, w=0.34, taper=0.06, bars=5, surround='chrome', bar_m='chrome'), intake=dict(z0=0.22, z1=0.32, w=0.66),
    exhaust=[(-0.55, 0.045), (-0.42, 0.045), (0.42, 0.045), (0.55, 0.045)], floor=0.2, hip=0.4, recline=22, extra=gt_extra,
    st=dict(lampF=[(0.52, 0.555), (0.96, 0.585), (1.28, 0.7), (1.08, 0.7), (0.56, 0.63)], lampR=[(0.44, 0.715), (0.98, 0.735), (1.16, 0.83), (0.44, 0.795)], grillS='mesh', chrome=True, barw=0.012,
            vents=[([(0.375, 0.42), (0.415, 0.42), (0.425, 0.6), (0.378, 0.6)], 'body')], quarter=0.12)))


# --- '60s British-style roadster: 3.96 x 1.52 x 1.2 m, wheelbase 2.29 m, wire wheels, open top
def vroad_extra(M, S, Sf, lo):
    roadster_extra(M, S, Sf, lo)
    if lo:
        return
    # chrome luggage rack on the boot
    B = S['_B']
    y = y_of(S, 0.87)
    h = lambda y_, x=0.0: B.H(x, y_)
    z = h(y) + 0.045
    for sx in M.sides():
        tube(M, [(0.33, y - 0.2, h(y - 0.2, 0.33) - 0.003), (0.33, y - 0.17, z), (0.33, y + 0.16, z), (0.33, y + 0.19, h(y + 0.19, 0.33) - 0.003)], 0.008, 7, 'chrome', 'trunk')
    for k in range(5):
        yy = y - 0.15 + k * 0.075
        tube(M, [(0.33, yy, z), (-0.33, yy, z)], 0.006, 6, 'chrome', 'trunk')


spec('vroadster', **derive('convertible', L=3.96, W=1.52, wb=2.29, fo=0.72, r=0.3, track=1.27, flare=0.035,
    belt=[(0, 0.52), (0.015, 0.6), (0.05, 0.66), (0.12, 0.72), (0.3, 0.76), (0.45, 0.78), (0.7, 0.8), (0.9, 0.8), (0.97, 0.77), (0.995, 0.7), (1, 0.62)],
    sill=[(0, 0.26), (0.05, 0.2), (0.13, 0.17), (0.87, 0.17), (0.95, 0.22), (1, 0.3)],
    plan=[(0, 0.7), (0.03, 0.86), (0.1, 0.96), (0.25, 1), (0.5, 0.96), (0.78, 1), (0.95, 0.95), (1, 0.8)],
    cabin=dict(a=0.46, r1=0.53, r2=0.6, c=0.76, roof=1.2, roofw=0.72, crown=0.01, wcurve=1.2),
    doors=[(0.47, 0.66)], hood=(0.02, 0.44), trunk=(0.78, 0.97), bumpers=((0.03, 0.46), (0.97, 0.5)), bumper_m='chrome',
    head=dict(round=[(0.58, 0.58, 0.075)], wrap=0.3, housing='chrome'),
    tail=dict(x0=0.55, x1=0.78, z0=0.6, z1=0.66, wrap=0.3),
    grille=dict(z0=0.36, z1=0.52, w=0.2, bars=4, surround='chrome', bar_m='chrome'), intake=None,
    plateF=None, plateR=(0.44, 'bumpR'), exhaust=[(-0.4, 0.03)], floor=0.22, hip=0.38, seat_x=0.33, extra=vroad_extra))


# --- rally hatch (turbo all-wheel-drive hatch, rally build): 4.42 x 1.82 x 1.5 m, wheelbase 2.67 m, gravel tyres
def rally_extra(M, S, Sf, lo):
    roof_wing(M, S, lo, drop=0.0)
    mud_flaps(M, S, lo)
    if lo:
        return
    scoop(M, S, Sf, 0.2, 0.5, 0.06)
    # livery band along the doors, roof vent, light pod on the bonnet
    zz = curve(S['sill'], 0.5) + 0.22
    for i, (d0, d1) in enumerate(S['doors']):
        proj_panel(M, S, Sf, d0 + 0.004, d1 - 0.004, zz, zz + 0.3, 'decal3', lambda sx, i=i: ('doorL' if sx > 0 else 'doorR') + ('' if i == 0 else '2'),
                   uv=(UV_RALLY[0] + 0.5 * i, UV_RALLY[1], UV_RALLY[0] + 0.5 * (i + 1), UV_RALLY[3]), off=0.007)
    B, C = S['_B'], S['cabin']
    y = y_of(S, C['r1'] + 0.05)
    rbox(M, (0, y, B.roof.at(0, y)[0].z + 0.022), (0.3, 0.24, 0.06), RU, 'trim', 'cabin', seg=(3, 3), e=0.4)
    y = y_of(S, 0.05)
    z = B.H(0, y) + 0.075
    rbox(M, (0, y + 0.06, z), (1.06, 0.13, 0.14), RF, 'trim', 'hood', seg=(6, 3), e=0.4)
    for sx in M.sides():
        for x in (0.135, 0.39):
            spin(M, (x, y - 0.03, z + 0.005), (0, -1, 0), [(-0.03, 0.082), (0.012, 0.084), (0.018, 0.076)], 18, ['trim', 'chrome'], 'hood')
            spin(M, (x, y - 0.03, z + 0.005), (0, -1, 0), [(0.012, 0.078), (0.024, 0.044), (0.028, 0)], 18, ['lamp_head'] * 2, 'hood')


spec('rally', **derive('hatch', L=4.42, W=1.82, wb=2.67, fo=0.92, r=0.33, track=1.6, flare=0.04,
    cabin=dict(a=0.31, r1=0.48, r2=0.85, c=0.985, roof=1.5, roofw=0.79, crown=0.035, rcurve=1.2),
    sill=[(0, 0.37), (0.06, 0.28), (0.14, 0.22), (0.86, 0.22), (0.94, 0.31), (1, 0.44)],
    intake=dict(z0=0.3, z1=0.52, w=0.66, fog=(0.68, 0.4)), exhaust=[(-0.55, 0.05)], lip=0.03, rocker='trim',
    seat_t=0.5, rear_t=0.68, extra=rally_extra))


# --- '90s rear-drive drift coupe (small rear-drive coupe class): 4.52 x 1.7 x 1.29 m, wheelbase 2.48 m, pop-up lamps
def drift_extra(M, S, Sf, lo):
    deck_wing(M, S, lo, t=0.95, hgt=0.17)
    if lo:
        return
    B = S['_B']
    z = B.knots(0)[5][1]
    for sx in M.sides():
        # the pop-up lamp lids (shut)
        y0, y1 = y_of(S, 0.05), y_of(S, 0.092)
        ribbon(M, B.top, dense([(0.4, y0 + 0.01), (0.66, y0 + 0.05), (0.65, y1 + 0.05), (0.4, y1 + 0.02)], 0.09, True), 0.007, 0.0015, -0.003, 'trim', 'hood', closed=True, both=False)
        girdle(M, B, B.X.max() * 0.92, z + 0.06, sec_box(-0.1, 0.045, z - 0.012, z + 0.008, 0.007), 'trim', 'bumpF')
    yF = nose(B, 0.3, 0.35)
    rbox(M, (0.35, yF - 0.035, 0.3), (0.018, 0.1, 0.1), RF, 'lamp_tail', 'bumpF', seg=(2, 3), e=0.4)


spec('drift', **derive('coupe', L=4.52, W=1.7, wb=2.48, fo=0.92, r=0.32, track=1.47, flare=0.02, noseb=0.08, lean_f=0.4,
    belt=[(0, 0.5), (0.015, 0.58), (0.05, 0.63), (0.15, 0.68), (0.3, 0.74), (0.4, 0.78), (0.6, 0.82), (0.85, 0.85), (0.96, 0.84), (0.99, 0.8), (1, 0.74)],
    sill=[(0, 0.24), (0.05, 0.16), (0.13, 0.12), (0.87, 0.12), (0.95, 0.18), (1, 0.28)],
    cabin=dict(a=0.38, r1=0.53, r2=0.66, c=0.85, roof=1.29, roofw=0.74, crown=0.025, rcurve=1.5, wcurve=1.3),
    doors=[(0.41, 0.65)], sideglass=[(0.4, 0.645), (0.655, 0.78)], hood=(0.02, 0.37), trunk=(0.855, 0.98),
    head=dict(x0=0.5, x1=0.84, z0=0.5, z1=0.54, slant=0.0, wrap=0.5, proj=0, drl=False),
    tail=dict(x0=0.2, x1=0.86, z0=0.7, z1=0.78, wrap=0.4),
    grille=None, intake=dict(z0=0.22, z1=0.36, w=0.6), plateF=(0.38, 'bumpF'), exhaust=[(-0.55, 0.05)],
    floor=0.2, hip=0.42, seat_t=0.5, rear_t=0.7, rear_seat=True, extra=drift_extra))


# --- lowrider ('64 full-size hardtop on hydraulics, laid out): 5.35 x 2.0 x 1.3 m, wheelbase 3.02 m, 13 in wires
def lowrider_extra(M, S, Sf, lo):
    yacht_extra(M, S, Sf, lo)
    if lo:
        return
    # chrome continental kit on the back, a chrome side spear
    B = S['_B']
    yb = nose(B, 0.55, 0, True)
    spare_tire(M, (0.0, yb + 0.21, 0.55), 0.32, 0.2, lo, part='bumpR')
    spin(M, (0, yb + 0.21, 0.55), (0, 1, 0), [(-0.26, 0.17), (-0.101, 0.2), (-0.101, 0.335), (0.06, 0.336), (0.075, 0.322)], 32, ['chrome'] * 4, 'bumpR')
    zz = curve(S['belt'], 0.5) - 0.2
    for sx in M.sides():
        strip(M, S, zz, 0.024, 'chrome', 0.04, 0.97)


spec('lowrider', **derive(lift(SPECS['landyacht'], -0.1), L=5.35, W=2.0, wb=3.02, fo=1.0, r=0.3, track=1.5, flare=0.0, arch_gap=0.04,
    cabin=dict(a=0.38, r1=0.48, r2=0.66, c=0.78, roof=1.3, roofw=0.8, crown=0.02, rcurve=1.2),
    doors=[(0.4, 0.62)], sideglass=[(0.39, 0.615), (0.625, 0.73)], cpillar='paint', roof_m='paint2', belt_m='chrome',
    bumper_m='chrome', stripes=False, two_tone=False, extra=lowrider_extra))


# --- donk ('75 full-size on 26 in wheels, lifted): 5.6 x 2.03 x 1.85 m, wheelbase 3.1 m
def donk_extra(M, S, Sf, lo):
    if lo:
        return
    zz = curve(S['belt'], 0.5) - 0.18
    for sx in M.sides():
        strip(M, S, zz, 0.03, 'chrome', 0.04, 0.97)
        # long coil-over struts you can see under the body
        for ta in axles(S):
            y = y_of(S, ta)
            zt = curve(S['sill'], 0.5) + 0.1
            tube(M, [(0.5, y, S['r'] - 0.02), (0.5, y + 0.05, zt)], 0.018, 8, 'chrome', 'body')
            for k in range(6):
                z = lerp(S['r'] + 0.06, zt - 0.03, k / 5)
                spin(M, (0.5, y + 0.05 * (z - S['r']) / (zt - S['r']), z), (0, 0, 1), [(-0.012, 0.036), (0, 0.046), (0.012, 0.036)], 10, ['lamp_tail'] * 2, 'body')


spec('donk', **derive(lift(SPECS['landyacht'], 0.36), L=5.6, wb=3.1, fo=1.05, r=0.47, track=1.66, arch_gap=0.06,
    cabin=dict(a=0.35, r1=0.47, r2=0.66, c=0.8, roof=1.42 + 0.36, roofw=0.8, crown=0.02, rcurve=1.2),
    doors=[(0.37, 0.55), (0.55, 0.72)], sideglass=[(0.34, 0.545), (0.56, 0.71), (0.72, 0.77)],
    floor=0.6, hip=0.88, seat_t=0.46, rear_t=0.65, extra=donk_extra))


# ================================================================ trucks on cab_truck (a lofted cab + a body)
def deck(M, x0, x1, y0, y1, z0, z1, part, lo, m='wood', edge='steel'):
    slab(M, x0, x1, y0, y1, z0, z1, m, part)
    if not lo:
        for sx in (x0, x1):
            slab(M, sx - 0.03, sx + 0.03, y0 - 0.003, y1 + 0.003, z0 - 0.06, z1 + 0.005, edge, part, caps=(True, True))  # (its ends clear of the deck's)


def tail_lamps(M, yR, z, part='cargo', x=0.95):
    for sx in (1, -1):
        box(M, (sx * x, yR + 0.02, z), (0.24, 0.04, 0.12), RB, 'lamp_tail', part)
    return {'lamp_tail_L': (x, yR + 0.04, z), 'lamp_tail_R': (-x, yR + 0.04, z)}


def stake_body(M, S, total, yc, yR, lo):
    """12 ft stake bed: a steel-edged wooden deck with removable stake racks"""
    W = 2.36
    y0 = yc + 0.12
    chassis(M, S, yc - 0.3, yR - 0.05, lo)
    zf = 1.02
    deck(M, -W / 2, W / 2, y0, yR, zf - 0.08, zf, 'cargo', lo)
    zt = zf + 0.95
    # headache rack against the cab
    slab(M, -W / 2 + 0.05, W / 2 - 0.05, y0, y0 + 0.06, zf, zt + 0.1, 'trim' if lo else 'steel', 'cargo')
    for sx in (1, -1):
        if lo:
            slab(M, sx * W / 2 - 0.03, sx * W / 2 + 0.03, y0 + 0.1, yR - 0.05, zf, zt, 'wood', 'cargo')
            continue
        # stakes and three boards per side
        n = 6
        for k in range(n + 1):
            y = y0 + 0.12 + (yR - y0 - 0.2) * k / n
            slab(M, sx * (W / 2 - 0.02) - 0.03, sx * (W / 2 - 0.02) + 0.03, y - 0.04, y + 0.04, zf - 0.1, zt, 'steel', 'cargo')
        for z in (zf + 0.18, zf + 0.5, zf + 0.82):
            slab(M, sx * (W / 2 - 0.02) - 0.015, sx * (W / 2 - 0.02) + 0.015, y0 + 0.1, yR - 0.05, z, z + 0.16, 'wood', 'cargo', caps=(False, False))
    if not lo:
        for k in range(4):  # the back: a gate of boards
            slab(M, -W / 2 + 0.05, W / 2 - 0.05, yR - 0.06, yR - 0.03, zf + 0.18 + k * 0.2, zf + 0.32 + k * 0.2, 'wood', 'cargo')
        panel(M, (0, yR + 0.004, 0.72), RB, 0.305, 0.152, 'plate', 'cargo', uv=(0.0, 0.0, 0.5, 0.25))
        side_markers(M, W / 2 + 0.005, (y0 + 0.3, yR - 0.2), zf - 0.04, 'cargo')
    return tail_lamps(M, yR, 0.9)


def flatbed_body(M, S, total, yc, yR, lo):
    """a 9 ft steel flatbed with a headache rack and side rails (farm 1-ton), a couple of hay bales strapped on"""
    W = 2.24
    y0 = yc + 0.1
    chassis(M, S, yc - 0.3, yR - 0.05, lo, fuel=False)
    zf = 0.98
    deck(M, -W / 2, W / 2, y0, yR, zf - 0.1, zf, 'cargo', lo, m='steel', edge='trim')
    rack = 'trim' if lo else 'steel'
    slab(M, -W / 2 + 0.04, W / 2 - 0.04, y0, y0 + 0.05, zf, zf + 0.85, 'trim', 'cargo')
    if not lo:
        for k in range(5):
            x = -W / 2 + 0.2 + k * (W - 0.4) / 4
            slab(M, x - 0.02, x + 0.02, y0 - 0.01, y0 + 0.06, zf + 0.85, zf + 0.92, rack, 'cargo')
        for sx in (1, -1):
            slab(M, sx * (W / 2 - 0.04) - 0.025, sx * (W / 2 - 0.04) + 0.025, y0 + 0.1, yR - 0.05, zf + 0.3, zf + 0.34, rack, 'cargo')
            for k in range(4):
                y = y0 + 0.2 + (yR - y0 - 0.3) * k / 3
                slab(M, sx * (W / 2 - 0.04) - 0.02, sx * (W / 2 - 0.04) + 0.02, y - 0.02, y + 0.02, zf, zf + 0.34, rack, 'cargo')
        # round bales? small square bales: two strapped on
        for k, y in enumerate((y0 + 0.6, y0 + 1.5)):
            rbox(M, (0.3 * (1 if k else -1), y, zf + 0.2), (1.0, 0.45, 0.38), RU, 'canvas', 'cargo', seg=(2, 2), e=0.15)
        panel(M, (0, yR + 0.004, 0.75), RB, 0.305, 0.152, 'plate', 'cargo', uv=(0.0, 0.0, 0.5, 0.25))
    return tail_lamps(M, yR, 0.86, x=0.9)


def dump_body(M, S, total, yc, yR, lo):
    """a 16 ft steel dump body with a cab shield and a hydraulic ram"""
    W = 2.44
    y0 = yc + 0.25
    chassis(M, S, yc - 0.6, yR - 0.1, lo, fuel=False)
    zb, zt = 1.25, 2.55
    seg = 1 if lo else 2
    # the tub: tapered sides (wider at the top), a sloped front with the cab shield over the cab
    shell(M, W, zb, zt, y0 + 0.2, yR, 0.05, seg, 'paint2', 'cargo', rb=0.05, caps=(True, False), mats={'bottom': 'trim'})
    slab(M, -W / 2, W / 2, y0, y0 + 0.2, zb + 0.2, zt + 0.15, 'paint2', 'cargo', r=0.04 if not lo else 0, seg=1)
    slab(M, -W / 2 + 0.1, W / 2 - 0.1, y0 - 1.0, y0 + 0.05, zt + 0.1, zt + 0.16, 'paint2', 'cargo')  # cab shield
    # inside floor and the tailgate
    if not lo:
        M.face([M.vert((W / 2 - 0.05, y0 + 0.2, zb + 0.06)), M.vert((-W / 2 + 0.05, y0 + 0.2, zb + 0.06)), M.vert((-W / 2 + 0.05, yR, zb + 0.06)), M.vert((W / 2 - 0.05, yR, zb + 0.06))], 'steel', 'cargo')
        for sx in (1, -1):  # side ribs and top rail
            for k in range(6):
                y = y0 + 0.4 + (yR - y0 - 0.5) * k / 5
                slab(M, sx * (W / 2) - 0.025, sx * (W / 2) + 0.025, y - 0.04, y + 0.04, zb, zt, 'paint2', 'cargo')
            slab(M, sx * W / 2 - 0.04, sx * W / 2 + 0.04, y0, yR, zt - 0.08, zt + 0.02, 'paint2', 'cargo')
            decal(M, (sx * (W / 2 + 0.03), (y0 + yR) / 2, (zb + zt) / 2 + 0.1), RX(sx), 2.4, 0.4, 'cargo', UV_AGG, m='decal3')
        cyl(M, (0, y0 + 0.4, 1.0), (0, y0 + 0.6, zb), 0.12, 10, 'chrome', 'cargo')  # ram
        panel(M, (0, yR + 0.08, 1.05), RB, W - 0.3, 0.25, 'decal3', 'cargo', uv=UV_CHEVRON)
    slab(M, -W / 2, W / 2, yR - 0.06, yR, zb + 0.05, zt, 'paint2', 'cargo')  # tailgate
    if not lo:
        for sx in (1, -1):
            box(M, (sx * 1.0, yR - 0.05, 0.6), (0.6, 0.02, 0.7), RB, 'rubber', 'cargo')
    slab(M, -W / 2 + 0.1, W / 2 - 0.1, yR, yR + 0.15, 0.85, 1.0, 'trim', 'cargo')
    return tail_lamps(M, yR + 0.1, 0.92)


def mixer_body(M, S, total, yc, yR, lo):
    """a 10 yd concrete mixer: the drum on two pedestals, its chute and the water tank"""
    W = 2.44
    y0 = yc + 0.15
    chassis(M, S, yc - 0.6, yR - 0.1, lo, fuel=False)
    n = 10 if lo else 20
    # the drum: a lathe along y, tilted up toward the back
    prof = [(0.0, 0.35), (0.5, 0.95), (1.4, 1.18), (2.6, 1.18), (3.6, 0.9), (4.4, 0.55), (4.7, 0.4)]
    a = math.radians(14)
    c0 = V3((0, y0 + 0.25, 1.95))
    ax, up = V3((0, math.cos(a), math.sin(a))), V3((0, -math.sin(a), math.cos(a)))
    rings = []
    for yy, rr in prof:
        rings.append([M.vert(c0 + ax * yy + V3((1, 0, 0)) * math.cos(2 * math.pi * k / n) * rr + up * math.sin(2 * math.pi * k / n) * rr) for k in range(n)])
    for i, (A, B) in enumerate(zip(rings, rings[1:])):
        for k in range(n):
            k2 = (k + 1) % n
            # alternating stripe bands (paint2 / paint) round the drum
            m = 'paint2' if i in (1, 3) else 'paint'
            M.quad(A[k], B[k], B[k2], A[k2], m, 'cargo')
    disk(M, rings[0], c0, 'paint', 'cargo', flip=True)
    disk(M, rings[-1], c0 + ax * prof[-1][0], 'trim', 'cargo')
    if not lo:
        # the company band on the fat middle, spiral fins hinted by two rings
        for sx in (1, -1):
            pc = c0 + ax * 2.0 + V3((sx * 1.19, 0, 0))
            Rr = (V3((0, sx * math.cos(a), sx * math.sin(a))), up, V3((sx, 0, 0)))
            panel(M, pc, Rr, 1.9, 0.5, 'decal3', 'cargo', uv=UV_MIX)
        # pedestals, the rear hopper and chute, the ladder, the water tank
        slab(M, -0.6, 0.6, y0 + 0.2, y0 + 0.5, 1.1, 1.75, 'trim', 'cargo')
        slab(M, -0.5, 0.5, yR - 0.9, yR - 0.6, 1.1, 2.6, 'trim', 'cargo')
        tip = c0 + ax * 4.7
        rbox(M, tip + V3((0, 0.25, 0.25)), (0.8, 0.5, 0.5), RU, 'steel', 'cargo', seg=(2, 2), e=0.2)
        Rc = (V3((1, 0, 0)), V3((0, math.cos(-0.5), math.sin(-0.5))), V3((0, -math.sin(-0.5), math.cos(-0.5))))
        box(M, tip + V3((0, 0.75, -0.35)), (0.4, 1.2, 0.08), Rc, 'steel', 'cargo')
        for x in (0.75, 0.45):
            cyl(M, (x, yR - 0.1, 0.9), (x, yR - 0.4, 3.0), 0.02, 4, 'steel', 'cargo')
        cyl(M, (0, y0 + 0.05, 2.2), (0, y0 + 0.05, 3.05), 0.35, 12, 'steel', 'cargo')
        panel(M, (0, yR + 0.004, 0.75), RB, 0.305, 0.152, 'plate', 'cargo', uv=(0.0, 0.0, 0.5, 0.25))
        for sx in (1, -1):
            box(M, (sx * 1.0, yR - 0.05, 0.6), (0.6, 0.02, 0.7), RB, 'rubber', 'cargo')
            slab(M, sx * 1.15 - 0.03, sx * 1.15 + 0.03, y0, yR - 0.2, 0.9, 1.0, 'trim', 'cargo')  # fenders
    slab(M, -W / 2 + 0.1, W / 2 - 0.1, yR - 0.1, yR, 0.8, 0.95, 'trim', 'cargo')
    return tail_lamps(M, yR, 0.88)


def bucket_body(M, S, total, yc, yR, lo):
    """utility service body (compartments both sides) with an insulated aerial boom and a bucket, folded for the road"""
    W = 2.36
    y0 = yc + 0.12
    chassis(M, S, yc - 0.3, yR - 0.05, lo, fuel=False)
    zb, zt = 0.62, 1.55
    for sx in (1, -1):
        xa, xb = sorted((sx * W / 2, sx * (W / 2 - 0.52)))
        slab(M, xa, xb, y0, yR, zb, zt, 'paint2', 'cargo', r=0.03 if not lo else 0, seg=1)
        if not lo:
            for k in range(3):
                yy0 = y0 + 0.08 + k * (yR - y0 - 0.1) / 3
                yy1 = yy0 + (yR - y0 - 0.1) / 3 - 0.08
                panel(M, (sx * (W / 2 + 0.003), (yy0 + yy1) / 2, (zb + zt) / 2), RX(sx), yy1 - yy0, zt - zb - 0.15, 'steel', 'cargo')
                box(M, (sx * (W / 2 + 0.012), (yy0 + yy1) / 2, zt - 0.2), (0.14, 0.04, 0.02), RX(sx), 'chrome', 'cargo')
    slab(M, -W / 2 + 0.52, W / 2 - 0.52, y0, yR, 1.0, 1.06, 'steel' if not lo else 'trim', 'cargo')
    # turntable at the back, boom forward over the cab, the bucket hanging behind
    yt = yR - 0.6
    cyl(M, (0, yt, 1.06), (0, yt, 1.55), 0.35 if not lo else 0.3, 12 if not lo else 6, 'paint2', 'cargo')
    a = math.radians(-6)
    Rb = (V3((1, 0, 0)), V3((0, -math.cos(a), math.sin(a))), V3((0, math.sin(a), math.cos(a))))
    bl = yt - (yc - 0.9)
    box(M, (0, yt - bl / 2, 1.85), (0.32, bl, 0.3), Rb, 'paint2', 'cargo')  # lower boom (yellow-white)
    box(M, (0, yt - bl / 2 + 0.1, 2.12), (0.22, bl - 0.4, 0.22), Rb, 'steel', 'cargo')  # upper boom (fibreglass)
    cyl(M, (0, yt, 1.55), (0, yt - 0.3, 1.8), 0.15, 8, 'trim', 'cargo')
    # the bucket: a fibreglass box on the back of the boom, at the rear
    rbox(M, (0, yR - 0.05, 1.95), (0.7, 0.7, 1.0), RU, 'implement', 'cargo', seg=(2, 2), e=0.15)
    if not lo:
        box(M, (0, yc - 0.9, 2.0), (0.6, 0.1, 0.5), RS, 'trim', 'cargo')  # boom rest over the cab
        for sx in (1, -1):  # outriggers
            slab(M, sx * 1.1 - 0.1, sx * 1.1 + 0.1, yR - 0.35, yR - 0.15, 0.3, 0.95, 'trim', 'cargo')
            decal(M, (sx * (W / 2 + 0.006), (y0 + yR) / 2, zt - 0.12), RX(sx), yR - y0 - 0.3, 0.22, 'cargo', UV_POWER, m='decal3')
        panel(M, (0, yR + 0.004, 0.75), RB, 0.305, 0.152, 'plate', 'cargo', uv=(0.0, 0.0, 0.5, 0.25))
        panel(M, (0, yR + 0.004, 1.1), RB, W - 1.2, 0.3, 'decal3', 'cargo', uv=UV_CHEVRON)
        z = S['cabin']['roof'] + 0.035
        rbox(M, (0, yc - 0.8, z + 0.04), (1.1, 0.08, 0.25), RF, 'lamp_amber', 'cargo', seg=(5, 2), e=0.3)
    return tail_lamps(M, yR, 0.88)


def rollback_body(M, S, total, yc, yR, lo):
    """a 21 ft rollback car carrier: a steel deck sloping slightly back, winch, wheel lift"""
    W = 2.44
    y0 = yc + 0.12
    chassis(M, S, yc - 0.3, yR - 0.05, lo, fuel=False)
    a = math.radians(2.0)
    zf0, zf1 = 1.2, 1.2 - math.tan(a) * (yR - y0)
    # the deck: a slab tilted a touch, its edge rails, the headboard at the front
    pts = [(-W / 2, y0, zf0), (W / 2, y0, zf0), (W / 2, yR, zf1), (-W / 2, yR, zf1)]
    v = [M.vert(p) for p in pts]
    vb = [M.vert((x, y, z - 0.12)) for x, y, z in pts]
    M.face(v, 'steel' if not lo else 'trim', 'cargo')
    M.face(vb[::-1], 'trim', 'cargo')
    for k in range(4):
        k2 = (k + 1) % 4
        M.quad(vb[k], vb[k2], v[k2], v[k], 'paint2', 'cargo')
    slab(M, -W / 2, W / 2, y0, y0 + 0.08, zf0, zf0 + 1.1, 'paint2', 'cargo')
    if not lo:
        for sx in (1, -1):
            tube(M, [(sx * (W / 2 - 0.03), y0 + 0.1, zf0 + 0.06), (sx * (W / 2 - 0.03), yR - 0.1, zf1 + 0.06)], 0.035, 6, 'paint2', 'cargo')
        rbox(M, (0, y0 + 0.35, zf0 + 0.15), (0.5, 0.3, 0.25), RU, 'trim', 'cargo', seg=(2, 2))  # winch
        for k in range(8):  # light panel on the headboard
            panel(M, (-0.84 + k * 0.24, y0 - 0.004, zf0 + 0.95), RF, 0.12, 0.06, 'lamp_amber', 'cargo')
        panel(M, (0, yR + 0.004, zf1 - 0.06), RB, W - 0.2, 0.1, 'decal', 'cargo', uv=(0.75, 0.25, 1.0, 0.5))
        slab(M, -0.9, 0.9, yR - 0.095, yR + 0.25, 0.4, 0.55, 'decal', 'cargo')  # (its front clear of the chassis' rear member)
        panel(M, (0, yR + 0.004, 0.75), RB, 0.305, 0.152, 'plate', 'cargo', uv=(0.0, 0.0, 0.5, 0.25))
    return tail_lamps(M, yR, 0.88)


def kei_body(M, S, total, yc, yR, lo):
    """the kei truck's drop-side bed: low steel deck, hinged side and tail flaps, a little cab guard"""
    W = 1.46
    y0 = yc + 0.03
    zf = 0.66
    slab(M, -W / 2, W / 2, y0, yR, zf - 0.06, zf, 'trim', 'cargo')
    for sx in (1, -1):
        slab(M, sx * W / 2 - 0.02, sx * W / 2 + 0.02, y0 + 0.02, yR, zf, zf + 0.3, 'paint', 'cargo')
    slab(M, -W / 2, W / 2, yR - 0.04, yR, zf, zf + 0.3, 'paint', 'cargo')
    slab(M, -W / 2, W / 2, y0, y0 + 0.04, zf, zf + 0.55, 'paint', 'cargo')
    if not lo:
        M.face([M.vert((W / 2 - 0.03, y0, zf + 0.002)), M.vert((-W / 2 + 0.03, y0, zf + 0.002)), M.vert((-W / 2 + 0.03, yR, zf + 0.002)), M.vert((W / 2 - 0.03, yR, zf + 0.002))], 'steel', 'cargo')
        for k in range(5):  # cab guard bars
            x = -0.5 + k * 0.25
            slab(M, x - 0.015, x + 0.015, y0 - 0.01, y0 + 0.02, zf + 0.55, S['cabin']['roof'] - 0.05, 'trim', 'cargo')
        slab(M, -W / 2 + 0.05, W / 2 - 0.05, y0 - 0.01, y0 + 0.02, S['cabin']['roof'] - 0.08, S['cabin']['roof'] - 0.02, 'trim', 'cargo')
        panel(M, (0, yR + 0.004, 0.45), RB, 0.305, 0.152, 'plate', 'cargo', uv=(0.0, 0.0, 0.5, 0.25))
        for sx in (1, -1):
            slab(M, sx * 0.25 - 0.03, sx * 0.25 + 0.03, y0, yR, 0.4, zf - 0.06, 'trim', 'cargo')  # frame
    for sx in (1, -1):
        box(M, (sx * 0.6, yR + 0.02, 0.5), (0.16, 0.04, 0.12), RB, 'lamp_tail', 'cargo')
    return {'lamp_tail_L': (0.6, yR + 0.04, 0.5), 'lamp_tail_R': (-0.6, yR + 0.04, 0.5)}


def bus_box(M, S, total, yc, yR, lo, W, zt, y0, wins, color='paint', band=None, door_y=None, roof_bits=None):
    """a cutaway bus body: a box with a window band, an entry door on the right, rear lamps"""
    chassis(M, S, yc - 0.3, yR - 0.3, lo, fuel=False)
    seg = 1 if lo else 3
    shell(M, W, 0.72, zt, y0, yR, 0.12, seg, color, 'cargo', rb=0.03, mats={'bottom': 'trim'})
    zw0, zw1 = 1.45, zt - 0.32
    for sx in (1, -1):
        window_band(M, sx, W / 2 + 0.003, y0 + 0.3, yR - 0.35, zw0, zw1, wins, 'cargo', lo)
        if band:
            decal(M, (sx * (W / 2 + 0.005), (y0 + yR) / 2, 1.12), RX(sx), yR - y0 - 0.5, 0.42, 'cargo', band, m='decal3')
        if not lo:
            for y in (y0 + 0.15, yR - 0.15):
                box(M, (sx * (W / 2 + 0.01), y, zt - 0.12), (0.1, 0.05, 0.03), RX(sx), 'lamp_amber' if y < yR - 1 else 'lamp_tail', 'cargo')
    # entry door (right side, behind the cab)
    dy = door_y if door_y is not None else y0 + 0.55
    # (3 mm layers: the windows and their frames, the side band, the door, its glass, its centre post)
    panel(M, (-(W / 2 + 0.012), dy, (0.8 + zt - 0.2) / 2), RX(-1), 0.85, zt - 1.0, 'glass', 'cargo')
    if not lo:
        panel(M, (-(W / 2 + 0.009), dy, (0.8 + zt - 0.2) / 2), RX(-1), 0.95, zt - 0.9, 'trim', 'cargo')
        panel(M, (-(W / 2 + 0.015), dy, (0.8 + zt - 0.2) / 2), RX(-1), 0.04, zt - 1.0, 'trim', 'cargo')
        # rear: a window, the lamps, the bumper
        panel(M, (0, yR + 0.004, zt - 0.6), RB, W - 0.5, 0.6, 'glass', 'cargo')
        panel(M, (0, yR + 0.004, 0.95), RB, 0.305, 0.152, 'plate', 'cargo', uv=(0.0, 0.0, 0.5, 0.25))
        for x in (-0.3, 0, 0.3):
            box(M, (x, yR + 0.01, zt - 0.08), (0.1, 0.02, 0.04), RB, 'lamp_tail', 'cargo')
        # interior seen through the windows: rows of seats
        n = int((yR - y0 - 1.3) / 0.8)
        for k in range(n):
            y = y0 + 1.1 + k * 0.8
            for sx in (1, -1):
                box(M, (sx * 0.62, y, 1.2), (0.85, 0.45, 0.1), RU, 'interior', 'cargo')
                box(M, (sx * 0.62, y + 0.22, 1.5), (0.85, 0.08, 0.55), RU, 'interior', 'cargo')
        if roof_bits:
            roof_bits()
    for sx in (1, -1):
        box(M, (sx * 0.95, yR + 0.02, 1.05), (0.22, 0.04, 0.3), RB, 'lamp_tail', 'cargo')
    slab(M, -W / 2 + 0.1, W / 2 - 0.1, yR, yR + 0.12, 0.62, 0.74, 'trim', 'cargo')
    return {'lamp_tail_L': (0.95, yR + 0.04, 1.05), 'lamp_tail_R': (-0.95, yR + 0.04, 1.05)}


def shuttle_body(M, S, total, yc, yR, lo):
    """airport shuttle: a 14-passenger cutaway bus, white with the airport band, luggage rack at the back"""
    W = 2.36
    out = bus_box(M, S, total, yc, yR, lo, W, 2.85, yc - 0.15, 4, 'paint2', UV_SHUTTLE)
    if not lo:
        slab(M, -W / 2 + 0.2, W / 2 - 0.2, yR + 0.05, yR + 0.55, 0.65, 0.7, 'steel', 'cargo')
        for sx in (1, -1):
            cyl(M, (sx * 0.95, yR + 0.55, 0.7), (sx * 0.95, yR + 0.55, 1.1), 0.02, 4, 'steel', 'cargo')
        rbox(M, (0, yc + 0.2, 2.95), (0.9, 0.7, 0.18), RU, 'paint2', 'cargo', seg=(2, 2), e=0.4)  # roof A/C
    return out


def party_body(M, S, total, yc, yR, lo):
    """party bus: a long cutaway limo bus, black, limo glass, neon band and roof lights"""
    W = 2.44
    def roof():
        for k in range(8):
            y = yc + 0.2 + k * (yR - yc - 0.6) / 7
            for sx in (1, -1):
                box(M, (sx * 0.95, y, 3.0), (0.12, 0.12, 0.04), RU, 'lamp_tail' if k % 2 else 'lamp_amber', 'cargo')
        # a dance pole and the bar inside
        cyl(M, (0, (yc + yR) / 2, 0.9), (0, (yc + yR) / 2, 2.85), 0.025, 6, 'chrome', 'cargo')
        box(M, (-0.85, (yc + yR) / 2, 1.2), (0.3, 1.96, 0.7), RU, 'trim', 'cargo')  # (its ends off the seat backs')
    out = bus_box(M, S, total, yc, yR, lo, W, 2.98, yc - 0.15, 6, 'paint', UV_PARTY, roof_bits=roof)
    return out


BODY.update({'stake': stake_body, 'flatbed': flatbed_body, 'dump': dump_body, 'mixer': mixer_body, 'bucket': bucket_body,
             'rollback': rollback_body, 'kei': kei_body, 'shuttle': shuttle_body, 'party': party_body})

# medium-duty conventional cab (class 6) for the stake, bucket and rollback trucks: the tow truck's cab
MED = dict(SPECS['tow'])
# 1-ton regular cab ('80s farm truck): smaller, rounder
FARM = derive(zscale(SPECS['tow'], 0.82), L=3.05, W=2.0, wb=3.6, fo=0.86, r=0.38, track=1.68, duals=False,
    cabin=dict(a=0.55, r1=0.66, r2=0.93, c=0.98, roof=2.0, roofw=0.86, crown=0.03, rcurve=1.0),
    head=dict(x0=0.58, x1=0.9, z0=0.9, z1=0.98, wrap=0.2, drl=False, proj=0, housing='chrome'),
    grille=dict(z0=0.66, z1=0.94, w=0.52, bars=3, surround='chrome', bar_m='chrome'), hip=0.92, floor=0.62, seat_t=0.76)
# heavy conventional (the semi's cab) for the dump truck and the mixer, no sleeper: the cab's own back
HEAVY = derive(SPECS['semi'], wb=4.9, tandem=1.38)
# cutaway van cab (one-ton cutaway class) under the shuttle and the party bus
CUT = derive(SPECS['ambulance'], wb=4.5)
CUT_LONG = derive(SPECS['ambulance'], wb=5.8)
# kei truck cab-over: 3.4 x 1.48 x 1.8 m, wheelbase 1.9 m, 145R12
KEI = cabover(1.42, 1.48, 1.8, 0.47, 1.9, 0.27, 1.3, duals=False,
    belt=[(0, 0.98), (0.03, 1.0), (0.1, 1.02), (1, 1.03)], sill=[(0, 0.34), (0.05, 0.4), (1, 0.42)],
    cabin=dict(a=0.03, r1=0.2, r2=0.97, c=0.995, roof=1.8, roofw=0.9, crown=0.03, wcurve=1.0, rcurve=1.0),
    doors=[(0.25, 0.85)], sideglass=[(0.24, 0.84)], head=dict(x0=0.38, x1=0.62, z0=0.6, z1=0.72, wrap=0.3, drl=False, proj=1),
    grille=dict(z0=0.74, z1=0.86, w=0.3, bars=2, surround='trim'), bumpers=((0.04, 0.5), (2, 2)),
    floor=0.62, hip=0.92, seat_t=0.55, seat_x=0.34, mirror_k=1.0, frame_z=0.45, plateF=(0.42, 'bumpF'))
spec('stake', **MED)
spec('farmtruck', **FARM)
spec('dump', **HEAVY)
spec('mixer', **HEAVY)
spec('bucket', **MED)
spec('rollback', **derive(MED, wb=5.0))
spec('shuttle', **CUT)
spec('partybus', **CUT_LONG)
spec('keitruck', **KEI)
TRUCKS3 = {'stake': (7.3, 'stake'), 'farmtruck': (5.9, 'flatbed'), 'dump': (8.4, 'dump'), 'mixer': (9.3, 'mixer'),
           'bucket': (7.6, 'bucket'), 'rollback': (8.6, 'rollback'), 'shuttle': (7.4, 'shuttle'), 'partybus': (9.4, 'party'),
           'keitruck': (3.4, 'kei')}


# ================================================================ small custom builds
# ---------------------------------------------------------------- go-kart (rental / yard kart)
def build_gokart(key):
    root = new_root(key)
    fl, rl, r, track, rtrack = -0.55, 0.5, 0.14, 1.02, 1.1
    Mh, Ml = Mesh(), Mesh()
    for M, lo in ((Mh, False), (Ml, True)):
        sg = (2, 2) if lo else (4, 3)
        # tube frame, floor pan, nose cone, side pods, seat, engine at the back right
        slab(M, -0.35, 0.35, -0.75, 0.62, 0.06, 0.1, 'trim', 'body')
        rbox(M, (0, -0.84, 0.17), (0.85, 0.16, 0.3), RF, 'paint', 'body', seg=sg, e=0.4)
        for sx in (1, -1):
            rbox(M, (sx * 0.47, -0.02, 0.16), (0.16, 0.14, 0.72), RF, 'paint', 'body', seg=sg, e=0.4)
        rbox(M, (0, -0.5, 0.27), (0.3, 0.2, 0.22), RF, 'paint2', 'body', seg=sg, e=0.4)  # front fairing / number board
        seat_block(M, (0, 0.18, 0.2), 0.42, lo, back=0.42)
        rbox(M, (-0.28, 0.5, 0.32), (0.26, 0.3, 0.3), RF, 'steel', 'body', seg=sg, e=0.3)  # engine
        steering(M, (0, -0.25, 0.45), 0.13, 0.9, lo)
        slab(M, -0.6, 0.6, 0.62, 0.72, 0.12, 0.26, 'rubber', 'bumpR')
        box(M, (0, -1.0, 0.28), (0.1, 0.02, 0.06), RF, 'lamp_head', 'body')
        box(M, (0, 0.72, 0.3), (0.1, 0.02, 0.05), RB, 'lamp_tail', 'body')
        if not lo:
            decal(M, (0, -0.615, 0.28), RF, 0.24, 0.16, 'body', UV_KART, m='decal3')
            cyl(M, (-0.28, 0.65, 0.35), (-0.28, 0.8, 0.38), 0.035, 8, 'chrome', 'body')
            for sx in (1, -1):  # axles and the roll bar
                cyl(M, (sx * 0.1, rl, r), (sx * rtrack / 2, rl, r), 0.02, 6, 'trim', 'body', caps=False)
            tube(M, [(0.25, 0.32, 0.25), (0.22, 0.35, 0.75), (-0.22, 0.35, 0.75), (-0.25, 0.32, 0.25)], 0.02, 6, 'trim', 'body')
    assemble(key, root, Mh, Ml, None)
    wheels_at(root, fl, rl, track, r, rtrack=rtrack, rr=0.15)
    E(root, 'seat_D', (0, 0.18, 0.22))
    E(root, 'lamp_head_L', (0, -1.0, 0.28))
    E(root, 'lamp_tail_L', (0, 0.73, 0.3))
    return root


# ---------------------------------------------------------------- cruiser motorcycle (V-twin, 1700 class)
def build_cruiser(key):
    root = new_root(key)
    wf, wr, rf, rr_ = -0.85, 0.8, 0.33, 0.33
    Mh, Ml = Mesh(), Mesh()
    for M, lo in ((Mh, False), (Ml, True)):
        sg = (2, 2) if lo else (5, 3)
        Rt = (V3((1, 0, 0)), V3((0, math.sin(0.08), math.cos(0.08))), V3((0, -math.cos(0.08), math.sin(0.08))))
        rbox(M, (0, -0.22, 0.92), (0.38, 0.2, 0.62), Rt, 'paint', 'body', seg=sg, e=0.55)  # teardrop tank
        rbox(M, (0, 0.22, 0.72), (0.4, 0.1, 0.42), RF, 'interior', 'body', seg=sg, e=0.4)  # low solo saddle
        rbox(M, (0, 0.5, 0.82), (0.28, 0.08, 0.2), RF, 'interior', 'body', seg=sg, e=0.4)  # pillion pad
        rbox(M, (0, wr - 0.02, rr_ + 0.2), (0.3, 0.12, 0.6), RF, 'paint', 'body', seg=sg, e=0.45)  # deep rear fender
        rbox(M, (0, wf + 0.05, rf + 0.16), (0.2, 0.08, 0.5), RF, 'paint', 'body', seg=(3, 2), e=0.45)  # front fender
        rbox(M, (0, -0.1, 0.5), (0.28, 0.32, 0.36), RF, 'trim', 'body', seg=sg, e=0.3)  # crankcase
        for y0_, y1_ in ((-0.14, -0.34), (-0.04, 0.14)):  # the V-twin's cylinders
            cyl(M, (0, y0_, 0.62), (0, y1_, 0.9), 0.09, 10 if not lo else 6, 'chrome', 'body')
        for sx in (1, -1):  # raked forks, wide bars, forward controls
            cyl(M, (sx * 0.1, wf, rf), (sx * 0.1, -0.58, 1.08), 0.03, 6, 'chrome', 'body')
        tube(M, [(-0.42, -0.5, 1.16), (-0.25, -0.58, 1.12), (0.25, -0.58, 1.12), (0.42, -0.5, 1.16)], 0.014, 5, 'chrome', 'body')
        ring = [M.vert((math.cos(2 * math.pi * k / 12) * 0.1, -0.76, 1.0 + math.sin(2 * math.pi * k / 12) * 0.1)) for k in range(12)]
        if not lo:
            cyl(M, (0, -0.64, 1.0), (0, -0.76, 1.0), 0.11, 12, 'chrome', 'body', caps=False)
        disk(M, ring, (0, -0.765, 1.0), 'lamp_head', 'body', flip=True)
        box(M, (0, wr + 0.32, rr_ + 0.28), (0.12, 0.04, 0.05), RB, 'lamp_tail', 'body')
        if not lo:
            tube(M, [(0.12, -0.3, 0.75), (0.18, -0.1, 0.36), (0.2, 0.55, 0.32), (0.2, 1.0, 0.36)], 0.04, 8, 'chrome', 'body')  # staggered duals
            tube(M, [(0.12, 0.1, 0.78), (0.21, 0.25, 0.44), (0.21, 0.6, 0.46), (0.21, 0.95, 0.5)], 0.04, 8, 'chrome', 'body')
            for sx in (1, -1):
                box(M, (sx * 0.28, -0.5, 0.38), (0.12, 0.06, 0.03), RF, 'trim', 'body')  # floorboards
                tube(M, [(sx * 0.18, -0.6, 1.14), (sx * 0.24, -0.55, 1.3)], 0.007, 4, 'chrome', 'body')
                rbox(M, (sx * 0.25, -0.55, 1.32), (0.12, 0.02, 0.08), RF, 'chrome', 'body', seg=(2, 2), e=0.5)
                box(M, (sx * 0.15, wr + 0.3, rr_ + 0.3), (0.05, 0.03, 0.03), RB, 'lamp_amber', 'body')
                box(M, (sx * 0.22, -0.7, 1.0), (0.05, 0.03, 0.03), RF, 'lamp_amber', 'body')
                # saddlebags
                rbox(M, (sx * 0.27, 0.65, 0.6), (0.18, 0.5, 0.32), RF, 'interior', 'body', seg=(3, 2), e=0.35)
            box(M, (0, wr + 0.33, rr_ + 0.12), (0.18, 0.008, 0.11), RB, 'plate', 'body')
            for sx in (1, -1):
                tube(M, [(sx * 0.1, 0.0, 0.4), (sx * 0.1, wr, rr_)], 0.025, 5, 'chrome', 'body')
            # a small windscreen
            Rw = (V3((1, 0, 0)), V3((0, 0.3, 1)).normalized(), V3((0, -1, 0.3)).normalized())
            panel(M, (0, -0.66, 1.3), Rw, 0.4, 0.3, 'glass', 'body')
    assemble(key, root, Mh, Ml, None)
    E(root, 'w_F', (0, wf, rf))
    E(root, 'w_R', (0, wr, rr_))
    E(root, 'seat_D', (0, 0.2, 0.77))
    E(root, 'lamp_head_L', (0, -0.77, 1.0))
    E(root, 'lamp_tail_L', (0, wr + 0.34, rr_ + 0.28))
    return root


# ---------------------------------------------------------------- sport bike (600 / 1000 class, full fairing)
def build_sportbike(key):
    root = new_root(key)
    wf, wr, rf, rr_ = -0.7, 0.7, 0.31, 0.32
    Mh, Ml = Mesh(), Mesh()
    for M, lo in ((Mh, False), (Ml, True)):
        sg = (2, 2) if lo else (5, 3)
        Rn = (V3((1, 0, 0)), V3((0, math.sin(0.5), math.cos(0.5))), V3((0, -math.cos(0.5), math.sin(0.5))))
        rbox(M, (0, -0.52, 0.86), (0.4, 0.34, 0.44), Rn, 'paint', 'body', seg=sg, e=0.55)  # nose fairing
        rbox(M, (0, -0.16, 0.6), (0.38, 0.4, 0.78), RF, 'paint', 'body', seg=sg, e=0.45)  # side fairing / belly pan
        rbox(M, (0, -0.15, 0.98), (0.34, 0.2, 0.44), RF, 'paint2', 'body', seg=sg, e=0.5)  # tank
        Rs = (V3((1, 0, 0)), V3((0, math.sin(-0.25), math.cos(-0.25))), V3((0, -math.cos(-0.25), math.sin(-0.25))))
        rbox(M, (0, 0.3, 0.92), (0.24, 0.08, 0.34), RF, 'interior', 'body', seg=sg, e=0.4)  # seat
        rbox(M, (0, 0.6, 1.02), (0.22, 0.14, 0.42), Rs, 'paint', 'body', seg=sg, e=0.5)  # tail
        rbox(M, (0, wf + 0.02, rf + 0.13), (0.14, 0.06, 0.4), RF, 'paint', 'body', seg=(3, 2), e=0.45)
        for sx in (1, -1):
            cyl(M, (sx * 0.09, wf, rf), (sx * 0.09, -0.45, 1.0), 0.03, 6, 'implement' if not lo else 'chrome', 'body')  # gold forks
            cyl(M, (sx * 0.2, -0.42, 0.98), (sx * 0.32, -0.38, 0.95), 0.016, 6, 'trim', 'body')  # clip-ons
        Rw = (V3((1, 0, 0)), V3((0, 0.6, 1)).normalized(), V3((0, -1, 0.6)).normalized())
        panel(M, (0, -0.6, 1.1), Rw, 0.3, 0.22, 'glass', 'body')
        for sx in (1, -1):
            box(M, (sx * 0.1, -0.77, 0.86), (0.12, 0.05, 0.05), (V3((1, 0, 0)), V3((0, 0, 1)), V3((0, -1, 0))), 'lamp_head', 'body')
        box(M, (0, 0.82, 1.0), (0.14, 0.04, 0.04), RB, 'lamp_tail', 'body')
        if not lo:
            tube(M, [(0, 0.0, 0.32), (0.1, 0.3, 0.32), (0.14, 0.55, 0.55)], 0.04, 6, 'chrome', 'body')
            cyl(M, (0.14, 0.5, 0.52), (0.16, 0.78, 0.68), 0.07, 10, 'chrome', 'body')  # can
            for sx in (1, -1):
                tube(M, [(sx * 0.1, 0.05, 0.45), (sx * 0.1, wr, rr_)], 0.03, 5, 'trim', 'body')
                box(M, (sx * 0.18, 0.15, 0.48), (0.1, 0.03, 0.03), RF, 'trim', 'body')
                box(M, (sx * 0.1, 0.84, 0.9), (0.04, 0.03, 0.03), RB, 'lamp_amber', 'body')
                tube(M, [(sx * 0.22, -0.42, 1.02), (sx * 0.3, -0.42, 1.1)], 0.006, 4, 'trim', 'body')
                rbox(M, (sx * 0.31, -0.42, 1.12), (0.1, 0.02, 0.05), RF, 'trim', 'body', seg=(2, 2), e=0.5)
            box(M, (0, 0.88, 0.78), (0.17, 0.008, 0.1), RB, 'plate', 'body')
            cyl(M, (0, 0.3, 0.5), (0, 0.45, 0.85), 0.03, 6, 'lamp_amber', 'body')  # shock spring
    assemble(key, root, Mh, Ml, None)
    E(root, 'w_F', (0, wf, rf))
    E(root, 'w_R', (0, wr, rr_))
    E(root, 'seat_D', (0, 0.28, 0.94))
    E(root, 'lamp_head_L', (0, -0.78, 0.86))
    E(root, 'lamp_tail_L', (0, 0.84, 1.0))
    return root


# ---------------------------------------------------------------- build + export
LOFT3 = ['hothatch', 'sedan90', 'beater', 'compsedan', 'evsedan', 'crossover', 'suv90', 'fullsuv', 'stretchsuv', 'oldpickup',
         'cargovan', 'workvan', 'muscle70', 'pony', 'gt', 'vroadster', 'rally', 'drift', 'lowrider', 'donk']
BUILD = {k: (lambda k: (lambda: build_car(k, SPECS[k])))(k) for k in LOFT3}
BUILD.update({k: (lambda k: (lambda: cab_truck(k, SPECS[k], TRUCKS3[k][0], TRUCKS3[k][1])))(k) for k in TRUCKS3})
BUILD.update({'gokart': lambda: build_gokart('gokart'), 'cruiser': lambda: build_cruiser('cruiser'), 'sportbike': lambda: build_sportbike('sportbike')})
# vehicle type order (src/vehicles.js TYPES from index 54; carmodel.js KEYS)
ORDER = LOFT3 + ['keitruck', 'farmtruck', 'stake', 'dump', 'mixer', 'bucket', 'rollback', 'shuttle', 'partybus', 'gokart', 'cruiser', 'sportbike']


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
    result['kb'] = export_glb(os.environ.get('OUTNAME', 'cars3'), objs)
print('RESULT', result)
