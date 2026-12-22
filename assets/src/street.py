# Street, yard and rooftop props -> assets/models/street.glb (the trees stay in props.py). One object p_<name> a kind,
# its base on the ground at the origin (wall and pole pieces: on the wall or pole at floor level), its front towards -Y.
# Same kit as the guns (hard.py): one material a prop, `street` in src/partmat.js, so every copy is one instanced draw.
# src/city/stream.js picks a kind up by its name; sizes and standing points match the collision in src/breakables.js.
#   TAT_ROOT=$PWD/ blender -b -P assets/src/street.py      then fix-zfight --lift 0.0005, trim-glb, pack-glb
import os, random
exec(open(os.environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/') + 'assets/src/tat.py').read(), globals())
reset()
exec(open(ROOT + 'assets/src/hard.py').read(), globals())
ONLY = set(filter(None, os.environ.get('TAT_ONLY', '').split(',')))

paint('iron', (0.035, 0.036, 0.038), 0.5, 0.35, 'powder', 0)
paint('dark', (0.06, 0.062, 0.066), 0.5, 0.2, 'powder', 0)
paint('hole', (0.008, 0.008, 0.009), 0.9, 0.0, 'powder', 0)
paint('steel', (0.55, 0.56, 0.58), 0.32, 1.0, 'steel', 0)
paint('galv', (0.46, 0.48, 0.49), 0.46, 0.85, 'powder', 0)
paint('galvV', (0.46, 0.48, 0.49), 0.46, 0.85, 'powder', 0.25)
paint('ac', (0.56, 0.56, 0.52), 0.5, 0.15, 'powder', 0)
paint('green', (0.018, 0.105, 0.055), 0.42, 0.15, 'powder', 0)
paint('dump', (0.022, 0.12, 0.075), 0.5, 0.25, 'powder', 0, ((0.18, 0.085, 0.04), 0.85, 0.1))
paint('lid', (0.026, 0.027, 0.028), 0.6, 0.0, 'rubber', 0)
paint('bagp', (0.012, 0.012, 0.014), 0.26, 0.0, 'leather', 0)
paint('red', (0.46, 0.018, 0.012), 0.36, 0.05, 'powder', 0)
paint('yellow', (0.78, 0.42, 0.012), 0.4, 0.05, 'powder', 0)
paint('sigy', (0.72, 0.42, 0.02), 0.42, 0.05, 'powder', 0)
paint('blue', (0.014, 0.055, 0.21), 0.34, 0.1, 'powder', 0)
paint('nblue', (0.02, 0.14, 0.36), 0.36, 0.1, 'powder', 0)
paint('white', (0.76, 0.76, 0.73), 0.5, 0.0, 'powder', 0)
paint('wpaint', (0.76, 0.76, 0.73), 0.55, 0.0, 'powder', 0.25)
paint('wpaintH', (0.76, 0.76, 0.73), 0.55, 0.0, 'powder', 0)
paint('ink', (0.03, 0.03, 0.035), 0.7, 0.0, 'powder', 0)
paint('paper', (0.62, 0.60, 0.54), 0.8, 0.0, 'plaster', 0)
paint('slat', (0.30, 0.155, 0.065), 0.5, 0.0, 'wood', 0)
paint('pine', (0.33, 0.21, 0.11), 0.75, 0.0, 'planks', 0)
paint('pineV', (0.33, 0.21, 0.11), 0.75, 0.0, 'planks', 0.25)
paint('oldV', (0.20, 0.145, 0.095), 0.85, 0.0, 'planks', 0.25)
paint('old', (0.20, 0.145, 0.095), 0.85, 0.0, 'planks', 0)
paint('tankV', (0.24, 0.135, 0.075), 0.8, 0.0, 'planks', 0.25)
paint('concrete', (0.42, 0.41, 0.38), 0.85, 0.0, 'concrete', 0)
paint('pole', (0.10, 0.115, 0.125), 0.42, 0.5, 'powder', 0)
paint('glass', (0.035, 0.05, 0.056), 0.06, 0.0, 'powder', 0)
paint('frost', (0.55, 0.62, 0.64), 0.35, 0.0, 'powder', 0)
paint('brass', (0.62, 0.42, 0.13), 0.3, 1.0, 'steel', 0)
paint('soil', (0.055, 0.036, 0.022), 0.95, 0.0, 'dirt', 0)
paint('brick', (0.36, 0.145, 0.09), 0.85, 0.0, 'brick', 0)
paint('leafd', (0.03, 0.085, 0.02), 0.75, 0.0, 'powder', 0)
paint('leafm', (0.05, 0.13, 0.03), 0.8, 0.0, 'powder', 0)
paint('leaf', (0.085, 0.20, 0.045), 0.7, 0.0, 'powder', 0)
paint('leafl', (0.16, 0.30, 0.06), 0.7, 0.0, 'powder', 0)
paint('shedw', (0.62, 0.56, 0.44), 0.75, 0.0, 'siding', 0)
paint('shing', (0.11, 0.09, 0.08), 0.9, 0.0, 'shingle', 0)
paint('hay', (0.48, 0.35, 0.13), 0.95, 0.0, 'carpetDeep', 0)
paint('hayd', (0.34, 0.24, 0.09), 0.95, 0.0, 'carpetDeep', 0)
paint('oring', (0.80, 0.23, 0.015), 0.45, 0.0, 'powder', 0)
paint('rub', (0.02, 0.02, 0.021), 0.85, 0.0, 'rubber', 0)
paint('mesh', (0.03, 0.03, 0.033), 0.8, 0.0, 'fabric', 0)
paint('pad', (0.02, 0.13, 0.42), 0.45, 0.0, 'leather', 0)
paint('flagr', (0.47, 0.02, 0.035), 0.75, 0.0, 'fabric', 0)
paint('flagw', (0.72, 0.71, 0.68), 0.75, 0.0, 'fabric', 0)
paint('flagb', (0.03, 0.04, 0.16), 0.75, 0.0, 'fabric', 0)
paint('flagy', (0.80, 0.45, 0.03), 0.75, 0.0, 'fabric', 0)
paint('skin', (0.62, 0.32, 0.20), 0.6, 0.0, 'powder', 0)
paint('beige', (0.62, 0.55, 0.38), 0.6, 0.0, 'powder', 0)
paint('lamp', (1.0, 0.86, 0.6), 0.3, 0.0, 'powder', 0)
for n_, c_ in (('f1', (0.62, 0.02, 0.04)), ('f2', (0.80, 0.48, 0.02)), ('f3', (0.42, 0.07, 0.38)), ('f4', (0.78, 0.76, 0.70)), ('f5', (0.75, 0.2, 0.03))):
    paint(n_, c_, 0.7, 0.0, 'powder', 0)

out, REG = [], []


def build(f):
    if not ONLY or f.__name__ in ONLY:
        REG.append(f)
    return f


def ground():
    g = _mesh('ground', [(-6, -6, -0.002), (6, -6, -0.002), (6, 6, -0.002), (-6, 6, -0.002)], [(0, 1, 2, 3)], 'dark')
    return g


def prop_big(name, parts):
    for q in sorted(parts, key=lambda q: -tris(q))[:12]:
        print('   ', name, q.name, tris(q), q.data.materials[0].name)


def prop(name, parts, ao=0.22, angle=34, wear=0.35, thin=0.006, low=0.3, floor=True, samples=20):
    if os.environ.get('TAT_BIG'):
        prop_big(name, parts)
    o = join(parts, 'p_' + name)
    g = ground() if floor else None
    finish(o, 'street', ao=ao, angle=angle, wear=wear, thin=thin, low=low, samples=samples, others=(g,) if g else ())
    if g:
        bpy.data.objects.remove(g, do_unlink=True)
    out.append(o)
    return o


# ---- shorthands: a box by its middle; a bar between two points; a standing pole; words on a front face ----
def box(w, d, h, x, y, z, m, bev=0.004, r=0.0, **k):
    return block(w, d, h, (x, y, z), m, bev, r=r, **k)


def bar(a, b, r, m, n=6, flat=None):
    return tube([a, b], r, m, n, flat=flat)


def post(x, y, z0, z1, r, m, n=12, c=None):
    return rod(z0, z1, r, m, x=x, y=y, n=n, axis='z', c=c)


def words(t, size, x, y, z, m='white', sx=1.0, res=0):
    """on a face that looks to -Y"""
    o = label(t, size, (0, 0, 0), m, 1, depth=0.001, sx=sx, res=res or 4 if size > 0.2 else 2 if size >= 0.12 else 1)
    o.data.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(-H, 4, 'Z'))
    return o


def lump(r, x, y, z, m, seed=0, rough=0.2, sub=2, s=(1, 1, 1), freq=2.3):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r)
    o = bpy.context.object
    from mathutils import noise
    for v in o.data.vertices:
        p = v.co.normalized()
        v.co *= 1 + rough * noise.noise(p * freq + Vector((seed, seed * 1.7, 0.3)))
        v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
    o.data.transform(Matrix.Translation((x, y, z)))
    assign(o, bpy.data.materials[m])
    return o


# ---------- rooftops and walls ----------
@build
def ac():
    # a packaged rooftop unit: louvred coil end, two fans under wire guards, access panels, a gas pipe
    p = [box(1.28, 0.98, 0.1, 0, 0, 0.05, 'galv', 0.006), box(1.2, 0.9, 0.8, 0, 0, 0.5, 'ac', 0.012, r=0.0), box(1.23, 0.93, 0.03, 0, 0, 0.9, 'ac', 0.008)]
    for x, r in ((0.27, 0.25), (-0.33, 0.2)):
        p += [lathe([(0.91, r + 0.03), (0.965, r + 0.02), (0.965, r), (0.925, r - 0.01)], 'ac', x=x, y=0, n=20, axis='z'), lathe([(0.922, r), (0.922, 0)], 'hole', x=x, y=0, n=20, axis='z'), post(x, 0, 0.93, 0.965, 0.05, 'dark', 10)]
        for i in range(4):
            a = i * H + 0.4
            p.append(box(r * 0.8, r * 0.42, 0.006, x + math.cos(a) * r * 0.52, math.sin(a) * r * 0.52, 0.94, 'dark', 0, rx=0.35, rz=a))
        for q in (0.33, 0.66, 0.98):
            p.append(tube([(x + math.cos(i * H / 4) * r * q, math.sin(i * H / 4) * r * q, 0.972) for i in range(16)], 0.004, 'steel', 3, closed=True))
        for i in range(4):
            a = i * H / 2 * 1.0
            p.append(bar((x - math.cos(a) * r, -math.sin(a) * r, 0.975), (x + math.cos(a) * r, math.sin(a) * r, 0.975), 0.004, 'steel', 3))
    p.append(box(0.52, 0.01, 0.58, -0.31, -0.452, 0.53, 'hole', 0))
    for i in range(13):
        p.append(box(0.52, 0.02, 0.03, -0.31, -0.456, 0.265 + i * 0.044, 'ac', 0.002, rx=0.6))
    p += [box(0.56, 0.012, 0.7, 0.3, -0.454, 0.52, 'ac', 0.005), box(0.05, 0.02, 0.09, 0.1, -0.466, 0.52, 'dark', 0.004), box(0.16, 0.006, 0.1, 0.42, -0.463, 0.75, 'white', 0.001), words('ARNETT AIR', 0.032, 0.42, -0.467, 0.757, 'blue')]
    for s in (-1, 1):
        for z in (0.24, 0.8):
            p.append(box(0.012, 0.012, 0.012, 0.3 + s * 0.255, -0.463, z, 'steel', 0.002))
    p += [box(0.01, 0.78, 0.6, 0.602, 0, 0.5, 'ac', 0.004), tube([(-0.6, 0.3, 0.3), (-0.72, 0.3, 0.3), (-0.78, 0.36, 0.24), (-0.78, 0.6, 0.12), (-0.78, 0.9, 0.06)], 0.024, 'yellow', 7), box(0.1, 0.06, 0.16, -0.62, 0.02, 0.62, 'galv', 0.006)]
    prop('ac', p)


