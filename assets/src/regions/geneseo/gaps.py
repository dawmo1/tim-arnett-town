# Geneseo "Gaps": the buildings between the district models, built from gaps.json (written by gaps-spec.mjs from the real
# OSM / Microsoft footprints) -> assets/models/regions/geneseo/gap-*.glb, one GLB per group. It reuses downtown.py (its
# styles: shop, office, civic, house, apartments, industrial, shelter, ...) and adds four of its own: the water tower, an
# open gazebo, a log / board cabin and a ball-field dugout. Basic exteriors on purpose (docs/geneseo-gaps.md). Background only:
#   TAT_ROOT=$PWD/ blender -b --factory-startup -P assets/src/regions/geneseo/gaps.py -- [gap-name ...] [--shots DIR]
# then pack: cd tools && node pack-glb.mjs ../assets/models/regions/geneseo/gap-*.glb
import os, math
ROOT = os.environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/')
SPEC_JSON = ROOT + 'assets/src/regions/geneseo/gaps.json'
os.environ.setdefault('TAT_BLEND', '/tmp/tat-gap-blend/')


def _ring(P):
    return [tuple(p) for p in P]


def watertower(K, K1, b, P, z0, H, wall, trim, roofc, signs, main, edges):
    """single-pedestal tank (OSM: white steel, 36 m): a flared foot, a slim column, a cone up to the spheroid bowl, the town's
    name on two sides. The lathe profile is (radius, height) from the ground up."""
    cx = sum(p[0] for p in P) / len(P)
    cy = sum(p[1] for p in P) / len(P)
    R = 8.2  # bowl radius (about 500,000 gallons)
    top = H
    prof = [(4.2, -1.0), (4.2, 0.0), (3.0, 1.2), (2.3, 3.0), (2.0, top - 15.5), (3.4, top - 13.8), (6.2, top - 11.6),
            (R, top - 8.6), (R * 0.97, top - 6.4), (R * 0.82, top - 4.0), (R * 0.55, top - 1.8), (R * 0.22, top - 0.5), (0.6, top - 0.1)]
    for Kk, seg in ((K, 24), (K1, 12)):
        for (r0, h0), (r1, h1) in zip(prof, prof[1:]):
            Kk.cyl(cx, cy, r0, z0 + h0, z0 + h1, wall, BODY, seg, r1=r1, top=False)
        Kk.cyl(cx, cy, 0.6, z0 + top - 0.1, z0 + top + 0.35, trim, BODY, 8, r1=0.3)
    # door at the foot, a catwalk rail round the bowl's equator, the name on two sides
    K.box(cx - 0.55, cx + 0.55, cy - 4.25, cy - 4.0, z0, z0 + 2.2, lin('#8f969a'))
    K.cyl(cx, cy, R + 0.35, z0 + top - 8.0, z0 + top - 7.9, trim, BODY, 24, top=False)
    K.cyl(cx, cy, R + 0.35, z0 + top - 8.9, z0 + top - 7.9, trim, BODY, 24, top=False, r1=R + 0.35)
    for text, _, size in signs:  # one letter at a time round the bowl, each on its own tangent plane
        step = size * 0.78 / R
        for a in (-math.pi / 2, math.pi / 2):  # facing south and north
            for k, ch in enumerate(text):
                t = a + (k - (len(text) - 1) / 2) * step
                nx, ny = math.cos(t), math.sin(t)  # out
                ux, uy = -ny, nx  # along the letters (left to right seen from outside)
                L = lambda u, h, d, ux=ux, uy=uy, nx=nx, ny=ny: (cx + ux * u + nx * (R * 0.985 + d), cy + uy * u + ny * (R * 0.985 + d), z0 + h)
                K.text(ch, L, 0, top - 8.4, 0.0, size, lin('#1d4f91'), BODY, 0.3, res=1, front=True)
    return H


def gazebo(K, K1, b, P, z0, H, wall, trim, roofc, signs, main, edges):
    """open gazebo / round shelter: a raised deck, a post at each corner of the outline (octagon / hexagon), a low rail, a
    pyramid roof with a finial"""
    P = _ring(P)
    n = len(P)
    cx = sum(p[0] for p in P) / n
    cy = sum(p[1] for p in P) / n
    rad = sum(math.hypot(p[0] - cx, p[1] - cy) for p in P) / n
    if n > 10:  # a round outline drawn with many points: use 8 posts
        P = [(cx + math.cos(k * math.pi / 4) * rad, cy + math.sin(k * math.pi / 4) * rad) for k in range(8)]
        n = 8
    K.prism(P, z0 - 0.6, z0 + 0.45, lin('#bdb8ae'), topcol=lin('#a58560'))
    K1.prism(P, z0 - 0.6, z0 + 0.45, lin('#bdb8ae'))
    for i, (x, y) in enumerate(P):
        px, py = cx + (x - cx) * 0.94, cy + (y - cy) * 0.94
        K.box(px - 0.11, px + 0.11, py - 0.11, py + 0.11, z0 + 0.45, z0 + H, wall)
        K1.box(px - 0.11, px + 0.11, py - 0.11, py + 0.11, z0 + 0.45, z0 + H, wall)
        if i:  # rail on every side but the first (the way in)
            q = P[(i + 1) % n]
            qx, qy = cx + (q[0] - cx) * 0.94, cy + (q[1] - cy) * 0.94
            K.rod((px, py, z0 + 1.35), (qx, qy, z0 + 1.35), 0.05, trim)
    over = 0.45
    E = [(cx + (x - cx) * (1 + over / rad), cy + (y - cy) * (1 + over / rad)) for x, y in P]
    apex = Vector((cx, cy, z0 + H + max(1.6, rad * 0.55)))
    for Kk in (K, K1):
        for i in range(n):
            a, c = E[i], E[(i + 1) % n]
            Kk.oface([Vector((a[0], a[1], z0 + H)), Vector((c[0], c[1], z0 + H)), apex], Vector((cx, cy, z0 + H - 1)), roofc)
        Kk.face([(x, y, z0 + H - 0.01) for x, y in E][::-1], scale(wall, 0.8))  # ceiling
    K.cyl(cx, cy, 0.12, apex.z - 0.1, apex.z + 0.7, trim, BODY, 6, r1=0.04)
    return H


