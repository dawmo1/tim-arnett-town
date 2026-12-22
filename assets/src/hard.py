# Hard-surface kit for the held and street things (weapons.py, street.py): outlines pushed out with rolled edges, lofted
# grips and stocks, turned barrels, tubes along a path, rails, and `finish`, which turns a pile of parts into ONE mesh with
# ONE material: colour, shine, metalness and which scanned surface (src/matlib.js) each part is made of all ride on the
# vertices, with baked contact shading and worn edges. src/partmat.js is the shader that reads them.
#   exec(open(ROOT + 'assets/src/hard.py').read(), globals())   after tat.py
# Outlines are written side-on: (y, z) with the front at -Y and up = +Z; `x` is where the piece sits across.
import math, os, re
import bmesh
from mathutils import Vector, Matrix

SURF_NAMES = re.findall(r'\["(\w+)",', open(ROOT + 'src/matlib-table.js').read())
H = math.pi / 2
MATS = {}  # name -> (colour, roughness, metalness, surface, class, wear)
# class: 0 = never refinished, 1 = body (any finish and livery), 2 = furniture (only the plated / luxury finishes), 3 = glows


def paint(name, col, rough, metal=0.0, surf='powder', cls=1, wear=None):
    m = mat(name, col, rough, metal)
    MATS[name] = (col, rough, metal, SURF_NAMES.index(surf), cls, wear)
    return name


def _mesh(name, verts, faces, m):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    assign(o, bpy.data.materials[m])
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    return o


def arcs(pts, r=0.0, n=3):
    """Corners rounded off: each point is (y, z) or (y, z, radius)."""
    out, N = [], len(pts)
    for i, p in enumerate(pts):
        rr = p[2] if len(p) > 2 else r
        P, A, B = Vector(p[:2]), Vector(pts[i - 1][:2]), Vector(pts[(i + 1) % N][:2])
        a, b = A - P, B - P
        if rr <= 0 or a.length < 1e-6 or b.length < 1e-6:
            out.append(P)
            continue
        ang = a.angle(b)
        if ang > 3.05:
            out.append(P)
            continue
        t = min(rr / math.tan(ang / 2), a.length * 0.48, b.length * 0.48)
        rr = t * math.tan(ang / 2)
        c = P + (a.normalized() + b.normalized()).normalized() * (rr / math.sin(ang / 2))
        s, e = P + a.normalized() * t - c, P + b.normalized() * t - c
        sw = s.angle_signed(e) if s.length > 1e-9 else 0
        k = max(1, min(n, round(abs(sw) / 0.35)))
        for j in range(k + 1):
            q = -sw * j / k
            out.append(c + Vector((s.x * math.cos(q) - s.y * math.sin(q), s.x * math.sin(q) + s.y * math.cos(q))))
    return out


def circle(y, z, r, n=14):
    return [(y + math.cos(2 * math.pi * i / n) * r, z + math.sin(2 * math.pi * i / n) * r) for i in range(n)]


def slot(y, z, l, h, n=5, a=0.0):
    """A round-ended slot l long, h high, turned by a."""
    r, o = h / 2, []
    for s in (1, -1):
        for i in range(n + 1):
            q = -math.pi / 2 + math.pi * i / n
            o.append((s * (l / 2 - r) + s * math.cos(q) * r, s * math.sin(q) * r))
    return [(y + p * math.cos(a) - q * math.sin(a), z + p * math.sin(a) + q * math.cos(a)) for p, q in o]


def plate(pts, w, m, holes=(), bev=0.0015, x=0.0, r=0.0, seg=1, n=3, axis='x'):
    """An outline (y, z[, corner radius]) pushed out to width w across X, its edges rolled over by bev, with holes.
    axis 'y': the outline is (x, z) and it's pushed along Y (x = where along Y); 'z': (x, y), pushed up Z."""
    cu = bpy.data.curves.new('plate', 'CURVE')
    cu.dimensions = '2D'
    cu.fill_mode = 'BOTH'
    bev = min(bev, w * 0.45)
    for ring in [arcs(pts, r, n)] + [list(map(Vector, (tuple(p[:2]) for p in h))) for h in holes]:
        sp = cu.splines.new('POLY')
        sp.points.add(len(ring) - 1)
        for i, p in enumerate(ring):
            sp.points[i].co = (p[0], p[1], 0, 1)
        sp.use_cyclic_u = True
    cu.extrude = w / 2 - bev
    cu.bevel_depth = bev
    cu.bevel_resolution = seg - 1
    cu.offset = -bev
    t = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(t)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(t.evaluated_get(dg))
    bpy.data.objects.remove(t, do_unlink=True)
    M4 = {'x': Matrix(((0, 0, 1, x), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))),
          'y': Matrix(((1, 0, 0, 0), (0, 0, -1, x), (0, 1, 0, 0), (0, 0, 0, 1))),
          'z': Matrix(((1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, x), (0, 0, 0, 1)))}[axis]
    me.transform(M4)
    o = bpy.data.objects.new('plate', me)
    bpy.context.scene.collection.objects.link(o)
    assign(o, bpy.data.materials[m])
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # the caps come out as a fan of slivers: tidy them into as few faces as they need
    bmesh.ops.dissolve_limit(bm, angle_limit=0.01, verts=bm.verts, edges=bm.edges)
    bm.to_mesh(me)
    bm.free()
    return o