@build
def tank():
    # a cedar water tank on its steel stand: staves, hoops with lugs, a shingled cone, a ladder
    p = []
    for sx in (1, -1):
        for sy in (1, -1):
            p += [box(0.14, 0.02, 2.4, sx * 1.0, sy * 1.06, 1.2, 'iron', 0.003), box(0.02, 0.12, 2.4, sx * 1.0, sy * 1.0, 1.2, 'iron', 0.003), box(0.3, 0.3, 0.03, sx, sy, 0.015, 'iron', 0.004)]
    for a, b in (((1, 1), (-1, 1)), ((-1, 1), (-1, -1)), ((-1, -1), (1, -1)), ((1, -1), (1, 1))):
        p += [bar((*a, 0.35), (*b, 2.25), 0.016, 'iron', 5), bar((*b, 0.35), (*a, 2.25), 0.016, 'iron', 5), bar((*a, 1.3), (*b, 1.3), 0, 'iron', 4, flat=(0.06, 0.03))]
    for i in range(7):
        p.append(box(0.1, 2.6, 0.14, -1.2 + i * 0.4, 0, 2.45, 'old', 0))
    N = 30
    prof = []
    for i in range(N):  # staves with a dark joint between them
        a, w = 2 * math.pi * i / N, math.pi / N
        prof += [(math.cos(a - w * 0.94) * 1.35, math.sin(a - w * 0.94) * 1.35), (math.cos(a + w * 0.94) * 1.35, math.sin(a + w * 0.94) * 1.35), (math.cos(a + w) * 1.33, math.sin(a + w) * 1.33)]
    p.append(plate(prof, 2.6, 'tankV', bev=0, x=3.82, axis='z'))
    for i, z in enumerate((2.68, 2.92, 3.2, 3.52, 3.9, 4.35, 4.85)):
        p += [lathe([(z - 0.022, 1.352), (z - 0.02, 1.37), (z + 0.02, 1.37), (z + 0.022, 1.352)], 'iron', x=0, y=0, n=30, axis='z', caps=False), box(0.1, 0.05, 0.08, math.sin(i * 0.9) * 1.38, -math.cos(i * 0.9) * 1.38, z, 'iron', 0.006, rz=i * 0.9)]
    p += [lathe([(5.08, 1.36), (5.06, 1.52), (5.1, 1.53), (5.36, 1.12), (5.38, 1.13), (5.62, 0.76), (5.64, 0.77), (5.86, 0.4), (5.88, 0.41), (6.04, 0.08), (6.14, 0.06), (6.16, 0)], 'shing', x=0, y=0, n=20, axis='z')]
    for y in (-0.6, -0.2):
        p.append(tube([(1.44, y, 0.05), (1.44, y, 5.05), (1.36, y, 5.3), (1.0, y, 5.5)], 0.018, 'iron', 4))
    for i in range(10):
        p.append(bar((1.44, -0.6, 0.35 + i * 0.4), (1.44, -0.2, 0.35 + i * 0.4), 0.011, 'iron', 4))
    p.append(tube([(0.2, 0.2, 2.4), (0.2, 0.2, 0.3), (0.2, 0.5, 0.1), (0.2, 1.6, 0.08)], 0.07, 'galv', 8))
    prop('tank', p, ao=0.5, thin=0.02)


@build
def fesc():
    # one storey of fire escape: bar grating, a braced rail, a stair to the landing below
    p = [box(3.0, 0.035, 0.07, 0, -1.135, 0, 'iron', 0.003), box(3.0, 0.035, 0.07, 0, -0.07, 0, 'iron', 0.003)]
    for x in (-1.485, 1.485):
        p.append(box(0.03, 1.1, 0.07, x, -0.6, 0, 'iron', 0.003))
    for i in range(29):  # the grating's bars, with the light between them (the stair hole's end is left open)
        x = -1.4 + i * 0.1
        y0 = -0.32 if 0.85 < x < 1.35 else -1.12
        p.append(box(0.022, abs(y0) - 0.085, 0.03, x, (y0 - 0.085) / 2, 0.012, 'iron', 0))
    for y in (-0.33, -0.6, -0.87):
        p.append(box(2.25, 0.014, 0.014, -0.33, y, 0.03, 'iron', 0))
    for z in (0.5, 1.0):
        r = 0.02 if z > 0.9 else 0.013
        p.append(tube([(-1.485, -0.03, z), (-1.485, -1.1, z), (-1.44, -1.15, z), (1.44, -1.15, z), (1.485, -1.1, z), (1.485, -0.03, z)], r, 'iron', 6))
    for i in range(16):
        p.append(bar((-1.4 + i * 0.187, -1.15, 0.03), (-1.4 + i * 0.187, -1.15, 1.0), 0.008, 'iron', 4))
    for x in (-1.485, 1.485):
        for y in (-0.3, -0.58, -0.86):
            p.append(bar((x, y, 0.03), (x, y, 1.0), 0.008, 'iron', 4))
        p.append(bar((x, -1.135, 0.0), (x, -1.135, 1.0), 0.018, 'iron', 6))
    for s in (-0.95, -0.35):
        p.append(tube([(1.22, s, 0.0), (-1.12, s, -3.25)], 0, 'iron', 4, flat=(0.02, 0.13)))
    for k in range(12):
        f = (k + 0.5) / 12
        x, z = 1.22 - 2.34 * f, -3.25 * f
        p += [box(0.22, 0.58, 0.022, x, -0.65, z, 'iron', 0.002), box(0.02, 0.58, 0.035, x + 0.1, -0.65, z - 0.01, 'iron', 0)]
    for s in (-0.95, -0.35):
        p.append(tube([(1.22, s, 0.05), (1.2, s, 0.88), (-1.08, s, -2.35), (-1.12, s, -3.2)], 0.015, 'iron', 5))
    for x in (-1.4, 1.4):  # brackets back to the wall, with their plates
        p += [bar((x, -0.03, -0.62), (x, -1.1, -0.03), 0, 'iron', 4, flat=(0.035, 0.035)), box(0.14, 0.03, 0.2, x, -0.018, -0.62, 'iron', 0.004), box(0.14, 0.03, 0.16, x, -0.018, 0.0, 'iron', 0.004)]
    prop('fesc', p, floor=False, ao=0.15)


# ---------- waste ----------
@build
def dumpster():
    # sloped front, ribbed sides, lift pockets, two plastic lids, casters, and years of rust along the bottom
    prof = [(-0.42, 0.18, 0.02), (0.53, 0.18, 0.02), (0.55, 1.2), (0.53, 1.36, 0.02), (-0.55, 1.16, 0.02)]
    p = [plate(prof, 1.88, 'dump', bev=0.012)]
    for x in (-0.94, 0.94):
        for y in (-0.3, 0.02, 0.34):
            p.append(box(0.035, 0.07, 0.96, x, y, 0.68, 'dump', 0.008))
        p += [cut(box(0.16, 1.05, 0.17, x * 1.09, -0.02, 0.76, 'dump', 0.008), box(0.12, 1.2, 0.125, x * 1.09, -0.02, 0.76, 'hole', 0)), box(0.012, 0.4, 0.3, x * 1.012, 0.02, 0.4, 'yellow', 0.002)]
    p += [tube([(-0.95, -0.56, 1.16), (0.95, -0.56, 1.16)], 0, 'dump', 4, flat=(0.05, 0.08)), box(1.9, 0.06, 0.07, 0, 0.55, 1.34, 'dump', 0.008)]
    for x in (-0.62, -0.2, 0.2, 0.62):
        p.append(tube([(x, -0.468, 0.24), (x, -0.578, 1.1)], 0, 'dump', 4, flat=(0.05, 0.03)))
    for x in (-0.475, 0.475):  # the lids: a shallow dome of plastic with a lip and ribs
        L = [box(0.93, 1.13, 0.022, x, 0, 0, 'lid', 0.008, r=0.0), box(0.95, 0.03, 0.06, x, -0.565, -0.018, 'lid', 0.008), box(0.3, 0.05, 0.03, x, -0.59, -0.01, 'lid', 0.01)] + [box(0.045, 0.94, 0.02, x + q, 0, 0.017, 'lid', 0.006) for q in (-0.3, 0, 0.3)]
        p += [move(o, (0, -0.01, 1.285), rx=0.18) for o in L]
        p.append(rod(x - 0.44, x + 0.44, 0.016, 'galv', y=0.575, z=1.395, axis='x', n=8))
    p += [box(0.42, 0.006, 0.2, 0, -0.535, 0.83, 'white', 0, rx=0.128), words('SCOTT CO. SANITATION', 0.036, 0, -0.541, 0.86, 'dump'), words('NO DUMPING', 0.05, 0, -0.5365, 0.79, 'red')]
    for sx in (0.8, -0.8):
        for sy in (0.4, -0.33):
            p += [rod(sx - 0.025, sx + 0.025, 0.07, 'rub', y=sy, z=0.07, axis='x', n=14, c=0.012), rod(sx - 0.028, sx + 0.028, 0.03, 'galv', y=sy, z=0.07, axis='x', n=8), box(0.075, 0.09, 0.1, sx, sy, 0.15, 'galv', 0.006)]
    prop('dumpster', p, wear=0.8, thin=0.02)


@build
def bag():
    # a tied sack: folds running up to the knot, slumped at the bottom
    V, F, n, R = [], [], 22, 15
    from mathutils import noise
    for i in range(R + 1):
        t = i / R
        z = 0.52 * t ** 1.1 if t < 0.86 else 0.44 + (t - 0.86) * 1.35
        r = 0.34 * (math.sin(min(1, 0.22 + t * 0.97) * math.pi) ** 0.6 if t < 0.8 else 0) if t < 0.8 else [0.066, 0.038, 0.062, 0.1][min(3, i - math.ceil(R * 0.8))]
        for k in range(n):
            a = 2 * math.pi * k / n
            f = noise.noise(Vector((math.cos(a) * 1.7, math.sin(a) * 1.7, z * 3.4 + 4))) * 0.2 + (0.09 * (k % 2) + 0.05 * math.sin(a * 5 + z * 9)) * t
            q = r * (1 + f)
            V.append((math.cos(a) * q, math.sin(a) * q * 0.86, max(0.004, z + 0.02 * noise.noise(Vector((a, z * 5, 1))))))
    for i in range(R):
        for k in range(n):
            F.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
    F.append(tuple(range(n - 1, -1, -1)))
    p = [_mesh('bag', V, F, 'bagp'), lathe([(0.462, 0.05), (0.468, 0.06), (0.482, 0.06), (0.488, 0.05)], 'f1', x=0, y=0, n=10, axis='z')]
    prop('bag', p, angle=50, wear=0, ao=0.12)


@build
def bin():
    # a slatted steel litter bin with a domed hood and its liner showing through
    p = [lathe([(0.02, 0.29), (0.05, 0.31), (0.075, 0.31), (0.08, 0.295)], 'green', x=0, y=0, n=24, axis='z'), post(0, 0, 0.05, 0.86, 0.262, 'hole', 20), lathe([(0.845, 0.29), (0.85, 0.315), (0.885, 0.315), (0.895, 0.3)], 'green', x=0, y=0, n=24, axis='z')]
    for i in range(24):
        a = 2 * math.pi * i / 24
        p.append(box(0.046, 0.007, 0.79, math.sin(a) * 0.292, -math.cos(a) * 0.292, 0.46, 'green', 0.0015, rz=a))
    for z in (0.3, 0.62):
        p.append(lathe([(z - 0.018, 0.2965), (z - 0.016, 0.303), (z + 0.016, 0.303), (z + 0.018, 0.2965)], 'green', x=0, y=0, n=24, axis='z'))
    d = lathe([(0.9, 0.27), (0.9, 0.31), (0.93, 0.312), (0.99, 0.28), (1.04, 0.2), (1.065, 0.1), (1.07, 0.0)], 'green', x=0, y=0, n=24, axis='z')
    p += [d, lathe([(0.897, 0.27), (0.92, 0.2), (0.925, 0)], 'hole', x=0, y=0, n=16, axis='z')]
    p += [plate([(-0.13, -0.045, 0.02), (0.13, -0.045, 0.02), (0.13, 0.045, 0.02), (-0.13, 0.045, 0.02)], 0.022, 'steel', bev=0.003, axis='y', x=0, holes=[[(-0.108, -0.028), (0.108, -0.028), (0.108, 0.028), (-0.108, 0.028)]])]
    move(p[-1], (0, -0.28, 0.976), rx=-0.55)
    p.append(plate([(-0.108, -0.028, 0.014), (0.108, -0.028, 0.014), (0.108, 0.028, 0.014), (-0.108, 0.028, 0.014)], 0.014, 'hole', bev=0, axis='y', x=0))
    move(p[-1], (0, -0.28, 0.976), rx=-0.55)
    p += [box(0.17, 0.004, 0.11, 0, -0.3055, 0.46, 'white', 0.001), words('KEEP IT CLEAN', 0.0195, 0, -0.3085, 0.475, 'green'), words('QUAD CITIES', 0.0195, 0, -0.3085, 0.445, 'green')]
    prop('bin', p, ao=0.1)