def cabin(K, K1, b, P, z0, H, wall, trim, roofc, signs, main, edges):
    """a one-storey wooden cabin / lodge: board or log walls (dark bands), small windows, a door and porch step on the front,
    a gable roof over the long axis, a stone chimney"""
    for i, L0, Ln, mid in sides(P):
        L = lambda u, h, d, L0=L0: L0(u, h + z0, d)
        K.quad(L, 0, Ln, -3, H, 0, wall)
        for k in range(1, int(H / 0.32)):
            K.quad(L, 0, Ln, k * 0.32 - 0.025, k * 0.32 + 0.025, 0.01, scale(wall, 0.72))
        nw = max(1, int(Ln / 4.5))
        for k in range(nw):
            u = Ln * (k + 0.5) / nw
            if i == main and k == nw // 2:
                K.quad(L, u - 0.5, u + 0.5, 0, 2.1, 0.03, lin('#3a2a20'))
                K.obox(L, u - 1.0, u + 1.0, -0.4, 0.25, 0, 1.2, lin('#8c8a84'), BODY, ('h-',))
                for text, f, size in signs:
                    K.obox(L, u - 1.6, u + 1.6, 2.35, 2.85, 0.02, 0.06, lin('#efe6d0'), BODY, ('d-',))
                    K.text(text, L, u, 2.45, 0.07, min(size, 3.0 / max(1, 0.62 * len(text))), lin('#3b2a1e'), BODY, 0.02, res=1, front=True)
            else:
                K.quad(L, u - 0.45, u + 0.45, 0.9, 1.9, 0.03, GLASS_C, GLASS)
                K.obox(L, u - 0.55, u + 0.55, 0.8, 0.9, 0, 0.1, trim, BODY, ('d-',))
        K1.quad(L, 0, Ln, -3, H, 0, wall)
    box = obb([tuple(p) for p in P])
    ridge = H + min(box[4] * 0.6, 2.6)
    pitched(K, box, z0, H, ridge, roofc, wall, 'gable', over=0.5)
    pitched(K1, box, z0, H, ridge, roofc, wall, 'gable', over=0.5)
    roof(K, P, z0 + H - 0.02, scale(wall, 0.6))
    (cx, cy), (ux, uy), (vx, vy), hu, hv = box
    x, y = cx + ux * (hu - 0.6), cy + uy * (hu - 0.6)
    K.box(x - 0.5, x + 0.5, y - 0.5, y + 0.5, z0 + H - 1, z0 + ridge + 0.8, lin('#8a8178'))
    return H


def dugout(K, K1, b, P, z0, H, wall, trim, roofc, signs, main, edges):
    """a ball-field dugout: block back and end walls, open on the field side (the long side away from the outline's centre of
    the field is unknown, so the open side is the first long edge), a flat roof slab and a bench"""
    box = obb([tuple(p) for p in P])
    (cx, cy), (ux, uy), (vx, vy), hu, hv = box
    Pt = lambda a, c, z: (cx + ux * a + vx * c, cy + uy * a + vy * c, z0 + z)
    t = 0.2
    # back wall (+v side), the two end walls, the roof, a bench, a low front fence rail
    for a0, a1, c0, c1, h1 in ((-hu, hu, hv - t, hv, H), (-hu, -hu + t, -hv, hv, H), (hu - t, hu, -hv, hv, H)):
        pts = [Pt(a0, c0, 0)[:2], Pt(a1, c0, 0)[:2], Pt(a1, c1, 0)[:2], Pt(a0, c1, 0)[:2]]
        K.prism(_ccw(pts), z0 - 0.4, z0 + h1, wall)
        K1.prism(_ccw(pts), z0 - 0.4, z0 + h1, wall)
    roofp = _ccw([Pt(-hu - 0.2, -hv - 0.3, 0)[:2], Pt(hu + 0.2, -hv - 0.3, 0)[:2], Pt(hu + 0.2, hv + 0.2, 0)[:2], Pt(-hu - 0.2, hv + 0.2, 0)[:2]])
    K.prism(roofp, z0 + H, z0 + H + 0.2, roofc)
    K1.prism(roofp, z0 + H, z0 + H + 0.2, roofc)
    bench = _ccw([Pt(-hu + 0.4, hv - 0.7, 0)[:2], Pt(hu - 0.4, hv - 0.7, 0)[:2], Pt(hu - 0.4, hv - 0.3, 0)[:2], Pt(-hu + 0.4, hv - 0.3, 0)[:2]])
    K.prism(bench, z0 + 0.4, z0 + 0.48, lin('#8a6a4a'))
    K.rod(Pt(-hu, -hv + 0.1, 1.0), Pt(hu, -hv + 0.1, 1.0), 0.04, lin('#9a9a96'))
    return H


def _ccw(pts):
    A = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
    return pts if A > 0 else pts[::-1]


EXTRA_STYLES = {'watertower': watertower, 'gazebo': gazebo, 'cabin': cabin, 'dugout': dugout}
exec(open(ROOT + 'assets/src/regions/geneseo/downtown.py').read(), globals())
