# Weapons and thrown things. Each weapon is one object named w_<name> with its grip at the origin,
# the barrel pointing forward (-Y) and up = +Z, plus an empty child "muzzle_<name>" at the barrel tip.
# Run in Blender:  exec(open(ROOT + 'assets/src/weapons.py').read())
import math
import bmesh
exec(open(__import__('os').environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/') + 'assets/src/tat.py').read(), globals())
from mathutils import Vector

reset()
M = {
    'metal': mat('gun_metal', (0.05, 0.05, 0.055), 0.32, 0.75),
    'poly': mat('gun_poly', (0.03, 0.03, 0.03), 0.65),
    'wood': mat('gun_wood', (0.28, 0.14, 0.06), 0.55),
    'batwood': mat('bat_wood', (0.72, 0.5, 0.28), 0.5),
    'steel': mat('steel', (0.62, 0.63, 0.65), 0.28, 0.9),
    'brass': mat('brass', (0.78, 0.6, 0.22), 0.3, 0.9),
    'red': mat('red_paint', (0.6, 0.05, 0.04), 0.4),
    'olive': mat('olive', (0.22, 0.25, 0.12), 0.6),
    'glass': mat('glass_green', (0.18, 0.42, 0.18), 0.08, 0.0),
    'cloth': mat('cloth', (0.82, 0.76, 0.6), 0.9),
    'lens': mat('lens', (0.05, 0.12, 0.25), 0.05, 0.3),
    'grip': mat('grip_rubber', (0.08, 0.08, 0.08), 0.85),
    # 0.9.00 weapons
    'yellow': mat('taser_yellow', (0.85, 0.62, 0.03), 0.45),
    'putty': mat('putty', (0.6, 0.57, 0.45), 0.85),
    'tape': mat('tape_grey', (0.3, 0.31, 0.33), 0.6),
    'led': mat('led_red', (0.9, 0.03, 0.02), 0.3, emit=(1.0, 0.06, 0.03)),
    'pilot': mat('pilot_blue', (0.25, 0.5, 1.0), 0.3, emit=(0.3, 0.55, 1.0)),
    'head': mat('club_head', (0.04, 0.045, 0.05), 0.2, 0.8),
    'tan': mat('gun_tan', (0.42, 0.36, 0.25), 0.6),
}


def box(size, loc, m, bevel=0.0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        b = o.modifiers.new('bev', 'BEVEL')
        b.width = bevel
        b.segments = 2
        b.limit_method = 'ANGLE'
        apply_mods(o)
    assign(o, M[m])
    return o


def cyl(r, depth, loc, m, rot=(math.pi / 2, 0, 0), verts=12, r2=None):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.object
    for p in o.data.polygons:
        p.use_smooth = True
    assign(o, M[m])
    return o


def weapon(name, parts, muzzle, off=(0, 0, 0), mag=None):
    """Join parts into w_<name>; `off` shifts the whole model (and its muzzle) so the grip sits at the origin.
    `mag`: the magazine's parts, kept as their own child mesh magbody_<name> (a drum mag hides it: src/gunmods.js)."""
    o = join(parts, 'w_' + name)
    o.location = o.location + Vector(off)
    select_only([o])
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)  # grip at the origin, no leftover rotation
    shade_auto(o, 35)
    e = empty('muzzle_' + name, tuple(muzzle[i] + off[i] for i in range(3)), o)
    if mag:
        m = join(mag, 'magbody_' + name)
        m.location = m.location + Vector(off)
        select_only([m])
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        shade_auto(m, 35)
        m.parent = o
    return o


def prism(pts, m, x0=0.0):
    """A flat outline (y, z, half-thickness) pushed out across X: grips, stocks, blades."""
    n = len(pts)
    verts = [(x0 - t, y, z) for y, z, t in pts] + [(x0 + t, y, z) for y, z, t in pts]
    faces = [list(range(n)), list(range(n, 2 * n))] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
    o = mesh_obj('prism', verts, faces, M[m])
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return o


def torus(R, r, loc, m, rot=(0, 0, 0), seg=12, mseg=6):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=seg, minor_segments=mseg, location=loc, rotation=rot)
    o = bpy.context.object
    assign(o, M[m])
    return o


def ball(r, loc, m, scale=(1, 1, 1), seg=12, rings=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=r, location=loc)
    o = bpy.context.object
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    for p in o.data.polygons:
        p.use_smooth = True
    assign(o, M[m])
    return o


def seg(p, q, w, h, m, verts=0):
    """A bar from p to q: a w x h box, or a round rod of radius w when verts is set."""
    p, q = Vector(p), Vector(q)
    d = q - p
    if verts:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=w, depth=d.length, location=(p + q) / 2)
    else:
        bpy.ops.mesh.primitive_cube_add(size=1, location=(p + q) / 2)
    o = bpy.context.object
    if not verts:
        o.scale = (w, h, d.length)
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if verts:
        for f in o.data.polygons:
            f.use_smooth = True
    assign(o, M[m])
    return o


def guard(y, z, m='metal', R=0.017):
    """A round trigger guard (ring in the YZ plane) and the trigger inside it."""
    return [torus(R, 0.0028, (0, y, z), m, rot=(0, math.pi / 2, 0), seg=14, mseg=5),
            box((0.005, 0.006, 0.022), (0, y + 0.004, z + 0.004), 'metal', rot=(-0.3, 0, 0))]


def bezier(a, b, c, d, n):
    pts = []
    for i in range(n + 1):
        t = i / n
        u = 1 - t
        pts.append(tuple(u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k] for k in range(3)))
    return pts


out = []
H = math.pi / 2


def mounts(o, **pts):
    """Attachment points for the gun store's mods (src/gunmods.js): empties named <kind>_<weapon> under the model.
    rail: where an optic's base sits; under: an under-barrel grip's top; side: a light / laser; mag / maga: the bottom of
    the magazine and a point higher up it (the direction a longer mag grows)."""
    n = o.name[2:]
    for k, v in pts.items():
        empty(k + '_' + n, v, o)


def curved_mag(y0, z0, m='poly', w=0.026, n=4, bend=0.1, h=0.056):
    """A curved box magazine hanging from (y0, z0), each section bent a little further forward (sections butt end to end)."""
    p, a = [], -0.08
    dn = lambda a: (math.sin(a), -math.cos(a))  # a section's own "down", tilted by a about X
    d = dn(a)
    y, z = y0 + d[0] * h / 2, z0 + d[1] * h / 2
    for i in range(n):
        p.append(box((w, 0.058, h + 0.006), (0, y, z), m, 0.003, rot=(a, 0, 0)))
        if i == n - 1:
            break
        a2 = a - bend
        d, d2 = dn(a), dn(a2)
        y += (d[0] + d2[0]) * h / 2
        z += (d[1] + d2[1]) * h / 2
        a = a2
    d = dn(a)
    return p, (0, y + d[0] * h / 2, z + d[1] * h / 2)


# pistol: a modern striker pistol: serrated slide with an ejection port, sights, polymer frame with an accessory rail,
# raked textured grip with a backstrap and beavertail, slide stop, takedown pin, mag base plate
p = [box((0.03, 0.205, 0.033), (0, -0.074, 0.0795), 'metal', 0.004),
     box((0.004, 0.045, 0.015), (0.0145, -0.05, 0.087), 'poly'),
     box((0.014, 0.04, 0.004), (0.006, -0.05, 0.0945), 'steel'),
     box((0.004, 0.008, 0.006), (0, -0.165, 0.099), 'metal'),
     box((0.008, 0.01, 0.008), (-0.008, 0.018, 0.1), 'metal'),
     box((0.008, 0.01, 0.008), (0.008, 0.018, 0.1), 'metal'),
     cyl(0.0068, 0.006, (0, -0.178, 0.078), 'steel', verts=10),
     cyl(0.0045, 0.002, (0, -0.1815, 0.078), 'poly', verts=8),
     box((0.028, 0.15, 0.024), (0, -0.06, 0.051), 'poly', 0.003),
     box((0.022, 0.055, 0.009), (0, -0.115, 0.035), 'poly', 0.002),
     box((0.03, 0.048, 0.115), (0, 0.012, -0.01), 'grip', 0.007, rot=(0.3, 0, 0)),
     box((0.022, 0.014, 0.09), (0, 0.035, -0.004), 'poly', 0.004, rot=(0.3, 0, 0)),
     box((0.024, 0.022, 0.01), (0, 0.033, 0.061), 'poly', 0.003),
     box((0.031, 0.052, 0.01), (0, 0.03, -0.068), 'poly', 0.003, rot=(0.3, 0, 0)),
     box((0.004, 0.026, 0.005), (0.0155, -0.025, 0.062), 'metal'),
     cyl(0.003, 0.004, (0.0155, -0.058, 0.056), 'metal', rot=(0, H, 0), verts=8)]