# ---------- the sidewalk ----------
@build
def bench():
    # cast ends with a scrolled arm, rounded slats bolted on
    p = []
    for x in (-0.8, 0.8):
        p += [tube([(x, -0.27, 0.02), (x, -0.235, 0.2), (x, -0.25, 0.4), (x, -0.1, 0.435), (x, 0.16, 0.42), (x, 0.235, 0.5), (x, 0.30, 0.72), (x, 0.355, 0.93)], 0, 'iron', 4, flat=(0.05, 0.05)),
              tube([(x, 0.3, 0.02), (x, 0.24, 0.16), (x, 0.17, 0.3), (x, 0.16, 0.42)], 0, 'iron', 4, flat=(0.05, 0.05)), tube([(x, -0.238, 0.22), (x, -0.08, 0.3), (x, 0.06, 0.27), (x, 0.2, 0.22)], 0, 'iron', 4, flat=(0.03, 0.022)),
              tube([(x, -0.25, 0.4), (x, -0.27, 0.52), (x, -0.25, 0.6), (x, -0.17, 0.645), (x, 0.0, 0.64), (x, 0.17, 0.62), (x, 0.272, 0.62)], 0, 'iron', 4, flat=(0.055, 0.028)),
              tube([(x, -0.2 + math.cos(a) * 0.035, 0.585 + math.sin(a) * 0.035) for a in (2.2, 3.4, 4.6, 5.8, 7.0, 7.9)], 0.009, 'iron', 5), box(0.1, 0.1, 0.02, x, -0.275, 0.01, 'iron', 0.005), box(0.1, 0.1, 0.02, x, 0.3, 0.01, 'iron', 0.005)]
    for i, y in enumerate((-0.235, -0.135, -0.035, 0.065, 0.155)):
        p.append(box(1.88, 0.082, 0.034, 0, y, (0.448, 0.459, 0.462, 0.457, 0.452)[i], 'slat', 0.009, rx=(-0.12, 0, 0, 0, 0.05)[i]))
        p += [lathe([(0, 0.009), (0.004, 0.008), (0.005, 0)], 'steel', x=0, y=0, n=8, axis='z') for _ in range(0)]
        for x in (-0.8, 0.8):
            p.append(move(lathe([(0, 0.01), (0.004, 0.008), (0.005, 0)], 'steel', x=0, y=0, n=8, axis='z'), (x, y, (0.448, 0.459, 0.462, 0.457, 0.452)[i] + 0.0165)))
    for i in range(4):
        y, z = 0.225 + i * 0.031, 0.575 + i * 0.106
        p.append(box(1.88, 0.03, 0.085, 0, y, z, 'slat', 0.009, rx=-0.28))
    prop('bench', p, ao=0.12)


@build
def hydrant():
    # barrel with its bolted flanges, a fluted bonnet, the pumper cap in front and two hose caps, each on its chain
    p = [lathe([(0.0, 0.155), (0.012, 0.16), (0.03, 0.16), (0.036, 0.15), (0.04, 0.115), (0.075, 0.112), (0.08, 0.142), (0.105, 0.142), (0.11, 0.118), (0.13, 0.108), (0.5, 0.104), (0.55, 0.112), (0.575, 0.12), (0.58, 0.148), (0.61, 0.148), (0.615, 0.13)], 'red', x=0, y=0, n=18, axis='z'),
         lathe([(0.613, 0.132), (0.64, 0.128), (0.69, 0.108), (0.735, 0.07), (0.755, 0.045), (0.76, 0.036), (0.785, 0.034), (0.79, 0.0)], 'yellow', x=0, y=0, n=18, axis='z'), rod(0.785, 0.825, 0.021, 'yellow', x=0, y=0, n=5, axis='z')]
    for i in range(8):
        a = i * H / 2 + 0.39
        p += [post(math.cos(a) * 0.131, math.sin(a) * 0.131, 0.606, 0.626, 0.011, 'dark', 5, 0), post(math.cos(a) * 0.129, math.sin(a) * 0.129, 0.1, 0.116, 0.01, 'dark', 5, 0)]
        p.append(tube([(math.cos(a) * 0.126, math.sin(a) * 0.126, 0.645), (math.cos(a) * 0.106, math.sin(a) * 0.106, 0.697), (math.cos(a) * 0.068, math.sin(a) * 0.068, 0.742)], 0.006, 'yellow', 4))
    def cap(R, L, m):  # pointing to -Y from the barrel
        q = [lathe([(-0.08, R * 0.92), (-0.11, R * 0.92), (-0.112, R * 1.12), (-0.126, R * 1.12), (-0.128, R * 0.98), (-L + 0.02, R * 0.98), (-L, R * 0.8), (-L - 0.004, 0)], m, n=12), rod(-L, -L - 0.026, R * 0.32, m, n=5)]
        for i in range(6):
            a = i * H / 1.5
            q.append(box(0.012, 0.045, 0.01, math.cos(a) * R, -L + 0.045, math.sin(a) * R, m, 0, ry=-a + H))
        return q
    p += [move(o, (0, 0, 0.415)) for o in cap(0.066, 0.18, 'yellow')]
    for s in (-1, 1):
        p += [move(o, (0, 0, 0.44), rz=s * H) for o in cap(0.047, 0.165, 'yellow')]
        p.append(tube([(s * 0.128, -0.05, 0.42), (s * 0.125, -0.075, 0.33), (s * 0.108, -0.085, 0.3), (s * 0.09, -0.07, 0.35)], 0.004, 'galv', 4))
    p.append(tube([(0.045, -0.13, 0.375), (0.075, -0.13, 0.3), (0.08, -0.1, 0.27), (0.07, -0.085, 0.32)], 0.0045, 'galv', 4))
    prop('hydrant', p, ao=0.1)


@build
def newsbox():
    p = [box(0.45, 0.4, 0.56, 0, 0, 0.76, 'nblue', 0.012), box(0.47, 0.43, 0.03, 0, 0, 1.05, 'nblue', 0.01, rx=0.0), box(0.4, 0.012, 0.42, 0, -0.2, 0.82, 'nblue', 0.004)]
    fr = plate([(-0.19, 0.69), (0.19, 0.69), (0.19, 1.02), (-0.19, 1.02)], 0.014, 'steel', holes=[[(-0.165, 0.715), (0.165, 0.715), (0.165, 0.995), (-0.165, 0.995)]], bev=0.003, axis='y', x=-0.212)
    p += [fr, box(0.34, 0.004, 0.29, 0, -0.2085, 0.855, 'glass', 0), box(0.28, 0.003, 0.22, 0, -0.2115, 0.84, 'paper', 0), words('QUAD-CITY TIMELY', 0.026, 0, -0.2135, 0.93, 'ink'), box(0.11, 0.002, 0.09, -0.07, -0.2138, 0.86, 'dark', 0)]
    for i in range(5):
        p.append(box(0.105 if i % 2 else 0.12, 0.002, 0.006, 0.066, -0.2138, 0.895 - i * 0.017, 'ink', 0))
    for i in range(3):
        p.append(box(0.24, 0.002, 0.006, 0, -0.2138, 0.795 - i * 0.018, 'ink', 0))
    p += [box(0.3, 0.02, 0.022, 0, -0.228, 1.005, 'steel', 0.006), box(0.09, 0.05, 0.12, 0.13, -0.19, 1.115, 'steel', 0.008), box(0.004, 0.012, 0.035, 0.13, -0.217, 1.13, 'hole', 0), box(0.04, 0.008, 0.02, 0.13, -0.217, 1.085, 'hole', 0.002),
          box(0.41, 0.004, 0.1, 0, -0.2015, 0.545, 'white', 0.001), words('NEWS  50¢', 0.062, 0, -0.205, 0.545, 'nblue')]
    for s in (-1, 1):
        p.append(box(0.003, 0.3, 0.16, s * 0.2265, 0, 0.8, 'white', 0))
    for sx in (0.19, -0.19):
        for sy in (0.16, -0.16):
            p += [box(0.035, 0.035, 0.48, sx, sy, 0.24, 'dark', 0.004), box(0.06, 0.06, 0.012, sx, sy, 0.006, 'dark', 0.003)]
    p += [box(0.4, 0.34, 0.015, 0, 0, 0.17, 'dark', 0.003)]
    prop('newsbox', p, ao=0.1)


@build
def mailbox():
    # a collection box: rolled top, pull-down hopper with its grip, pickup card, locked door, bolted feet
    r = 0.235
    prof = [(-0.245, 0.27, 0.012), (0.245, 0.27, 0.012)] + [(0.245 * math.cos(math.pi * i / 14), 0.98 + 0.24 * math.sin(math.pi * i / 14)) for i in range(15)]
    p = [plate(prof, 0.45, 'blue', bev=0.01), plate([(y * 1.03, 0.98 + (z - 0.98) * 1.03) for y, z in prof[2:17]] + [(-0.245, 0.95), (0.245, 0.95)], 0.46, 'blue', bev=0.004)]
    p += [box(0.37, 0.016, 0.17, 0, -0.243, 0.99, 'blue', 0.008, rx=-0.16), box(0.38, 0.02, 0.02, 0, -0.262, 0.91, 'steel', 0.005), tube([(-0.13, -0.26, 1.03), (-0.13, -0.3, 1.035), (0.13, -0.3, 1.035), (0.13, -0.26, 1.03)], 0.009, 'steel', 6),
          box(0.3, 0.004, 0.03, 0, -0.243, 1.085, 'white', 0.001, rx=-0.45), box(0.34, 0.008, 0.46, 0, -0.247, 0.6, 'blue', 0.005), box(0.17, 0.004, 0.13, 0, -0.253, 0.7, 'white', 0.001), box(0.03, 0.012, 0.05, 0.13, -0.253, 0.6, 'steel', 0.004), words('MAIL', 0.075, 0, -0.2515, 0.5, 'white')]
    for i in range(4):
        p.append(box(0.13 - i % 2 * 0.03, 0.002, 0.007, 0, -0.2562, 0.735 - i * 0.022, 'ink', 0))
    for s in (-1, 1):
        o = label('RIVER POST', 0.062, (s * 0.2255, 0, 0.74), 'white', s, depth=0.001)
        p += [o, box(0.003, 0.3, 0.012, s * 0.2262, 0, 0.68, 'red', 0)]
    p += [box(0.47, 0.51, 0.025, 0, 0, 0.27, 'blue', 0.006)]
    for sx in (-0.2, 0.2):
        for sy in (-0.21, 0.21):
            p += [plate([(-0.02, 0), (0.02, 0), (0.02, 0.27), (-0.02, 0.27)], 0.04, 'blue', bev=0.004, x=sx), box(0.075, 0.08, 0.014, sx * 1.02, sy * 1.02, 0.007, 'blue', 0.003), post(sx * 1.1, sy * 1.1, 0.012, 0.024, 0.009, 'steel', 6)]
            move(p[-3], (0, sy, 0))
    prop('mailbox', p, ao=0.12)


@build
def meter():
    p = [lathe([(0.0, 0.085), (0.012, 0.085), (0.02, 0.05), (0.05, 0.042), (0.06, 0.03)], 'pole', x=0, y=0, n=16, axis='z'), post(0, 0, 0.03, 1.08, 0.03, 'pole', 14), lathe([(1.03, 0.032), (1.04, 0.042), (1.07, 0.044), (1.09, 0.05)], 'pole', x=0, y=0, n=16, axis='z')]
    head = [(-0.075, 1.08, 0.02), (0.075, 1.08, 0.02), (0.092, 1.26), (0.09, 1.33)] + [(math.cos(a) * 0.09, 1.34 + math.sin(a) * 0.09) for a in [math.pi * i / 10 for i in range(1, 10)]] + [(-0.09, 1.33), (-0.092, 1.26)]
    p += [plate(head, 0.12, 'galv', bev=0.014, seg=2, axis='y', x=0)]
    dome = [(math.cos(a) * 0.066, 1.335 + math.sin(a) * 0.066) for a in [math.pi * i / 10 for i in range(11)]] + [(-0.066, 1.29), (0.066, 1.29)]
    p += [plate(dome, 0.012, 'steel', bev=0.003, axis='y', x=-0.061), plate([(x * 0.86, 1.32 + (z - 1.32) * 0.84) for x, z in dome], 0.005, 'glass', bev=0.001, axis='y', x=-0.0675), box(0.08, 0.002, 0.03, 0, -0.0712, 1.315, 'frost', 0), words('EXPIRED', 0.0135, 0, -0.0728, 1.315, 'red'),
          box(0.075, 0.008, 0.095, 0, -0.063, 1.2, 'dark', 0.004), box(0.004, 0.004, 0.03, 0.018, -0.068, 1.215, 'hole', 0), box(0.03, 0.004, 0.006, -0.015, -0.068, 1.225, 'white', 0), lathe([(-0.066, 0.017), (-0.078, 0.016), (-0.08, 0)], 'steel', x=-0.015, z=1.185, n=12), box(0.004, 0.012, 0.03, -0.015, -0.083, 1.185, 'steel', 0.001), box(0.1, 0.003, 0.02, 0, -0.0615, 1.125, 'f5', 0.0005), words('2 HR  8-6', 0.0135, 0, -0.0635, 1.125, 'white')]
    p.append(lathe([(0.055, 0.02), (0.063, 0.02), (0.065, 0)], 'steel', x=0, z=1.19, n=12))
    prop('meter', p, ao=0.06)