def rrect(w, h, r, n=3):
    """A rounded rectangle, counted the same whatever its size (loft joins them up)."""
    r = max(1e-4, min(r, w / 2 - 1e-5, h / 2 - 1e-5))
    o = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, H), (-w / 2 + r, -h / 2 + r, 2 * H), (w / 2 - r, -h / 2 + r, 3 * H)):
        for i in range(n + 1):
            a = a0 + H * i / n
            o.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return o


def loft(secs, m, n=3, up=None, cap=0.0, sub=1, x=0.0):
    """A skin over rounded-rectangle sections (y, z, width across X, depth, corner radius[, x]) strung along a path; each
    section stands square to the path. sub: extra sections eased in between. cap: how far the ends are rounded over."""
    S = [list(s) + [0.0] * (6 - len(s)) for s in secs]
    if sub > 1:  # Catmull-Rom through the sections
        T = []
        for i in range(len(S) - 1):
            a, b, c, d = S[max(0, i - 1)], S[i], S[i + 1], S[min(len(S) - 1, i + 2)]
            for k in range(sub):
                t = k / sub
                T.append([0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in range(6)])
        S = T + [S[-1]]
    P = [Vector((s[0], s[1])) for s in S]
    if cap:
        a, b = (P[0] - P[1]).normalized() * cap, (P[-1] - P[-2]).normalized() * cap
        k = lambda s, p, f: [p.x, p.y, max(1e-3, s[2] - cap * 2 * f), max(1e-3, s[3] - cap * 2 * f), max(1e-4, s[4] - cap * f * 0.5), s[5]]
        s0, s1 = S[0], S[-1]
        S = [k(s0, P[0], 1.0), k(s0, P[0] - a * 0.3, 0.3)] + [k(s0, P[0] - a, 0)] + S[1:-1] + [k(s1, P[-1] - b, 0), k(s1, P[-1] - b * 0.3, 0.3), k(s1, P[-1], 1.0)]
        P = [Vector((s[0], s[1])) for s in S]
    V, F, N = [], [], 4 * (n + 1)
    for i, s in enumerate(S):
        d = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]
        if cap and i < 3:
            d = P[3 if len(P) > 3 else -1] - P[2]
        if cap and i > len(P) - 4:
            d = P[-3] - P[-4 if len(P) > 3 else 0]
        d.normalize()
        q = Vector((-d.y, d.x))
        for u, v in rrect(s[2], s[3], s[4], n):
            V.append((x + s[5] + u, P[i].x + q.x * v, P[i].y + q.y * v))
    for i in range(len(S) - 1):
        for k in range(N):
            F.append((i * N + k, i * N + (k + 1) % N, (i + 1) * N + (k + 1) % N, (i + 1) * N + k))
    F += [tuple(range(N - 1, -1, -1)), tuple((len(S) - 1) * N + k for k in range(N))]
    return _mesh('loft', V, F, m)


def lathe(prof, m, x=0.0, z=0.0, n=20, axis='y', y=0.0, a0=0.0, caps=True):
    """Turned on a lathe: (along, radius) pairs from one end to the other; a radius of 0 closes an end. axis 'y': along
    the gun at (x, z); 'z': standing at (x, y); 'x': across at (y, z). caps=False: the open ends stay open (a hoop round something)."""
    V, F, rows = [], [], []
    for t, r in prof:
        if r <= 1e-6:
            rows.append([len(V)])
            V.append((t, 0, 0))
        else:
            rows.append([len(V) + i for i in range(n)])
            V += [(t, math.cos(a0 + 2 * math.pi * i / n) * r, math.sin(a0 + 2 * math.pi * i / n) * r) for i in range(n)]
    for A, B in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            if len(A) == 1 and len(B) == 1:
                break
            F.append((A[0], B[j], B[i]) if len(A) == 1 else (A[i], A[j], B[0]) if len(B) == 1 else (A[i], A[j], B[j], B[i]))
    for R, first in ((rows[0], True), (rows[-1], False)):
        if len(R) > 1 and caps:
            F.append(tuple(R if first else reversed(R)))
    put = {'y': lambda t, u, v: (x + u, t, z + v), 'z': lambda t, u, v: (x + u, y + v, t), 'x': lambda t, u, v: (t, y + u, z + v)}[axis]
    return _mesh('lathe', [put(*p) for p in V], F, m)


