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
# Run: TAT_ROOT=$PWD/ blender -b -P assets/src/military.py   (from the repo root; TAT_PREVIEW=/path/x.png renders looks)
import math, os
import bmesh
_ROOT = os.environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/')
exec(open(_ROOT + 'assets/src/tat.py').read(), globals())
ROOT = _ROOT
OUT = ROOT + 'assets/models/'
from mathutils import Vector


def lin(h):
    h = h.lstrip('#')
    return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))


reset()
MAT = {
    # jet: two-tone air-superiority grey, darker radome and walkways, gold-tinted canopy
    'jet_paint': mat('jet_paint', lin('#8a939c'), 0.45, 0.25),
    'jet_dark': mat('jet_dark', lin('#5c636b'), 0.5, 0.25),
    'jet_radome': mat('jet_radome', lin('#4a4f55'), 0.6, 0.1),
    'jet_glass': mat('jet_glass', lin('#3b3424'), 0.08, 0.6),
    'jet_metal': mat('jet_metal', lin('#55524d'), 0.35, 0.9),
    'jet_black': mat('jet_black', lin('#121314'), 0.8),
    'jet_white': mat('jet_white', lin('#e8e8e4'), 0.45),
    'jet_flame': mat('jet_flame', (1.0, 0.45, 0.08), 0.5, 0.0, emit=(1.0, 0.5, 0.12)),
    # tank: army green, darker track guards and grilles, steel, rubber
    'tank_paint': mat('tank_paint', lin('#5b6239'), 0.75, 0.1),
    'tank_dark': mat('tank_dark', lin('#3c4128'), 0.8, 0.1),
    'tank_steel': mat('tank_steel', lin('#4d4c48'), 0.45, 0.8),
    'tank_rubber': mat('tank_rubber', lin('#151515'), 0.9),
    'tank_track': mat('tank_track', lin('#2a2927'), 0.7, 0.6),
    'tank_glass': mat('tank_glass', lin('#1d2a33'), 0.1, 0.5),
    'tank_lamp': mat('tank_lamp', lin('#e6e0c8'), 0.2),
}


# ---------------------------------------------------------------- primitives (each makes one object)
def mk(name, bm, m):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    link(o)
    if isinstance(m, (list, tuple)):
        for mm in m:
            me.materials.append(MAT[mm])
    else:
        me.materials.append(MAT[m])
    return o


def box(name, size, loc, m, bev=0.0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True, rotation=True, location=False)
    if bev:
        b = o.modifiers.new('bev', 'BEVEL')
        b.width = bev
        b.segments = 1
        apply_mods(o)
    assign(o, MAT[m])
    return o


def tube(a, b, r, m, verts=10, r2=None, cap=True):
    """a cylinder (or cone, r2) from a to b"""
    a, b = Vector(a), Vector(b)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    o = mk('tube', bm, m)
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = d.to_track_quat('Z', 'Y')
    o.location = (a + b) / 2
    select_only([o])
    bpy.ops.object.transform_apply(rotation=True, location=True, scale=True)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def along(name, a, b, w, h, m, bev=0.0):
    a, b = Vector(a), Vector(b)
    d = b - a
    o = box(name, (w, d.length, h), (0, 0, 0), m, bev)
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = d.to_track_quat('Y', 'Z')
    o.location = (a + b) / 2
    select_only([o])
    bpy.ops.object.transform_apply(rotation=True, location=True, scale=True)
    return o