@build
def busstop():
    # a steel frame, a barrel roof with a light strip, clear glass shown by its clips and frosted bands, a lit ad, a bench, a route sign
    p = []
    for x in (-1.55, 1.55):
        for y in (-0.6, 0.62):
            p += [box(0.075, 0.075, 2.36, x, y, 1.18, 'dark', 0.008), box(0.16, 0.16, 0.014, x, y, 0.007, 'dark', 0)]
        p += [box(0.05, 1.22, 0.07, x, 0.01, 2.33, 'dark', 0.006)]
    rf = [(-0.74, 2.38), (-0.74, 2.44, 0.01)] + [(-0.72 + 1.44 * i / 8, 2.45 + 0.09 * math.sin(math.pi * i / 8)) for i in range(1, 8)] + [(0.74, 2.44, 0.01), (0.74, 2.38)]
    p += [plate(rf, 3.3, 'dark', bev=0.008), box(2.6, 0.12, 0.02, 0, 0.0, 2.372, 'frost', 0.004), words('ROUTE 12', 0.05, 0, -0.7435, 2.41, 'white')]
    for x0, x1 in ((-1.5, -0.5), (-0.48, 0.5), (0.52, 1.5)):
        c, w = (x0 + x1) / 2, x1 - x0
        p.append(plate([(x0, 0.25), (x1, 0.25), (x1, 2.24), (x0, 2.24)], 0.03, 'dark', holes=[[(x0 + 0.022, 0.272), (x1 - 0.022, 0.272), (x1 - 0.022, 2.218), (x0 + 0.022, 2.218)]], bev=0.004, axis='y', x=0.62))
        for z, h in ((0.36, 0.17), (1.32, 0.09)):
            p.append(box(w - 0.044, 0.008, h, c, 0.62, z, 'frost', 0))
        for i in range(5):
            p.append(box(0.05, 0.008, 0.02, x0 + 0.1 + i * (w - 0.2) / 4, 0.62, 1.42, 'frost', 0))
    p.append(plate([(-0.5, 0.25), (0.55, 0.25), (0.55, 2.24), (-0.5, 2.24)], 0.03, 'dark', holes=[[(-0.478, 0.272), (0.528, 0.272), (0.528, 2.218), (-0.478, 2.218)]], bev=0.004, x=1.55))
    for z, h in ((0.36, 0.17), (1.32, 0.09)):
        p.append(box(0.008, 1.006, h, 1.55, 0.025, z, 'frost', 0))
    p += [box(0.14, 1.12, 1.84, -1.55, 0.03, 1.27, 'dark', 0.012)]
    for s in (-1, 1):  # the ad: a poster behind glass on both sides
        x = -1.55 + s * 0.0715
        p += [box(0.006, 0.98, 1.64, x, 0.03, 1.29, 'beige', 0.001), box(0.004, 0.98, 0.5, x + s * 0.003, 0.03, 0.75, 'flagr', 0)]
        for t, sz, z, m in (('RIVER', 0.24, 1.88, 'flagr'), ('BANDITS', 0.2, 1.67, 'flagr'), ('TICKETS $9', 0.1, 0.8, 'white')):
            p.append(label(t, sz, (x + s * 0.0065, 0.03, z), m, s, depth=0.001))
        b = lathe([(x + s * 0.003, 0.2), (x + s * 0.007, 0.2), (x + s * 0.008, 0)], 'white', y=0.03, z=1.28, n=16, axis='x')
        p.append(b)
        for q in (-1, 1):
            p.append(tube([(x + s * 0.0085, 0.03 + q * (0.2 - 0.085 * math.cos(a)) , 1.28 + math.sin(a) * 0.2) for a in (-0.9, 0, 0.9)], 0.006, 'flagr', 3))
    for i in range(3):
        p.append(box(1.75, 0.09, 0.03, 0.25, 0.24 + i * 0.105, 0.46, 'galv', 0))
    for x in (-0.45, 0.25, 0.95):
        p += [box(0.04, 0.3, 0.03, x, 0.345, 0.432, 'dark', 0), box(0.04, 0.04, 0.43, x, 0.42, 0.215, 'dark', 0)]
        p.append(tube([(x, 0.22, 0.47), (x, 0.22, 0.63), (x, 0.26, 0.66), (x, 0.42, 0.66), (x, 0.45, 0.62), (x, 0.45, 0.47)], 0.012, 'dark', 5))
    prop('busstop', p, ao=0.3, samples=16)


@build
def planter():
    # a square cast planter in full flower
    random.seed(7)
    p = [loft([(0, 0.0, 0.86, 0.86, 0.03), (0, 0.06, 0.88, 0.88, 0.03), (0, 0.075, 0.84, 0.84, 0.03), (0, 0.5, 0.95, 0.95, 0.03), (0, 0.515, 1.0, 1.0, 0.03), (0, 0.6, 1.0, 1.0, 0.03)], 'dark', n=2)]
    p[-1].data.transform(Matrix.Identity(4))
    for a in range(4):
        q = plate([(-0.3, 0.14), (0.3, 0.14), (0.33, 0.44), (-0.33, 0.44)], 0.012, 'dark', bev=0.004, axis='y', x=0, holes=[[(-0.27, 0.17), (0.27, 0.17), (0.3, 0.41), (-0.3, 0.41)]])
        p.append(move(move(q, (0, -0.4555, 0), rx=0.115, piv=(0, 0, 0.3)), rz=a * H))
    p.append(box(0.93, 0.93, 0.02, 0, 0, 0.6, 'soil', 0))
    foliage(p, 0.41, 0.41, 0.6, 95, 0.17, 34, ('f1', 'f1', 'f2', 'f3', 'f4'))
    prop('planter', p, ao=0.12, angle=60)


def leaf_(x, y, z, L, w, yaw, tilt, m):
    """one blade: a folded diamond"""
    o = _mesh('leaf', [(0, 0, 0), (-w / 2, L * 0.45, 0.008), (0, L, -0.02 * L / 0.15), (w / 2, L * 0.45, 0.008)], [(0, 2, 1), (0, 3, 2)], m)
    return up_(move(o, (x, y, z), rx=tilt, rz=yaw))


def up_(o):
    for f in o.data.polygons:
        if f.normal.z < 0:
            f.flip()
    o.data.update()
    return o


def foliage(p, hx, hy, z, n, L, blooms, cols, up=0.18):
    """a mound of leaf rosettes over a hx by hy bed, blooms standing in it"""
    for i in range(n):
        x, y = random.uniform(-hx, hx), random.uniform(-hy, hy)
        h = up * (1 - 0.6 * max(abs(x) / hx, abs(y) / hy) ** 2)
        a0 = random.uniform(0, 6)
        for k in range(5):
            p.append(leaf_(x, y, z + h * random.uniform(0.1, 0.8), L * random.uniform(0.75, 1.15), L * 0.42, a0 + k * 1.26, random.uniform(0.15, 0.8), random.choice(('leaf', 'leaf', 'leafd', 'leafl'))))
    for i in range(blooms):
        x, y = random.uniform(-hx, hx) * 0.92, random.uniform(-hy, hy) * 0.92
        h = z + up * (1.15 - 0.55 * max(abs(x) / hx, abs(y) / hy) ** 2) + random.uniform(-0.02, 0.05)
        m, r = random.choice(cols), random.uniform(0.042, 0.062)
        V = [(0, 0, -0.004)]
        for k in range(10):
            a, q = k * math.pi / 5, r * (1 if k % 2 == 0 else 0.62)
            V.append((math.cos(a) * q, math.sin(a) * q, 0.012 if k % 2 == 0 else 0.004))
        o = _mesh('bloom', V, [(0, k + 1, (k + 1) % 10 + 1) for k in range(10)], m)
        rx, ry = random.uniform(-0.5, 0.5), random.uniform(-0.5, 0.5)
        p += [up_(move(o, (x, y, h), rx=rx, ry=ry)), move(lathe([(0, 0.011), (0.008, 0.008), (0.01, 0)], 'f2' if m != 'f2' else 'soil', x=0, y=0, n=5, axis='z'), (x, y, h), rx=rx, ry=ry)]


@build
def flowers():
    # a raised brick bed, two courses and a cap, planted thick
    random.seed(5)
    p = [plate([(-0.8, -0.4), (0.8, -0.4), (0.8, 0.4), (-0.8, 0.4)], 0.2, 'brick', holes=[[(-0.7, -0.3), (0.7, -0.3), (0.7, 0.3), (-0.7, 0.3)]], bev=0.004, axis='z', x=0.1), plate([(-0.82, -0.42), (0.82, -0.42), (0.82, 0.42), (-0.82, 0.42)], 0.045, 'concrete', holes=[[(-0.69, -0.29), (0.69, -0.29), (0.69, 0.29), (-0.69, 0.29)]], bev=0.006, axis='z', x=0.2225), box(1.42, 0.62, 0.02, 0, 0, 0.2, 'soil', 0)]
    foliage(p, 0.63, 0.24, 0.2, 100, 0.13, 36, ('f1', 'f2', 'f3', 'f4', 'f5'), up=0.15)
    prop('flowers', p, ao=0.12, angle=60)


@build
def hedge():
    # a clipped box hedge: a rounded body under a coat of leaves
    random.seed(9)
    from mathutils import noise
    n, V, F = 0, [], []
    p = [box(1.92, 0.7, 0.94, 0, 0, 0.47, 'leafm', 0.12, r=0.0)]
    faces = [((0, -0.36), 1.0, 0), ((0, 0.36), 1.0, math.pi)]
    for i in range(900):  # leaves all over it, more on the top
        k = random.random()
        if k < 0.27:
            x, y, z, yaw, t = random.uniform(-0.94, 0.94), random.uniform(-0.33, 0.33), 0.94, random.uniform(0, 6.3), random.uniform(0.2, 0.9)
        elif k < 0.88:
            s = random.choice((-1, 1))
            x, y, z, yaw, t = random.uniform(-0.96, 0.96), s * 0.345, random.uniform(0.02, 0.9), (math.pi if s < 0 else 0) + random.uniform(-1.2, 1.2), random.uniform(0.35, 1.45)
        else:
            s = random.choice((-1, 1))
            x, y, z, yaw, t = s * 0.95, random.uniform(-0.33, 0.33), random.uniform(0.04, 0.92), -s * H + random.uniform(-1.2, 1.2), random.uniform(0.35, 1.45)
        L = random.uniform(0.11, 0.19)
        p.append(leaf_(x, y, z - 0.01, L, L * 0.62, yaw, t, random.choice(('leafd', 'leaf', 'leaf', 'leafl', 'leaf'))))
    prop('hedge', p, ao=0.16, angle=60)


# ---------- fences ----------
@build
def picket():
    p = [box(2.4, 0.035, 0.085, 0, 0.008, 0.3, 'wpaintH', 0.004), box(2.4, 0.035, 0.085, 0, 0.008, 0.75, 'wpaintH', 0.004), box(0.1, 0.1, 1.08, -1.2, 0, 0.54, 'wpaint', 0.006), box(0.13, 0.13, 0.025, -1.2, 0, 1.09, 'wpaint', 0.006),
         lathe([(1.1, 0.07), (1.15, 0.02), (1.165, 0.012), (1.17, 0)], 'wpaint', x=-1.2, y=0, n=4, axis='z', a0=H / 2)]
    for k in range(12):
        x = -1.05 + k * 0.1955
        p.append(plate([(x - 0.045, 0.05), (x + 0.045, 0.05), (x + 0.045, 0.93, 0.004), (x + 0.018, 0.985, 0.004), (x, 1.01, 0.012), (x - 0.018, 0.985, 0.004), (x - 0.045, 0.93, 0.004)], 0.02, 'wpaint', bev=0.003, axis='y', x=-0.0205))
    prop('picket', p, ao=0.08)


@build
def chainlink():
    # woven diamonds, a top rail, a tension wire, a post with its cap and bands
    p = [post(-1.5, 0, 0, 1.84, 0.03, 'galv', 12), lathe([(1.83, 0.034), (1.86, 0.034), (1.885, 0.02), (1.89, 0)], 'galv', x=-1.5, y=0, n=12, axis='z'), tube([(-1.5, 0, 1.79), (1.5, 0, 1.79)], 0.021, 'galv', 8), tube([(-1.5, 0.0, 0.06), (1.5, 0.0, 0.06)], 0.004, 'galv', 3)]
    for z in (0.25, 0.9, 1.5):
        p.append(rod(z - 0.012, z + 0.012, 0.034, 'galv', x=-1.5, y=0, n=12, axis='z', c=0.001))
    s, H_ = 0.15, 1.72  # each wire a flat zigzag strip across the diamond's height
    n = 20
    for k in range(-11, n):
        for d in (1, -1):
            a, b = Vector((-1.5 + k * s, 0.05)), Vector((-1.5 + k * s + H_, 0.05 + H_))
            t0, t1 = max(0, (-1.5 - a.x) / H_), min(1, (1.5 - a.x) / H_)
            if t1 - t0 < 0.03:
                continue
            q0, q1 = a.lerp(b, t0), a.lerp(b, t1)
            if d < 0:
                q0, q1 = Vector((-q0.x, q0.y)), Vector((-q1.x, q1.y))
            p.append(bar((q0.x, d * 0.004, q0.y), (q1.x, d * 0.004, q1.y), 0.0036, 'galv', 3))
    prop('chainlink', p, ao=0.03, wear=0, low=0.6)