def rod(y0, y1, r, m, x=0.0, z=0.0, n=16, c=None, axis='y', y=0.0, a0=0.0):
    """A turned rod from y0 to y1 with its ends chamfered by c."""
    c = min(r * 0.2, 0.0015) if c is None else c
    s = 1 if y1 > y0 else -1
    return lathe([(y0, r - c), (y0 + s * c, r), (y1 - s * c, r), (y1, r - c)] if c else [(y0, r), (y1, r)], m, x, z, n, axis, y, a0)


def bore(y, r, m='hole', x=0.0, z=0.0, n=16, deep=0.02, axis='y', y2=0.0):
    """The dark of a barrel: a cup set back into the muzzle end at y (the muzzle's own profile must be open there)."""
    return lathe([(y, r), (y + deep, r * 0.98), (y + deep, 0)], m, x, z, n, axis, y2)


def muzzle_end(prof, bo, m, x=0.0, z=0.0, n=20, deep=0.025):
    """A barrel whose front end (the first point) is really hollow: prof as lathe, front to back; bo = the bore radius."""
    y0, r0 = prof[0]
    return [lathe([(y0 + deep, bo * 0.98), (y0 + 0.001, bo), (y0, bo + 0.0008)] + list(prof), m, x, z, n), lathe([(y0 + deep - 0.001, 0), (y0 + deep - 0.002, bo * 0.985)], 'hole', x, z, n)]


def tube(pts, r, m, n=8, closed=False, flat=None):
    """A round bar bent along points (x, y, z); flat = (width, height) makes it a flat strap instead."""
    P = [Vector(p) for p in pts]
    V, F = [], []
    up, L = None, len(P)
    for i, p in enumerate(P):
        d = (P[(i + 1) % L] - P[i - 1]) if closed else (P[min(i + 1, L - 1)] - P[max(i - 1, 0)])
        d.normalize()
        if up is None:
            up = Vector((1, 0, 0)) if abs(d.x) < 0.9 else Vector((0, 0, 1))
        s = d.cross(up).normalized()
        up = s.cross(d).normalized()
        for k in range(n):
            a = 2 * math.pi * (k + (0.5 if n == 4 else 0)) / n
            c, q = math.cos(a), math.sin(a)
            V.append(p + (up * c * r + s * q * r if not flat else up * math.copysign(flat[0] / 2, c) + s * math.copysign(flat[1] / 2, q)))
    for i in range(L if closed else L - 1):
        j = (i + 1) % L
        for k in range(n):
            F.append((i * n + k, i * n + (k + 1) % n, j * n + (k + 1) % n, j * n + k))
    if not closed:
        F += [tuple(range(n - 1, -1, -1)), tuple((L - 1) * n + k for k in range(n))]
    return _mesh('tube', V, F, m)


def arc_pts(cy, cz, r, a0, a1, n, x=0.0):
    return [(x, cy + math.cos(a0 + (a1 - a0) * i / n) * r, cz + math.sin(a0 + (a1 - a0) * i / n) * r) for i in range(n + 1)]


def soft(pts, r, n=4, x=0.0):
    """An open path through (y, z) points with its bends rounded off, as (x, y, z) for tube()."""
    P = [Vector(p[:2]) for p in pts]
    a, b = P[0] * 2 - P[1], P[-1] * 2 - P[-2]
    ring = arcs([(*q, 0) for q in (a, P[0])] + [(*q, r) for q in P[1:-1]] + [(*q, 0) for q in (P[-1], b)], n=n)
    return [(x, p.x, p.y) for p in ring[1:-1]]


def bez(a, b, c, d, n):
    o = []
    for i in range(n + 1):
        t = i / n
        u = 1 - t
        o.append(tuple(u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k] for k in range(len(a))))
    return o