for i in range(6):
    p.append(box((0.0315, 0.0024, 0.024), (0, 0.022 - i * 0.006, 0.081), 'poly'))
for i in range(4):
    p.append(box((0.0315, 0.0024, 0.018), (0, -0.142 - i * 0.006, 0.083), 'poly'))
for i in range(3):
    p.append(box((0.024, 0.004, 0.003), (0, -0.1 - i * 0.012, 0.0302), 'metal'))
for i in range(4):  # grip texture bands
    p.append(box((0.0315, 0.006, 0.04), (0, 0.004 + i * 0.002, 0.02 - i * 0.022), 'poly', rot=(0.3, 0, 0)))
p += guard(-0.04, 0.032, 'poly', 0.017)
o = weapon('pistol', p, (0, -0.182, 0.078))
mounts(o, rail=(0, -0.045, 0.096), side=(0, -0.118, 0.029), mag=(0, 0.032, -0.074), maga=(0, 0.016, -0.02))
out.append(o)

# SMG: a roller-delayed style SMG: ribbed upper with a top rail, handguard, threaded barrel with a hooded front post,
# curved mag, collapsed twin-rod stock
p = [box((0.042, 0.26, 0.06), (0, -0.07, 0.085), 'metal', 0.006),
     box((0.022, 0.16, 0.008), (0, -0.06, 0.119), 'metal'),
     box((0.046, 0.1, 0.05), (0, -0.25, 0.083), 'poly', 0.008),
     cyl(0.0095, 0.07, (0, -0.335, 0.088), 'metal', verts=10),
     cyl(0.011, 0.02, (0, -0.375, 0.088), 'steel', verts=10),
     cyl(0.005, 0.002, (0, -0.386, 0.088), 'poly', verts=8),
     box((0.02, 0.014, 0.03), (0, -0.29, 0.124), 'metal', 0.003),
     box((0.02, 0.016, 0.022), (0, 0.04, 0.128), 'metal', 0.003),
     box((0.006, 0.014, 0.022), (-0.026, -0.205, 0.1), 'metal'),
     box((0.034, 0.05, 0.03), (0, -0.11, 0.048), 'metal', 0.004),
     box((0.032, 0.046, 0.1), (0, 0.02, 0.0), 'grip', 0.006, rot=(0.3, 0, 0)),
     box((0.038, 0.13, 0.025), (0, -0.02, 0.045), 'poly', 0.004),
     box((0.044, 0.03, 0.05), (0, 0.065, 0.085), 'metal', 0.004),
     box((0.044, 0.014, 0.07), (0, 0.215, 0.075), 'grip', 0.004),
     box((0.004, 0.012, 0.012), (0.022, -0.0, 0.07), 'steel'),
     box((0.004, 0.04, 0.016), (0.0215, -0.11, 0.098), 'poly')]
for x in (-0.016, 0.016):
    p.append(box((0.008, 0.16, 0.008), (x, 0.13, 0.092), 'metal'))
for i in range(8):
    p.append(box((0.024, 0.004, 0.004), (0, 0.01 - i * 0.02, 0.1235), 'metal'))
for i in range(4):
    for x in (-0.0235, 0.0235):
        p.append(box((0.002, 0.014, 0.024), (x, -0.215 - i * 0.022, 0.083), 'metal'))
mg, mb = curved_mag(-0.112, 0.036, n=3, bend=0.12)
p += guard(-0.03, 0.03, 'poly', 0.017)
o = weapon('smg', p, (0, -0.387, 0.088), mag=mg)
mounts(o, rail=(0, -0.07, 0.1235), under=(0, -0.25, 0.058), side=(0.025, -0.255, 0.083), mag=mb, maga=(0, -0.11, 0.02))
out.append(o)

# shotgun: pump action with a vent rib and bead, mag tube with a cap, grooved wooden pump, machined receiver with the
# ports, a classic wooden stock with a rubber pad
p = [cyl(0.013, 0.5, (0, -0.43, 0.095), 'metal', verts=14),
     box((0.008, 0.48, 0.004), (0, -0.42, 0.1105), 'metal'),
     ball(0.0032, (0, -0.66, 0.1145), 'brass', seg=8, rings=6),
     cyl(0.0115, 0.42, (0, -0.38, 0.066), 'metal', verts=12),
     cyl(0.0132, 0.02, (0, -0.6, 0.066), 'steel', verts=12),
     cyl(0.022, 0.15, (0, -0.33, 0.07), 'wood', verts=12),
     box((0.042, 0.22, 0.068), (0, -0.06, 0.075), 'metal', 0.006),
     box((0.004, 0.06, 0.022), (0.0205, -0.07, 0.089), 'poly'),
     box((0.02, 0.07, 0.004), (0, -0.08, 0.0405), 'poly'),
     cyl(0.009, 0.003, (0, -0.6815, 0.095), 'poly', verts=10),
     prism([(0.05, 0.106, 0.02), (0.36, 0.088, 0.021), (0.37, 0.088, 0.021), (0.37, -0.028, 0.022), (0.355, -0.034, 0.022),
            (0.17, 0.028, 0.019), (0.085, 0.026, 0.017), (0.05, 0.045, 0.018)], 'wood'),
     box((0.043, 0.014, 0.122), (0, 0.377, 0.03), 'grip', 0.004),
     cyl(0.004, 0.008, (0, 0.045, 0.111), 'steel', rot=(0, 0, 0), verts=8),
     box((0.044, 0.06, 0.01), (0, 0.06, 0.104), 'metal', 0.003)]
for i in range(5):
    p.append(cyl(0.0226, 0.004, (0, -0.27 - i * 0.025, 0.07), 'poly', verts=12))
p += guard(-0.005, 0.032, 'metal', 0.018)
o = weapon('shotgun', p, (0, -0.682, 0.095))
mounts(o, rail=(0, -0.07, 0.109), side=(0.02, -0.52, 0.08), mag=(0, -0.61, 0.066), maga=(0, -0.5, 0.066))
out.append(o)

# assault rifle: piston rifle with a full-length top rail, vented free-float handguard, flash hider, folding sights,
# 30-round curved mag, skeleton stock with a rubber pad
p = [box((0.044, 0.22, 0.05), (0, -0.06, 0.1), 'metal', 0.004),
     box((0.024, 0.5, 0.008), (0, -0.2, 0.129), 'metal'),
     box((0.04, 0.17, 0.04), (0, -0.05, 0.058), 'metal', 0.004),
     box((0.036, 0.065, 0.04), (0, -0.105, 0.035), 'metal', 0.003),
     box((0.046, 0.3, 0.05), (0, -0.32, 0.1), 'poly', 0.006),
     cyl(0.0095, 0.13, (0, -0.53, 0.098), 'metal', verts=10),
     box((0.02, 0.026, 0.03), (0, -0.48, 0.094), 'metal', 0.003),
     cyl(0.0125, 0.045, (0, -0.615, 0.098), 'steel', verts=8),
     cyl(0.005, 0.003, (0, -0.639, 0.098), 'poly', verts=8),
     box((0.012, 0.012, 0.022), (0, -0.43, 0.144), 'metal'),
     box((0.02, 0.014, 0.02), (0, 0.03, 0.144), 'metal'),
     box((0.03, 0.012, 0.008), (0, 0.045, 0.121), 'metal'),
     box((0.032, 0.045, 0.1), (0, 0.012, 0.0), 'grip', 0.006, rot=(0.35, 0, 0)),
     box((0.006, 0.065, 0.005), (0, -0.04, 0.022), 'metal'),
     box((0.005, 0.006, 0.02), (0, -0.035, 0.032), 'metal', rot=(-0.3, 0, 0)),
     cyl(0.015, 0.12, (0, 0.11, 0.098), 'metal'),
     prism([(0.07, 0.125, 0.019), (0.3, 0.12, 0.019), (0.32, 0.11, 0.02), (0.32, -0.01, 0.021), (0.3, -0.02, 0.021), (0.27, 0.0, 0.019),
            (0.22, 0.05, 0.016), (0.1, 0.07, 0.017), (0.07, 0.078, 0.018)], 'poly'),
     box((0.05, 0.012, 0.135), (0, 0.326, 0.055), 'grip', 0.004),
     box((0.006, 0.02, 0.012), (-0.022, -0.08, 0.06), 'steel'),
     box((0.004, 0.05, 0.018), (0.0225, -0.05, 0.1), 'poly'),
     box((0.006, 0.02, 0.012), (0.024, -0.13, 0.06), 'steel')]