# ---------- lights and signals ----------
@build
def streetlight():
    # a tapered octagonal pole on its bolted base, a long curved arm, a flat cobra head
    p = [lathe([(0, 0.24), (0.02, 0.25), (0.42, 0.24), (0.45, 0.22), (0.45, 0.0)], 'concrete', x=0, y=0, n=16, axis='z'), box(0.34, 0.34, 0.025, 0, 0, 0.462, 'pole', 0.004), lathe([(0.47, 0.115), (0.5, 0.11), (7.55, 0.066), (7.6, 0.07), (7.63, 0.05), (7.64, 0)], 'pole', x=0, y=0, n=8, axis='z', a0=math.pi / 8), box(0.012, 0.11, 0.24, 0, -0.105, 0.95, 'pole', 0.004)]
    p[-1].data.transform(Matrix.Identity(4))
    for a in range(4):
        x, y = (0.13 if a % 2 else -0.13), (0.13 if a > 1 else -0.13)
        p += [post(x, y, 0.45, 0.53, 0.012, 'galv', 6), post(x, y, 0.474, 0.5, 0.022, 'galv', 6)]
    arm = bez((0, -0.03, 7.12), (0, -0.55, 7.62), (0, -1.1, 7.86), (0, -1.98, 7.9), 9)
    p += [tube(arm, 0.034, 'pole', 8), tube(bez((0, -0.04, 6.72), (0, -0.5, 7.1), (0, -0.7, 7.45), (0, -0.98, 7.74), 5), 0.018, 'pole', 6), lathe([(7.06, 0.078), (7.07, 0.085), (7.18, 0.085), (7.19, 0.078)], 'pole', x=0, y=0, n=12, axis='z')]
    # the head: a flat tapering shell, its lens below (its own glowing object)
    p += [loft([(-1.86, 7.895, 0.1, 0.09, 0.03), (-2.0, 7.89, 0.2, 0.115, 0.04), (-2.2, 7.865, 0.33, 0.14, 0.05), (-2.45, 7.85, 0.36, 0.13, 0.05), (-2.6, 7.835, 0.26, 0.08, 0.03)], 'pole', n=2, sub=2, cap=0.01), box(0.33, 0.58, 0.03, 0, -2.29, 7.765, 'dark', 0.006), post(0, -2.12, 7.92, 7.985, 0.032, 'dark', 10)]
    prop('streetlight', p, ao=0.2)
    lens = lathe([(7.752, 0.15), (7.735, 0.135), (7.72, 0.08), (7.717, 0)], 'lamp', x=0, y=0, n=12, axis='z')
    prop('streetlight_lens', [move(lens, (0, -2.29, 0), s=(1, 1.75, 1))], floor=False, wear=0, low=1)


@build
def signal():
    # three sections with tunnel visors on a yellow-edged back plate, hung from a bracket; the lamps are the game's
    p = [plate([(-0.29, -0.6, 0.05), (0.29, -0.6, 0.05), (0.29, 0.6, 0.05), (-0.29, 0.6, 0.05)], 0.012, 'dark', bev=0.003, axis='y', x=0.05), plate([(-0.29, -0.6, 0.05), (0.29, -0.6, 0.05), (0.29, 0.6, 0.05), (-0.29, 0.6, 0.05)], 0.006, 'yellow', holes=[arcs([(-0.262, -0.572, 0.03), (0.262, -0.572, 0.03), (0.262, 0.572, 0.03), (-0.262, 0.572, 0.03)])], bev=0.001, axis='y', x=0.0395)]
    for z in (0.32, 0, -0.32):
        p += [box(0.33, 0.2, 0.312, 0, -0.03, z, 'sigy', 0.016), box(0.3, 0.03, 0.285, 0, -0.137, z, 'sigy', 0.01), box(0.012, 0.03, 0.05, 0.166, -0.12, z + 0.08, 'dark', 0.003), box(0.012, 0.03, 0.05, 0.166, -0.12, z - 0.08, 'dark', 0.003),
              lathe([(-0.15, 0.148), (-0.162, 0.148), (-0.163, 0.128), (-0.152, 0.126)], 'dark', z=z, n=20), lathe([(-0.158, 0.128), (-0.158, 0)], 'hole', z=z, n=20)]
        V, F, n = [], [], 16  # the visor: a tube cut away underneath, longer at the top
        for i in range(n + 1):
            a = -0.62 + (math.pi + 1.24) * i / n
            L = 0.1 + 0.13 * max(0, math.sin(a)) ** 0.8
            for r in (0.142, 0.135):
                V += [(math.cos(a) * r, -0.15, z + math.sin(a) * r), (math.cos(a) * r, -0.15 - L, z + math.sin(a) * r)]
        for i in range(n):
            a, b = i * 4, i * 4 + 4
            F += [(a, b, b + 1, a + 1), (a + 2, a + 3, b + 3, b + 2), (a + 1, b + 1, b + 3, a + 3)]
        F += [(0, 1, 3, 2), (n * 4, n * 4 + 2, n * 4 + 3, n * 4 + 1)]
        p.append(_mesh('visor', V, F, 'dark'))
    p += [post(0, 0.0, 0.48, 0.66, 0.026, 'galv', 10), box(0.12, 0.12, 0.03, 0, 0, 0.49, 'galv', 0.005), box(0.17, 0.16, 0.12, 0, 0, 0.65, 'galv', 0.01), rod(-0.04, 0.17, 0.012, 'steel', y=0, z=0.65, axis='x', n=6)]
    prop('signal', p, ao=0.09, floor=False)


@build
def sigpole():
    # the signal's pole, a metre high here for every metre there: standing from 0 to 6.2 m, with its base and arm plate
    p = [box(0.42, 0.42, 0.03, 0, 0, 0.055, 'galv', 0.004), lathe([(0, 0.32), (0.04, 0.32), (0.042, 0)], 'concrete', x=0, y=0, n=18, axis='z'), lathe([(0.06, 0.16), (0.12, 0.158), (0.14, 0.135), (6.16, 0.105), (6.2, 0.11), (6.235, 0.07), (6.245, 0)], 'galv', x=0, y=0, n=14, axis='z'), box(0.13, 0.02, 0.24, 0, -0.127, 0.75, 'galv', 0.006), box(0.2, 0.3, 0.32, 0, -0.03, 6.0, 'galv', 0.012), box(0.16, 0.12, 0.24, -0.0, -0.17, 2.2, 'galv', 0.01)]
    for a in range(4):
        x, y = (0.16 if a % 2 else -0.16), (0.16 if a > 1 else -0.16)
        p += [post(x, y, 0.07, 0.12, 0.022, 'steel', 6)]
    # the push button and its sign, on the walker's side
    p += [box(0.1, 0.05, 0.14, 0, -0.14, 1.08, 'yellow', 0.008), lathe([(-0.165, 0.028), (-0.178, 0.026), (-0.18, 0)], 'steel', z=1.07, n=12), box(0.13, 0.006, 0.2, 0, -0.142, 1.3, 'white', 0.001), words('PUSH TO', 0.026, 0, -0.147, 1.35, 'ink'), words('CROSS', 0.03, 0, -0.147, 1.3, 'ink')]
    prop('sigpole', p, ao=0.2)


@build
def sigarm():
    # the mast arm, one metre long towards -Y: the game stretches it to the road's width
    prop('sigarm', [tube([(0, 0, 0), (0, -0.25, 0), (0, -0.5, 0), (0, -0.75, 0), (0, -1, 0)], 0.052, 'galv', 10)], floor=False, wear=0, low=0.9)


@build
def stop():
    # the whole stop sign: a punched square post, the aluminium octagon with its rolled edge, white border and word
    c, o8 = 2.3, lambda r: [(math.cos(math.pi / 8 + i * H / 2) * r, 2.3 + math.sin(math.pi / 8 + i * H / 2) * r) for i in range(8)]
    p = [box(0.05, 0.05, 2.68, 0, 0, 1.34, 'galv', 0.003), box(0.062, 0.062, 0.5, 0, 0, 0.25, 'galv', 0.003), plate(o8(0.392), 0.006, 'galv', bev=0.0015, axis='y', x=-0.034, r=0.03), plate(o8(0.388), 0.003, 'flagw', bev=0.0005, axis='y', x=-0.0395, r=0.03), plate(o8(0.368), 0.003, 'red', bev=0.0005, axis='y', x=-0.0425, r=0.02)]
    for i in range(26):
        p.append(box(0.013, 0.003, 0.013, 0, -0.0252, 0.6 + i * 0.053 if i < 24 else 1.9, 'hole', 0) if i < 24 else box(0.013, 0.003, 0.013, 0, 0.0252, 2.0 + (i - 24) * 0.4, 'steel', 0))
    t = words('STOP', 0.37, 0, -0.0452, 2.3, 'white', 0.78)
    p += [t]
    for z in (2.05, 2.55):
        p.append(lathe([(-0.044, 0.014), (-0.048, 0.012), (-0.049, 0)], 'steel', z=z, n=8))
    prop('stop', p, ao=0.06, wear=0.1)


# ---------- poles and yards ----------
@build
def upole():
    prop('upole', upole_(), ao=0.3, thin=0.02)


@build
def upolet():
    p = upole_()
    # a pole-top transformer in its hanger, with bushings, a lid band, cooling fins and its drop wires
    p += [lathe([(7.9, 0.28), (7.93, 0.31), (8.72, 0.31), (8.73, 0.33), (8.79, 0.33), (8.84, 0.27), (8.88, 0.1), (8.885, 0)], 'galv', x=0, y=-0.47, n=20, axis='z')]
    for a in (-0.9, -0.45, 0, 0.45, 0.9):
        p.append(box(0.012, 0.07, 0.5, math.sin(a) * 0.335, -0.47 - math.cos(a) * 0.335, 8.28, 'galv', 0.003, rz=a))
    for z in (8.1, 8.6):
        p.append(box(0.16, 0.1, 0.07, 0, -0.17, z, 'galv', 0.006))
    for x in (-0.13, 0.13):
        p += [lathe([(8.82, 0.035)] + [(8.86 + i * 0.03, 0.045 if i % 2 else 0.03) for i in range(6)] + [(9.03, 0.015), (9.04, 0)], 'brick', x=x, y=-0.44, n=10, axis='z'), tube([(x, -0.44, 9.03), (x * 1.6, -0.35, 9.3), (x * 4, -0.12, 9.7), (x * 7, 0, 10.0)], 0.008, 'iron', 4)]
    p += [words('37.5', 0.13, 0, -0.785, 8.35, 'ink'), tube([(0.2, -0.24, 8.2), (0.24, -0.1, 7.9), (0.17, 0.0, 7.4), (0.17, 0.0, 0.4)], 0.02, 'galv', 6)]
    prop('upolet', p, ao=0.3, thin=0.02)


def upole_():
    # a treated pine pole: crossarm on its bolts and flat braces, bell insulators, a ground wire, climbing steps, a tag
    p = [lathe([(0, 0.172), (3, 0.16), (7, 0.144), (10.5, 0.13), (10.58, 0.12), (10.6, 0)], 'oldV', x=0, y=0, n=12, axis='z'), box(2.44, 0.11, 0.13, 0, -0.16, 9.85, 'old', 0.006)]
    for s in (-1, 1):
        p += [tube([(s * 0.62, -0.222, 9.82), (0.0 + s * 0.02, -0.15, 9.2)], 0, 'galv', 4, flat=(0.01, 0.04))]
    ins = [(0.0, 0.03), (0.05, 0.03), (0.055, 0.06), (0.075, 0.062), (0.085, 0.034), (0.11, 0.034), (0.115, 0.054), (0.135, 0.055), (0.15, 0.03), (0.18, 0.026), (0.2, 0.034), (0.215, 0.03), (0.22, 0)]
    for x in (-1.05, 1.05):
        p += [lathe([(9.91 + t, r) for t, r in ins], 'brick', x=x, y=-0.0, n=10, axis='z'), post(x, 0, 9.86, 9.93, 0.013, 'galv', 6), box(0.05, 0.16, 0.02, x, -0.06, 9.925, 'galv', 0.003)]
    p += [lathe([(10.58 + t, r) for t, r in ins], 'brick', x=0, y=0, n=10, axis='z'), tube([(0.1, -0.13, 0.1), (0.095, -0.125, 3), (0.085, -0.115, 7), (0.08, -0.1, 9.7)], 0.006, 'brass', 4), box(0.012, 0.09, 2.4, 0.108, -0.115, 1.25, 'old', 0.003, rz=0.7), box(0.1, 0.008, 0.14, 0, -0.168, 1.75, 'galv', 0.002), words('QC 4417', 0.024, 0, -0.1735, 1.75, 'ink')]
    for i in range(7):
        s = 1 if i % 2 else -1
        p.append(rod(s * 0.12, s * 0.27, 0.011, 'galv', y=0, z=3.2 + i * 0.55, axis='x', n=6))
    p.append(lathe([(2.05, 0.168), (2.05, 0.171), (2.45, 0.169), (2.45, 0.166)], 'galv', x=0, y=0, n=12, axis='z'))
    return p


