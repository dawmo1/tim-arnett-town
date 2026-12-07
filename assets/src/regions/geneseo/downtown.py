# Geneseo "Downtown" district: the non-house buildings round State St, built from downtown.json (written by
# downtown-spec.mjs from the real OSM / Microsoft footprints) -> assets/models/regions/geneseo/dt-*.glb, one GLB per block.
# Basic exteriors on purpose (Dain: "dont make them super heavy detailed just basic"): the real footprint and height, roof
# shape, wall colour, shop fronts, windows, doors, signs with the real names, church towers. Background only:
#   TAT_ROOT=$PWD/ blender -b --factory-startup -P assets/src/regions/geneseo/downtown.py -- [cluster ...] [--shots DIR]
# then pack: cd tools && node pack-glb.mjs ../assets/models/regions/geneseo/dt-*.glb
# Blender X = game x - anchor x, Blender Y = -(game z - anchor z), Z up; z 0 = the entry's `y` (the lowest building base).
import sys, math, json, os
ROOT = os.environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/')
exec(open(ROOT + 'assets/src/landmarks.py').read(), globals())
LOUT = OUT + 'regions/geneseo/'
SRC = os.environ.get('TAT_BLEND', '/tmp/tat-dt-blend/')  # .blend copies (not kept: downtown.json + this file are the source)
J = json.load(open(globals().get('SPEC_JSON') or ROOT + 'assets/src/regions/geneseo/downtown.json'))  # gaps.py sets SPEC_JSON
EXTRA = globals().get('EXTRA_STYLES') or {}  # gaps.py: more styles, name -> fn(K, K1, b, P, z0, H, wall, trim, roofc, signs, main, edges)

ROOF_C = lin('#56544f')
DARK = lin('#2a2826')
DOOR_C = lin('#3a2a20')


def oz(L, z0):
    return lambda u, h, d: L(u, h + z0, d)


def obb(P):
    """oriented bounding box of polygon P: centre, unit long axis, unit short axis, half long, half short"""
    best = None
    n = len(P)
    for i in range(n):
        dx, dy = P[(i + 1) % n][0] - P[i][0], P[(i + 1) % n][1] - P[i][1]
        L = math.hypot(dx, dy)
        if L < 1:
            continue
        ux, uy = dx / L, dy / L
        us = [p[0] * ux + p[1] * uy for p in P]
        vs = [-p[0] * uy + p[1] * ux for p in P]
        a = (max(us) - min(us)) * (max(vs) - min(vs))
        if best is None or a < best[0]:
            best = (a, ux, uy, min(us), max(us), min(vs), max(vs))
    a, ux, uy, u0, u1, v0, v1 = best
    cu, cv = (u0 + u1) / 2, (v0 + v1) / 2
    c = (cu * ux - cv * uy, cu * uy + cv * ux)
    hu, hv = (u1 - u0) / 2, (v1 - v0) / 2
    u, v = (ux, uy), (-uy, ux)
    if hv > hu:
        u, v, hu, hv = v, (-u[0], -u[1]), hv, hu
    return c, u, v, hu, hv


def rect_obb(x0, y0, x1, y1, axis):
    c = ((x0 + x1) / 2, (y0 + y1) / 2)
    hx, hy = (x1 - x0) / 2, (y1 - y0) / 2
    if axis == 'x':
        return c, (1, 0), (0, 1), hx, hy
    return c, (0, 1), (-1, 0), hy, hx