for i in range(16):
    p.append(box((0.026, 0.004, 0.005), (0, 0.04 - i * 0.03, 0.1335), 'metal'))
for i in range(5):
    for x in (-0.0235, 0.0235):
        p.append(box((0.002, 0.03, 0.014), (x, -0.22 - i * 0.055, 0.1), 'metal'))
for i in range(3):
    p.append(box((0.026, 0.003, 0.006), (0, -0.605 - i * 0.008, 0.112), 'poly'))
mg, mb = curved_mag(-0.106, 0.02, n=4, bend=0.11)
o = weapon('rifle', p, (0, -0.64, 0.098), mag=mg)
mounts(o, rail=(0, -0.05, 0.1335), under=(0, -0.36, 0.075), side=(0.024, -0.4, 0.1), mag=mb, maga=(0, -0.1, 0.01))
out.append(o)

# sniper: bolt-action on an olive chassis: tapered heavy barrel, a braked muzzle, the bolt and knob, cheek rest, folded
# bipod and monopod, detachable box mag, a big scope on rings over a rail
p = [cyl(0.013, 0.62, (0, -0.56, 0.095), 'metal', verts=12, r2=0.0095),
     box((0.03, 0.06, 0.03), (0, -0.9, 0.095), 'metal', 0.005),
     box((0.034, 0.008, 0.016), (0, -0.89, 0.095), 'poly'),
     box((0.034, 0.008, 0.016), (0, -0.91, 0.095), 'poly'),
     cyl(0.005, 0.003, (0, -0.9305, 0.095), 'poly', verts=8),
     cyl(0.02, 0.2, (0, -0.06, 0.1), 'metal', verts=14),
     seg((0.016, 0.03, 0.105), (0.045, 0.04, 0.085), 0.005, 0, 'steel', verts=8),
     ball(0.009, (0.047, 0.042, 0.083), 'poly'),
     box((0.05, 0.4, 0.05), (0, -0.3, 0.07), 'olive', 0.012),
     box((0.05, 0.16, 0.04), (0, -0.03, 0.062), 'olive', 0.008),
     prism([(0.05, 0.1, 0.022), (0.42, 0.11, 0.022), (0.44, 0.1, 0.023), (0.44, -0.03, 0.024), (0.42, -0.04, 0.024), (0.3, 0.0, 0.021),
            (0.15, 0.035, 0.02), (0.05, 0.045, 0.022)], 'olive'),
     box((0.03, 0.14, 0.02), (0, 0.28, 0.12), 'olive', 0.006),
     box((0.05, 0.016, 0.155), (0, 0.45, 0.035), 'grip', 0.004),
     cyl(0.006, 0.06, (0, 0.38, -0.05), 'metal', rot=(0, 0, 0), verts=8),
     box((0.032, 0.045, 0.1), (0, 0.012, 0.0), 'grip', 0.006, rot=(0.3, 0, 0)),
     box((0.034, 0.06, 0.05), (0, -0.09, 0.025), 'metal', 0.004),
     box((0.022, 0.3, 0.008), (0, -0.06, 0.124), 'metal'),
     cyl(0.016, 0.3, (0, -0.06, 0.165), 'metal', verts=16),
     cyl(0.016, 0.06, (0, -0.24, 0.165), 'metal', verts=16, r2=0.028),
     cyl(0.028, 0.04, (0, -0.29, 0.165), 'metal', verts=16),
     cyl(0.025, 0.003, (0, -0.3115, 0.165), 'lens', verts=16),
     cyl(0.02, 0.05, (0, 0.11, 0.165), 'metal', verts=16, r2=0.016),
     cyl(0.017, 0.003, (0, 0.1365, 0.165), 'lens', verts=14),
     cyl(0.011, 0.024, (0, -0.06, 0.19), 'metal', rot=(0, 0, 0), verts=10),
     cyl(0.011, 0.024, (0.024, -0.06, 0.165), 'metal', rot=(0, H, 0), verts=10)]
for y in (0.03, -0.15):
    p += [torus(0.0175, 0.004, (0, y, 0.165), 'metal', rot=(H, 0, 0), seg=14, mseg=5),
          box((0.02, 0.016, 0.03), (0, y, 0.138), 'metal')]
for x in (-0.012, 0.012):
    p += [box((0.008, 0.18, 0.008), (x, -0.42, 0.038), 'metal'),
          cyl(0.006, 0.012, (x, -0.33, 0.038), 'grip', verts=8)]
p += guard(-0.03, 0.03, 'metal', 0.017)
o = weapon('sniper', p, (0, -0.93, 0.095))
mounts(o, side=(0.026, -0.36, 0.07), mag=(0, -0.09, 0.0), maga=(0, -0.09, 0.05))
out.append(o)

# RPG: tube with a wooden heat guard and metal bands, flared exhaust, the bulb warhead with its nose cone and fuze,
# two grips, folding iron sights and a side optic
p = [cyl(0.042, 0.95, (0, -0.15, 0.13), 'olive', verts=18),
     cyl(0.058, 0.12, (0, 0.37, 0.13), 'olive', verts=18, r2=0.042),
     cyl(0.047, 0.25, (0, -0.05, 0.13), 'wood', verts=18),
     cyl(0.022, 0.06, (0, -0.63, 0.13), 'olive', verts=12),
     cyl(0.042, 0.12, (0, -0.72, 0.13), 'olive', verts=16),
     cyl(0.042, 0.13, (0, -0.84, 0.13), 'olive', verts=16, r2=0.012),
     cyl(0.008, 0.03, (0, -0.915, 0.13), 'steel', verts=8),
     box((0.03, 0.045, 0.1), (0, 0.0, 0.05), 'grip', 0.006, rot=(0.25, 0, 0)),
     box((0.03, 0.04, 0.09), (0, -0.25, 0.055), 'grip', 0.006, rot=(-0.1, 0, 0)),
     box((0.02, 0.07, 0.04), (0.058, -0.1, 0.17), 'metal', 0.004),
     cyl(0.012, 0.004, (0.058, -0.137, 0.175), 'lens', verts=10),
     box((0.03, 0.03, 0.012), (0.036, -0.1, 0.152), 'metal'),
     box((0.006, 0.012, 0.04), (0, -0.48, 0.18), 'metal'),
     box((0.016, 0.012, 0.03), (0, -0.12, 0.178), 'metal')]
for y in (0.25, -0.18, -0.55):
    p.append(cyl(0.0445, 0.012, (0, y, 0.13), 'metal', verts=18))
p += guard(-0.04, 0.08, 'metal', 0.017)
out.append(weapon('rpg', p, (0, -0.82, 0.13)))
# bat: tapered wood with a knob; the grip is at the origin and it points forward (-Y)
p = [cyl(0.018, 0.4, (0, -0.15, 0), 'batwood', verts=12, r2=0.024),
     cyl(0.024, 0.5, (0, -0.6, 0), 'batwood', verts=12, r2=0.036),
     cyl(0.026, 0.015, (0, 0.06, 0), 'batwood', verts=12),
     cyl(0.0185, 0.16, (0, -0.0, 0), 'grip', verts=12)]
out.append(weapon('bat', p, (0, -0.85, 0)))
# knife
p = [box((0.006, 0.17, 0.028), (0, -0.13, 0.0), 'steel', 0.002),
     box((0.02, 0.11, 0.028), (0, 0.0, 0.0), 'grip', 0.006),
     box((0.03, 0.012, 0.04), (0, -0.05, 0.0), 'metal')]
blade = p[0]
for v in blade.data.vertices:
    if v.co.y < -0.19:
        v.co.z *= 0.2