@build
def shed():
    # a backyard shed: lap siding, corner boards, double doors with strap hinges, a little window, a shingled roof on fascias
    W, D, Z = 2.4, 3.0, 2.1
    p = [box(W + 0.06, D + 0.06, 0.1, 0, 0, 0.05, 'old', 0.006), box(W, D, Z - 0.1, 0, 0, Z / 2 + 0.05, 'shedw', 0), ]
    gab = [(-W / 2, Z), (W / 2, Z), (0, Z + 0.76)]
    p.append(plate(gab, D, 'shedw', bev=0, axis='y', x=0))
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.append(box(0.09, 0.09, Z, sx * (W / 2 - 0.02), sy * (D / 2 - 0.02), Z / 2 + 0.03, 'wpaint', 0.004))
        a = math.atan2(0.8, W / 2)
        L = math.hypot(0.8, W / 2) + 0.17
        r = box(L, D + 0.34, 0.05, 0, 0, 0, 'shing', 0.004)
        p.append(move(r, (sx * (math.cos(a) * L / 2 - 0.0), 0, Z + 0.82 - math.sin(a) * L / 2), ry=sx * a))
        for sy in (-1, 1):
            f = box(L, 0.025, 0.12, 0, 0, 0, 'wpaintH', 0.003)
            p.append(move(f, (sx * math.cos(a) * L / 2, sy * (D / 2 + 0.16), Z + 0.76 - math.sin(a) * L / 2), ry=sx * a))
    p.append(box(0.2, D + 0.37, 0.035, 0, 0, Z + 0.842, 'shing', 0.006))
    y = -D / 2 - 0.02
    p += [box(1.42, 0.03, 0.09, 0, y, 1.92, 'wpaintH', 0.004), box(0.08, 0.03, 1.8, -0.69, y, 1.0, 'wpaint', 0.004), box(0.08, 0.03, 1.8, 0.69, y, 1.0, 'wpaint', 0.004)]
    for s in (-1, 1):
        x = s * 0.325
        p.append(box(0.632, 0.03, 1.74, x, y, 0.99, 'red', 0.004))
        for zz in (0.19, 0.99, 1.79):
            p.append(box(0.62, 0.02, 0.1, x, y - 0.022, zz, 'wpaintH', 0.003))
        for q in (-1, 1):
            p.append(box(0.085, 0.02, 1.7, x + q * 0.27, y - 0.0215, 0.99, 'wpaint', 0.003))
        for zz in (0.24, 1.74):
            p.append(box(0.3, 0.01, 0.035, s * 0.5, y - 0.036, zz, 'iron', 0.002))
    p += [box(0.022, 0.035, 0.12, 0.05, y - 0.045, 1.05, 'iron', 0.004), box(0.05, 0.035, 0.05, 0.0, y - 0.045, 0.94, 'brass', 0.006)]
    x = W / 2 + 0.012
    p += [box(0.03, 0.74, 0.56, x, 0.1, 1.4, 'wpaint', 0.004), box(0.012, 0.62, 0.44, x + 0.014, 0.1, 1.4, 'glass', 0), box(0.014, 0.03, 0.44, x + 0.017, 0.1, 1.4, 'wpaint', 0), box(0.014, 0.62, 0.03, x + 0.017, 0.1, 1.4, 'wpaintH', 0)]
    prop('shed', p, ao=0.35)


@build
def swing():
    p = []
    for x in (-1.6, 1.6):
        for s in (-1, 1):
            p.append(bar((x, s * 0.03, 2.3), (x * 1.04, s * 0.9, 0.0), 0.038, 'green', 10))
        p += [bar((x * 1.018, -0.42, 1.2), (x * 1.018, 0.42, 1.2), 0.022, 'green', 8), box(0.12, 0.16, 0.13, x, 0, 2.3, 'galv', 0.012)]
    p.append(rod(-1.75, 1.75, 0.045, 'green', y=0, z=2.31, axis='x', n=12))
    for i, x in enumerate((-0.7, 0.7)):
        for s in (-0.22, 0.22):
            p += [box(0.05, 0.03, 0.09, x + s, 0, 2.24, 'galv', 0.004), tube([(x + s, 0, 2.2), (x + s * 1.02, 0, 0.53)], 0.0075, 'galv', 4)]
            p += [tube([(x + s * 1.02 + math.cos(a) * 0.018, 0, 0.6 + k * 0.2 + math.sin(a) * 0.03) for a in (0, 1.57, 3.14, 4.71)], 0.004, 'galv', 3, closed=True) for k in range(8)]
        p.append(tube([(x - 0.24, 0, 0.55), (x - 0.18, 0, 0.485), (x - 0.07, 0, 0.455), (x + 0.07, 0, 0.455), (x + 0.18, 0, 0.485), (x + 0.24, 0, 0.55)], 0, 'yellow' if i else 'nblue', 4, flat=(0.024, 0.15)))
    prop('swing', p, ao=0.12)


@build
def tramp():
    # mat on its springs, a padded rim, W legs, foam-wrapped net poles and the net's top hoop
    p = [lathe([(0.885, 1.62), (0.895, 1.62), (0.895, 0)], 'mesh', x=0, y=0, n=32, axis='z'), lathe([(0.9, 1.6), (0.915, 1.61), (0.935, 1.68), (0.94, 1.82), (0.925, 1.93), (0.89, 1.95), (0.88, 1.93)], 'pad', x=0, y=0, n=28, axis='z', caps=False),
         tube([(math.cos(2 * math.pi * i / 28) * 1.84, math.sin(2 * math.pi * i / 28) * 1.84, 0.86) for i in range(24)], 0.028, 'galv', 5, closed=True), lathe([(0.897, 0.42), (0.899, 0.42), (0.899, 0.36), (0.897, 0.36)], 'white', x=0, y=0, n=18, axis='z', caps=False)]
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.3
        b0, b1 = (math.cos(a - 0.38) * 1.82, math.sin(a - 0.38) * 1.82), (math.cos(a + 0.38) * 1.82, math.sin(a + 0.38) * 1.82)
        p.append(tube([(*b0, 0.86), (*b0, 0.12), (b0[0] * 0.98 + b1[0] * 0.02, b0[1] * 0.98 + b1[1] * 0.02, 0.028), (b0[0] * 0.02 + b1[0] * 0.98, b0[1] * 0.02 + b1[1] * 0.98, 0.028), (*b1, 0.12), (*b1, 0.86)], 0.026, 'galv', 7))
    for k in range(6):
        a = k * math.pi / 3 + 0.3 + (0.38 if k % 2 else -0.38 + math.pi / 3 * 0)
        x, y = math.cos(a) * 1.9, math.sin(a) * 1.9
        p += [post(x, y, 0.3, 2.55, 0.017, 'galv', 6), post(x, y, 0.98, 2.5, 0.034, 'nblue', 8), post(x, y, 2.5, 2.57, 0.03, 'yellow', 8)]
    p.append(tube([(math.cos(2 * math.pi * i / 24) * 1.88, math.sin(2 * math.pi * i / 24) * 1.88, 2.5) for i in range(24)], 0.01, 'iron', 4, closed=True))
    for i in range(30):  # the net: slack cords criss-crossing from rim to hoop
        for s in (1, -1):
            a, b = 2 * math.pi * i / 30, 2 * math.pi * i / 30 + s * 0.42
            p.append(tube([(math.cos(a) * 1.8, math.sin(a) * 1.8, 0.94), (math.cos((a + b) / 2) * 1.8, math.sin((a + b) / 2) * 1.8, 1.72), (math.cos(b) * 1.87, math.sin(b) * 1.87, 2.5)], 0.003, 'iron', 3))
    prop('tramp', p, ao=0.25)


@build
def flagpole():
    # a tapered aluminium pole with a gold ball, truck and halyard, and the flag flying: every stripe and the star field
    p = [lathe([(0, 0.14), (0.02, 0.14), (0.05, 0.085), (0.08, 0.06)], 'galv', x=0, y=0, n=16, axis='z'), lathe([(0.02, 0.058), (3, 0.052), (6.42, 0.034), (6.43, 0.0)], 'galv', x=0, y=0, n=14, axis='z'), lathe([(6.4, 0.045), (6.45, 0.045), (6.46, 0.02), (6.475, 0.03), (6.5, 0.055), (6.55, 0.075), (6.6, 0.055), (6.625, 0)], 'brass', x=0, y=0, n=14, axis='z'), tube([(0.05, 0, 6.4), (0.062, 0, 3.4), (0.06, 0, 1.2)], 0.004, 'white', 4), box(0.03, 0.03, 0.12, 0.062, 0, 1.2, 'galv', 0.004)]
    L, HH, n = 1.62, 1.0, 12
    wave = lambda t, z: (0.075 * math.sin(t * 7.2 - z * 0.7) * min(1, t * 2.2), -0.05 - t * L, 6.33 - z * HH - 0.07 * t * t)
    for s in range(13):
        a, b = s / 13, (s + 1) / 13
        i0 = 0.4 if s < 7 else 0.0
        T = [i0 + (1 - i0) * i / n for i in range(n + 1)]
        p.append(cloth(wave, T, (a, b), 'flagr' if s % 2 == 0 else 'flagw'))
    p.append(cloth(wave, [0.4 * i / 6 for i in range(7)], (0, 3.5 / 13, 7 / 13), 'flagb'))
    for r in range(5):
        for c in range(6 if r % 2 == 0 else 5):
            t, z = 0.035 + c * 0.066 + (0.033 if r % 2 else 0), (0.055 + r * 0.107) * 1.0
            x, y, w = wave(t, z)
            for sd in (-1, 1):
                dx = wave(t + 0.01, z)[0] - wave(t - 0.01, z)[0]
                nrm = Vector((0.02 * L, dx, 0)).normalized() * sd
                e = Vector((-nrm.y, nrm.x, 0))
                C0 = Vector((x, y, w)) + nrm * 0.006
                st = [C0 + e * math.cos(H + k * math.pi / 5) * (0.027 if k % 2 == 0 else 0.0115) + Vector((0, 0, 1)) * math.sin(H + k * math.pi / 5) * (0.027 if k % 2 == 0 else 0.0115) for k in range(10)]
                me = _mesh('star', [C0] + st, [(0, k + 1, (k + 1) % 10 + 1) for k in range(10)], 'flagw')
                if (me.data.polygons[0].normal.x > 0) != (nrm.x > 0):
                    me.data.flip_normals()
                p.append(me)
    prop('flagpole', p, ao=0.1, angle=60, wear=0)


def cloth(fn, T, Z, m, th=0.0015):
    """a two-sided sheet of cloth over t in T and z in Z"""
    V, F, nz = [], [], len(Z)
    for sd in (-1, 1):
        for t in T:
            for z in Z:
                x, y, w = fn(t, z)
                V.append((x + sd * th, y, w))
    N = len(T) * nz
    for i in range(len(T) - 1):
        for j in range(nz - 1):
            a = i * nz + j
            F += [(a, a + 1, a + nz + 1, a + nz), (N + a, N + a + nz, N + a + nz + 1, N + a + 1)]
    me = bpy.data.meshes.new('cloth')
    me.from_pydata(V, [], F)
    me.update()
    o = bpy.data.objects.new('cloth', me)
    bpy.context.scene.collection.objects.link(o)
    assign(o, bpy.data.materials[m])
    if (me.polygons[0].normal.x > 0) and th > 0:
        me.flip_normals()
    return o