def pitched(K, box, z0, eave, ridge, col, wall, kind='gable', over=0.45, walls_from=None):
    """gable (ridge along the box's long axis u) or hip roof over an oriented box; gable ends in the wall colour.
    walls_from: also draw the box's walls from that height up to the eave (a part rising above its polygon)"""
    (cx, cy), (ux, uy), (vx, vy), hu, hv = box
    P = lambda a, b, z: Vector((cx + ux * a + vx * b, cy + uy * a + vy * b, z0 + z))
    ctr = P(0, 0, eave)
    A, B = hu + over, hv + over
    if walls_from is not None and eave > walls_from + 0.05:
        e = 0.06
        corners = [(-hu - e, -hv - e), (hu + e, -hv - e), (hu + e, hv + e), (-hu - e, hv + e)]
        for i in range(4):
            a, b = corners[i], corners[(i + 1) % 4]
            K.oface([P(*a, walls_from), P(*b, walls_from), P(*b, eave), P(*a, eave)], P(0, 0, (walls_from + eave) / 2), wall)
    if kind == 'flat':
        K.face([P(-hu, -hv, eave), P(hu, -hv, eave), P(hu, hv, eave), P(-hu, hv, eave)], col)
        return
    if kind == 'hip':
        r = max(0.0, hu - hv)
        K.oface([P(-A, -B, eave), P(A, -B, eave), P(r, 0, ridge), P(-r, 0, ridge)], ctr, col)
        K.oface([P(-A, B, eave), P(A, B, eave), P(r, 0, ridge), P(-r, 0, ridge)], ctr, col)
        K.oface([P(A, -B, eave), P(A, B, eave), P(r, 0, ridge)], ctr, col)
        K.oface([P(-A, -B, eave), P(-A, B, eave), P(-r, 0, ridge)], ctr, col)
    else:
        K.oface([P(-A, -B, eave), P(A, -B, eave), P(A, 0, ridge), P(-A, 0, ridge)], ctr, col)
        K.oface([P(-A, B, eave), P(A, B, eave), P(A, 0, ridge), P(-A, 0, ridge)], ctr, col)
        for s in (-1, 1):
            K.oface([P(s * hu, -hv, eave), P(s * hu, hv, eave), P(s * hu, 0, ridge)], ctr, wall)
        # soffits so the eaves aren't see-through from below
        K.oface([P(-A, -B, eave), P(A, -B, eave), P(A, -hv, eave), P(-A, -hv, eave)], P(0, -hv, eave + 1), scale(wall, 0.7))
        K.oface([P(-A, B, eave), P(A, B, eave), P(A, hv, eave), P(-A, hv, eave)], P(0, hv, eave + 1), scale(wall, 0.7))


def sign_text(K, L, u, h, d, text, size, width, col, board=None, bh=None):
    """painted / raised letters centred at u on wall frame L, shrunk to fit `width`"""
    size = min(size, width * 0.92 / max(1, 0.62 * len(text)))
    if board:
        hh = bh or size * 1.7
        K.obox(L, u - width / 2, u + width / 2, h - hh * 0.25, h + hh * 0.75, -0.02, d, board, BODY, ('d-', 'h-'))
    K.text(text, L, u, h, d + 0.04, size, col, NEON, 0.06, res=1, front=True)


def door(K, L, u, w, h, col=DOOR_C, d=0.03):
    K.quad(L, u - w / 2, u + w / 2, 0, h, d, col)
    K.quad(L, u - w / 2 + 0.12, u + w / 2 - 0.12, h * 0.45, h - 0.15, d + 0.01, GLASS_C, GLASS)


def plain(K, L, Ln, H, wall):
    K.quad(L, 0, Ln, -3, H, 0, wall)