out.append(weapon('knife', p, (0, -0.22, 0)))
# crowbar: hexagonal bar with a hooked end
p = [cyl(0.011, 0.6, (0, -0.25, 0), 'red', verts=6),
     cyl(0.011, 0.1, (0, -0.58, 0.04), 'red', verts=6, rot=(math.pi / 2 - 0.9, 0, 0)),
     cyl(0.011, 0.08, (0, 0.07, -0.02), 'red', verts=6, rot=(math.pi / 2 + 0.6, 0, 0))]
out.append(weapon('crowbar', p, (0, -0.62, 0.06)))
# grenade
p = [cyl(0.032, 0.08, (0, 0, 0), 'olive', rot=(0, 0, 0), verts=12),
     cyl(0.012, 0.03, (0, 0, 0.05), 'metal', rot=(0, 0, 0), verts=8),
     box((0.012, 0.012, 0.07), (0.022, 0, 0.03), 'metal')]
bpy.ops.mesh.primitive_torus_add(major_radius=0.012, minor_radius=0.002, major_segments=10, minor_segments=4, location=(-0.02, 0, 0.065), rotation=(math.pi / 2, 0, 0))
ring = bpy.context.object
assign(ring, M['steel'])
p.append(ring)
out.append(weapon('grenade', p, (0, 0, 0)))
# molotov: bottle + rag
p = [cyl(0.035, 0.16, (0, 0, 0), 'glass', rot=(0, 0, 0), verts=12),
     cyl(0.035, 0.05, (0, 0, 0.105), 'glass', rot=(0, 0, 0), verts=12, r2=0.013),
     cyl(0.013, 0.05, (0, 0, 0.155), 'glass', rot=(0, 0, 0), verts=10),
     box((0.03, 0.03, 0.08), (0, 0.0, 0.2), 'cloth', 0.008, rot=(0.3, 0.2, 0))]
out.append(weapon('molotov', p, (0, 0, 0.22)))
# rocket in flight (points -Y)
p = [cyl(0.045, 0.5, (0, 0, 0), 'olive', verts=12),
     cyl(0.045, 0.22, (0, -0.36, 0), 'olive', verts=12, r2=0.005),
     box((0.006, 0.12, 0.14), (0, 0.24, 0), 'metal'),
     box((0.14, 0.12, 0.006), (0, 0.24, 0), 'metal')]
out.append(weapon('rocket', p, (0, 0.3, 0)))
# shell casing
c = cyl(0.0045, 0.02, (0, 0, 0), 'brass', rot=(0, 0, 0), verts=6)
c.name = 'casing'
c.data.name = 'casing'
out.append(c)

# ---- 0.9.00 weapons (same frame: grip at the origin, barrel along -Y, top = +Z) ----
# revolver: long stainless barrel with a full underlug, fluted six-shot cylinder, wooden grips
p = [cyl(0.0105, 0.2, (0, -0.18, 0.085), 'steel'),
     box((0.017, 0.19, 0.016), (0, -0.185, 0.07), 'steel', 0.003),
     box((0.009, 0.2, 0.008), (0, -0.18, 0.097), 'steel', 0.002),
     box((0.004, 0.014, 0.014), (0, -0.268, 0.105), 'metal'),
     cyl(0.0055, 0.004, (0, -0.2805, 0.085), 'poly', verts=8),
     box((0.022, 0.09, 0.012), (0, -0.04, 0.108), 'steel', 0.003),
     box((0.026, 0.085, 0.026), (0, -0.038, 0.05), 'steel', 0.004),
     box((0.026, 0.02, 0.06), (0, -0.004, 0.08), 'steel', 0.003),
     box((0.022, 0.012, 0.05), (0, -0.079, 0.083), 'steel', 0.002),
     cyl(0.022, 0.056, (0, -0.042, 0.08), 'steel', verts=18),
     box((0.008, 0.016, 0.03), (0, 0.012, 0.112), 'metal', rot=(-0.5, 0, 0)),
     box((0.022, 0.03, 0.06), (0, 0.012, 0.068), 'steel', 0.005, rot=(0.35, 0, 0)),
     box((0.022, 0.03, 0.03), (0, -0.012, 0.035), 'steel', 0.004),
     box((0.02, 0.006, 0.006), (0, 0.004, 0.113), 'metal'),
     prism([(-0.012, 0.042, 0.0135), (0.012, 0.056, 0.0135), (0.03, 0.05, 0.014), (0.033, 0.02, 0.0155), (0.045, -0.04, 0.016),
            (0.056, -0.068, 0.015), (0.046, -0.08, 0.015), (0.014, -0.077, 0.015), (0.0, -0.05, 0.0155), (-0.01, -0.01, 0.0155), (-0.016, 0.02, 0.0145)], 'wood'),
     box((0.03, 0.04, 0.008), (0, 0.032, -0.077), 'steel', 0.002, rot=(0.1, 0, 0))]
p += guard(-0.035, 0.034, 'steel')
for i in range(6):
    a = math.radians(30 + 60 * i)
    p.append(cyl(0.0045, 0.04, (math.sin(a) * 0.0215, -0.042, 0.08 + math.cos(a) * 0.0215), 'metal', verts=6))
    a = math.radians(60 * i)
    p.append(cyl(0.0042, 0.003, (math.sin(a) * 0.012, -0.0705, 0.08 + math.cos(a) * 0.012), 'poly', verts=8))
o = weapon('revolver', p, (0, -0.283, 0.085), off=(0, -0.018, 0.0))
mounts(o, rail=(0, -0.058, 0.1145), side=(0, -0.2, 0.061))
out.append(o)

# heavy pistol: tall slide with serrations, ported front, rail, beavertail, flared grip
p = [box((0.034, 0.23, 0.04), (0, -0.09, 0.082), 'metal', 0.005),
     box((0.022, 0.04, 0.004), (0, -0.045, 0.1025), 'steel'),
     box((0.032, 0.17, 0.026), (0, -0.075, 0.05), 'poly', 0.003),
     box((0.022, 0.06, 0.008), (0, -0.13, 0.034), 'poly'),
     box((0.034, 0.03, 0.04), (0, -0.22, 0.082), 'metal', 0.004),
     box((0.036, 0.007, 0.012), (0, -0.212, 0.094), 'poly'),
     box((0.036, 0.007, 0.012), (0, -0.226, 0.094), 'poly'),
     cyl(0.0075, 0.004, (0, -0.2355, 0.08), 'steel', verts=10),
     cyl(0.005, 0.004, (0, -0.2365, 0.08), 'poly', verts=8),
     box((0.034, 0.052, 0.12), (0, 0.012, -0.005), 'grip', 0.008, rot=(0.25, 0, 0)),
     box((0.036, 0.056, 0.012), (0, 0.028, -0.066), 'metal', 0.003, rot=(0.25, 0, 0)),
     box((0.026, 0.026, 0.01), (0, 0.036, 0.064), 'poly', 0.004),
     box((0.01, 0.012, 0.02), (0, 0.028, 0.1), 'steel', rot=(-0.4, 0, 0)),
     box((0.006, 0.006, 0.026), (0, -0.075, 0.032), 'poly'),
     box((0.006, 0.06, 0.006), (0, -0.047, 0.02), 'poly'),
     box((0.007, 0.006, 0.022), (0, -0.035, 0.035), 'steel', rot=(-0.2, 0, 0)),
     box((0.03, 0.008, 0.01), (0, 0.012, 0.106), 'metal'),
     box((0.005, 0.01, 0.01), (0, -0.19, 0.106), 'metal'),
     box((0.006, 0.02, 0.006), (0.019, -0.03, 0.058), 'steel')]
for i in range(5):
    p.append(box((0.036, 0.003, 0.024), (0, 0.012 - i * 0.007, 0.086), 'poly'))
o = weapon('heavypistol', p, (0, -0.237, 0.08))
mounts(o, rail=(0, -0.07, 0.1025), side=(0, -0.13, 0.029), mag=(0, 0.03, -0.072), maga=(0, 0.015, -0.02))
out.append(o)