@build
def gnome():
    p = [lathe([(0, 0.105), (0.02, 0.12), (0.09, 0.115), (0.17, 0.085), (0.2, 0.06)], 'nblue', x=0, y=0, n=14, axis='z'), lathe([(0.09, 0.118), (0.092, 0.122), (0.115, 0.118), (0.117, 0.112)], 'ink', x=0, y=0, n=14, axis='z'), box(0.03, 0.01, 0.026, 0, -0.119, 0.104, 'brass', 0.003), lump(0.066, 0, 0, 0.245, 'skin', sub=2, rough=0), lump(0.019, 0, -0.068, 0.243, 'skin', sub=1, rough=0),
         lathe([(0.262, 0.071), (0.27, 0.078), (0.283, 0.075), (0.33, 0.052), (0.4, 0.024), (0.445, 0.008), (0.45, 0)], 'red', x=0, y=0, n=14, axis='z')]
    beard = lathe([(0.115, 0.0), (0.13, 0.02), (0.17, 0.05), (0.21, 0.066), (0.235, 0.066)], 'flagw', x=0, y=0, n=12, axis='z')
    p.append(move(beard, (0, -0.026, 0), s=(1, 0.72, 1)))
    for s in (-1, 1):
        p += [lump(0.012, s * 0.024, -0.062, 0.258, 'ink', sub=1, rough=0), lump(0.024, s * 0.03, -0.066, 0.226, 'flagw', sub=1, rough=0.1, s=(1.3, 0.6, 0.55)), tube([(s * 0.085, -0.01, 0.175), (s * 0.115, -0.035, 0.13), (s * 0.075, -0.1, 0.115)], 0.024, 'nblue', 6), lump(0.024, s * 0.066, -0.108, 0.115, 'skin', sub=1, rough=0), lump(0.04, s * 0.05, -0.075, 0.022, 'oldV', sub=1, rough=0, s=(1, 1.4, 0.65))]
    p += [tube([(0.066, -0.115, 0.0), (0.066, -0.115, 0.33)], 0.006, 'slat', 5), box(0.055, 0.008, 0.06, 0.066, -0.115, 0.355, 'galv', 0.002, r=0.0)]
    prop('gnome', p, ao=0.05, angle=50)


# ---------- lots ----------
@build
def corral():
    # bent-tube rails, a return sign, and a nested run of real carts
    p = []
    for x in (-0.75, 0.75):
        p += [tube([(x, 2.8, 0.02), (x, 2.8, 0.9), (x, 2.72, 0.98), (x, -2.72, 0.98), (x, -2.8, 0.9), (x, -2.8, 0.02)], 0.026, 'galv', 8), tube([(x, 2.8, 0.5), (x, -2.8, 0.5)], 0.02, 'galv', 7), post(x, 0, 0, 0.98, 0.024, 'galv', 8)]
        for y in (-2.8, 0, 2.8):
            p.append(box(0.13, 0.13, 0.012, x, y, 0.006, 'galv', 0))
    p += [tube([(-0.75, 2.8, 0.9), (0.75, 2.8, 0.9)], 0.022, 'galv', 7)]
    for x in (-0.6, 0.6):
        p.append(post(x, 2.8, 0.9, 1.62, 0.018, 'galv', 6))
    p += [box(1.4, 0.03, 0.46, 0, 2.8, 1.4, 'blue', 0.006), words('CART RETURN', 0.15, 0, 2.782, 1.46, 'white'), words('THANK YOU', 0.075, 0, 2.782, 1.3, 'white')]
    for k in range(3):
        cart(p, 0, 1.72 - k * 0.3, last=k == 2)
    prop('corral', p, ao=0.15, samples=16)


def cart(p, x0, y0, last=False):
    """a wire shopping cart: the basket's rim, ribs and floor, the child seat flap, handle, frame and wheels; y0 = its back"""
    F, B = y0 - 0.42, y0 + 0.42
    rim = [(x0 - 0.2, F, 0.94), (x0 + 0.2, F, 0.94), (x0 + 0.27, B, 1.02), (x0 - 0.27, B, 1.02)]
    low = [(x0 - 0.16, F + 0.06, 0.62), (x0 + 0.16, F + 0.06, 0.62), (x0 + 0.23, B - 0.03, 0.55), (x0 - 0.23, B - 0.03, 0.55)]
    p += [tube(rim, 0.008, 'galv', 4, closed=True), tube(low, 0.006, 'galv', 3, closed=True)]
    L = lambda a, b, t: tuple(a[i] + (b[i] - a[i]) * t for i in range(3))
    for (a, b, c, d, n) in ((rim[0], rim[3], low[0], low[3], 7), (rim[1], rim[2], low[1], low[2], 7)) + (((rim[0], rim[1], low[0], low[1], 6), (rim[3], rim[2], low[3], low[2], 6)) if last else ((rim[3], rim[2], low[3], low[2], 6),) if False else ()):
        for i in range(n):
            t = i / (n - 1)
            p.append(bar(L(a, b, t), L(c, d, t), 0.0028, 'galv', 3))
        p.append(bar(L(a, c, 0.5), L(b, d, 0.5), 0.003, 'galv', 3))
    for i in range(6):
        p.append(bar(L(low[0], low[1], i / 5), L(low[3], low[2], i / 5), 0.0028, 'galv', 3))
    p += [tube([(x0 - 0.25, B + 0.05, 1.05), (x0 + 0.25, B + 0.05, 1.05)], 0.016, 'red', 7)]
    for s in (-1, 1):
        p += [bar((x0 + s * 0.26, B, 1.02), (x0 + s * 0.25, B + 0.05, 1.05), 0.009, 'galv', 4), tube([(x0 + s * 0.24, B - 0.02, 0.58), (x0 + s * 0.25, B - 0.02, 0.18), (x0 + s * 0.2, F + 0.1, 0.16)], 0.011, 'galv', 4)]
        for y in (B - 0.02, F + 0.1):
            p += [rod(x0 + s * 0.225 - 0.012, x0 + s * 0.225 + 0.012, 0.055, 'rub', y=y, z=0.056, axis='x', n=8, c=0), box(0.035, 0.03, 0.09, x0 + s * 0.225, y, 0.13, 'galv', 0)]


@build
def banner():
    # a pair of banners off the light pole: rods with ball ends, hemmed cloth bellying a little, a printed sun and river
    p = [rod(6.04, 6.1, 0.1, 'iron', x=0, y=0, n=12, axis='z'), rod(4.78, 4.84, 0.1, 'iron', x=0, y=0, n=12, axis='z')]
    for s in (-1, 1):
        for z in (6.07, 4.81):
            p += [bar((0, s * 0.09, z), (0, s * 0.86, z), 0.014, 'iron', 6), lump(0.026, 0, s * 0.87, z, 'iron', sub=1, rough=0)]
        fn = lambda t, z: (0.03 * math.sin(math.pi * t) * math.sin(math.pi * min(1, z * 1.0)), s * (0.15 + 0.66 * t), 6.05 - z * 1.22)
        base, T = ('flagb' if s < 0 else 'flagr'), [i / 5 for i in range(6)]
        p.append(cloth(fn, T, [i / 8 for i in range(9)], base, th=0.002))
        for sd in (-1, 1):
            X = lambda t, z: fn(t, z)[0] + sd * 0.0055
            sun = [(0.0, 0.0)] + [(math.cos(2 * math.pi * i / 16) * 0.15, math.sin(2 * math.pi * i / 16) * 0.15) for i in range(16)]
            V = [(X(0.5 + a / 0.66, 0.34 - b / 1.22), s * (0.48 + a), 6.05 - 0.34 * 1.22 + b) for a, b in sun]
            m1 = _mesh('sun', V, [(0, i + 1, (i + 1) % 16 + 1) for i in range(16)], 'flagy')
            p.append(m1)
            if (m1.data.polygons[0].normal.x > 0) != (sd > 0):
                m1.data.flip_normals()
            for q in range(2):
                T2 = [i / 12 for i in range(13)]
                V = []
                for t in T2:
                    z = 0.56 + q * 0.075 + 0.018 * math.sin(t * 12.5)
                    V += [(X(t, z), s * (0.15 + 0.66 * t), 6.05 - z * 1.22), (X(t, z + 0.032), s * (0.15 + 0.66 * t), 6.05 - (z + 0.032) * 1.22)]
                m2 = _mesh('wave', V, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(12)], 'flagw')
                p.append(m2)
                if (m2.data.polygons[0].normal.x > 0) != (sd > 0):
                    m2.data.flip_normals()
            for t, sz, zz in (('QUAD', 0.13, 0.76), ('CITIES', 0.115, 0.87)):
                p.append(label(t, sz, (X(0.5, zz), s * 0.48, 6.05 - zz * 1.22), 'flagw', sd, depth=0.0008))
    prop('banner', p, ao=0.06, floor=False, angle=60, wear=0, low=0.6)


@build
def featherflag():
    pole = bez((0, 0, 0.1), (0, 0, 3.4), (0, -0.02, 4.5), (0, -0.62, 4.35), 14)
    p = [lathe([(0, 0.21), (0.02, 0.22), (0.05, 0.2), (0.06, 0.04), (0.16, 0.03), (0.16, 0)], 'dark', x=0, y=0, n=16, axis='z'), tube(pole, 0.013, 'dark', 6)]
    def fn(t, z):
        i = z * 13
        k = min(12, int(i))
        a = Vector(pole[14 - k]).lerp(Vector(pole[13 - k]), i - k) if k < 14 else Vector(pole[0])
        w = 0.72 * min(1, (z * 5) ** 0.7) * (1 - max(0, z - 0.9) * 1.5)
        end = min(-0.62, a.y - w) if z > 0.02 else a.y
        y = a.y + (end - a.y) * t
        return (0.016 * math.sin(t * 4 + z * 6) * t, y, a.z - 0.1 * t * z)
    T = [i / 5 for i in range(6)]
    Z = [0.0, 0.03, 0.08, 0.14, 0.2, 0.28]
    p += [cloth(fn, T, Z, 'flagy', 0.002), cloth(fn, T, [0.28, 0.4, 0.55, 0.7, 0.82], 'flagr', 0.002)]
    for sd in (-1, 1):
        for i, ch in enumerate('SALE'):
            x, y, z = fn(0.5, 0.36 + i * 0.105)
            p.append(label(ch, 0.36, (x + sd * 0.012, y, z - 0.03), 'flagw', sd, depth=0.001))
    prop('featherflag', p, ao=0.06, angle=60, wear=0, low=0.6)


@build
def balloons():
    p = [lathe([(0, 0.07), (0.05, 0.06), (0.055, 0)], 'dark', x=0, y=0, n=10, axis='z')]
    for x, y, z, m in ((0, 0, 3.2, 'red'), (0.35, -0.1, 3.0, 'nblue'), (-0.32, 0.1, 3.05, 'yellow'), (0.05, 0.2, 3.52, 'white'), (-0.18, -0.24, 2.82, 'oring')):
        b = lathe([(z - 0.375, 0.026), (z - 0.36, 0.012), (z - 0.34, 0.03), (z - 0.26, 0.12), (z - 0.13, 0.22), (z, 0.27), (z + 0.13, 0.25), (z + 0.23, 0.17), (z + 0.29, 0.06), (z + 0.297, 0)], m, x=x, y=y, n=16, axis='z')
        p += [b, tube([(0, 0, 0.05), (x * 0.25, y * 0.25, 1.4), (x, y, z - 0.37)], 0.0035, 'white', 3)]
    prop('balloons', p, ao=0.2, angle=60, wear=0, low=0.55)


@build
def pump():
    # two-sided pump on a raised island: screens, grade buttons, hoses in their boots, a lit topper, bollards
    p = [plate([(-2.4, -0.55, 0.3), (0.6, -0.55, 0.3), (0.6, 0.55, 0.3), (-2.4, 0.55, 0.3)], 0.18, 'concrete', bev=0.02, axis='z', x=0.09), box(0.78, 0.5, 1.72, 0, 0, 1.04, 'white', 0.02), box(0.8, 0.52, 0.12, 0, 0, 0.24, 'dark', 0.01), box(0.9, 0.58, 0.32, 0, 0, 2.05, 'red', 0.02)]
    for s in (-1, 1):
        f = []
        f += [words('MURKY', 0.15, 0, -0.293, 2.05, 'white'), box(0.62, 0.02, 0.5, 0, -0.252, 1.55, 'dark', 0), box(0.3, 0.006, 0.18, -0.11, -0.264, 1.66, 'frost', 0), words('$24', 0.06, -0.11, -0.2685, 1.695, 'ink'), box(0.17, 0.002, 0.03, -0.11, -0.268, 1.63, 'ink', 0), box(0.13, 0.01, 0.2, 0.19, -0.264, 1.62, 'galv', 0), box(0.1, 0.012, 0.02, 0.19, -0.272, 1.69, 'hole', 0)]
        for i in range(3):
            f.append(box(0.085, 0.006, 0.018, 0.19, -0.271, 1.61 - i * 0.028, 'white', 0))
        for i, (m, t) in enumerate((('f2', '87'), ('nblue', '89'), ('red', '93'))):
            f += [box(0.15, 0.012, 0.11, -0.2 + i * 0.2, -0.264, 1.4, m, 0), words(t, 0.07, -0.2 + i * 0.2, -0.2715, 1.4, 'white')]
        f += [box(0.6, 0.01, 0.62, 0, -0.253, 0.72, 'white', 0), words('PAY FIRST', 0.08, 0, -0.2595, 0.9, 'red')]
        for x, k in ((-0.42, 'green'), (0.42, 'ink')):  # the nozzle in its boot on the end wall, its hose looping up to the topper
            q = x / abs(x)
            f += [box(0.07, 0.17, 0.34, x, -0.13, 1.12, 'dark', 0), box(0.035, 0.05, 0.2, x + q * 0.045, -0.15, 1.18, k, 0), tube([(x + q * 0.045, -0.15, 1.27), (x + q * 0.05, -0.21, 1.3), (x + q * 0.03, -0.25, 1.2)], 0.014, 'galv', 5), tube([(x + q * 0.045, -0.15, 1.08), (x + q * 0.09, -0.16, 0.7), (x + q * 0.14, -0.17, 0.42), (x + q * 0.18, -0.17, 0.6), (x + q * 0.14, -0.17, 1.3), (x + q * 0.02, -0.17, 1.93)], 0.016, 'rub', 5)]
        p += f if s < 0 else [move(o, rz=math.pi) for o in f]
    for x in (-2.15, 0.45 + 0.02):
        p += [lathe([(0.18, 0.075), (0.95, 0.075), (0.99, 0.06), (1.01, 0.025), (1.012, 0)], 'yellow', x=x, y=0, n=10, axis='z'), lathe([(0.7, 0.0755), (0.7, 0.0775), (0.78, 0.0775), (0.78, 0.0755)], 'ink', x=x, y=0, n=10, axis='z')]
    p += [box(0.3, 0.3, 0.75, -1.6, 0, 0.555, 'dark', 0.015), box(0.32, 0.32, 0.03, -1.6, 0, 0.94, 'red', 0.006)]
    prop('pump', p, ao=0.25)