# ---------------------------------------------------------------- styles (one building -> K, K1)
def building(K, K1, b):
    st = b['style']
    z0 = b['base']
    P = [tuple(p) for p in b['P']]
    E = b['E']
    wall, trim = lin(b['wall']), lin(b['trim'])
    roofc = lin(b['roofc']) if b['roofc'] else ROOF_C
    fl = b['fl'] or 1
    if st == 'shop':
        H = b['H'] or (4.4 + 3.4 * (fl - 1) + (0.9 if fl > 1 else 0.6))
    elif st in ('office', 'civic', 'apartments'):
        H = b['H'] or (0.6 + 3.4 * fl)
    else:
        H = b['H'] or 6
    n = len(P)
    main = b['main']
    signs = b['signs']
    edges = list(sides(P))
    pitched_roof = b['roof'] in ('gable', 'hip') or b['parts'] or b.get('oparts')
    flatc = lin(b['flat']) if b['flat'] else ROOF_C

    # -------- special shapes first
    if st == 'gas':
        return gas(K, K1, b, P, z0, H, wall, trim, signs)
    if st == 'shelter':
        return shelter(K, K1, b, P, z0, H, wall, trim, roofc)
    if st == 'stage':
        return stage(K, K1, b, P, z0, H, wall, trim, signs, main, edges)
    if st in EXTRA:
        return EXTRA[st](K, K1, b, P, z0, H, wall, trim, roofc, signs, main, edges)

    for i, L0, Ln, mid in edges:
        L = oz(L0, z0)
        e = E[i]
        front = b['front'][i]
        exposed = not e['party']
        street = exposed and (e['st'] > 0 or front)
        if Ln < 1.0:
            plain(K, L, Ln, H, wall)
            continue
        if st == 'shop':
            if front and Ln > 3:
                storefront(K, L, 0.35, Ln - 0.35, 0, 3.9, scale(trim, 0.55), max(1, round(Ln / 3.6)), lit=0.7)
                K.quad(L, -0.01, 0.35, 0, 3.9, 0, wall)
                K.quad(L, Ln - 0.35, Ln + 0.01, 0, 3.9, 0, wall)
                K.quad(L, 0, Ln, -3, 0, 0, scale(trim, 0.6))
                K.quad(L, 0, Ln, 3.9, 4.4, 0, wall)
                belt(K, L, 0, Ln, 3.9, trim, 0.18, 0.12, 0)
                if fl > 1:
                    windows(K, L, 0.6, Ln - 0.6, 4.4, 3.4, fl - 1, max(1, round((Ln - 1.2) / 2.6)), wall, wf=0.5, hf=0.62,
                            rec=0.18, sill=trim, head=trim, edge=0.6, lit=0.35)
                    top = 4.4 + 3.4 * (fl - 1)
                else:
                    top = 4.4
                K.quad(L, 0, Ln, top, H, 0, wall)
                cornice(K, L, 0, Ln, H + 0.25, trim, proj=0.35, depth=0.6, brackets=0, ext=0)
            elif street and Ln > 4:
                K.quad(L, 0, Ln, -3, 0, 0, wall)
                windows(K, L, 0.8, Ln - 0.8, 0, 4.4, 1, max(1, round((Ln - 1.6) / 4.5)), wall, wf=0.45, hf=0.55, edge=0.8, lit=0.4)
                if fl > 1:
                    windows(K, L, 0.8, Ln - 0.8, 4.4, 3.4, fl - 1, max(1, round((Ln - 1.6) / 3)), wall, wf=0.45, hf=0.62, edge=0.8, lit=0.3, sill=trim)
                    K.quad(L, 0, Ln, 4.4 + 3.4 * (fl - 1), H, 0, wall)
                else:
                    K.quad(L, 0, Ln, 4.4, H, 0, wall)
                cornice(K, L, 0, Ln, H + 0.25, trim, proj=0.35, depth=0.6, brackets=0, ext=0)
            else:
                plain(K, L, Ln, H, scale(wall, 0.9) if e['party'] else wall)
                if exposed and Ln > 5:
                    door(K, L, Ln * 0.3, 1.0, 2.2, lin('#5c5c58'))
        elif st in ('office', 'civic', 'apartments', 'house', 'church'):
            fh = (H - 0.6) / fl if st != 'church' else H
            if not exposed or Ln < 2.5:
                plain(K, L, Ln, H, scale(wall, 0.9))
                continue
            K.quad(L, 0, Ln, -3, 0, 0, scale(wall, 0.8))
            if st == 'church':
                bays = max(1, round((Ln - 2) / 4.2))
                windows(K, L, 1.0, Ln - 1.0, 0, H - 1.2, 1, bays, wall, wf=0.34, hf=0.66, rec=0.25, sill=trim, edge=1.0,
                        glass=lin('#3a3050'), lit=0.4, litc=lin('#e7c27a'))
                fh2 = H - 1.2
                arch_heads(K, L, 1.0, Ln - 1.0, bays, (fh2 - fh2 * 0.66) * 0.42 + fh2 * 0.66, (Ln - 2) / bays * 0.34, trim)
                K.quad(L, 0, Ln, H - 1.2, H, 0, wall)
            else:
                bay = 2.6 if st in ('apartments', 'house') else 3.0
                nb = max(1, round((Ln - 1.2) / bay))
                wf = 0.62 if st in ('office', 'civic') and street else 0.42
                hf = 0.5 if st in ('office', 'civic') else 0.6
                windows(K, L, 0.6, Ln - 0.6, 0, fh, fl, nb, wall, wf=wf, hf=hf, rec=0.2, sill=trim,
                        head=trim if st == 'house' else None, edge=0.6, lit=0.35)
                if b['arched'] and Ln > 4:
                    ww = (Ln - 1.2) / nb * wf
                    for f in range(fl):
                        wt = f * fh + (fh - fh * hf) * 0.42 + fh * hf
                        arch_heads(K, L, 0.6, Ln - 0.6, nb, wt, ww, trim)
                K.quad(L, 0, Ln, fl * fh, H, 0, wall)
            if st in ('office', 'civic') and (street or front) and not pitched_roof:
                K.obox(L, -0.05, Ln + 0.05, H - 0.1, H + 0.35, -0.05, 0.25, trim, BODY, ('d-',))
        elif st in ('industrial', 'fire'):
            col = wall
            plain(K, L, Ln, H, col)
            if exposed:
                for k in range(int(Ln / 1.2)):  # standing seams / brick piers
                    u = (k + 0.5) * Ln / int(Ln / 1.2)
                    if st == 'industrial':
                        K.quad(L, u - 0.04, u + 0.04, 0.2, H - 0.1, 0.02, scale(col, 0.88))
                K.obox(L, 0, Ln, H - 0.45, H, -0.02, 0.06, trim, BODY, ('d-',))
                if not front and Ln > 8 and st == 'industrial':
                    door(K, L, Ln * 0.5, 0.95, 2.2, scale(trim, 0.8))
        # main-front features
        if i == main:
            if st == 'fire' or (st == 'industrial' and b['doors']):
                nd = b['doors']
                dw = 3.8 if st == 'fire' else 3.4
                span = Ln - 2.0
                nd = max(1, min(nd, int(span / (dw + 0.8))))
                for k in range(nd):
                    u = 1.0 + span * (k + 0.5) / nd
                    K.quad(L, u - dw / 2, u + dw / 2, 0, 4.2 if st == 'fire' else 3.8, 0.03, lin('#e8e6e0') if st == 'fire' else scale(trim, 1.1))
                    for r in range(1, 5):
                        hh = r * (4.2 if st == 'fire' else 3.8) / 5
                        K.quad(L, u - dw / 2, u + dw / 2, hh - 0.04, hh + 0.04, 0.04, lin('#b9b6ae'))
                    if st == 'fire':
                        K.quad(L, u - dw / 2 + 0.3, u + dw / 2 - 0.3, 2.6, 3.2, 0.045, LIT_C, LIT)
                door(K, L, 0.6, 0.95, 2.2, lin('#5c5c58'))
            elif st in ('office', 'civic', 'house', 'apartments'):
                u = Ln / 2
                dw = 2.0 if st == 'civic' else 1.1
                door(K, L, u, dw, 2.4 if st == 'civic' else 2.2)
                if st == 'civic':
                    K.obox(L, u - 2.2, u + 2.2, 2.9, 3.15, 0, 2.2, trim, BODY, ())
                    K.face([L(u - 2.2, 2.89, 0), L(u + 2.2, 2.89, 0), L(u + 2.2, 2.89, 2.2), L(u - 2.2, 2.89, 2.2)][::-1], lin('#ffe9b0'), LIT)
                if b['porch'] and Ln > 6:
                    p0, p1 = max(0.5, u - min(5, Ln * 0.35)), min(Ln - 0.5, u + min(5, Ln * 0.35))
                    K.obox(L, p0, p1, -0.6, 0.45, 0, 2.4, lin('#d8d2c6'), BODY, ())
                    K.obox(L, p0 - 0.2, p1 + 0.2, 3.1, 3.35, -0.05, 2.6, trim, BODY, ())
                    for uu in (p0 + 0.2, (p0 + p1) / 2 - 1.5, (p0 + p1) / 2 + 1.5, p1 - 0.2):
                        K.obox(L, uu - 0.12, uu + 0.12, 0.45, 3.1, 2.1, 2.34, trim, BODY, ('h-', 'h+'))
            elif st == 'church':
                u = Ln / 2
                K.quad(L, u - 1.4, u + 1.4, 0, 3.2, 0.04, lin('#5a2e1e'))
                K.face([L(u - 1.4, 3.2, 0.04), L(u + 1.4, 3.2, 0.04), L(u, 4.3, 0.04)], trim)
            # signs
            for text, f, size in signs:
                u = Ln * f
                width = min(Ln * 0.9, max(Ln / max(1, len(signs)) * 0.92, 2))
                if st == 'shop':
                    sign_text(K, L, u, 3.98, 0.1, text, size, width, lin('#f3e3b0'), board=lin('#2b2420'), bh=0.42)
                elif st in ('industrial', 'fire'):
                    sign_text(K, L, u, (4.6 if st == 'fire' else 4.1) + 0.2, 0.05, text, size, width, lin('#f6f2e8') if st == 'fire' else lin('#1d3e66'))
                elif st == 'church':
                    sign_text(K, L, u, 4.8, 0.05, text, size, min(width, 9), lin('#e9dfc4'))
                elif st == 'civic':
                    sign_text(K, L, u, 3.35, 2.25 - 0.06, text, size, 4.2, lin('#c9a24a'))
                else:  # office / house: a small panel by the door
                    sign_text(K, L, u, 2.75, 0.06, text, size, min(width, 6), lin('#2b2b2b'), board=lin('#efe9da'), bh=0.5)
        # LOD1
        if exposed and Ln > 3:
            if i == main and st == 'shop':
                K1.quad(L, 0.3, Ln - 0.3, 0.5, 3.6, 0.03, LIT_C, LIT)
            elif st not in ('industrial', 'fire'):
                K1.quad(L, 0.6, Ln - 0.6, H * 0.35, H * 0.7, 0.03, GLASS_C, GLASS)

    # -------- roofs
    if b['parts']:
        roof(K, P, z0 + H, flatc)
        K1.prism(P, z0 - 3, z0 + H, wall, topcol=flatc)
        for x0, y0, x1, y1, eave, ridge, axis, kind in b['parts']:
            box = rect_obb(x0, y0, x1, y1, axis)
            pitched(K, box, z0, eave, ridge, roofc, wall, kind, walls_from=H)
            pitched(K1, box, z0, eave, ridge, roofc, wall, kind, walls_from=H)
    elif b.get('oparts'):  # pitched roofs on rotated rectangles (gaps-spec.mjs)
        roof(K, P, z0 + H, flatc)
        K1.prism(P, z0 - 3, z0 + H, wall, topcol=flatc)
        for pts, eave, ridge, kind in b['oparts']:
            box = obb([tuple(p) for p in pts])
            pitched(K, box, z0, eave, ridge, roofc, wall, kind, walls_from=H)
            pitched(K1, box, z0, eave, ridge, roofc, wall, kind, walls_from=H)
    elif b['roof'] in ('gable', 'hip'):
        box = obb(P)
        ridge = H + (b.get('pitch') or min(box[4] * 0.75, 5.0))
        K1.prism(P, z0 - 3, z0 + H, wall, top=False)
        pitched(K, box, z0, H, ridge, roofc, wall, b['roof'])
        pitched(K1, box, z0, H, ridge, roofc, wall, b['roof'])
        roof(K, P, z0 + H - 0.02, scale(wall, 0.6))  # ceiling under the eaves (closes odd footprints)
    else:
        roof(K, P, z0 + H, flatc if st != 'industrial' else lin('#a9aaa6'))
        K1.prism(P, z0 - 3, z0 + H, wall, topcol=flatc if st != 'industrial' else lin('#a9aaa6'))
        if st in ('shop', 'office', 'civic', 'apartments') and H > 4:
            c = obb(P)[0]
            K.box(c[0] - 1, c[0] + 1, c[1] - 0.8, c[1] + 0.8, z0 + H, z0 + H + 1.0, lin('#9a9a96'))  # rooftop unit
    if b['tower']:
        tower(K, K1, b, z0, wall, trim, roofc)
    if b['flag']:
        c = P[0]
        Lm = oz(edges[main][1], z0)
        Ln = edges[main][2]
        base = Lm(Ln * 0.08, 0, 3.5)
        K.cyl(base[0], base[1], 0.06, z0, z0 + 9, lin('#d9d9d9'), BODY, 6)
        K.face([(base[0], base[1], z0 + 8.9), (base[0] + 1.6, base[1], z0 + 8.9), (base[0] + 1.6, base[1], z0 + 7.9), (base[0], base[1], z0 + 7.9)], lin('#b22234'))
        K.face([(base[0], base[1], z0 + 7.9), (base[0] + 1.6, base[1], z0 + 7.9), (base[0] + 1.6, base[1], z0 + 8.9), (base[0], base[1], z0 + 8.9)], lin('#b22234'))
    return H