# micro SMG: boxy receiver, stick mag through the grip, threaded stub barrel, folded wire stock
p = [box((0.04, 0.2, 0.06), (0, -0.06, 0.075), 'metal', 0.005),
     box((0.022, 0.12, 0.008), (0, -0.06, 0.109), 'metal'),
     box((0.02, 0.012, 0.016), (0, 0.025, 0.118), 'metal'),
     box((0.006, 0.01, 0.018), (0, -0.145, 0.118), 'metal'),
     cyl(0.011, 0.05, (0, -0.18, 0.08), 'metal'),
     cyl(0.009, 0.022, (0, -0.214, 0.08), 'steel', verts=10),
     cyl(0.0045, 0.003, (0, -0.2255, 0.08), 'poly', verts=8),
     box((0.034, 0.1, 0.025), (0, -0.02, 0.035), 'poly', 0.003),
     box((0.034, 0.045, 0.11), (0, 0.006, -0.01), 'grip', 0.006, rot=(0.12, 0, 0)),
     box((0.026, 0.032, 0.13), (0, 0.017, -0.11), 'metal', 0.003, rot=(0.12, 0, 0)),
     box((0.03, 0.038, 0.01), (0, 0.025, -0.178), 'poly', 0.002, rot=(0.12, 0, 0)),
     box((0.026, 0.022, 0.05), (0, -0.135, 0.028), 'poly', 0.004, rot=(-0.15, 0, 0)),
     box((0.006, 0.02, 0.01), (0.023, -0.1, 0.092), 'steel'),
     box((0.006, 0.19, 0.007), (-0.024, -0.04, 0.09), 'metal'),
     box((0.006, 0.19, 0.007), (-0.024, -0.04, 0.062), 'metal'),
     box((0.008, 0.012, 0.042), (-0.024, -0.138, 0.076), 'grip'),
     cyl(0.008, 0.012, (-0.024, 0.052, 0.076), 'metal', rot=(0, H, 0), verts=8)]
p += guard(-0.042, 0.025, 'poly', 0.016)
o = weapon('microsmg', p, (0, -0.226, 0.08))
mounts(o, rail=(0, -0.06, 0.113), side=(0, -0.18, 0.068), mag=(0, 0.026, -0.184), maga=(0, 0.017, -0.11))
out.append(o)

# sawed-off: side-by-side barrels cut short, wooden fore-end, cut-down pistol-grip stock
p = [box((0.008, 0.33, 0.006), (0, -0.255, 0.1), 'metal'),
     box((0.032, 0.14, 0.022), (0, -0.17, 0.064), 'wood', 0.008),
     box((0.04, 0.1, 0.055), (0, -0.04, 0.07), 'metal', 0.005),
     box((0.008, 0.03, 0.006), (0.006, 0.0, 0.1), 'steel', rot=(0, 0, 0.4)),
     prism([(0.0, 0.097, 0.017), (0.045, 0.089, 0.018), (0.072, 0.077, 0.018), (0.076, 0.045, 0.018), (0.058, 0.012, 0.018), (0.05, -0.03, 0.017),
            (0.056, -0.066, 0.016), (0.03, -0.076, 0.016), (0.012, -0.06, 0.016), (0.004, -0.02, 0.016), (-0.002, 0.02, 0.017), (-0.012, 0.045, 0.017)], 'wood'),
     box((0.03, 0.03, 0.006), (0, 0.042, -0.073), 'metal', rot=(0.3, 0, 0)),
     box((0.04, 0.004, 0.012), (0, -0.4, 0.085), 'steel')]
for x in (-0.0125, 0.0125):
    p += [cyl(0.0125, 0.33, (x, -0.255, 0.085), 'metal'),
          cyl(0.0088, 0.003, (x, -0.4215, 0.085), 'poly', verts=10),
          box((0.006, 0.012, 0.022), (x * 0.8, 0.008, 0.1), 'metal', rot=(-0.5, 0, 0))]
p += guard(-0.028, 0.03, 'metal', 0.018)
p.append(box((0.005, 0.006, 0.02), (0, -0.016, 0.036), 'metal', rot=(-0.3, 0, 0)))
out.append(weapon('sawnoff', p, (0, -0.423, 0.085)))

# auto shotgun: long receiver with a rail, ventilated shroud, braked barrel, big drum, fixed stock
p = [box((0.05, 0.32, 0.08), (0, -0.07, 0.08), 'metal', 0.008),
     box((0.024, 0.2, 0.01), (0, -0.07, 0.135), 'poly'),
     box((0.024, 0.02, 0.02), (0, 0.02, 0.125), 'poly'),
     box((0.024, 0.02, 0.02), (0, -0.16, 0.125), 'poly'),
     cyl(0.028, 0.2, (0, -0.33, 0.088), 'poly', verts=10),
     cyl(0.03, 0.012, (0, -0.25, 0.088), 'metal', verts=10),
     cyl(0.03, 0.012, (0, -0.42, 0.088), 'metal', verts=10),
     cyl(0.016, 0.1, (0, -0.47, 0.088), 'metal'),
     box((0.04, 0.05, 0.04), (0, -0.535, 0.088), 'metal', 0.006),
     box((0.044, 0.008, 0.02), (0, -0.525, 0.088), 'poly'),
     box((0.044, 0.008, 0.02), (0, -0.545, 0.088), 'poly'),
     cyl(0.009, 0.003, (0, -0.5605, 0.088), 'poly', verts=10),
     cyl(0.085, 0.075, (0, -0.15, -0.04), 'poly', rot=(0, H, 0), verts=22),
     cyl(0.062, 0.08, (0, -0.15, -0.04), 'metal', rot=(0, H, 0), verts=22),
     cyl(0.02, 0.086, (0, -0.15, -0.04), 'steel', rot=(0, H, 0), verts=10),
     box((0.04, 0.07, 0.03), (0, -0.15, 0.045), 'metal'),
     box((0.034, 0.048, 0.11), (0, 0.012, 0.0), 'grip', 0.006, rot=(0.28, 0, 0)),
     box((0.044, 0.26, 0.06), (0, 0.2, 0.07), 'poly', 0.01),
     box((0.044, 0.06, 0.13), (0, 0.31, 0.04), 'poly', 0.012),
     box((0.046, 0.012, 0.13), (0, 0.345, 0.04), 'grip', 0.004),
     box((0.03, 0.035, 0.08), (0, -0.31, 0.025), 'grip', 0.006),
     box((0.008, 0.03, 0.012), (0.028, -0.12, 0.095), 'steel')]
p += guard(-0.034, 0.028, 'metal', 0.018)
o = weapon('autoshotgun', p, (0, -0.562, 0.088))
mounts(o, rail=(0, -0.07, 0.14), side=(0.03, -0.36, 0.088))
out.append(o)

# carbine: flat-top upper, octagonal handguard, flash hider, curved mag, collapsible stock
p = [box((0.042, 0.2, 0.05), (0, -0.06, 0.1), 'metal', 0.004),
     box((0.04, 0.17, 0.04), (0, -0.05, 0.058), 'metal', 0.004),
     box((0.036, 0.06, 0.04), (0, -0.1, 0.035), 'metal', 0.003),
     cyl(0.025, 0.25, (0, -0.285, 0.095), 'poly', verts=8),
     box((0.022, 0.44, 0.008), (0, -0.18, 0.129), 'metal'),
     cyl(0.0085, 0.1, (0, -0.46, 0.09), 'metal', verts=10),
     box((0.022, 0.018, 0.028), (0, -0.425, 0.097), 'metal'),
     cyl(0.011, 0.05, (0, -0.53, 0.09), 'metal', verts=8),
     cyl(0.005, 0.003, (0, -0.5555, 0.09), 'poly', verts=8),
     box((0.02, 0.012, 0.022), (0, 0.02, 0.145), 'metal'),
     box((0.016, 0.012, 0.022), (0, -0.38, 0.145), 'metal'),
     box((0.03, 0.012, 0.01), (0, 0.045, 0.115), 'metal'),
     box((0.032, 0.045, 0.1), (0, 0.012, 0.0), 'grip', 0.006, rot=(0.35, 0, 0)),
     box((0.006, 0.065, 0.005), (0, -0.04, 0.022), 'metal'),
     box((0.005, 0.006, 0.02), (0, -0.035, 0.032), 'metal', rot=(-0.3, 0, 0)),
     cyl(0.015, 0.2, (0, 0.14, 0.095), 'metal'),
     prism([(0.13, 0.12, 0.022), (0.27, 0.12, 0.022), (0.285, 0.11, 0.022), (0.285, 0.0, 0.024), (0.265, -0.005, 0.024), (0.22, 0.06, 0.02), (0.13, 0.075, 0.02)], 'poly'),
     box((0.05, 0.012, 0.125), (0, 0.29, 0.058), 'grip', 0.004),
     box((0.006, 0.02, 0.012), (0.024, -0.08, 0.06), 'steel')]
