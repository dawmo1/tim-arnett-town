# Weapons, the parts that fit on them (src/gunmods.js) and thrown things -> assets/models/weapons.glb.
# Each weapon is one object named w_<name> with its grip at the origin, the barrel pointing forward (-Y), up = +Z and the
# shooter's right at -X (ports and bolts are there), plus an empty child "muzzle_<name>" at the barrel tip and the mounts
# src/gunmods.js hangs parts on. A magazine that comes off is its own child mesh (magbody_<name>), a stock that can be
# swapped another (stockbody_<name>). Fitted parts are part_<what>, built round the spot they sit on.
# Everything goes out in one material ('gun', see src/partmat.js) with see-through bits in a second ('gun_glass').
#   TAT_ROOT=$PWD/ blender -b -P assets/src/weapons.py            (TAT_ONLY=rifle,smg builds just those into $TAT_OUT)
import os
exec(open(os.environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/') + 'assets/src/tat.py').read(), globals())
reset()
exec(open(ROOT + 'assets/src/hard.py').read(), globals())
ONLY = set(filter(None, os.environ.get('TAT_ONLY', '').split(',')))

# what things are made of (class 1 takes any finish, 2 only the plated ones, 0 never, 3 glows)
paint('metal', (0.095, 0.098, 0.106), 0.40, 0.85, 'powder')                 # parkerised steel, anodised aluminium
paint('dark', (0.042, 0.043, 0.047), 0.46, 0.6, 'powder')                  # the blacker metal
paint('blued', (0.07, 0.08, 0.105), 0.24, 0.95, 'powder')                # polished blue steel
paint('poly', (0.034, 0.034, 0.036), 0.62, 0.0, 'powder')                    # moulded plastic
paint('tan', (0.30, 0.225, 0.135), 0.6, 0.0, 'powder')
paint('olive', (0.085, 0.1, 0.045), 0.6, 0.0, 'powder')
paint('oliveM', (0.085, 0.1, 0.045), 0.5, 0.25, 'plate')
paint('yellow', (0.82, 0.5, 0.012), 0.42, 0.0, 'powder')
paint('steel', (0.56, 0.57, 0.59), 0.26, 1.0, 'steel', 2)
paint('satin', (0.40, 0.41, 0.43), 0.38, 1.0, 'steel', 1)                  # stainless frames
paint('blade', (0.60, 0.61, 0.63), 0.2, 1.0, 'steel', 2)
paint('edge', (0.86, 0.87, 0.9), 0.12, 1.0, 'steel', 2)                    # a ground edge
paint('brass', (0.70, 0.44, 0.13), 0.26, 1.0, 'steel', 2)
paint('copper', (0.62, 0.27, 0.14), 0.3, 1.0, 'steel', 2)
paint('walnut', (0.20, 0.078, 0.027), 0.36, 0.0, 'wood', 2)
paint('walnutV', (0.20, 0.078, 0.027), 0.36, 0.0, 'wood', 2.25)            # (.25: the grain runs up and down)
paint('ash', (0.56, 0.35, 0.16), 0.33, 0.0, 'wood', 2)
paint('rubber', (0.027, 0.027, 0.028), 0.88, 0.0, 'rubber', 2)
paint('tape', (0.045, 0.045, 0.05), 0.75, 0.0, 'fabric', 2)
paint('duct', (0.30, 0.31, 0.33), 0.5, 0.2, 'fabric', 0)
paint('red', (0.42, 0.014, 0.01), 0.36, 0.0, 'powder', 2)
paint('redM', (0.42, 0.016, 0.012), 0.34, 0.2, 'plate', 2)
paint('cloth', (0.62, 0.55, 0.40), 0.95, 0.0, 'fabric', 0)
paint('putty', (0.50, 0.44, 0.31), 0.88, 0.0, 'plaster', 0)
paint('skin', (0.43, 0.225, 0.145), 0.62, 0.0, 'powder', 0)
paint('white', (0.75, 0.75, 0.72), 0.55, 0.0, 'powder', 0)
paint('mark', (0.42, 0.42, 0.41), 0.6, 0.0, 'powder', 0)                   # engraved, paint-filled lettering
paint('hole', (0.002, 0.002, 0.002), 0.95, 0.0, 'powder', 0)
paint('lens', (0.02, 0.05, 0.13), 0.05, 0.6, 'powder', 0)
paint('lensR', (0.20, 0.03, 0.05), 0.05, 0.6, 'powder', 0)
paint('lensG', (0.02, 0.16, 0.05), 0.05, 0.6, 'powder', 0)
paint('lensO', (0.30, 0.10, 0.015), 0.08, 0.7, 'powder', 0)
paint('led', (0.9, 0.02, 0.012), 0.4, 0.0, 'powder', 3)
paint('ledG', (0.03, 0.8, 0.12), 0.4, 0.0, 'powder', 3)
paint('bulb', (0.9, 0.82, 0.6), 0.4, 0.0, 'powder', 3)
paint('pilot', (0.12, 0.35, 0.95), 0.4, 0.0, 'powder', 3)
paint('teal', (0.02, 0.17, 0.18), 0.26, 0.6, 'powder', 0)
paint('gold', (0.78, 0.50, 0.14), 0.2, 1.0, 'steel', 0)
paint('chrome', (0.86, 0.87, 0.89), 0.08, 1.0, 'steel', 0)
paint('ray', (0.05, 0.42, 0.03), 0.3, 0.0, 'powder', 3)
paint('petrol', (0.55, 0.28, 0.03), 0.2, 0.0, 'powder', 0)
paint('glassA', (0.06, 0.20, 0.05), 0.06, 0.0, 'powder', 0)                # the see-through ones ('gun_glass')
paint('coat', (0.35, 0.16, 0.42), 0.05, 0.0, 'powder', 0)
out = []


def flat(parts):
    r = []
    for q in parts:
        r += flat(q) if isinstance(q, (list, tuple)) else [q]
    return r


def shift(o, off):
    o.data.transform(Matrix.Translation(off))


def weapon(name, parts, muzzle, off=(0, 0, 0), mag=None, stock=None, glass=None, ao=0.03, **pts):
    """Joins the parts into w_<name>; off moves the whole thing so the grip sits at the origin; mag / stock / glass: parts
    kept as their own child meshes; the rest are its mounts (rail, under, side, mag -> magp, maga)."""
    o = join(flat(parts), 'w_' + name)
    kids = [(join(flat(p), k + '_' + name), g) for k, p, g in (('magbody', mag, 'gun'), ('stockbody', stock, 'gun'), ('glass', glass, 'gun_glass')) if p]
    for q in [o] + [k for k, g in kids]:
        shift(q, off)
    solid = [k for k, g in kids if g == 'gun']
    finish(o, 'gun', ao=ao, others=solid)
    for k, g in kids:
        finish(k, g, ao=ao, others=[o] + [s for s in solid if s is not k])
        k.parent = o
    for k, v in {'muzzle': muzzle, **pts}.items():
        empty({'magp': 'mag'}.get(k, k) + '_' + name, tuple(v[i] + (off[i] if k == 'muzzle' else 0) for i in range(3)), o)
    out.append(o)
    return o


def part(name, parts, ao=0.02, glass=None):
    o = join(flat(parts), 'part_' + name)
    finish(o, 'gun', ao=ao)
    if glass:
        g = join(flat(glass), 'partglass_' + name)
        finish(g, 'gun_glass', ao=ao, others=[o])
        g.parent = o
    out.append(o)
    return o


REG = []


def build(f):
    n = f.__name__.rstrip('_')
    if not ONLY or n in ONLY:
        REG.append((n, f))
    return f


# ---------- pieces most guns share ----------
def tguard(yf, yr, zt, zb, m='poly', w=0.009, t=0.0032, r=0.012):
    """A trigger guard: a strap down from (yf, zt), along the bottom at zb, up to (yr, zt)."""
    return tube(soft([(yf, zt), (yf, zb), (yr, zb), (yr + 0.002, zt)], r, 5), 0.002, m, n=4, flat=(w, t))


def trigger(y, z, m='metal', h=0.024, w=0.0055):
    """The trigger: a blade curling forward, its top at (y, z)."""
    return plate([(y - 0.004, z), (y + 0.005, z), (y + 0.0035, z - h * 0.4), (y - 0.0005, z - h * 0.8), (y - 0.0055, z - h), (y - 0.0072, z - h * 0.93), (y - 0.0045, z - h * 0.65), (y - 0.0032, z - h * 0.35)], w, m, bev=0.0008)


def argrip(y=0.0, z=0.045, w=0.031, d=0.046, l=0.108, rake=0.36, m='poly', panel='rubber'):
    """A rifle's pistol grip hanging from (y, z): palm swell, finger ridge, a storage cap and grippy side panels."""
    c, s = math.cos(rake), math.sin(rake)
    at = lambda t, o=0.0: (y + s * t * l + c * o, z - c * t * l + s * o)
    S = [(*at(0), w * 0.86, d * 1.12, 0.010), (*at(0.12), w * 0.92, d * 1.02, 0.012), (*at(0.3), w, d * 0.95, 0.013), (*at(0.42, -0.0015), w, d * 1.03, 0.013), (*at(0.55, 0.0008), w * 1.02, d * 0.97, 0.013), (*at(0.8), w * 1.0, d * 1.0, 0.013), (*at(1), w * 0.98, d * 1.06, 0.012)]
    o = [loft(S, m, n=4, sub=2, cap=0.002)]
    P = [at(0.2, -d * 0.24), at(0.2, d * 0.3), at(0.9, d * 0.34), at(0.9, -d * 0.3)]
    o += [plate(P, w + 0.0016, panel, bev=0.0008, r=0.006)]
    for i in range(7):  # ribs up the back strap
        a = at(0.24 + i * 0.09, d * 0.484)
        o.append(block(w * 0.5, 0.003, 0.0032, (0, *a), panel, 0.0008, rx=rake))
    o.append(plate([at(0.985, -d * 0.44), at(0.985, d * 0.46), at(1.03, d * 0.46), at(1.03, -d * 0.44)], w * 0.8, 'dark', bev=0.001, r=0.003))
    return o


def curved_mag(pts, w, d, m='metal', ribs=2, base='poly', x=0.0):
    """A box magazine through (y, z) points, top to bottom, ribs pressed down its sides and a floor plate."""
    n = len(pts)
    S = [(p[0], p[1], w, d, 0.004) for p in pts]
    o = [loft(S, m, n=2, sub=3, x=x)]
    a, b = Vector(pts[-2]), Vector(pts[-1])
    dn = (b - a).normalized()
    q = Vector((-dn.y, dn.x))
    e = [b - dn * 0.006 + q * (d / 2 + 0.003), b - dn * 0.006 - q * (d / 2 + 0.003), b + dn * 0.006 - q * (d / 2 + 0.003), b + dn * 0.006 + q * (d / 2 + 0.003)]
    o.append(plate([tuple(v) for v in e], w + 0.005, base, bev=0.0015, r=0.0025, x=x))
    for k in range(ribs):
        f = (k + 1) / (ribs + 1) - 0.5
        R = [(s[0], s[1], w + 0.0022, d * 0.11, 0.001) for s in S]
        line = []
        for i, s in enumerate(S):
            t = (Vector(S[min(i + 1, n - 1)][:2]) - Vector(S[max(i - 1, 0)][:2])).normalized()
            line.append((s[0] - t.y * d * f, s[1] + t.x * d * f, w + 0.0022, d * 0.11, 0.001))
        line[0] = tuple(line[0])
        line[-1] = (line[-1][0] - dn.x * 0.014, line[-1][1] - dn.y * 0.014, *line[-1][2:])
        o.append(loft(line, m, n=1, sub=3, x=x))
    return o


def scope(y0, y1, z, r=0.0145, ob=0.022, oc=0.0185, m='dark', rings=(), base=None, turret=None, big=True):
    """A rifle scope from its objective bell (y0, front) to the eyepiece (y1), its tube at height z, on rings down to base."""
    L = y1 - y0
    t = turret if turret is not None else (y0 + y1) / 2 - 0.004
    P = [(y0, ob - 0.0008), (y0 + 0.001, ob), (y0 + 0.012, ob), (y0 + 0.013, ob - 0.001), (y0 + 0.016, ob - 0.001), (y0 + 0.017, ob), (y0 + L * 0.15, ob), (y0 + L * 0.27, r), (y1 - L * 0.25, r), (y1 - L * 0.24, r + 0.002), (y1 - L * 0.2, r + 0.0022), (y1 - L * 0.19, oc - 0.0012), (y1 - L * 0.08, oc), (y1 - 0.0055, oc), (y1 - 0.005, oc + 0.001), (y1 - 0.001, oc + 0.001), (y1, oc)]
    o = [lathe([(y0 + 0.014, ob - 0.003), (y0, ob - 0.002)] + P + [(y1, oc - 0.0022), (y1 - 0.01, oc - 0.003)], m, z=z, n=28),
         lathe([(y0 + 0.010, 0), (y0 + 0.012, ob * 0.6), (y0 + 0.0135, ob - 0.0028)], 'lens', z=z, n=24),
         lathe([(y1 - 0.009, oc - 0.0028), (y1 - 0.0075, oc * 0.6), (y1 - 0.007, 0)], 'lens', z=z, n=24)]
    for i in range(12):  # the ridged zoom ring
        a = 2 * math.pi * i / 12
        o.append(block(0.003, L * 0.035, 0.0022, (math.cos(a) * (r + 0.0022), y1 - L * 0.22, z + math.sin(a) * (r + 0.0022)), m, 0.0006, ry=H - a))
    o += [block(0.026, 0.036, 0.026, (0, t, z), m, 0.004, r=0.006), rod(0, 1, 0.01, m) if False else knurl(t, z + 0.0215, 0.0105, m, h=0.013), lathe([(z + 0.013, 0.0085), (z + 0.017, 0.0085)], m, y=0, x=0, z=0, axis='z') if False else knurl(t, z + 0.0145, 0.0085, m, h=0.004, n=9)]
    for s in (-1, 1):
        o += [knurl(t, z, 0.0095, m, x=s * 0.021, h=0.012, axis='x'), knurl(t, z, 0.0075, m, x=s * 0.0145, h=0.004, axis='x', n=9)]
    o += [screw(-0.027, t, z, 0.0045, 'steel'), lathe([(z + 0.0275, 0.0055), (z + 0.0285, 0.0055), (z + 0.0285, 0)], 'steel', x=0, z=0, y=0, n=12, axis='z')]
    move(o[-1], (0, t, 0))
    for y in rings:
        o += [lathe([(y - 0.0075, r + 0.0032), (y - 0.0068, r + 0.0042), (y + 0.0068, r + 0.0042), (y + 0.0075, r + 0.0032)], m, z=z, n=24),
              block(0.034, 0.0135, 0.0055, (0, y, z), m, 0.0012), block(0.0225, 0.0135, max(0.004, z - r - base + 0.002), (0, y, (z - r + base) / 2), m, 0.0012),
              block(0.029, 0.0155, 0.009, (0, y, base + 0.0045), m, 0.0015), screw(-0.0145, y, base + 0.0045, 0.0042, 'steel', True, 0.004)]
        for s in (-1, 1):
            for d in (-0.0035, 0.0035):
                o.append(lathe([(z + 0.001, 0.0016), (z + 0.0034, 0.0016), (z + 0.0034, 0)], 'steel', x=s * 0.0165, z=0, axis='z', n=8))
                move(o[-1], (0, y + d, 0))
    return o


def irons(y, z, h=0.026, front=True, m='metal'):
    """A folding sight standing on a rail (z = the teeth's tops)."""
    o = [block(0.024, 0.022, 0.009, (0, y, z + 0.001), m, 0.0015)]
    if front:
        o += [cut(plate([(-0.011, 0), (0.011, 0), (0.011, h * 0.55), (0.0085, h), (0.0055, h), (0.0045, h * 0.5), (-0.0045, h * 0.5), (-0.0055, h), (-0.0085, h), (-0.011, h * 0.55)], 0.008, m, bev=0.0008, axis='y', x=y)), rod(z + h * 0.45 - z, h * 0.9, 0.0011, 'steel', n=6, axis='z', y=y, c=0)]
        o[-1].data.transform(Matrix.Translation((0, 0, z)))
        o[-2].data.transform(Matrix.Translation((0, 0, z)))
    else:
        o += [plate([(-0.011, 0), (0.011, 0), (0.011, h * 0.6), (0.006, h), (-0.006, h), (-0.011, h * 0.6)], 0.0055, m, bev=0.0008, axis='y', x=y, holes=[circle(0, h * 0.68, 0.0026, 8)])]
        o[-1].data.transform(Matrix.Translation((0, 0, z)))
        o.append(knurl(y, z + 0.006, 0.0055, m, x=-0.0135, h=0.006, axis='x', n=8))
    return o


def port(o, y0, y1, z0, z1, x, bolt='steel', deep=0.007):
    """An ejection port let into the right side of o (its face at -x), the bolt lying in it."""
    cut(o, block(deep * 2, y1 - y0, z1 - z0, (-x, (y0 + y1) / 2, (z0 + z1) / 2), 'hole', 0))
    c = (z0 + z1) / 2
    return [rod(y0 + 0.0005, y1 - 0.0005, (z1 - z0) * 0.52, bolt, x=-x + deep * 0.95, z=c, n=12, c=0.0006), block(0.002, (y1 - y0) * 0.28, 0.004, (-x + deep * 0.36, y0 + (y1 - y0) * 0.26, c + 0.001), 'dark', 0.0004)]


def slots(o, ys, zs, l, h, w=0.2, a=0.0):
    """Round-ended slots right through o across X, at every y in ys and z in zs."""
    for z in zs:
        for y in ys:
            cut(o, plate(slot(y, z, l, h, 3, a), w, 'hole', bev=0))
    return o


def hoops(y0, y1, k, r, m, x=0, z=0, w=0.004, n=18):
    return [rod(y0 + (y1 - y0) * i / max(1, k - 1) - w / 2, y0 + (y1 - y0) * i / max(1, k - 1) + w / 2, r, m, x, z, n, 0.0008) for i in range(k)]


def cage(y0, z, r, bo, m, L=0.05, n=20, cuts=5):
    """A flash hider: a slotted tube, really hollow, its front at y0."""
    o = lathe([(y0 + L * 0.72, bo), (y0 + 0.001, bo), (y0, bo + 0.0008), (y0, r - 0.0008), (y0 + 0.001, r), (y0 + L * 0.75, r), (y0 + L * 0.8, r * 0.86), (y0 + L * 0.84, r * 0.86), (y0 + L * 0.86, r), (y0 + L, r)], m, z=z, n=n)
    for i in range(cuts):
        a = math.pi / 2 + math.pi * (i - (cuts - 1) / 2) / cuts * 1.7
        t = plate(slot(y0 + L * 0.4, 0, L * 0.5, r * 0.36, 3), r * 1.2, 'hole', bev=0, x=r * 1.05)
        t.data.transform(Matrix.Translation((0, 0, z)) @ Matrix.Rotation(-a, 4, 'Y'))
        cut(o, t)
    return [o, bore(y0 + L * 0.7, bo * 1.02, z=z, deep=0.001)]


def cartridge(y, x, z, m='brass', l=0.045, r=0.0056, tip='copper'):
    """A round pointing forward, its base at y."""
    return [lathe([(y, r * 0.98), (y - 0.0012, r), (y - 0.003, r * 0.86), (y - 0.0045, r), (y - l * 0.66, r), (y - l * 0.75, r * 0.62), (y - l * 0.82, r * 0.62)], m, x=x, z=z, n=10),
            lathe([(y - l * 0.8, r * 0.58), (y - l * 0.88, r * 0.55), (y - l * 0.96, r * 0.3), (y - l, 0)], tip, x=x, z=z, n=10)]


for f in ('sidearms', 'longguns', 'heavy', 'melee', 'thrown', 'gunparts'):
    q = ROOT + 'assets/src/weapons/' + f + '.py'
    if os.path.exists(q):
        exec(compile(open(q).read(), q, 'exec'), globals())
import time
for n, f in REG:
    t0 = time.time()
    k = len(out)
    f()
    print('built', n, sum(tris(q) + sum(tris(c) for c in q.children if c.type == 'MESH') for q in out[k:]), 'tris', round(time.time() - t0, 1), 's', flush=True)
if os.environ.get('TAT_OUT'):
    OUT = os.environ['TAT_OUT']
late = [o for o in out if o.name.startswith('part_') or o.name == 'w_fist'] # (fetched after the loading screen)
print('kb', export_glb('weapons', [o for o in out if o not in late]), export_glb('gunparts', late))