def tower(K, K1, b, z0, wall, trim, roofc):
    tx, ty, w, top, spire = b['tower']
    T = rect(tx - w, tx + w, ty - w, ty + w)
    K.prism(T, z0 - 3, z0 + top, wall, top=False)
    K1.prism(T, z0 - 3, z0 + top, wall, top=True)
    for i, L0, Ln, mid in sides(T):
        L = oz(L0, z0)
        belt(K, L, 0, Ln, top - 4.2, trim, 0.15, 0.35)
        K.quad(L, Ln * 0.28, Ln * 0.72, top - 3.6, top - 1.0, 0.02, lin('#2a2624'))  # belfry opening
        for k in range(5):
            h = top - 3.4 + k * 0.48
            K.obox(L, Ln * 0.28, Ln * 0.72, h, h + 0.1, 0.0, 0.12, lin('#6d6a64'), BODY, ('d-',))
        cornice(K, L, 0, Ln, top + 0.4, trim, proj=0.3, depth=0.5, brackets=0, ext=0)
    K.prism(T, z0 + top, z0 + top + 0.4, trim, top=True)
    if spire > top + 1:
        S = [(tx + math.cos(math.pi / 8 + k * math.pi / 4) * w * 0.95, ty + math.sin(math.pi / 8 + k * math.pi / 4) * w * 0.95) for k in range(8)]
        for Kk in (K, K1):
            for i in range(8):
                a, c = S[i], S[(i + 1) % 8]
                Kk.oface([Vector((a[0], a[1], z0 + top + 0.4)), Vector((c[0], c[1], z0 + top + 0.4)), Vector((tx, ty, z0 + spire))],
                         Vector((tx, ty, z0 + top + 1)), roofc)
        gold = lin('#c9a24a')
        K.box(tx - 0.06, tx + 0.06, ty - 0.06, ty + 0.06, z0 + spire, z0 + spire + 1.5, gold)
        K.box(tx - 0.4, tx + 0.4, ty - 0.06, ty + 0.06, z0 + spire + 0.8, z0 + spire + 0.95, gold)
    else:
        pyramid(K, tx, ty, w + 0.2, z0 + top + 0.4, 1.6, roofc)