for i in range(14):
    p.append(box((0.024, 0.004, 0.004), (0, 0.03 - i * 0.03, 0.134), 'metal'))
for i in range(3):
    for x in (-0.024, 0.024):
        p.append(box((0.004, 0.03, 0.01), (x, -0.2 - i * 0.07, 0.095), 'metal'))
cm = [box((0.03, 0.06, 0.062), (0, -0.1, -0.005), 'poly', 0.003, rot=(-0.1, 0, 0)), box((0.03, 0.06, 0.062), (0, -0.11, -0.064), 'poly', 0.003, rot=(-0.25, 0, 0)), box((0.03, 0.06, 0.062), (0, -0.13, -0.121), 'poly', 0.003, rot=(-0.4, 0, 0)), box((0.034, 0.066, 0.008), (0, -0.143, -0.153), 'poly', 0.002, rot=(-0.4, 0, 0))]
o = weapon('carbine', p, (0, -0.557, 0.09), mag=cm)
mounts(o, rail=(0, -0.17, 0.136), under=(0, -0.3, 0.07), side=(0.026, -0.33, 0.095), mag=(0, -0.143, -0.157), maga=(0, -0.1, 0.0))
out.append(o)

# marksman rifle: long tan handguard, braked barrel, mid-size scope on rings, folded bipod, cheek-riser stock
p = [box((0.044, 0.22, 0.052), (0, -0.06, 0.1), 'metal', 0.004),
     box((0.042, 0.18, 0.042), (0, -0.05, 0.057), 'metal', 0.004),
     cyl(0.027, 0.36, (0, -0.35, 0.095), 'tan', verts=8),
     box((0.022, 0.58, 0.008), (0, -0.24, 0.131), 'metal'),
     cyl(0.01, 0.24, (0, -0.65, 0.09), 'metal', verts=10),
     box((0.026, 0.06, 0.026), (0, -0.8, 0.09), 'metal', 0.004),
     box((0.03, 0.008, 0.012), (0, -0.785, 0.09), 'poly'),
     box((0.03, 0.008, 0.012), (0, -0.805, 0.09), 'poly'),
     cyl(0.005, 0.003, (0, -0.8305, 0.09), 'poly', verts=8),
     cyl(0.016, 0.26, (0, -0.06, 0.175), 'metal', verts=14),
     cyl(0.016, 0.05, (0, -0.215, 0.175), 'metal', verts=14, r2=0.024),
     cyl(0.024, 0.03, (0, -0.255, 0.175), 'metal', verts=14),
     cyl(0.021, 0.004, (0, -0.2705, 0.175), 'lens', verts=14),
     cyl(0.02, 0.04, (0, 0.09, 0.175), 'metal', verts=14, r2=0.016),
     cyl(0.017, 0.004, (0, 0.1115, 0.175), 'lens', verts=14),
     cyl(0.01, 0.02, (0, -0.04, 0.198), 'metal', rot=(0, 0, 0), verts=10),
     cyl(0.01, 0.02, (0.022, -0.04, 0.175), 'metal', rot=(0, H, 0), verts=10),
     box((0.032, 0.045, 0.1), (0, 0.012, 0.0), 'grip', 0.006, rot=(0.3, 0, 0)),
     box((0.006, 0.065, 0.005), (0, -0.04, 0.022), 'metal'),
     box((0.005, 0.006, 0.02), (0, -0.035, 0.032), 'metal', rot=(-0.3, 0, 0)),
     cyl(0.015, 0.06, (0, 0.08, 0.095), 'metal'),
     prism([(0.05, 0.125, 0.022), (0.15, 0.13, 0.022), (0.3, 0.13, 0.022), (0.32, 0.12, 0.023), (0.32, -0.02, 0.024), (0.3, -0.03, 0.024),
            (0.24, 0.02, 0.021), (0.17, 0.035, 0.02), (0.12, 0.05, 0.02), (0.05, 0.06, 0.022)], 'tan'),
     box((0.05, 0.012, 0.15), (0, 0.326, 0.05), 'grip', 0.004),
     box((0.034, 0.02, 0.02), (0, -0.51, 0.064), 'metal', 0.003),
     box((0.012, 0.02, 0.014), (0.024, 0.01, 0.1), 'steel')]
for y in (0.03, -0.15):
    p += [torus(0.0175, 0.004, (0, y, 0.175), 'metal', rot=(H, 0, 0), seg=14, mseg=5),
          box((0.02, 0.016, 0.03), (0, y, 0.147), 'metal')]
for x in (-0.012, 0.012):
    p += [box((0.008, 0.18, 0.008), (x, -0.42, 0.062), 'metal'),
          cyl(0.006, 0.012, (x, -0.33, 0.062), 'grip', verts=8)]
mm = [box((0.032, 0.07, 0.1), (0, -0.11, 0.0), 'metal', 0.004, rot=(-0.06, 0, 0)), box((0.036, 0.075, 0.008), (0, -0.113, -0.052), 'poly', 0.002, rot=(-0.06, 0, 0))]
o = weapon('marksman', p, (0, -0.832, 0.09), mag=mm)
mounts(o, side=(0.028, -0.38, 0.095), mag=(0, -0.114, -0.056), maga=(0, -0.11, 0.0))
out.append(o)

# LMG: wide receiver with a feed cover, heavy barrel, carry handle, folded bipod, side ammo box and belt
p = [box((0.06, 0.32, 0.085), (0, -0.06, 0.085), 'metal', 0.006),
     box((0.062, 0.15, 0.02), (0, -0.06, 0.135), 'metal', 0.004),
     box((0.022, 0.14, 0.008), (0, -0.06, 0.149), 'metal'),
     cyl(0.014, 0.5, (0, -0.47, 0.09), 'metal'),
     cyl(0.026, 0.16, (0, -0.3, 0.09), 'poly', verts=10),
     cyl(0.008, 0.32, (0, -0.38, 0.062), 'metal', verts=8),
     box((0.03, 0.03, 0.05), (0, -0.55, 0.075), 'metal', 0.004),
     box((0.006, 0.012, 0.04), (0, -0.62, 0.115), 'metal'),
     cyl(0.016, 0.06, (0, -0.75, 0.09), 'metal', verts=8),
     cyl(0.008, 0.003, (0, -0.7805, 0.09), 'poly', verts=8),
     box((0.014, 0.16, 0.014), (0, -0.32, 0.165), 'grip', 0.004),
     box((0.012, 0.012, 0.055), (0, -0.25, 0.135), 'metal'),
     box((0.012, 0.012, 0.055), (0, -0.39, 0.135), 'metal'),
     box((0.04, 0.025, 0.025), (0, -0.65, 0.075), 'metal', 0.003),
     box((0.07, 0.12, 0.11), (-0.03, -0.14, -0.005), 'olive', 0.006),
     box((0.072, 0.124, 0.01), (-0.03, -0.14, 0.045), 'olive', 0.003),
     box((0.008, 0.02, 0.024), (-0.067, -0.14, 0.02), 'metal'),
     box((0.034, 0.048, 0.11), (0, 0.012, 0.0), 'grip', 0.006, rot=(0.3, 0, 0)),
     box((0.04, 0.12, 0.03), (0, -0.03, 0.035), 'poly', 0.003),
     prism([(0.1, 0.12, 0.024), (0.32, 0.11, 0.024), (0.34, 0.1, 0.025), (0.34, -0.03, 0.026), (0.32, -0.04, 0.026), (0.28, -0.02, 0.024),
            (0.2, 0.04, 0.022), (0.1, 0.05, 0.024)], 'poly'),
     box((0.054, 0.012, 0.15), (0, 0.345, 0.035), 'grip', 0.004),
     box((0.03, 0.02, 0.012), (0.035, -0.15, 0.095), 'steel')]
p += guard(-0.04, 0.012, 'metal', 0.019)
for x in (-0.014, 0.014):
    p.append(box((0.008, 0.24, 0.009), (x, -0.53, 0.062), 'metal'))