def block(w, d, h, loc, m, bev=0.001, rx=0.0, ry=0.0, rz=0.0, r=0.0):
    """A box w across, d along Y, h high with rolled edges (r: its side-on corners rounded too)."""
    o = plate([(-d / 2, -h / 2), (d / 2, -h / 2), (d / 2, h / 2), (-d / 2, h / 2)], w, m, bev=bev, r=r) if bev else _mesh('b', [(sx * w / 2, sy * d / 2, sz * h / 2) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m)
    o.data.transform(Matrix.Translation(loc) @ Euler((rx, ry, rz)).to_matrix().to_4x4())
    return o


def move(o, loc=(0, 0, 0), rx=0.0, ry=0.0, rz=0.0, piv=(0, 0, 0), s=(1, 1, 1)):
    P = Matrix.Translation(piv)
    o.data.transform(Matrix.Translation(loc) @ P @ Euler((rx, ry, rz)).to_matrix().to_4x4() @ Matrix.Diagonal((*s, 1)) @ P.inverted())
    if s[0] * s[1] * s[2] < 0:
        o.data.flip_normals()
    return o


def mirror(o):
    """The same part on the other side."""
    c = o.copy()
    c.data = o.data.copy()
    bpy.context.scene.collection.objects.link(c)
    return move(c, s=(-1, 1, 1))


def both(o):
    return [o, mirror(o)]


def cut(o, *tools):
    """The tools' shapes taken out of o."""
    for t in tools:
        b = o.modifiers.new('cut', 'BOOLEAN')
        b.operation = 'DIFFERENCE'
        b.solver = 'EXACT'
        b.object = t
        apply_mods(o)
        bpy.data.objects.remove(t, do_unlink=True)
    return o


def rail(y0, y1, z, m='metal', w=0.0212, x=0.0, side=0.0):
    """A picatinny rail from y0 (front) to y1, its base sitting at height z; the teeth's tops are 9 mm up."""
    y0, y1 = min(y0, y1), max(y0, y1)
    base = plate([(-w * 0.36, 0), (w * 0.36, 0), (w * 0.36, 0.0045), (-w * 0.36, 0.0045)], y1 - y0, m, bev=0.0003, axis='y', x=(y0 + y1) / 2)
    out, n = [base], int((y1 - y0 + 0.0048) / 0.01)
    s = (y1 - y0 - ((n - 1) * 0.01 + 0.0052)) / 2
    prof = [(-w * 0.36, 0.004), (w * 0.36, 0.004), (w / 2, 0.0062), (w / 2 - 0.0016, 0.009), (-w / 2 + 0.0016, 0.009), (-w / 2, 0.0062)]
    for i in range(n):
        out.append(plate(prof, 0.0052, m, bev=0.0004 if n < 26 else 0, axis='y', x=y0 + s + 0.0026 + i * 0.01))
    for o in out:
        o.data.transform(Matrix.Translation((x, 0, z)) @ Matrix.Rotation(side, 4, 'Y'))
    return out


def screw(x, y, z, r=0.0028, m='steel', hexa=False, h=0.0008):
    """A pin or screw head on the side of a thing (x: the surface it sits on, and which side by its sign)."""
    s = 1 if x > 0 else -1
    o = lathe([(x - s * 0.002, r), (x + s * h * 0.5, r), (x + s * h, r * 0.8), (x + s * h, r * 0.45), (x + s * h * 0.2, r * 0.42), (x + s * h * 0.2, 0)], m, n=6 if hexa else 10, axis='x', y=y, z=z)
    return o


def knurl(y, z, r, m, x=0.0, n=14, h=0.012, axis='z', cap=True):
    """A ridged turret or knob."""
    pts = []
    for i in range(n * 2):
        a = math.pi * i / n
        q = r * (1 if i % 2 else 0.9)
        pts.append((math.cos(a) * q, math.sin(a) * q))
    o = plate(pts, h, m, bev=0.0006, axis='z')
    R = {'z': Matrix(), 'x': Matrix.Rotation(H, 4, 'Y'), 'y': Matrix.Rotation(H, 4, 'X')}[axis]
    o.data.transform(Matrix.Translation((x, y, z)) @ R)
    return o


def label(txt, size, loc, m, side=1, depth=0.0002, font=None, spacing=1.0, ry=0.0, sx=1.0, res=1):
    """Lettering on the side of a thing: side 1 = the right side (+X), -1 the left."""
    cu = bpy.data.curves.new('txt', 'FONT')
    cu.body = txt
    cu.size = size
    cu.extrude = depth
    cu.space_character = spacing
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    cu.resolution_u = res
    t = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(t)
    me = bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(t, do_unlink=True)
    R = Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))) if side > 0 else Matrix(((0, 0, -1, 0), (-1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    me.transform(Matrix.Translation(loc) @ R @ Matrix.Diagonal((sx, 1, 1, 1)))
    o = bpy.data.objects.new('label', me)
    bpy.context.scene.collection.objects.link(o)
    assign(o, bpy.data.materials[m])
    return o


# ---------- one mesh, one material ----------
def finish(o, material, ao=0.04, angle=32, wear=0.55, thin=0.0035, low=0.35, samples=24, others=()):
    """Smooths, weights the normals, bakes the contact shading and writes everything src/partmat.js reads:
    Col = colour (rgb) + shading (a), UVMap = (roughness, metalness), UV2 = (surface + 0.5, class). wear: how far a worn
    edge goes to bare metal; thin: how narrow a face between two outward edges is to count as an edge; ao: how near a
    neighbour has to be to darken a spot."""
    me = o.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-6)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) != 2 or e.calc_face_angle(0) > math.radians(angle) or e.link_faces[0].material_index != e.link_faces[1].material_index)
    bm.normal_update()
    # worn edges: a sliver of a face that turns outward to both of its neighbours
    edge = [0.0] * len(bm.faces)
    bm.faces.index_update()
    for f in bm.faces:
        L = max(e.calc_length() for e in f.edges)
        if L < 1e-7 or f.calc_area() / L * (1 if len(f.verts) > 3 else 2) > thin:
            continue
        c = 0
        for e in f.edges:
            if len(e.link_faces) == 2:
                a = e.calc_face_angle_signed(0)
                if a > 0.2:
                    c += e.calc_length()
        edge[f.index] = min(1.0, c / L)
    bm.to_mesh(me)
    bm.free()
    w = o.modifiers.new('wn', 'WEIGHTED_NORMAL')
    w.keep_sharp = True
    w.mode = 'FACE_AREA'
    w.weight = 60
    apply_mods(o)
    me = o.data
    shade = me.color_attributes.new('AO', 'FLOAT_COLOR', 'CORNER')
    me.color_attributes.active_color = shade
    me.color_attributes.render_color_index = me.color_attributes.active_color_index
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    sc.cycles.device = 'CPU'
    if not sc.world:
        sc.world = bpy.data.worlds.new('w')
    sc.world.light_settings.distance = ao
    vis = {o, *others}
    for q in bpy.data.objects:
        q.hide_render = q not in vis
    select_only([o])
    sc.render.bake.target = 'VERTEX_COLORS'
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    n = len(me.loops)
    buf = [0.0] * (n * 4)
    me.color_attributes['AO'].data.foreach_get('color', buf)
    A = buf[0::4]
    names = [s.material.name for s in o.material_slots]
    col, uv, uv2 = [0.0] * (n * 4), [0.0] * (n * 2), [0.0] * (n * 2)
    for p in me.polygons:
        c, ro, mt, su, cl, wr = MATS[names[p.material_index]]
        li = list(p.loop_indices)
        big = max(A[i] for i in li)
        e = edge[p.index] if p.index < len(edge) else 0
        k = e * wear
        if wr is None:  # bare metal shows on a worn metal edge; plastic, wood and rubber only go a little paler
            wr = (tuple(min(1, 0.12 + v * 1.6) for v in c), ro * 0.72, max(mt, 0.8)) if mt > 0.3 else (tuple(min(1, v * 1.5 + 0.012) for v in c), ro * 0.85, mt)
        for i in li:
            a = A[i]
            if a < 0.12:  # a corner buried in another part: don't drag the dark across the face you can see
                a = 0.12 + big * 0.6
            a = low + (1 - low) * min(1, a) ** 0.8
            col[i * 4:i * 4 + 4] = [c[0] + (wr[0][0] - c[0]) * k, c[1] + (wr[0][1] - c[1]) * k, c[2] + (wr[0][2] - c[2]) * k, a]
            uv[i * 2:i * 2 + 2] = [ro + (wr[1] - ro) * k, 1 - (mt + (wr[2] - mt) * k)]
            uv2[i * 2:i * 2 + 2] = [su + 0.5, 1 - cl]
    me.color_attributes.remove(me.color_attributes['AO'])
    for q in list(me.color_attributes):
        me.color_attributes.remove(q)
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    L = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    L.data.foreach_set('color', col)
    me.color_attributes.active_color = L
    me.color_attributes.render_color_index = 0
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv)
    me.uv_layers.new(name='UV2').data.foreach_set('uv', uv2)
    g = bpy.data.materials.get(material) or mat(material, (1, 1, 1))
    me.materials.clear()
    me.materials.append(g)
    for p in me.polygons:
        p.material_index = 0
    return o