def gas(K, K1, b, P, z0, H, wall, trim, signs):
    box = obb(P)
    (cx, cy), (ux, uy), (vx, vy), hu, hv = box
    Pt = lambda a, c, z: (cx + ux * a + vx * c, cy + uy * a + vy * c, z0 + z)
    # canopy slab with a coloured fascia, lit underside
    for Kk in (K, K1):
        Kk.face([Pt(-hu, -hv, H), Pt(hu, -hv, H), Pt(hu, hv, H), Pt(-hu, hv, H)], lin('#e8e8e4'))
        Kk.face([Pt(-hu, hv, H - 1.0), Pt(hu, hv, H - 1.0), Pt(hu, -hv, H - 1.0), Pt(-hu, -hv, H - 1.0)], lin('#fff4d6'), LIT)
        for (a0, c0), (a1, c1) in (((-hu, -hv), (hu, -hv)), ((hu, -hv), (hu, hv)), ((hu, hv), (-hu, hv)), ((-hu, hv), (-hu, -hv))):
            Kk.oface([Vector(Pt(a0, c0, H - 1.0)), Vector(Pt(a1, c1, H - 1.0)), Vector(Pt(a1, c1, H)), Vector(Pt(a0, c0, H))], Vector(Pt(0, 0, H - 0.5)), trim)
    # sign letters on both long fascias
    for s in (-1, 1):
        L = lambda u, h, d, s=s: Pt(s * (u - hu), s * (hv + d), h)
        for text, f, size in signs:
            K.text(text, L, hu, H - 0.85, 0.02, min(size, 0.7), lin('#ffd21f'), NEON, 0.06, res=1, front=True)
    # columns and pump islands along the long axis
    cols = max(2, round(hu * 2 / 7) + 1)
    for k in range(cols):
        a = -hu + 1.2 + (2 * hu - 2.4) * k / (cols - 1)
        x, y = Pt(a, 0, 0)[:2]
        K.box(x - 0.25, x + 0.25, y - 0.25, y + 0.25, z0 - 0.5, z0 + H - 1.0, lin('#d8d6d0'))
        K1.box(x - 0.25, x + 0.25, y - 0.25, y + 0.25, z0 - 0.5, z0 + H - 1.0, lin('#d8d6d0'))
        if k < cols - 1:
            am = a + (2 * hu - 2.4) / (cols - 1) / 2
            x, y = Pt(am, 0, 0)[:2]
            ex, ey = abs(ux) * 1.6 + abs(vx) * 0.5, abs(uy) * 1.6 + abs(vy) * 0.5
            K.box(x - ex, x + ex, y - ey, y + ey, z0 - 0.3, z0 + 0.2, lin('#c8c6c0'))
            for s in (-1, 1):
                px, py = Pt(am + s * 0.8, 0, 0)[:2]
                K.box(px - 0.35, px + 0.35, py - 0.3, py + 0.3, z0 + 0.2, z0 + 1.8, lin('#e3241d'))
                K.box(px - 0.3, px + 0.3, py - 0.31, py + 0.31, z0 + 1.2, z0 + 1.6, lin('#1a1a1a'))
    return H