for x, _, z in (bezier((-0.055, 0, 0.05), (-0.065, 0, 0.08), (-0.05, 0, 0.1), (-0.034, 0, 0.108), 4)):
    p += [cyl(0.0055, 0.04, (x, -0.075, z), 'brass', verts=8),
          cyl(0.0048, 0.014, (x, -0.102, z), 'brass', verts=8, r2=0.0012),
          box((0.004, 0.012, 0.014), (x - 0.002, -0.065, z), 'metal')]
o = weapon('lmg', p, (0, -0.782, 0.09))
mounts(o, rail=(0, -0.06, 0.153), under=(0, -0.3, 0.064), side=(0.027, -0.3, 0.09))
out.append(o)

# minigun: motor housing on a rear pistol grip, carry handle, ammo box with a feed chute, and a
# separate spinning six-barrel cluster ("barrels", pivot on the barrel axis)
AX = 0.1
p = [cyl(0.07, 0.26, (0, -0.09, AX), 'metal', verts=18),
     cyl(0.06, 0.03, (0, 0.055, AX), 'metal', verts=18),
     cyl(0.075, 0.025, (0, -0.215, AX), 'steel', verts=18),
     cyl(0.072, 0.012, (0, -0.02, AX), 'poly', verts=18),
     cyl(0.072, 0.012, (0, -0.15, AX), 'poly', verts=18),
     box((0.05, 0.11, 0.06), (0.07, -0.08, 0.1), 'poly', 0.008),
     cyl(0.026, 0.1, (0.075, -0.08, 0.14), 'poly', verts=12),
     cyl(0.02, 0.012, (0, 0.075, AX), 'steel', verts=12),
     box((0.034, 0.05, 0.11), (0, 0.01, 0.0), 'grip', 0.006, rot=(0.2, 0, 0)),
     box((0.04, 0.07, 0.03), (0, -0.01, 0.045), 'metal', 0.004),
     box((0.016, 0.016, 0.06), (0, 0.0, 0.185), 'metal'),
     box((0.016, 0.016, 0.06), (0, -0.16, 0.185), 'metal'),
     box((0.022, 0.19, 0.022), (0, -0.08, 0.222), 'grip', 0.006),
     box((0.08, 0.16, 0.13), (-0.075, -0.12, -0.05), 'olive', 0.008),
     box((0.084, 0.164, 0.012), (-0.075, -0.12, 0.018), 'olive', 0.003),
     box((0.006, 0.06, 0.012), (-0.118, -0.12, -0.04), 'metal'),
     box((0.01, 0.02, 0.03), (-0.117, -0.06, -0.0), 'metal'),
     box((0.012, 0.05, 0.02), (0.0, -0.2, 0.03), 'metal')]
p += guard(-0.04, 0.018, 'metal', 0.018)
ch = bezier((-0.09, -0.1, 0.02), (-0.13, -0.1, 0.06), (-0.12, -0.1, 0.13), (-0.055, -0.1, 0.15), 7)
for i in range(len(ch) - 1):
    a, b = Vector(ch[i]), Vector(ch[i + 1])
    d = (b - a).normalized() * 0.003
    p.append(seg(a - d, b + d, 0.014, 0.05, 'metal'))
    p.append(seg(a - d * 0.3, a + d * 0.3, 0.018, 0.054, 'poly'))
mg = weapon('minigun', p, (0, -0.91, AX))
bp = [cyl(0.013, 0.7, (0, -0.55, AX), 'steel', verts=8),
      cyl(0.052, 0.05, (0, -0.24, AX), 'steel', verts=18),
      cyl(0.05, 0.02, (0, -0.5, AX), 'metal', verts=18),
      cyl(0.05, 0.025, (0, -0.86, AX), 'metal', verts=18)]
for i in range(6):
    a = math.radians(60 * i)
    x, z = math.sin(a) * 0.034, AX + math.cos(a) * 0.034
    bp += [cyl(0.011, 0.7, (x, -0.55, z), 'metal', verts=10),
           cyl(0.006, 0.003, (x, -0.9015, z), 'poly', verts=8)]
bar = join(bp, 'barrels')
select_only([bar])
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.context.scene.cursor.location = (0, -0.2, AX)
bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
shade_auto(bar, 35)
bar.parent = mg
bar.matrix_parent_inverse.identity()
out.append(mg)

# flamethrower wand: grip, valve body with igniter, shielded wand, front grip, nozzle with a blue pilot flame
p = [box((0.034, 0.048, 0.11), (0, 0.012, 0.0), 'grip', 0.006, rot=(0.28, 0, 0)),
     box((0.04, 0.14, 0.05), (0, -0.05, 0.075), 'metal', 0.006),
     box((0.03, 0.06, 0.03), (0, -0.08, 0.112), 'red', 0.005),
     cyl(0.016, 0.46, (0, -0.35, 0.08), 'steel'),
     cyl(0.026, 0.22, (0, -0.34, 0.08), 'metal', verts=12),
     box((0.03, 0.04, 0.09), (0, -0.28, 0.02), 'grip', 0.006, rot=(-0.15, 0, 0)),
     cyl(0.016, 0.05, (0, -0.6, 0.08), 'metal', r2=0.022),
     cyl(0.022, 0.008, (0, -0.629, 0.08), 'steel', verts=14),
     cyl(0.012, 0.003, (0, -0.6335, 0.08), 'poly', verts=10),
     cyl(0.005, 0.1, (0, -0.58, 0.05), 'steel', verts=8),
     cyl(0.0065, 0.01, (0, -0.632, 0.05), 'metal', verts=8),
     cyl(0.006, 0.02, (0, -0.646, 0.05), 'pilot', verts=8, r2=0.0008),
     cyl(0.012, 0.1, (0, -0.1, 0.0), 'grip', rot=(0, 0, 0), verts=10),
     cyl(0.015, 0.02, (0, -0.1, 0.045), 'brass', rot=(0, 0, 0), verts=10),
     cyl(0.013, 0.01, (0.025, -0.1, 0.075), 'red', rot=(0, H, 0), verts=10)]
for y in (-0.24, -0.34, -0.44):
    p.append(cyl(0.028, 0.012, (0, y, 0.08), 'steel', verts=12))
p += guard(-0.035, 0.028, 'metal')
out.append(weapon('flamer', p, (0, -0.635, 0.08)))
# its tanks, a separate object to hang on the back: origin = middle of the plate that touches the back,
# Z up, the tanks sticking out toward +Y (away from the back)
p = [box((0.26, 0.02, 0.48), (0, 0.01, 0.0), 'poly', 0.006),
     cyl(0.035, 0.3, (0, 0.13, 0.0), 'steel', rot=(0, 0, 0), verts=12),
     ball(0.035, (0, 0.13, 0.15), 'steel', seg=12, rings=6),
     ball(0.035, (0, 0.13, -0.15), 'steel', seg=12, rings=6),
     cyl(0.008, 0.2, (0, 0.085, 0.27), 'steel', rot=(0, H, 0), verts=8)]
for x in (-0.075, 0.075):
    p += [cyl(0.07, 0.36, (x, 0.085, 0.0), 'red', rot=(0, 0, 0), verts=18),
          ball(0.07, (x, 0.085, 0.18), 'red', scale=(1, 1, 0.6), seg=18, rings=8),
          ball(0.07, (x, 0.085, -0.18), 'red', scale=(1, 1, 0.6), seg=18, rings=8),
          cyl(0.072, 0.025, (x, 0.085, 0.1), 'poly', rot=(0, 0, 0), verts=18),
          cyl(0.072, 0.025, (x, 0.085, -0.1), 'poly', rot=(0, 0, 0), verts=18),
          cyl(0.012, 0.05, (x, 0.085, 0.24), 'brass', rot=(0, 0, 0), verts=8),
          torus(0.02, 0.004, (x, 0.085, 0.265), 'metal', seg=12, mseg=4)]
hose = bezier((0.075, 0.085, -0.22), (0.08, 0.085, -0.32), (0.16, 0.05, -0.3), (0.17, 0.0, -0.2), 6)
for i in range(len(hose) - 1):
    p.append(seg(hose[i], hose[i + 1], 0.011, 0, 'grip', verts=8))
p.append(cyl(0.015, 0.025, hose[-1], 'brass', rot=(0, 0, 0), verts=10))
tank = join(p, 'w_flamer_tank')
select_only([tank])
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
shade_auto(tank, 35)
out.append(tank)