@build
def ruralbox():
    # a tunnel mailbox on a cedar post with an arm, its door, flag and number
    p = [box(0.1, 0.1, 1.08, 0, 0.12, 0.54, 'oldV', 0.006), box(0.09, 0.56, 0.05, 0, -0.06, 1.06, 'old', 0.005), bar((0, 0.1, 0.78), (0, -0.2, 1.04), 0, 'old', 4, flat=(0.06, 0.05))]
    prof = [(-0.11, 1.09, 0.008), (0.11, 1.09, 0.008), (0.11, 1.24)] + [(math.cos(a) * 0.11, 1.24 + math.sin(a) * 0.11) for a in [math.pi * i / 10 for i in range(1, 10)]] + [(-0.11, 1.24)]
    p += [plate(prof, 0.5, 'galv', bev=0.002, axis='y', x=-0.05), plate([(x * 1.06, 1.22 + (z - 1.22) * 1.05) for x, z in prof[2:]] + [(-0.115, 1.09), (0.115, 1.09)], 0.022, 'galv', bev=0.004, axis='y', x=-0.302), box(0.03, 0.022, 0.03, 0, -0.322, 1.33, 'galv', 0.004), words('2417', 0.075, 0, -0.3145, 1.2, 'ink'), box(0.006, 0.02, 0.16, 0.115, -0.1, 1.29, 'red', 0.002), box(0.006, 0.07, 0.05, 0.115, -0.115, 1.36, 'red', 0.002), lathe([(0.108, 0.012), (0.12, 0.012), (0.121, 0)], 'steel', y=-0.1, z=1.22, n=8, axis='x')]
    for z in (0.3, 0.34, 0.5):
        pass
    prop('ruralbox', p, ao=0.08)


@build
def menuboard():
    p = [box(0.62, 0.36, 0.05, 0, 0, 0.025, 'concrete', 0.006), box(0.09, 0.12, 0.98, -0.4, 0, 0.5, 'dark', 0.006), box(0.09, 0.12, 0.98, 0.4, 0, 0.5, 'dark', 0.006), box(1.66, 0.2, 1.36, 0, 0, 1.66, 'dark', 0.016), box(1.72, 0.26, 0.05, 0, -0.02, 2.36, 'red', 0.008), box(1.52, 0.006, 0.18, 0, -0.103, 2.2, 'red', 0.001), words('ORDER HERE', 0.11, 0, -0.108, 2.2, 'white')]
    for k, x in enumerate((-0.51, 0, 0.51)):
        p.append(box(0.485, 0.006, 1.0, x, -0.103, 1.58, 'beige' if k % 2 else 'white', 0.001))
        for j in range(3):
            z = 1.95 - j * 0.31
            p += [lump(0.075, x - 0.13, -0.106, z - 0.02, ('slat', 'f5', 'f2')[(j + k) % 3], sub=1, rough=0.1, s=(1, 0.06, 0.7)), words(('NO. ' + str(1 + j + k * 3)), 0.04, x + 0.08, -0.108, z + 0.045, 'red')]
            for q in range(3):
                p.append(box(0.2 - 0.04 * q, 0.002, 0.011, x + 0.09, -0.1075, z - 0.005 - q * 0.026, 'ink', 0))
    p += [box(0.3, 0.05, 0.12, 0, -0.105, 1.04, 'galv', 0.006)]
    for i in range(5):
        p.append(box(0.2, 0.004, 0.007, 0, -0.1315, 1.005 + i * 0.017, 'hole', 0))
    prop('menuboard', p, ao=0.12)


@build
def haybale():
    # a round bale: wound layers on the ends, net wrap round it, loose ends and a flat where it sits
    from mathutils import noise
    prof = [(-0.65, 0.0)] + [(-0.65 + (0.012 if i % 2 else -0.012), 0.08 + i * 0.075) for i in range(9)] + [(-0.62, 0.745), (-0.3, 0.76), (0, 0.765), (0.3, 0.76), (0.62, 0.745)] + [(0.65 + (-0.012 if i % 2 else 0.012), 0.08 + i * 0.075) for i in range(8, -1, -1)] + [(0.65, 0.0)]
    b = lathe(prof, 'hay', y=0, z=0.735, n=26, axis='x')
    for v in b.data.vertices:
        d = noise.noise(v.co * 3.1) * 0.05 + noise.noise(v.co * 9) * 0.02
        r = Vector((0, v.co.y, v.co.z - 0.735))
        if r.length > 0.1:
            r = r * (1 + d)
            v.co.y, v.co.z = r.y, max(0.004, r.z + 0.735)
    p = [b]
    random.seed(4)
    for i in range(5):  # twine
        x = -0.5 + i * 0.25
        p.append(tube([(x, math.cos(2 * math.pi * k / 20) * 0.772, max(0.006, 0.735 + math.sin(2 * math.pi * k / 20) * 0.772)) for k in range(20)], 0.004, 'flagw', 3, closed=True))
    for i in range(110):  # straws
        s = random.choice((-1, 1))
        if i < 65:
            a, x = random.uniform(-0.6, 3.7), random.uniform(-0.6, 0.6)
            q = Vector((x, math.cos(a) * 0.76, 0.735 + math.sin(a) * 0.76))
            d = Vector((random.uniform(-1, 1), math.cos(a) * 0.5 + random.uniform(-0.6, 0.6), math.sin(a) * 0.5 + random.uniform(-0.6, 0.6)))
        else:
            a, r = random.uniform(0, 6.3), random.uniform(0.1, 0.7)
            q = Vector((s * 0.65, math.cos(a) * r, 0.735 + math.sin(a) * r))
            d = Vector((s * 0.5, random.uniform(-1, 1), random.uniform(-1, 1)))
        e = q + d.normalized() * random.uniform(0.06, 0.13)
        if e.z > 0.01 and q.z > 0.01:
            p.append(bar(q, e, 0.003, random.choice(('hay', 'hayd')), 3))
    prop('haybale', p, ao=0.2, angle=55, wear=0)


# ---------- the plain versions, 80 m off and further (the kinds there are many of, or that are seen from far away) ----------
def far(name, parts, **k):
    prop(name + '_far', parts, wear=0, thin=0, samples=10, **k)


@build
def plain():
    far('streetlight', [post(0, 0, 0, 0.45, 0.24, 'concrete', 6, 0), lathe([(0.45, 0.115), (7.6, 0.066), (7.61, 0)], 'pole', x=0, y=0, n=5, axis='z'), tube([(0, -0.03, 7.12), (0, -0.7, 7.7), (0, -1.98, 7.9)], 0.034, 'pole', 4), box(0.34, 0.7, 0.13, 0, -2.25, 7.84, 'pole', 0)])
    def pol(t):
        p = [lathe([(0, 0.172), (10.6, 0.13), (10.61, 0)], 'oldV', x=0, y=0, n=6, axis='z'), box(2.44, 0.11, 0.13, 0, -0.16, 9.85, 'old', 0)]
        p += [post(x, 0, z, z + 0.24, 0.05, 'brick', 5, 0) for x, z in ((-1.05, 9.9), (1.05, 9.9), (0, 10.58))]
        return p + ([lathe([(7.9, 0.3), (8.8, 0.32), (8.88, 0)], 'galv', x=0, y=-0.47, n=9, axis='z')] if t else [])
    far('upole', pol(0))
    far('upolet', pol(1))
    p = [box(2.4, 0.035, 0.085, 0, 0.008, z, 'wpaintH', 0) for z in (0.3, 0.75)] + [box(0.1, 0.1, 1.14, -1.2, 0, 0.57, 'wpaint', 0)]
    for k in range(12):
        x = -1.05 + k * 0.1955
        p.append(plate([(x - 0.045, 0.05), (x + 0.045, 0.05), (x + 0.045, 0.93), (x, 1.01), (x - 0.045, 0.93)], 0.02, 'wpaint', bev=0, axis='y', x=-0.0205))
    far('picket', p)
    p = [post(-1.5, 0, 0, 1.88, 0.032, 'galv', 6, 0), tube([(-1.5, 0, 1.79), (1.5, 0, 1.79)], 0.023, 'galv', 4)]
    for k in range(-5, 10):  # half as many wires, twice as thick
        for d in (1, -1):
            a, b = Vector((-1.5 + k * 0.3, 0.05)), Vector((-1.5 + k * 0.3 + 1.72, 1.77))
            t0, t1 = max(0, (-1.5 - a.x) / 1.72), min(1, (1.5 - a.x) / 1.72)
            if t1 - t0 > 0.03:
                q0, q1 = a.lerp(b, t0), a.lerp(b, t1)
                p.append(bar((d * q0.x, d * 0.005, q0.y), (d * q1.x, d * 0.005, q1.y), 0.006, 'galv', 3))
    far('chainlink', p, ao=0.03, low=0.6)
    random.seed(9)
    p = [box(1.98, 0.76, 0.99, 0, 0, 0.495, 'leafm', 0.1, r=0.0)]
    for i in range(90):
        k, s = random.random(), random.choice((-1, 1))
        if k < 0.4:
            q = (random.uniform(-0.94, 0.94), random.uniform(-0.33, 0.33), 0.97, random.uniform(0, 6.3), random.uniform(0.1, 0.5))
        else:
            q = (random.uniform(-0.96, 0.96), s * 0.37, random.uniform(0.02, 0.8), (math.pi if s < 0 else 0) + random.uniform(-1, 1), random.uniform(0.9, 1.4))
        L = random.uniform(0.2, 0.32)
        p.append(leaf_(*q[:3], L, L * 0.62, *q[3:], random.choice(('leafd', 'leaf', 'leaf', 'leafl'))))
    far('hedge', p, angle=60)
    far('signal', [box(0.58, 0.02, 1.2, 0, 0.05, 0, 'dark', 0), box(0.33, 0.2, 0.96, 0, -0.04, 0, 'sigy', 0), box(0.17, 0.16, 0.24, 0, 0, 0.63, 'galv', 0)] + [lathe([(-0.14, 0.142), (-0.27, 0.142)], 'dark', z=z, n=8, caps=False) for z in (0.32, 0, -0.32)] + [lathe([(-0.158, 0.13), (-0.158, 0)], 'hole', z=z, n=8) for z in (0.32, 0, -0.32)], floor=False)
    far('sigpole', [lathe([(0, 0.32), (0.05, 0.32), (0.06, 0.16), (6.2, 0.105), (6.21, 0)], 'galv', x=0, y=0, n=7, axis='z'), box(0.2, 0.3, 0.32, 0, -0.03, 6.0, 'galv', 0)])
    o8 = lambda r: [(math.cos(math.pi / 8 + i * H / 2) * r, 2.3 + math.sin(math.pi / 8 + i * H / 2) * r) for i in range(8)]
    far('stop', [box(0.055, 0.055, 2.68, 0, 0, 1.34, 'galv', 0), plate(o8(0.392), 0.006, 'galv', bev=0, axis='y', x=-0.034), plate(o8(0.388), 0.003, 'flagw', bev=0, axis='y', x=-0.0395), plate(o8(0.362), 0.004, 'red', bev=0, axis='y', x=-0.043), words('STOP', 0.37, 0, -0.0462, 2.3, 'white', 0.78, 1)])


import time
for f in REG:
    t0, k = time.time(), len(out)
    f()
    print('built', f.__name__, sum(tris(q) for q in out[k:]), 'tris', round(time.time() - t0, 1), 's', flush=True)
if os.environ.get('TAT_OUT'):
    OUT = os.environ['TAT_OUT']
print('kb', export_glb('street', out))