def shelter(K, K1, b, P, z0, H, wall, trim, roofc):
    box = obb(P)
    (cx, cy), (ux, uy), (vx, vy), hu, hv = box
    Pt = lambda a, c: (cx + ux * a + vx * c, cy + uy * a + vy * c)
    if b['walls']:  # restroom pavilion: brick walls, painted doors, hip roof
        for i, L0, Ln, mid in sides(P):
            L = oz(L0, z0)
            plain(K, L, Ln, H, wall)
            if Ln > 3:
                door(K, L, Ln / 2, 0.9, 2.1, lin('#5b6a5c'))
        K1.prism(P, z0 - 3, z0 + H, wall, top=False)
    else:  # open: posts round the edge and a low wall-less slab
        n = max(2, round(hu * 2 / 3.5) + 1)
        for k in range(n):
            a = -hu + 0.3 + (2 * hu - 0.6) * k / (n - 1)
            for c in (-hv + 0.3, hv - 0.3):
                x, y = Pt(a, c)
                K.box(x - 0.15, x + 0.15, y - 0.15, y + 0.15, z0 - 0.5, z0 + H, wall)
                K1.box(x - 0.15, x + 0.15, y - 0.15, y + 0.15, z0 - 0.5, z0 + H, wall)
        K.prism(P, z0 - 0.5, z0 + 0.12, lin('#b8b4ac'))
    if b['roof'] == 'shell':  # amphitheatre band shell roof: a slab rising to the front
        pts = [Vector((p[0], p[1], z0 + H)) for p in P]
        K.prism(P, z0 + H, z0 + H + 0.35, b['roofc'] and lin(b['roofc']) or trim)
        K1.prism(P, z0 + H, z0 + H + 0.35, trim)
        return H
    ridge = H + min(hv * 0.6, 2.6)
    pitched(K, box, z0, H, ridge, roofc, trim, b['roof'] if b['roof'] in ('gable', 'hip') else 'gable', over=0.5)
    pitched(K1, box, z0, H, ridge, roofc, trim, b['roof'] if b['roof'] in ('gable', 'hip') else 'gable', over=0.5)
    return H