# grenade launcher: six-shot revolving cylinder, short fat barrel, front grip, skeleton stock
p = [cyl(0.035, 0.16, (0, -0.17, 0.045), 'olive', verts=12),
     cyl(0.079, 0.012, (0, -0.095, 0.045), 'metal', verts=18),
     cyl(0.079, 0.012, (0, -0.245, 0.045), 'metal', verts=18),
     cyl(0.008, 0.2, (0, -0.17, 0.045), 'steel', verts=8),
     cyl(0.028, 0.3, (0, -0.41, 0.1), 'olive', verts=14),
     cyl(0.032, 0.03, (0, -0.275, 0.1), 'metal', verts=14),
     cyl(0.031, 0.02, (0, -0.55, 0.1), 'metal', verts=14),
     cyl(0.02, 0.003, (0, -0.5615, 0.1), 'poly', verts=12),
     box((0.03, 0.2, 0.016), (0, -0.17, 0.137), 'metal', 0.003),
     box((0.05, 0.07, 0.08), (0, -0.055, 0.09), 'metal', 0.006),
     box((0.03, 0.02, 0.11), (0, -0.262, 0.08), 'metal', 0.003),
     box((0.03, 0.1, 0.02), (0, -0.04, 0.045), 'metal', 0.003),
     box((0.034, 0.048, 0.11), (0, 0.012, 0.0), 'grip', 0.006, rot=(0.28, 0, 0)),
     box((0.032, 0.045, 0.1), (0, -0.37, 0.03), 'grip', 0.006, rot=(-0.15, 0, 0)),
     box((0.03, 0.006, 0.035), (0, -0.075, 0.148), 'metal'),
     box((0.005, 0.01, 0.025), (0, -0.54, 0.135), 'metal'),
     box((0.008, 0.06, 0.03), (0.03, -0.3, 0.12), 'metal'),
     seg((0, -0.02, 0.12), (0, 0.22, 0.11), 0.02, 0.018, 'metal'),
     seg((0, 0.02, 0.05), (0, 0.22, -0.02), 0.02, 0.018, 'metal'),
     box((0.04, 0.016, 0.17), (0, 0.225, 0.045), 'grip', 0.004)]
for i in range(6):
    a = math.radians(60 * i)
    x, z = math.sin(a) * 0.052, 0.045 + math.cos(a) * 0.052
    p += [cyl(0.03, 0.17, (x, -0.17, z), 'olive', verts=12),
          cyl(0.021, 0.003, (x, -0.2565, z), 'poly', verts=10),
          cyl(0.018, 0.003, (x, -0.0835, z), 'brass', verts=10)]
p += guard(-0.04, 0.012, 'metal', 0.018)
out.append(weapon('launcher', p, (0, -0.563, 0.1)))

# sticky bomb: a taped putty block with a detonator, a blinking light and a whip antenna (held at its middle)
p = [box((0.11, 0.065, 0.035), (0, 0, 0), 'putty', 0.004),
     box((0.025, 0.069, 0.039), (-0.03, 0, 0), 'tape', 0.003),
     box((0.025, 0.069, 0.039), (0.03, 0, 0), 'tape', 0.003),
     box((0.05, 0.001, 0.02), (0, -0.033, 0.0), 'cloth'),
     box((0.04, 0.03, 0.014), (0, 0, 0.0245), 'poly', 0.003),
     cyl(0.004, 0.004, (0.011, 0.0, 0.0325), 'led', rot=(0, 0, 0), verts=8),
     cyl(0.0012, 0.05, (-0.013, 0.006, 0.055), 'metal', rot=(0.25, 0, 0), verts=4),
     cyl(0.003, 0.006, (-0.013, 0.0, 0.033), 'metal', rot=(0, 0, 0), verts=8),
     seg((0.02, 0.008, 0.026), (0.05, 0.008, 0.019), 0.0018, 0, 'red', verts=5),
     seg((0.02, -0.008, 0.026), (0.05, -0.008, 0.019), 0.0018, 0, 'poly', verts=5)]
out.append(weapon('sticky', p, (0, 0, 0)))

# machete: long blade widening toward a clipped tip, black riveted grip with a hooked butt
p = [prism([(-0.06, 0.012, 0.0024), (-0.3, 0.014, 0.0024), (-0.42, 0.014, 0.0021), (-0.48, 0.006, 0.0015), (-0.505, -0.012, 0.0009),
            (-0.5, -0.03, 0.0006), (-0.47, -0.046, 0.0006), (-0.35, -0.051, 0.0006), (-0.2, -0.043, 0.0006), (-0.06, -0.032, 0.0008)], 'steel'),
     prism([(0.075, 0.015, 0.012), (-0.062, 0.017, 0.011), (-0.062, -0.02, 0.011), (-0.02, -0.016, 0.012), (0.03, -0.018, 0.013),
            (0.06, -0.03, 0.013), (0.078, -0.022, 0.012)], 'grip'),
     box((0.012, 0.012, 0.052), (0, -0.066, -0.008), 'metal', 0.002)]
for y in (0.045, -0.005, -0.045):
    p.append(cyl(0.004, 0.027, (0, y, 0.0), 'steel', rot=(0, H, 0), verts=8))
out.append(weapon('machete', p, (0, -0.5, -0.02)))

# golf club (driver): taped grip, steel shaft, a big rounded head set at the lie angle, toe toward +Z
p = [cyl(0.0135, 0.26, (0, -0.06, 0), 'grip', r2=0.0105),
     cyl(0.0138, 0.006, (0, 0.072, 0), 'poly'),
     cyl(0.0085, 0.83, (0, -0.6, 0), 'steel', r2=0.0055, verts=10),
     cyl(0.0068, 0.03, (0, -1.025, 0), 'poly', verts=10),
     cyl(0.008, 0.04, (0, -1.055, 0), 'head', verts=10)]
hd = ball(1, (0, 0, 0), 'head', scale=(0.058, 0.034, 0.064), seg=20, rings=12)
for v in hd.data.vertices:
    v.co.x = max(v.co.x, -0.026)
face = box((0.002, 0.04, 0.08), (-0.0262, 0, 0), 'steel')
crown = box((0.03, 0.002, 0.004), (0.0, 0.031, -0.0), 'steel')
head = join([hd, face, crown], 'head')
head.rotation_euler = (math.radians(-34), 0, 0)
head.location = (0.027, -1.065 + 0.56 * 0.05, 0.83 * 0.05)
p.append(head)
out.append(weapon('golfclub', p, (0.027, -1.037, 0.042)))

# taser: yellow body, black grip and cartridge with two dart ports, laser under the nose
p = [box((0.03, 0.13, 0.04), (0, -0.05, 0.07), 'yellow', 0.006),
     box((0.034, 0.04, 0.046), (0, -0.135, 0.068), 'poly', 0.004),
     box((0.036, 0.01, 0.048), (0, -0.124, 0.068), 'yellow', 0.002),
     cyl(0.0045, 0.004, (0, -0.1555, 0.08), 'steel', verts=8),
     cyl(0.0045, 0.004, (0, -0.1555, 0.056), 'steel', verts=8),
     box((0.03, 0.045, 0.1), (0, 0.01, 0.0), 'grip', 0.006, rot=(0.28, 0, 0)),
     box((0.028, 0.1, 0.022), (0, -0.06, 0.04), 'poly', 0.003),
     box((0.02, 0.03, 0.016), (0, -0.1, 0.034), 'poly', 0.003),
     cyl(0.005, 0.003, (0, -0.1155, 0.034), 'led', verts=8),
     box((0.026, 0.02, 0.006), (0, 0.0, 0.092), 'poly'),
     box((0.034, 0.05, 0.022), (0, 0.025, -0.056), 'yellow', 0.004, rot=(0.28, 0, 0)),
     box((0.008, 0.012, 0.006), (0.016, -0.02, 0.07), 'red')]
p += guard(-0.035, 0.026, 'poly', 0.016)
out.append(weapon('taser', p, (0, -0.158, 0.068)))

for o in out:
    o.select_set(True)
kb = 0 if os.environ.get('TAT_NOEXPORT') else export_glb('weapons', out)
result = {'kb': kb, 'tris': {o.name: tris(o) for o in out}}