def loft(name, secs, m, n=16, ex=2.4, caps=True, mats=None):
    """a smooth body from cross-sections (y, cz, half width, half height): superellipse rings of n points.
    mats: optional function (section index, ring point index) -> material index for the quad behind it"""
    bm = bmesh.new()
    rings = []
    for (y, cz, a, b) in secs:
        ring = []
        for k in range(n):
            t = 2 * math.pi * k / n
            c, s = math.cos(t), math.sin(t)
            x = a * math.copysign(abs(c) ** (2 / ex), c)
            z = cz + b * math.copysign(abs(s) ** (2 / ex), s)
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)
    for i in range(len(rings) - 1):
        A, B = rings[i], rings[i + 1]
        for k in range(n):
            f = bm.faces.new([A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]])
            if mats:
                f.material_index = mats(i, k)
    if caps:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mk(name, bm, m)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def slab(name, pts, z0, z1, m, top_scale=1.0, cx=0.0, cy=0.0):
    """a prism from a plan-view polygon (x, y) between z0 and z1; the top face scaled toward (cx, cy)"""
    bm = bmesh.new()
    lo = [bm.verts.new((x, y, z0)) for x, y in pts]
    hi = [bm.verts.new((cx + (x - cx) * top_scale, cy + (y - cy) * top_scale, z1)) for x, y in pts]
    n = len(pts)
    bm.faces.new(lo[::-1])
    bm.faces.new(hi)
    for k in range(n):
        bm.faces.new([lo[k], lo[(k + 1) % n], hi[(k + 1) % n], hi[k]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mk(name, bm, m)


def profile(name, pts, x0, x1, m):
    """a prism from a side-view polygon (y, z) between x0 and x1"""
    bm = bmesh.new()
    a = [bm.verts.new((x0, y, z)) for y, z in pts]
    b = [bm.verts.new((x1, y, z)) for y, z in pts]
    n = len(pts)
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for k in range(n):
        bm.faces.new([a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mk(name, bm, m)


def wing(name, root, tip, z, t0, t1, m, sides=(-1, 1), dz=0.0):
    """a tapered flying surface: root = (x, y LE, y TE), tip = (x, y LE, y TE); thickness t0 at the root, t1 at the
    tip; a diamond-ish section (thickest a third back). dz: the tip sits this much higher (dihedral / anhedral)"""
    out = []
    for sd in sides:
        bm = bmesh.new()
        secs = []
        for (x, le, te), t, zz in ((root, t0, z), (tip, t1, z + dz)):
            c = te - le
            pts = [(le, 0), (le + c * 0.35, t / 2), (te, 0), (le + c * 0.35, -t / 2)]
            secs.append([bm.verts.new((sd * x, y, zz + h)) for y, h in pts])
        A, B = secs
        for k in range(4):
            bm.faces.new([A[k], A[(k + 1) % 4], B[(k + 1) % 4], B[k]])
        bm.faces.new(A[::-1])
        bm.faces.new(B)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        out.append(mk(name, bm, m))
    return out


def fin(name, base, top, cant, m, t=0.12):
    """a vertical tail: base = (x, z, y LE, y TE), top = (z, y LE, y TE); cant leans it outward (radians, + = toward +X)"""
    bm = bmesh.new()
    x, z0, le0, te0 = base
    z1, le1, te1 = top
    dx = math.tan(cant) * (z1 - z0)
    secs = []
    for (xx, zz, le, te, th) in ((x, z0, le0, te0, t), (x + dx, z1, le1, te1, t * 0.4)):
        c = te - le
        pts = [(le, 0), (le + c * 0.35, th / 2), (te, 0), (le + c * 0.35, -th / 2)]
        secs.append([bm.verts.new((xx + h * math.cos(cant), y, zz - h * math.sin(cant))) for y, h in pts])
    A, B = secs
    for k in range(4):
        bm.faces.new([A[k], A[(k + 1) % 4], B[(k + 1) % 4], B[k]])
    bm.faces.new(A[::-1])
    bm.faces.new(B)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mk(name, bm, m)


def ellipsoid(name, c, r, m, seg=16, rings=8):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1)
    for v in bm.verts:
        v.co = Vector((c[0] + v.co.x * r[0], c[1] + v.co.y * r[1], c[2] + v.co.z * r[2]))
    o = mk(name, bm, m)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def joined(objs, name, angle=35):
    o = join(objs, name)
    shade_auto(o, angle)
    return o


# ---------------------------------------------------------------- the fighter
JZ = 2.05  # fuselage centreline height
# fuselage stations (y, centre z, half width, half height), nose first
FUS = [(-8.1, JZ - 0.05, 0.02, 0.02), (-7.6, JZ - 0.04, 0.2, 0.2), (-6.7, JZ - 0.02, 0.42, 0.4), (-5.6, JZ, 0.58, 0.56),
       (-4.5, JZ + 0.06, 0.68, 0.66), (-3.3, JZ + 0.08, 0.8, 0.7), (-2.0, JZ + 0.05, 1.0, 0.7), (-0.5, JZ, 1.12, 0.68),
       (1.5, JZ, 1.1, 0.66), (3.5, JZ, 1.0, 0.64), (5.2, JZ, 0.82, 0.6), (6.4, JZ, 0.64, 0.55), (7.0, JZ, 0.58, 0.52)]


def jet_airframe(hi):
    p = []
    n = 20 if hi else 8
    secs = FUS if hi else [FUS[0], FUS[2], FUS[4], FUS[6], FUS[8], FUS[10], FUS[12]]
    nr = len(secs)
    # radome (first stations) darker; a dark anti-glare walkway along the spine
    def zones(i, k):
        if i < (2 if hi else 1):
            return 1
        return 0
    p.append(loft('fus', secs, ['jet_paint', 'jet_radome'], n, 2.6, True, zones))
    # canopy bubble and frame
    if hi:
        p.append(ellipsoid('canopy', (0, -4.1, JZ + 0.62), (0.5, 1.75, 0.5), 'jet_glass', 20, 10))
        p.append(along('cframe', (0, -2.9, JZ + 0.98), (0, -2.9, JZ + 0.6), 0.9, 0.06, 'jet_dark'))
        p.append(along('spine', (0, -2.6, JZ + 0.62), (0, 4.0, JZ + 0.6), 0.5, 0.18, 'jet_paint', 0.04))
        p.append(along('glare', (0, -6.2, JZ + 0.55), (0, -5.7, JZ + 0.6), 0.6, 0.06, 'jet_dark'))
    else:
        p.append(ellipsoid('canopy', (0, -4.1, JZ + 0.62), (0.5, 1.75, 0.5), 'jet_glass', 8, 4))
    # side intakes (dark mouths), chined into the fuselage
    for sd in (-1, 1):
        x = sd * 1.02
        if hi:
            p.append(loft('intake', [(-2.7, JZ - 0.3, 0.32, 0.38), (-1.8, JZ - 0.3, 0.38, 0.42), (0.5, JZ - 0.2, 0.3, 0.4), (2.0, JZ - 0.1, 0.1, 0.3)], 'jet_paint', 12, 4.0))
            p[-1].location.x = x
            select_only([p[-1]])
            bpy.ops.object.transform_apply(location=True)
            p.append(box('mouth', (0.5, 0.05, 0.62), (x, -2.72, JZ - 0.3), 'jet_black'))
        else:
            p.append(box('intake', (0.6, 3.6, 0.7), (x, -0.8, JZ - 0.3), 'jet_paint'))
    # wings with leading-edge extensions
    p += wing('wing', (0.9, -1.6, 3.7), (5.0, 2.4, 3.9), JZ - 0.1, 0.32, 0.07, 'jet_paint', dz=-0.12)
    p += wing('lex', (0.85, -4.6, -1.0), (1.3, -1.6, 0.2), JZ + 0.05, 0.1, 0.06, 'jet_paint')
    if hi:
        for sd in (-1, 1):  # wingtip rails
            p.append(tube((sd * 5.05, 2.1, JZ - 0.22), (sd * 5.05, 4.0, JZ - 0.22), 0.06, 'jet_dark', 8))
            p.append(along('flap', (sd * 3.0, 3.75, JZ - 0.16), (sd * 4.7, 3.92, JZ - 0.2), 0.04, 0.05, 'jet_dark'))
    # stabilators and twin canted fins
    p += wing('stab', (0.8, 4.7, 7.1), (3.4, 6.6, 7.5), JZ - 0.15, 0.16, 0.05, 'jet_paint')
    for sd in (-1, 1):
        p.append(fin('fin', (sd * 0.75, JZ + 0.45, 3.9, 6.6), (JZ + 3.0, 5.9, 7.0), sd * 0.26, 'jet_paint', 0.16))
    # engine nozzle
    p.append(tube((0, 6.9, JZ), (0, 7.75, JZ), 0.56, 'jet_metal', 20 if hi else 8, 0.5))
    if hi:
        p.append(tube((0, 7.72, JZ), (0, 7.78, JZ), 0.47, 'jet_black', 20))
        for k in range(10):  # nozzle petals
            a = 2 * math.pi * k / 10
            p.append(along('petal', (math.cos(a) * 0.53, 7.1, JZ + math.sin(a) * 0.53), (math.cos(a) * 0.49, 7.74, JZ + math.sin(a) * 0.49), 0.12, 0.03, 'jet_dark'))
        # gun port, pitot, panel lines, lights
        p.append(box('gunport', (0.08, 0.5, 0.12), (0.62, -4.2, JZ + 0.25), 'jet_black'))
        p.append(tube((0, -8.1, JZ - 0.05), (0, -8.9, JZ - 0.05), 0.025, 'jet_metal', 6))
        for y in (-2.0, 0.6, 3.0):
            p.append(tube((-1.13, y, JZ), (1.13, y, JZ), 0.005, 'jet_dark', 4)) if False else None
        p.append(along('ventral', (0, -1.5, JZ - 0.72), (0, 4.5, JZ - 0.68), 0.7, 0.08, 'jet_dark'))
        # pylons under each wing
        for sd in (-1, 1):
            for x in (2.6, 3.8):
                p.append(along('pylon', (sd * x, 0.9, JZ - 0.3), (sd * x, 2.6, JZ - 0.3), 0.08, 0.26, 'jet_paint'))
    return joined([o for o in p if o], 'jet_hi' if hi else 'jet_lo', 40)


def jet_gear(name, x, y, z_top, r, w, doors):
    g = []
    g.append(tube((x, y, z_top), (x, y, r), 0.08, 'jet_metal', 8))
    g.append(tube((x, y - 0.15, z_top - 0.2), (x, y + 0.25, r + 0.4), 0.04, 'jet_metal', 6))
    g.append(tube((x + w / 2 + 0.02, y, r), (x - w / 2 - 0.02, y, r), 0.05, 'jet_metal', 6))
    for xx in ((x,) if abs(x) < 0.01 else (x,)):
        g.append(tube((xx + w / 2, y, r), (xx - w / 2, y, r), r, 'jet_black', 14))
        g.append(tube((xx + w / 2 + 0.01, y, r), (xx - w / 2 - 0.01, y, r), r * 0.55, 'jet_white', 12))
    for d in doors:  # (dx, length): a gear door hanging down beside the leg
        g.append(box('door', (0.03, d[1], 0.55), (x + d[0], y, z_top - 0.3), 'jet_paint'))
    o = joined(g, name, 30)
    # origin on the hinge
    bpy.context.scene.cursor.location = (x, y, z_top)
    select_only([o])
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    return o


def missile(name, x, y, z):
    m = []
    m.append(tube((x, y - 1.45, z), (x, y + 1.45, z), 0.09, 'jet_white', 10))
    m.append(tube((x, y - 1.45, z), (x, y - 1.75, z), 0.09, 'jet_dark', 10, 0.01))
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        c, s = math.cos(a), math.sin(a)
        m.append(along('mfin', (x + c * 0.09, y + 1.1, z + s * 0.09), (x + c * 0.09, y + 1.45, z + s * 0.09), 0.02, 0.2, 'jet_white'))
        m.append(along('cfin', (x + c * 0.09, y - 0.9, z + s * 0.09), (x + c * 0.09, y - 0.7, z + s * 0.09), 0.02, 0.12, 'jet_white'))
    return joined(m, name, 30)


def build_jet():
    root = bpy.data.objects.new('mil_jet', None)
    link(root)
    kids = [jet_airframe(True), jet_airframe(False)]
    kids.append(jet_gear('jet_gearN', 0, -4.7, JZ - 0.5, 0.3, 0.16, [(0.2, 0.9), (-0.2, 0.9)]))
    kids.append(jet_gear('jet_gearL', 1.35, 1.1, JZ - 0.45, 0.4, 0.26, [(0.25, 1.1)]))
    kids.append(jet_gear('jet_gearR', -1.35, 1.1, JZ - 0.45, 0.4, 0.26, [(-0.25, 1.1)]))
    fl = tube((0, 7.8, JZ), (0, 10.6, JZ), 0.46, 'jet_flame', 12, 0.02)
    fl.name = 'jet_flame'
    bpy.context.scene.cursor.location = (0, 7.8, JZ)
    select_only([fl])
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    kids.append(fl)
    i = 0
    for sd in (1, -1):
        for x in (3.8, 2.6):
            i += 1
            kids.append(missile('jet_msl_%d' % i, sd * x, 1.75, JZ - 0.48))
    for k in kids:
        k.parent = root
    return root


# ---------------------------------------------------------------- the tank
TW = 1.5      # track centre x
TRW = 0.62    # track width
RW = 0.38     # road wheel radius
WHEELS = [-2.55, -1.55, -0.55, 0.45, 1.45, 2.45]
IDLER = (-3.35, 0.78, 0.34)   # (y, z, r)
SPROCKET = (3.4, 0.86, 0.4)


def hull_parts(hi):
    p = []
    # hull: sloped glacis, belly, rear plate (side view), between the tracks
    prof = [(-3.45, 0.42), (-3.95, 1.05), (-2.55, 1.86), (3.75, 1.86), (3.9, 0.62), (3.45, 0.42)]
    p.append(profile('hull', prof, -1.18, 1.18, 'tank_paint'))
    # track guards (fenders) over the tracks, side skirts
    for sd in (-1, 1):
        p.append(box('fender', (0.72, 7.6, 0.08), (sd * 1.54, 0.12, 1.58), 'tank_paint', 0.02 if hi else 0))
        p.append(box('sponson', (0.72, 6.6, 0.32), (sd * 1.54, 0.4, 1.72), 'tank_paint'))
        if hi:
            for k in range(6):  # skirt panels with seams
                y0 = -3.3 + k * 1.15
                p.append(box('skirt', (0.06, 1.12, 0.8), (sd * 1.88, y0 + 0.56, 1.18), 'tank_paint', 0.015))
            p.append(box('skirtF', (0.06, 0.6, 0.7), (sd * 1.88, -3.65, 1.12), 'tank_paint', 0.015, rot=(0.35, 0, 0)))
        else:
            p.append(box('skirt', (0.06, 7.2, 0.8), (sd * 1.88, 0.15, 1.18), 'tank_paint'))
    # running gear: road wheels (twin tyres), idler, drive sprocket, return rollers
    seg = 14 if hi else 8
    for sd in (-1, 1):
        x = sd * TW
        for y in WHEELS:
            p.append(tube((x + 0.3, y, RW), (x - 0.3, y, RW), RW, 'tank_rubber', seg))
            if hi:
                p.append(tube((x + sd * 0.32, y, RW), (x + sd * 0.3, y, RW), RW * 0.7, 'tank_steel', seg))
                p.append(tube((x + sd * 0.36, y, RW), (x + sd * 0.3, y, RW), 0.1, 'tank_steel', 8))
        iy, iz, ir = IDLER
        p.append(tube((x + 0.28, iy, iz), (x - 0.28, iy, iz), ir, 'tank_steel', seg))
        sy, sz, sr = SPROCKET
        p.append(tube((x + 0.28, sy, sz), (x - 0.28, sy, sz), sr, 'tank_steel', 12 if hi else 8))
        if hi:
            for k in range(12):  # sprocket teeth
                a = 2 * math.pi * k / 12
                p.append(box('tooth', (0.5, 0.1, 0.1), (x, sy + math.cos(a) * (sr + 0.04), sz + math.sin(a) * (sr + 0.04)), 'tank_steel', rot=(-a, 0, 0)))
            for y in (-1.8, 0.0, 1.8):
                p.append(tube((x + 0.2, y, 1.32), (x - 0.2, y, 1.32), 0.1, 'tank_rubber', 8))
    if hi:
        # glacis details: driver's hatch and periscopes, headlights with guards, tow hooks, rear grilles, tools
        p.append(box('dhatch', (0.7, 0.8, 0.06), (0, -2.15, 1.89), 'tank_paint', 0.02))
        for x in (-0.22, 0, 0.22):
            p.append(box('peri', (0.14, 0.1, 0.08), (x, -2.6, 1.9), 'tank_glass'))
        for sd in (-1, 1):
            p.append(box('lamp', (0.18, 0.1, 0.12), (sd * 1.0, -3.68, 1.42), 'tank_lamp'))
            p.append(box('lampg', (0.24, 0.04, 0.2), (sd * 1.0, -3.76, 1.42), 'tank_dark'))
            p.append(box('hook', (0.12, 0.3, 0.12), (sd * 0.7, -3.85, 0.7), 'tank_steel'))
            p.append(box('rhook', (0.12, 0.25, 0.12), (sd * 0.8, 3.95, 0.75), 'tank_steel'))
            p.append(box('tool', (0.12, 1.6, 0.12), (sd * 1.5, -1.2, 1.67), 'tank_dark'))
            p.append(box('box', (0.55, 1.0, 0.35), (sd * 1.45, 2.8, 1.82), 'tank_paint', 0.03))
        for k in range(5):
            p.append(box('grille', (2.0, 0.08, 0.03), (0, 2.6 + k * 0.22, 1.87), 'tank_dark'))
        p.append(box('exhaust', (1.8, 0.06, 0.4), (0, 3.86, 1.45), 'tank_dark'))
        p.append(box('rlamp', (0.2, 0.05, 0.1), (1.0, 3.84, 1.75), 'tank_lamp'))
    return joined(p, 'tank_hi' if hi else 'tank_lo', 30)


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


def build_turret():
    t = []
    TZ = 1.86
    plan = [(-0.95, -2.05), (0.95, -2.05), (1.62, -1.15), (1.72, 1.1), (1.5, 2.55), (-1.5, 2.55), (-1.72, 1.1), (-1.62, -1.15)]
    t.append(slab('turret', plan, TZ, TZ + 0.86, 'tank_paint', 0.93, 0, 0.2))
    t.append(slab('ring', [(math.cos(a) * 1.25, 0.2 + math.sin(a) * 1.25) for a in [k * math.pi / 8 for k in range(16)]], TZ - 0.02, TZ + 0.06, 'tank_dark'))
    # bustle rack, cupola with periscopes, loader's hatch, sights, smoke launchers, MG, antennas
    t.append(box('rack', (3.0, 0.08, 0.5), (0, 2.95, TZ + 0.55), 'tank_dark'))
    for sd in (-1, 1):
        t.append(box('rackside', (0.06, 0.5, 0.5), (sd * 1.5, 2.72, TZ + 0.55), 'tank_dark'))
        for k in range(4):
            t.append(tube((sd * 1.66, -1.0 + k * 0.17, TZ + 0.55), (sd * 1.86, -1.05 + k * 0.17, TZ + 0.66), 0.06, 'tank_dark', 8))
        t.append(tube((sd * 1.25, 2.4, TZ + 0.86), (sd * 1.25, 2.4, TZ + 3.0), 0.012, 'tank_dark', 4))
        t.append(box('stow', (0.25, 1.2, 0.35), (sd * 1.62, 1.4, TZ + 0.45), 'tank_paint', 0.03))
    t.append(tube((0.75, 0.55, TZ + 0.86), (0.75, 0.55, TZ + 1.12), 0.42, 'tank_paint', 16))
    t.append(tube((0.75, 0.55, TZ + 1.12), (0.75, 0.55, TZ + 1.18), 0.36, 'tank_dark', 16))
    for k in range(6):
        a = 2 * math.pi * k / 6
        t.append(box('cperi', (0.12, 0.08, 0.08), (0.75 + math.cos(a) * 0.4, 0.55 + math.sin(a) * 0.4, TZ + 1.02), 'tank_glass', rot=(0, 0, a)))
    t.append(tube((-0.7, 0.35, TZ + 0.86), (-0.7, 0.35, TZ + 0.94), 0.36, 'tank_paint', 14))
    t.append(box('sight', (0.5, 0.55, 0.42), (0.95, -1.35, TZ + 1.02), 'tank_paint', 0.04))
    t.append(box('sightg', (0.38, 0.04, 0.26), (0.95, -1.64, TZ + 1.02), 'tank_glass'))
    t.append(box('csight', (0.35, 0.35, 0.4), (-0.55, -0.6, TZ + 1.08), 'tank_paint', 0.03))
    t.append(tube((-0.7, 0.35, TZ + 0.95), (-0.7, -0.75, TZ + 1.25), 0.04, 'tank_steel', 8))
    t.append(box('mgbox', (0.12, 0.3, 0.2), (-0.7, 0.2, TZ + 1.05), 'tank_steel'))
    tur = joined(t, 'tank_turret', 30)
    # the gun: mantlet, thermal-sleeved barrel with a fume extractor, coax port
    g = []
    gy, gz = -1.95, TZ + 0.45
    g.append(box('mantlet', (1.1, 0.5, 0.62), (0, gy - 0.15, gz), 'tank_paint', 0.04))
    g.append(tube((0, gy - 0.4, gz), (0, gy - 2.4, gz), 0.13, 'tank_paint', 14))
    g.append(tube((0, gy - 2.4, gz), (0, gy - 2.95, gz), 0.17, 'tank_paint', 14))
    g.append(tube((0, gy - 2.95, gz), (0, gy - 5.1, gz), 0.12, 'tank_paint', 14))
    g.append(tube((0, gy - 5.1, gz), (0, gy - 5.25, gz), 0.14, 'tank_dark', 14))
    g.append(tube((0, gy - 5.24, gz), (0, gy - 5.27, gz), 0.07, 'tank_rubber', 10))
    g.append(box('coax', (0.1, 0.06, 0.1), (0.4, gy - 0.42, gz + 0.05), 'tank_rubber'))
    gun = joined(g, 'tank_gun', 30)
    bpy.context.scene.cursor.location = (0, gy, gz)
    select_only([gun])
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    bpy.context.scene.cursor.location = (0, 0.2, TZ)
    select_only([tur])
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    gun.parent = tur
    gun.location = (0, gy - 0.2, gz - TZ)
    mz = empty('tank_muzzle', (0, -5.3, 0), gun)
    return tur, gun, mz


def build_tank():
    root = bpy.data.objects.new('mil_tank', None)
    link(root)
    kids = [hull_parts(True), hull_parts(False), build_track('tank_trackL', 1), build_track('tank_trackR', -1)]
    tur, gun, mz = build_turret()
    kids.append(tur)
    for k in kids:
        k.parent = root
    tur.location = (0, 0.2, 1.86)
    return root


jet = build_jet()
tank = build_tank()
tank.location = (0, 0, 0)
result = {'tris': {}}
for r in (jet, tank):
    for c in r.children_recursive:
        if c.type == 'MESH':
            result['tris'][c.name] = tris(c)

if os.environ.get('TAT_PREVIEW'):
    pv = os.environ['TAT_PREVIEW']
    lo = [bpy.data.objects[n] for n in ('jet_lo', 'tank_lo')]
    for o in lo:
        o.hide_render = True
    tank.location = (12, 0, 0)
    preview(pv, target=(0, 0, 1.8), dist=24, yaw=35, pitch=22, size=(1000, 640), lens=40)
    preview(pv.replace('.png', '_tank.png'), target=(12, 0, 1.4), dist=13, yaw=-40, pitch=16, size=(900, 600), lens=40)
    preview(pv.replace('.png', '_jet.png'), target=(0, 0, 1.8), dist=20, yaw=200, pitch=12, size=(900, 600), lens=40)
    for o in lo:
        o.hide_render = False
    tank.location = (0, 0, 0)

result['kb'] = export_glb('military', [jet, tank])
print('MILITARY', result)