def stage(K, K1, b, P, z0, H, wall, trim, signs, main, edges):
    box = obb(P)
    (cx, cy), (ux, uy), (vx, vy), hu, hv = box
    i, L0, Ln, mid = edges[main]
    L = oz(L0, z0)
    # deck, back wall (opposite the front), posts and a flat roof with the sign on its fascia
    K.prism(P, z0 - 0.5, z0 + 1.0, lin('#8a6a4a'), topcol=lin('#a8845c'))
    K1.prism(P, z0 - 0.5, z0 + 1.0, lin('#8a6a4a'))
    dep = 2 * hv
    K.obox(L, 0, Ln, 1.0, H, -dep, -dep + 0.3, wall, BODY, ('h-',))
    for u in (0.2, Ln - 0.2):
        K.obox(L, u - 0.15, u + 0.15, 1.0, H, -0.4, -0.1, trim, BODY, ('h-',))
    K.obox(L, -0.3, Ln + 0.3, H, H + 0.6, -dep - 0.3, 0.3, trim, BODY, ())
    K1.obox(L, -0.3, Ln + 0.3, 1.0, H + 0.6, -dep, 0.3, wall, BODY, ())
    for text, f, size in signs:
        sign_text(K, L, Ln * f, H + 0.15, 0.3, text, size, Ln * 0.95, lin('#7a1c1c'))
    for s in range(4):  # steps up the deck on the front
        K.obox(L, Ln / 2 - 1.2, Ln / 2 + 1.2, -0.5, 1.0 - s * 0.25, 0, 0.35 * (s + 1), lin('#a8845c'), BODY, ('h-',))
    return H


def build(c, shotdir=None):
    for o in list(bpy.context.scene.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    K, K1 = Kit(901, ao=3.0), Kit(902, ao=3.0)
    for b in c['blds']:
        building(K, K1, b)
    name = c['name']
    lod0, lod1 = K.obj(name + '_lod0'), K1.obj(name + '_lod1')
    res = finish(name, [lod0, lod1], tuple(c['anchor']))
    if shotdir:
        lod1.hide_render = True
        r = max(c['ext']) * 0.8 + 25
        for k, (yaw, pitch) in enumerate(((35, 28), (215, 22))):
            p = shotdir + '%s_%d.png' % (name, k)
            lm_preview(p, (0, 0, 5), r, yaw, pitch, (900, 600), 32)
            bpy.ops.render.render(write_still=True)
        lod1.hide_render = False
    return res


argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
shotdir = None
if '--shots' in argv:
    k = argv.index('--shots')
    shotdir = argv[k + 1].rstrip('/') + '/'
    argv = argv[:k] + argv[k + 2:]
    os.makedirs(shotdir, exist_ok=True)
os.makedirs(SRC, exist_ok=True)
for c in J:
    if argv and c['name'] not in argv:
        continue
    print('RESULT', c['name'], build(c, shotdir))
