# Balmy's Quad Cities Casino (Rock Island, 777 Bally Blvd: the real Jumer's / Bally's): assets/models/landmarks/balmys.glb.
# References and what was changed: docs/landmarks-references.md. Uses the kit in landmarks.py; run headless with a runner that
# execs landmarks.py, then this file, renames the default scene to LM_SCENE and calls build('balmys').
# Everything is laid out in game metres (G(x, z)); the plan follows the OSM outline (hotel slab on the diagonal to the
# north-east, casino floor in the middle, event center to the south, the parking garage to the west, the porte-cochere over
# the drive on the north front). Nodes: balmys_lod0 / _lod1, balmys_chase (the bulbs that run round the signs).
# One more material slot than the other landmarks: lm_copper (the colour-shifting copper panels: src/balmys.js).
COPPER = 4
_lm_mat = lm_mat


def lm_mat(name):
    if name != 'lm_copper':
        return _lm_mat(name)
    m = mat(name, (0.8, 0.4, 0.2))
    nt = m.node_tree
    if not nt.nodes.get('vcol'):
        a = nt.nodes.new('ShaderNodeVertexColor'); a.name = 'vcol'; a.layer_name = 'Col'
        nt.links.new(a.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    return m


SCRIPT = [
 [(0.05,1.55),(0.12,1.95),(0.6,2.28),(1.25,2.25),(1.55,1.85),(1.3,1.38),(0.72,1.2)],
 [(0.72,1.2),(1.3,1.15),(1.62,0.68),(1.35,0.12),(0.7,-0.04),(0.12,0.14)],
 [(0.86,2.1),(0.74,1.3),(0.56,0.55),(0.3,-0.02)],
 [(2.95,0.86),(2.6,1.04),(2.18,0.72),(2.1,0.2),(2.4,-0.02),(2.78,0.35),(3.02,1.0)],
 [(3.02,1.0),(2.92,0.4),(3.02,0.02),(3.3,0.12),(3.66,0.85),(3.98,1.75),(3.9,2.24),(3.66,2.0),(3.52,1.1),(3.52,0.3),(3.7,0.0),(3.98,0.14),(4.3,0.7),(4.42,1.0)],
 [(4.42,1.0),(4.34,0.5),(4.26,0.0)],
 [(4.28,0.2),(4.5,0.75),(4.82,1.02),(5.0,0.8),(4.92,0.35),(4.86,0.0)],
 [(4.88,0.2),(5.1,0.75),(5.42,1.02),(5.62,0.8),(5.54,0.3),(5.66,0.0),(5.92,0.14),(6.2,0.7),(6.3,1.0)],
 [(6.3,1.0),(6.2,0.45),(6.3,0.05),(6.62,0.08),(6.92,0.5),(7.06,1.0)],
 [(7.06,1.0),(6.96,0.2),(6.74,-0.6),(6.36,-0.95),(6.12,-0.72),(6.4,-0.3),(7.0,0.05),(7.5,0.5),(7.74,1.02)],
 [(7.74,1.02),(7.84,0.7),(8.06,0.36),(7.9,0.04),(7.5,0.06)],
 [(7.5,2.2),(7.46,1.95),(7.34,1.7)],
 [(0.3,-0.62),(1.6,-0.5),(3.4,-0.52),(5.3,-0.74),(5.9,-0.84)],
]


def smooth(P, n=5):
    """a Catmull-Rom curve through points of any dimension"""
    out = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        for k in range(n):
            t = k / n
            out.append(tuple(0.5 * (2 * p1[a] + (-p0[a] + p2[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t * t
                                    + (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t ** 3) for a in range(len(p1))))
    out.append(tuple(P[-1]))
    return out


def fq(K, L, u0, u1, h0, h1, d, col, m=BODY):
    """a flat rectangle in frame L facing +d, whichever way round the frame runs"""
    K.oface([Vector(L(u0, h0, d)), Vector(L(u1, h0, d)), Vector(L(u1, h1, d)), Vector(L(u0, h1, d))], Vector(L((u0 + u1) / 2, (h0 + h1) / 2, d - 1)), col, m)


def ribbon(K, L, pts, w, d, depth, col, m, sides_=None, off=(0, 0)):
    """a flat band w wide along points (u, h) of frame L, front at d; sides_: the colour of its edges (depth deep)"""
    n, Lf, Rt = len(pts), [], []
    for i in range(n):
        a, b = pts[max(0, i - 1)], pts[min(n - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy) or 1
        ex = w * 0.35 if i in (0, n - 1) else 0
        sx, sy = (dx / l * ex * (1 if i else -1), dy / l * ex * (1 if i else -1))
        px, py = pts[i][0] + sx + off[0], pts[i][1] + sy + off[1]
        k = 0.62 if i in (0, n - 1) else 1
        Lf.append((px - dy / l * w / 2 * k, py + dx / l * w / 2 * k))
        Rt.append((px + dy / l * w / 2 * k, py - dx / l * w / 2 * k))
    for i in range(n - 1):
        q = [Lf[i], Rt[i], Rt[i + 1], Lf[i + 1]]
        c = Vector(L(pts[i][0], pts[i][1], d - 1))
        K.oface([Vector(L(p[0], p[1], d)) for p in q], c, col, m)
        if sides_:
            mid = Vector(L((pts[i][0] + pts[i + 1][0]) / 2 + off[0], (pts[i][1] + pts[i + 1][1]) / 2 + off[1], d - depth / 2))
            for A, B_ in ((Lf[i], Lf[i + 1]), (Rt[i], Rt[i + 1])):
                K.oface([Vector(L(A[0], A[1], d)), Vector(L(B_[0], B_[1], d)), Vector(L(B_[0], B_[1], d - depth)), Vector(L(A[0], A[1], d - depth))], mid, sides_, BODY)


def script(K, L, u, h, s, d, depth=0.3, detail=True):
    """the Balmy's name in lit script: middle of the word at u, baseline at h, one unit = s metres"""
    red, red2, tube = lin('#c2222a'), lin('#7a1018'), lin('#fff0d8')
    for i, st in enumerate(SCRIPT):
        P = [((x - 3.95) * s + u, y * s + h) for x, y in smooth(st, 4 if detail else 2)]
        ribbon(K, L, P, 0.3 * s, d + i * 0.004, depth, red, NEON, red2 if detail else None)
        if detail:
            ribbon(K, L, P, 0.075 * s, d + 0.06 + i * 0.004, 0, tube, NEON)


def arcpts(cx, cy, r, a0, a1, n):
    return [(cx + math.cos(a0 + (a1 - a0) * i / n) * r, cy + math.sin(a0 + (a1 - a0) * i / n) * r) for i in range(n + 1)]


def rounded(P, r, n=5):
    """a polygon with its corners rounded"""
    out, m = [], len(P)
    for i in range(m):
        a, b, c = Vector(P[i - 1]), Vector(P[i]), Vector(P[(i + 1) % m])
        d0, d1 = (a - b).normalized(), (c - b).normalized()
        rr = min(r, (a - b).length * 0.45, (c - b).length * 0.45)
        p0, p1 = b + d0 * rr, b + d1 * rr
        for k in range(n + 1):
            t = k / n
            q = p0 * (1 - t) ** 2 + b * 2 * t * (1 - t) + p1 * t * t
            out.append((q.x, q.y))
    return out


def balmys(render=True):
    global MATS
    anchor = (-2964.0, 7120.0)
    G = g2l(anchor)
    old, MATS = MATS, MATS + ['lm_copper']
    cu = [lin(c) for c in ('#e8873a', '#e07432', '#d9642c', '#cf5226', '#c34422', '#dd7c3a')]
    cu_red, cu_gold = lin('#c23c20'), lin('#e8a24a')
    taupe, taupe2, cream, cream2 = lin('#b0a08a'), lin('#85786a'), lin('#d9cfbd'), lin('#c4b9a5')
    base, steel, dark, gravel = lin('#4c3f3c'), lin('#8d9196'), lin('#25262a'), lin('#8b857a')
    ggold, ggold2, gdark = lin('#a98a4e'), lin('#c9a45c'), lin('#2c3238')
    lit, soffit = lin('#f6d9a0'), lin('#ffe9bd')
    glow_, name_ = lin('#a88f68'), lin('#bfae90')  # broad lit ceilings, and lettering that shouldn't burn out at night
    aqua, pink, gold, white, sun, palm = lin('#28e0d0'), lin('#ff4f9a'), lin('#ffb52e'), lin('#fff4dc'), lin('#ff8a1e'), lin('#30e070')
    K, C = Kit(777), Kit(778, ao=0)  # C: the chasing bulbs
    K1 = Kit(779)
    rnd = K.rnd

    def bulb(p, r=0.09, col=white):
        C.box(p[0] - r, p[0] + r, p[1] - r, p[1] + r, p[2] - r, p[2] + r, col, NEON, ())

    def bulbs(L, pts, d, step=0.55, r=0.08):
        """bulbs along points (u, h) of a frame"""
        acc = 0
        for a, b in zip(pts, pts[1:]):
            l = math.hypot(b[0] - a[0], b[1] - a[1])
            while acc < l:
                t = acc / l
                bulb(L(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, d), r)
                acc += step
            acc -= l

    def cupanels(L, u0, u1, h0, h1, d, step=3.0, ramp=None):
        """copper wall panels: each its own shade; ramp(t) picks the hue along the wall"""
        n = max(1, round(abs(u1 - u0) / step))
        for i in range(n):
            a, b = u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n
            c = ramp((i + 0.5) / n) if ramp else cu[rnd.randrange(6)]
            fq(K, L, a, b, h0, h1, d, scale(c, 0.93 + rnd.random() * 0.14), COPPER)

    def curtain(L, u0, u1, h0, h1, d, cw=1.9, rh=1.65, on=0.6, frame_c=None):
        """a gold glass curtain wall with its mullions"""
        nc, nr = max(1, round(abs(u1 - u0) / cw)), max(1, round((h1 - h0) / rh))
        fc = frame_c or lin('#b9b2a4')
        for i in range(nc):
            for j in range(nr):
                a, b = u0 + (u1 - u0) * i / nc, u0 + (u1 - u0) * (i + 1) / nc
                y0, y1 = h0 + (h1 - h0) * j / nr, h0 + (h1 - h0) * (j + 1) / nr
                lt = rnd.random() < on
                fq(K, L, a, b, y0, y1, d, scale(ggold2 if lt else ggold, 0.8 + rnd.random() * 0.4), LIT if lt else GLASS)
        for i in range(nc + 1):
            a = u0 + (u1 - u0) * i / nc
            K.obox(L, a - 0.04, a + 0.04, h0, h1, d - 0.02, d + 0.1, fc, BODY, ('h-', 'h+', 'd-'))
        for j in range(nr + 1):
            y = h0 + (h1 - h0) * j / nr
            K.obox(L, min(u0, u1), max(u0, u1), y - 0.035, y + 0.035, d - 0.02, d + 0.07, fc, BODY, ('u-', 'u+', 'd-'))

    def strip(L, u0, u1, h0, h1, d, pane=1.6, on=0.4, gl=None, fc=None):
        """a ribbon window: panes, posts, sill and head"""
        n = max(1, round(abs(u1 - u0) / pane))
        fc = fc or lin('#3a3734')
        for i in range(n):
            a, b = u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n
            lt = rnd.random() < on
            fq(K, L, a, b, h0, h1, d, lit if lt else scale(gl or gdark, 0.8 + 0.5 * rnd.random()), LIT if lt else GLASS)
            K.obox(L, a - 0.035, a + 0.035, h0, h1, d - 0.02, d + 0.09, fc, BODY, ('h-', 'h+', 'd-'))
        lo, hi = min(u0, u1), max(u0, u1)
        K.obox(L, lo, hi, h0 - 0.1, h0, d - 0.02, d + 0.16, scale(taupe, 1.15), BODY, ('d-',))
        K.obox(L, lo, hi, h1, h1 + 0.08, d - 0.02, d + 0.12, fc, BODY, ('d-',))

    # ================================================================ the hotel: five storeys on the diagonal
    A_, eu, en, HW, HL = (-2872.8, 7013.8), (-0.7425, 0.6699), (0.6699, 0.7425), 21.0, 94.0

    def HP(s, w):  # hotel plan (s from the north-east end, w across) -> Blender xy
        return G(A_[0] + eu[0] * s + en[0] * w, A_[1] + eu[1] * s + en[1] * w)

    def side(k):  # the long faces: k 0 = north-west (the car park), 1 = south-east; u = s
        s_ = -1 if k == 0 else 1
        return lambda u, h, d: (*HP(u, (0 if k == 0 else HW) + s_ * d), h)
    NE = lambda u, h, d: (*HP(-d, u), h)
    SW = lambda u, h, d: (*HP(HL + d, u), h)
    F0, FH, NF = 4.0, 3.3, 4
    top = F0 + FH * NF
    par = top + 1.35
    ramp = lambda t: mix(cu_gold, cu_red, 0.15 + 0.8 * abs(math.sin(t * 2.4)))
    for k in (0, 1):
        L = side(k)
        fq(K, L, 11, HL, -3, 0.9, 0.12, base)
        K.obox(L, 11, HL, 0.9, 1.0, -0.1, 0.2, scale(base, 1.4), BODY, ('d-',))
        # the gold curtain wall by the end block, the ribbon windows, then the curtain wall and balconies by the casino
        curtain(L, 11, 28, 1.0, top, 0.05)
        fq(K, L, 28, 78, 0.9, F0 + 0.3, 0, taupe2)
        strip(L, 29, 77.5, 1.2, 3.6, 0.05, 1.8, 0.35)
        for f in range(NF):
            y = F0 + FH * f
            topf = f == NF - 1
            fq(K, L, 28, 78, y + 0.3, y + (0.75 if topf else 1.05), 0, taupe)
            fq(K, L, 28, 78, y + (3.2 if topf else 2.85), y + FH + 0.3, 0, taupe if not topf else taupe2)
            if topf:
                strip(L, 28.0, 78, y + 0.75, y + 3.2, 0.02, 1.6, 0.6, ggold, lin('#b9b2a4'))
            else:
                strip(L, 28.0, 78, y + 1.05, y + 2.85, -0.12, 1.6, 0.42)
            K.obox(L, 28, 78, y + 0.28, y + 0.36, -0.02, 0.05, taupe2, BODY, ('d-', 'u-', 'u+'))
        curtain(L, 78, 86, 1.0 if k == 0 else 6, top, 0.05)
        cupanels(L, 86, HL, 9.0, top, 0.25, 2.7)
        fq(K, L, 86, HL, -3, 9.0, 0.02, taupe2)
        for f in range(1 if k else 0, NF):  # the balconies there: dark recesses behind copper rails
            y = F0 + FH * f
            if y < 7:
                continue
            fq(K, L, 87.2, HL - 1.2, y + 1.1, y + 3.0, 0.27, lin('#1b1a1c'), GLASS)
            K.obox(L, 87.0, HL - 1.0, y, y + 1.1, 0.2, 1.3, cu[(f * 2) % 6], COPPER, ('d-',))
            K.rod(L(87.0, y + 1.35, 1.2), L(HL - 1.0, y + 1.35, 1.2), 0.03, steel)
        # the copper parapet along the roof
        for i in range(28):
            a, b = 11 + (HL - 11) * i / 28, 11 + (HL - 11) * (i + 1) / 28
            c = ramp(i / 28)
            K.obox(L, a, b, top, par, -0.35, 0.45, c, COPPER, ('u-', 'u+') if 0 < i < 27 else ())
        K.obox(L, 11, HL, par, par + 0.12, -0.45, 0.55, cu_red, COPPER)
        for i in range(4):  # a line of light under it
            pass
        K.obox(L, 11.2, HL - 0.2, top - 0.12, top - 0.04, 0.1, 0.2, gold, NEON, ('d-',))
        # the curved mast: a tall lit bow standing off the curtain wall, a ring at its top
        bow = [(20.2 + 3.4 * (1 - t) ** 1.7, 20.8 * t, 0.7 + 3.0 * (1 - t) ** 1.6) for t in [i / 16 for i in range(17)]]
        for i in range(16):
            a, b = Vector(L(*bow[i])), Vector(L(*bow[i + 1]))
            K.rod(a, b, 0.42, steel, BODY, 6)
            oa, ob = Vector(L(bow[i][0], bow[i][1], bow[i][2] + 0.4)), Vector(L(bow[i + 1][0], bow[i + 1][1], bow[i + 1][2] + 0.4))
            K.rod(oa, ob, 0.13, mix(aqua, pink, i / 15), NEON, 4)
        for i in range(2, 16, 3):
            K.rod(L(bow[i][0], bow[i][1], 0.05), L(*bow[i]), 0.07, steel, BODY, 4)
        ring = arcpts(bow[16][0], 21.9, 1.25, 0, 2 * math.pi, 20)
        for a, b in zip(ring, ring[1:]):
            K.rod(L(a[0], a[1], 0.8), L(b[0], b[1], 0.8), 0.16, gold, NEON, 5)
    fq(K, SW, 0, HW, 8, top, 0, taupe)
    strip(SW, 3, HW - 3, F0 + FH * 3 + 1.0, F0 + FH * 3 + 2.8, 0.03, 1.6)
    K.obox(SW, -0.45, HW + 0.45, top, par, -0.35, 0.45, cu_red, COPPER)
    K.prism(ccw([HP(4, 0), HP(4, HW), HP(HL, HW), HP(HL, 0)]), top - 0.2, top + 0.12, gravel, sides=False)
    # ---- the end block: balconies with rounded copper fronts wrapped round both corners, a taupe wall between them
    def rim(k, r=3.2, off=0.0, end=11.0):  # plan points round one corner, off metres out
        q = [(-off, 6.2)] + arcpts(r, r, r + off, math.pi, 1.5 * math.pi, 7) + [(end, -off)]
        return [HP(s, w if k == 0 else HW - w) for s, w in q]
    mid = Vector((*HP(5.5, HW / 2), 0))
    for k in (0, 1):
        for f in range(NF + 1):
            y = F0 + FH * f
            O, I = rim(k, off=0.35), rim(k, off=0.05)
            h0, h1 = (y - 0.55, y + 0.7) if f < NF else (y - 0.55, par)
            for i in range(len(O) - 1):
                a, b, c, d = O[i], O[i + 1], I[i + 1], I[i]
                cc = scale(mix(cu_gold, cu[3], 0.25 + 0.5 * i / len(O)), 0.95 + rnd.random() * 0.1)
                ctr = Vector(((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (h0 + h1) / 2))
                V3 = lambda p, z: Vector((p[0], p[1], z))
                K.oface([V3(a, h0), V3(b, h0), V3(b, h1), V3(a, h1)], ctr, cc, COPPER)
                K.oface([V3(d, h0), V3(c, h0), V3(c, h1), V3(d, h1)], ctr, scale(cc, 0.8), COPPER)
                K.oface([V3(a, h1), V3(b, h1), V3(c, h1), V3(d, h1)], ctr, scale(cc, 1.05), COPPER)
                if f < NF:
                    K.rod((*a, h1 + 0.32), (*b, h1 + 0.32), 0.03, steel)
                    if i % 2 == 0:
                        K.rod((*a, h1), (*a, h1 + 0.32), 0.02, steel)
            # floor plate and soffit, and the glass set back behind the balcony
            poly = [HP(s, w if k == 0 else HW - w) for s, w in [(0, 6.2)] + arcpts(3.2, 3.2, 3.2, math.pi, 1.5 * math.pi, 7) + [(11, 0), (11, 6.2)]]
            poly = ccw(poly)
            K.face([(p[0], p[1], y - 0.1) for p in poly], lin('#9a948a'))
            K.face([(p[0], p[1], y - 0.5) for p in poly][::-1], lin('#b9a98e'))
            if f < NF:
                n_ = 5
                W0 = lambda u, h, d, k=k: (*HP(u, (2.0 - d) if k == 0 else HW - 2.0 + d), h)
                N0 = lambda u, h, d, k=k: (*HP(2.0 - d, u if k == 0 else HW - u), h)
                for i in range(n_):
                    u0, u1 = 2.0 + 9 * i / n_, 2.0 + 9 * (i + 1) / n_
                    lt = rnd.random() < 0.55
                    fq(K, W0, u0, u1, y - 0.1, y + 2.8, 0, lit if lt else gdark, LIT if lt else GLASS)
                    K.obox(W0, u0 - 0.05, u0 + 0.05, y - 0.1, y + 2.8, -0.02, 0.1, taupe2, BODY, ('d-', 'h-', 'h+'))
                for i in range(2):
                    lt = rnd.random() < 0.55
                    fq(K, N0, 2.0 + 2.1 * i, 4.1 + 2.1 * i, y - 0.1, y + 2.8, 0, lit if lt else gdark, LIT if lt else GLASS)
        # the ground floor under it
        g0 = [(1.2, 6.2)] + arcpts(3.8, 3.8, 2.6, math.pi, 1.5 * math.pi, 5) + [(11, 1.2)]
        gp = [HP(s, w if k == 0 else HW - w) for s, w in g0]
        for a, b in zip(gp, gp[1:]):
            c = Vector(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 2)) + (mid - Vector((*a, 0))).normalized()
            V3 = lambda p, z: Vector((p[0], p[1], z))
            for z0, z1, col, m in ((-3, 0.9, base, BODY), (0.9, 3.2, lit, LIT), (3.2, 3.5, taupe2, BODY)):
                K.oface([V3(a, z0), V3(b, z0), V3(b, z1), V3(a, z1)], Vector((c.x, c.y, (z0 + z1) / 2)), col, m)
    K.obox(NE, 6.0, 15.0, -3, top + 1.9, -4, 1.0, taupe, BODY, ('h-', 'd-'))
    for h in (3.3, 6.6, 9.9, 13.2, 16.5):
        K.obox(NE, 6.0, 15.0, h - 0.04, h + 0.04, 0.95, 1.03, taupe2, BODY, ('d-', 'u-', 'u+'))
    K.obox(NE, 9.0, 12.0, 0, 2.6, 0.95, 1.25, dark, BODY, ('d-', 'h-'))
    fq(K, NE, 9.2, 10.45, 0.05, 2.4, 1.27, lit, LIT)
    fq(K, NE, 10.55, 11.8, 0.05, 2.4, 1.27, lit, LIT)
    K.obox(NE, 8.4, 12.6, 2.7, 2.95, 0.95, 2.6, cu[1], COPPER, ('d-',))
    # the sun over the river, in relief and neon (the real wall has a swooshed J)
    for r0, r1, col in ((0, 2.05, sun),):
        P = arcpts(10.5, 10.4, r1, 0, math.pi, 18)
        for a, b in zip(P, P[1:]):
            K.oface([Vector(NE(10.5, 10.4, 1.14)), Vector(NE(a[0], a[1], 1.14)), Vector(NE(b[0], b[1], 1.14))], Vector(NE(10.5, 10.8, 0)), col, NEON)
    for i in range(9):
        a = math.pi * (i + 0.5) / 9
        ribbon(K, NE, [(10.5 + math.cos(a) * 2.5, 10.4 + math.sin(a) * 2.5), (10.5 + math.cos(a) * (3.9 if i % 2 else 3.4), 10.4 + math.sin(a) * (3.9 if i % 2 else 3.4))], 0.3, 1.16, 0.14, gold, NEON, sun)
    for j in range(3):
        P = [(7.0 + 7.0 * i / 14, 9.7 - j * 0.95 + 0.22 * math.sin(i * 0.9 + j)) for i in range(15)]
        ribbon(K, NE, P, 0.24, 1.16, 0.14, aqua, NEON, taupe2)
    # ---- the great tilted roof over the end block, two round holes in it, on copper columns
    s0, s1, w0, w1, ty = -6.5, 17.0, -5.0, HW + 5.0, lambda s: 26.2 - (s + 6.5) * 0.2
    TH = 0.9
    def holed(sa, sb, wa, wb, cs, cw, rs, rw):
        """a panel with an oval hole: quads from the oval out to the edge"""
        ang = sorted([2 * math.pi * i / 28 for i in range(28)] + [math.atan2((w - cw) , (s - cs)) % (2 * math.pi) for s in (sa, sb) for w in (wa, wb)])
        def edge(a):
            c, s = math.cos(a), math.sin(a)
            t = min([(q - o) / v for q, o, v in ((sb if c > 0 else sa, cs, c), (wb if s > 0 else wa, cw, s)) if abs(v) > 1e-6])
            return (cs + c * t, cw + s * t)
        for i in range(len(ang)):
            a, b = ang[i], ang[(i + 1) % len(ang)]
            if abs(a - b) < 1e-5:
                continue
            ia, ib = (cs + math.cos(a) * rs, cw + math.sin(a) * rw), (cs + math.cos(b) * rs, cw + math.sin(b) * rw)
            oa, ob = edge(a), edge(b)
            Vp = lambda p, dz: Vector((*HP(p[0], p[1]), ty(p[0]) + dz))
            cc = Vector((*HP((ia[0] + oa[0]) / 2, (ia[1] + oa[1]) / 2), ty((ia[0] + oa[0]) / 2) - TH / 2))
            K.oface([Vp(ia, 0), Vp(ib, 0), Vp(ob, 0), Vp(oa, 0)], cc, gravel, BODY)
            K.oface([Vp(ia, -TH), Vp(ib, -TH), Vp(ob, -TH), Vp(oa, -TH)], cc, cu[(i // 3) % 6], COPPER)
            K.oface([Vp(ia, 0), Vp(ib, 0), Vp(ib, -TH), Vp(ia, -TH)], cc, cu_gold, COPPER)
            K.rod(Vp((cs + math.cos(a) * (rs + 0.25), cw + math.sin(a) * (rw + 0.25)), -TH - 0.05), Vp((cs + math.cos(b) * (rs + 0.25), cw + math.sin(b) * (rw + 0.25)), -TH - 0.05), 0.09, gold, NEON, 4)
    holed(s0, s1, w0, HW / 2, 3.0, 2.6, 3.6, 3.0)
    holed(s0, s1, HW / 2, w1, 3.0, HW - 2.6, 3.6, 3.0)
    E4 = [(s0, w0), (s1, w0), (s1, w1), (s0, w1)]
    ctr = Vector((*HP((s0 + s1) / 2, HW / 2), ty(5) - TH / 2))
    for i in range(4):
        a, b = E4[i], E4[(i + 1) % 4]
        n = 8
        for j in range(n):
            p, q = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for t in (j / n, (j + 1) / n)]
            K.oface([Vector((*HP(*p), ty(p[0]) + 0.05)), Vector((*HP(*q), ty(q[0]) + 0.05)), Vector((*HP(*q), ty(q[0]) - TH - 0.05)), Vector((*HP(*p), ty(p[0]) - TH - 0.05))], ctr, scale(ramp(j / n), 1.0), COPPER)
        for j in range(n * 5):  # bulbs along the edge
            t = (j + 0.5) / (n * 5)
            p = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
            dx, dz = p[0] - (s0 + s1) / 2, p[1] - HW / 2
            o = (0.12 * (1 if dx > 0 else -1) if i in (1, 3) else 0, 0.12 * (1 if dz > 0 else -1) if i in (0, 2) else 0)
            x, y_ = HP(p[0] + o[0], p[1] + o[1])
            bulb((x, y_, ty(p[0]) - TH / 2), 0.1)
    for s, w in ((-0.2, 7.2), (-0.2, HW - 7.2), (9, 2.2), (9, HW - 2.2), (14.5, 5), (14.5, HW - 5)):
        x, y_ = HP(s, w)
        K.cyl(x, y_, 0.42, top - 0.2, ty(s) - TH + 0.05, cu[1], COPPER, 12, top=False)
    ph = ccw([HP(9.5, 6), HP(9.5, HW - 6), HP(24, HW - 6), HP(24, 6)])
    K.prism(ph, top, top + 2.9, steel, topcol=gravel)
    for i, L, Ln, m_ in sides(ph):
        for j in range(5):
            K.obox(L, 0, Ln, top + 0.35 + j * 0.55, top + 0.45 + j * 0.55, 0, 0.06, scale(steel, 0.75), BODY, ('d-',))
    for s in (34, 46, 58, 70, 84):  # plant on the roof
        x, y_ = HP(s, HW / 2 + rnd.uniform(-3, 3))
        K.box(x - 1.6, x + 1.6, y_ - 1.2, y_ + 1.2, top + 0.1, top + 1.7, lin('#b4b6b4'))
        K.cyl(x, y_, 0.8, top + 1.7, top + 1.95, dark, BODY, 10)
    # the name on the roof's edge, both ways
    for k in (0, 1):
        L = side(k)
        s_ = 52.0
        fl = (lambda u, h, d, L=L: L(2 * s_ - u, h, d)) if k == 0 else L
        # (which way the frame reads: u must run to the right as you face it)
        ru = Vector(fl(1, 0, 0)) - Vector(fl(0, 0, 0))
        rd = Vector(fl(0, 0, 1)) - Vector(fl(0, 0, 0))
        if ru.cross(Vector((0, 0, 1))).dot(rd) < 0:
            fl = lambda u, h, d, g=fl: g(2 * s_ - u, h, d)
        for u in (-7.5, -2.5, 2.5, 7.5):
            K.rod(fl(s_ + u, par, -0.1), fl(s_ + u, par + 5.2, -0.1), 0.09, dark)
            K.rod(fl(s_ + u, par, -2.4), fl(s_ + u, par + 4.0, -0.1), 0.07, dark)
        for h in (0.9, 2.6, 4.3):
            K.rod(fl(s_ - 8.6, par + h, -0.1), fl(s_ + 8.6, par + h, -0.1), 0.07, dark)
        script(K, fl, s_, par + 2.0, 2.0, 0.25)
        script(K1, fl, s_, par + 2.0, 2.0, 0.25, detail=False)

    # ================================================================ the casino: low and wide, a curved glass front
    CH = 8.6
    front = [(-3060.0, 7093.1), (-3052.0, 7091.4), (-3013.0, 7087.6)]
    bulge = [(-3010.0, 7087.0), (-3001.5, 7082.4), (-2991.5, 7079.4), (-2981.0, 7078.2), (-2970.5, 7078.6), (-2960.5, 7080.6), (-2951.6, 7083.6)]
    back = [(-2940.0, 7074.6), (-2925.0, 7088.0), (-2922.4, 7095.4), (-2923.4, 7098.5), (-2911.8, 7149.9), (-2937.0, 7155.1), (-3052.0, 7153.0),
            (-3057.2, 7129.9), (-3064.8, 7127.7), (-3069.6, 7122.0), (-3066.5, 7112.8)]
    Cp = [G(*p) for p in front + bulge + back]
    Cp = ccw(Cp)
    roof(K, Cp, CH, gravel)
    cen = Vector((*G(-2985, 7120), 4))
    bset = [Vector(G(*p)) for p in bulge]
    fset = [Vector(G(*p)) for p in front]
    isb = lambda i: any((Vector(Cp[i]) - b).length < 0.01 for b in bset) and any((Vector(Cp[(i + 1) % len(Cp)]) - b).length < 0.01 for b in bset)
    isf = lambda i: any((Vector(Cp[i]) - b).length < 0.01 for b in fset) and any((Vector(Cp[(i + 1) % len(Cp)]) - b).length < 0.01 for b in fset)
    for i, L, Ln, m_ in sides(Cp):
        if isb(i):  # the curved front: dark stone foot, tall glass, the copper band
            fq(K, L, 0, Ln, -3, 0.7, 0.1, base)
            K.obox(L, 0, Ln, 0.7, 0.8, -0.1, 0.2, scale(base, 1.5), BODY, ('d-', 'u-', 'u+'))
            curtain(L, 0, Ln, 0.8, 4.6, 0.0, 2.1, 1.9, 0.9)
            continue
        if isf(i) and Ln > 20:  # the entrance bay is drawn below
            continue
        fq(K, L, 0, Ln, -3, 1.0, 0.12, base)
        fq(K, L, 0, Ln, 1.0, CH - 1.2, 0, taupe if i % 2 else cream2)
        for h in (3.4, 5.6):
            K.obox(L, 0, Ln, h - 0.03, h + 0.03, -0.02, 0.03, scale(taupe, 0.7), BODY, ('d-', 'u-', 'u+'))
        cupanels(L, 0, Ln, CH - 1.2, CH + 0.9, 0.25, 3)
        K.obox(L, 0, Ln, CH + 0.9, CH + 1.0, -0.4, 0.32, cu_red, COPPER, ('d-',))
        K.obox(L, 0, Ln, CH - 1.28, CH - 1.18, 0.0, 0.3, gold, NEON, ('d-',))
        if Ln > 18 and m_[1] < G(0, 7110)[1]:
            for u in range(4, int(Ln) - 3, 8):  # wall lamps
                K.obox(L, u - 0.12, u + 0.12, 3.6, 4.5, 0.02, 0.2, lit, LIT, ('d-',))
    # the bands over the curved glass: a deep copper eyebrow, three lines of neon, the wall over them stepping back
    N = len(bulge)
    def offs(d):  # the curve d metres out
        out = []
        for i in range(N):
            a, b = Vector(bulge[max(0, i - 1)]), Vector(bulge[min(N - 1, i + 1)])
            t = (b - a).normalized()
            out.append((bulge[i][0] + t.y * d, bulge[i][1] - t.x * d))
        return [G(*p) for p in smooth(out, 3)]
    def band(d0, d1, h0, h1, colf, m, K=K, under=None):
        O, I = offs(d1), offs(d0)
        for i in range(len(O) - 1):
            V3 = lambda p, z: Vector((p[0], p[1], z))
            c = V3(((O[i][0] + I[i + 1][0]) / 2, (O[i][1] + I[i + 1][1]) / 2), (h0 + h1) / 2)
            col = colf(i / (len(O) - 1))
            K.oface([V3(O[i], h0), V3(O[i + 1], h0), V3(O[i + 1], h1), V3(O[i], h1)], c, col, m)
            K.oface([V3(O[i], h1), V3(O[i + 1], h1), V3(I[i + 1], h1), V3(I[i], h1)], c, col, m)
            K.oface([V3(O[i], h0), V3(O[i + 1], h0), V3(I[i + 1], h0), V3(I[i], h0)], c, under[0] if under else col, under[1] if under else m)
            if i in (0, len(O) - 2):
                e = 0 if i == 0 else i + 1
                K.oface([V3(O[e], h0), V3(I[e], h0), V3(I[e], h1), V3(O[e], h1)], c, col, m)
    # (Blender's y runs north, so "out" is towards the car park)
    band(-0.3, 3.2, 4.6, 5.3, lambda t: scale(ramp(t), 1.0), COPPER, under=(glow_, NEON))
    band(-0.4, 0.5, 5.3, 6.9, lambda t: scale(mix(cu[0], cu[4], t), 1.0), COPPER)
    band(-1.6, -0.2, 6.9, 8.2, lambda t: scale(mix(cu[4], cu_gold, t), 1.0), COPPER)
    band(-2.6, -1.0, 8.2, 9.8, lambda t: cream, BODY)
    band(-2.7, -0.9, 9.8, 10.1, lambda t: cu_red, COPPER)
    band(0.5, 0.62, 5.55, 5.68, lambda t: pink, NEON)
    band(0.5, 0.62, 6.05, 6.18, lambda t: gold, NEON)
    band(0.5, 0.62, 6.55, 6.68, lambda t: aqua, NEON)
    band(-0.2, -0.08, 7.5, 7.62, lambda t: gold, NEON)
    O = offs(3.3)
    for a, b in zip(O, O[1:]):
        n = max(1, round(math.hypot(b[0] - a[0], b[1] - a[1]) / 0.6))
        for j in range(n):
            t = (j + 0.5) / n
            bulb((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 4.95), 0.1)
    # ---- the entrance bay under the porte-cochere: a wall of glass doors in a copper portal
    e0, e1 = Vector(G(-3052.0, 7091.4)), Vector(G(-3013.0, 7087.6))
    dirn = (e1 - e0).normalized()
    out_ = Vector((dirn.y * -1, dirn.x)) if False else Vector((-dirn.y, dirn.x))
    EL = (e1 - e0).length
    EF = lambda u, h, d: (e0.x + dirn.x * u + out_.x * d, e0.y + dirn.y * u + out_.y * d, h)
    fq(K, EF, 0, EL, -3, 0.05, 0.02, base)
    fq(K, EF, 0, EL, 5.2, CH, 0, taupe)
    cupanels(EF, 0, EL, CH - 1.2, CH + 0.9, 0.25, 3)
    K.obox(EF, 0, EL, CH + 0.9, CH + 1.0, -0.4, 0.32, cu_red, COPPER, ('d-',))
    DC = EL * (3052.0 - 3033.0) / 39.0  # the doors' middle
    for u0, u1 in ((0, DC - 6.2), (DC + 6.2, EL)):
        fq(K, EF, u0, u1, 0.05, 0.7, 0.04, base)
        curtain(EF, u0, u1, 0.7, 5.2, 0.0, 1.9, 2.25, 1.0)
    # the portal: copper jambs and head, a lit reveal, six glass doors with gold pulls and a revolving door in the middle
    for s in (-1, 1):
        K.obox(EF, DC + s * 5.7 - 0.5, DC + s * 5.7 + 0.5, -0.5, 5.6, -0.3, 1.3, cu[2], COPPER, ('h-', 'd-'))
        K.obox(EF, DC + s * 5.1 - 0.05, DC + s * 5.1 + 0.05, 0.1, 3.75, 0.2, 1.25, gold, NEON, ('h-', 'd-'))
    K.obox(EF, DC - 6.2, DC + 6.2, 3.8, 5.25, -0.3, 1.7, cu[0], COPPER, ('d-',))
    fq(K, EF, DC - 5.0, DC + 5.0, 3.0, 4.0, 0.0, glow_, NEON)
    K.text("BALMY'S", lambda u, h, d: EF(2 * DC - u, h, d), DC, 4.12, 1.72, 0.85, name_, NEON, 0.12, bold=0.02, res=1)
    for i in range(24):
        for h in (3.92, 5.12):
            bulb(EF(DC - 6.0 + 12.0 * i / 23, h, 1.76), 0.07)
    for s in (-1, 1):
        for j in range(2):
            u0 = DC + s * (1.7 + j * 1.7)
            lo, hi = min(u0, u0 + s * 1.6), max(u0, u0 + s * 1.6)
            fq(K, EF, lo, hi, 0.05, 2.9, 0.0, lit, LIT)
            for a, b in ((lo, lo + 0.08), (hi - 0.08, hi), ((lo + hi) / 2 - 0.05, (lo + hi) / 2 + 0.05)):
                K.obox(EF, a, b, 0.05, 2.9, -0.02, 0.1, lin('#d9b45a'), BODY, ('d-', 'h-'))
            K.obox(EF, lo, hi, 0.05, 0.3, -0.02, 0.09, lin('#d9b45a'), BODY, ('d-', 'h-'))
            for q in (-0.12, 0.12):
                K.obox(EF, (lo + hi) / 2 + q - 0.02, (lo + hi) / 2 + q + 0.02, 0.9, 1.7, 0.12, 0.17, lin('#f0d080'), BODY, ('d-',))
        K.obox(EF, DC + s * 1.65 - 0.08, DC + s * 1.65 + 0.08, 0.05, 3.0, -0.05, 0.16, dark, BODY, ('d-', 'h-'))
    K.obox(EF, DC - 5.0, DC + 5.0, 2.9, 3.05, -0.05, 0.16, lin('#d9b45a'), BODY, ('d-',))
    x, y_ = EF(DC, 0, 0.1)[:2]  # the revolving door: a glass drum with a gold cap
    for i in range(12):
        a, b = 2 * math.pi * i / 12, 2 * math.pi * (i + 1) / 12
        P = [(x + math.cos(t) * 1.45, y_ + math.sin(t) * 1.45) for t in (a, b)]
        K.face([(*P[0], 0.05), (*P[1], 0.05), (*P[1], 2.7), (*P[0], 2.7)], lit if i % 3 else ggold2, LIT)
        K.box(P[0][0] - 0.04, P[0][0] + 0.04, P[0][1] - 0.04, P[0][1] + 0.04, 0.05, 2.7, lin('#d9b45a'))
    K.cyl(x, y_, 1.6, 2.7, 3.0, lin('#d9b45a'), BODY, 18)
    # ---- the porte-cochere: a rounded copper roof on round columns, a ceiling of light, the big sign on it
    PC = [(-3057.0, 7065.6), (-3018.6, 7057.4), (-3012.6, 7087.0), (-3051.0, 7090.6)]
    Pc = ccw(rounded([G(*p) for p in PC], 6.0, 6))
    zb, zt = 5.3, 6.9
    pcen = Vector((sum(p[0] for p in Pc) / len(Pc), sum(p[1] for p in Pc) / len(Pc), 6))
    K.face([(p[0], p[1], zt) for p in Pc], gravel)
    inner = lambda f: [(pcen.x + (p[0] - pcen.x) * f, pcen.y + (p[1] - pcen.y) * f) for p in Pc]
    rings = [(1.0, 0.86, cu[1], COPPER, zb), (0.86, 0.8, glow_, NEON, zb + 0.12), (0.8, 0.62, cu[3], COPPER, zb + 0.12), (0.62, 0.56, glow_, NEON, zb + 0.25), (0.56, 0.36, cu[0], COPPER, zb + 0.25), (0.36, 0.0, glow_, NEON, zb + 0.4)]
    for f0, f1, col, m, z in rings:
        A, B2 = inner(f0), inner(f1)
        for i in range(len(A)):
            j = (i + 1) % len(A)
            q = [A[i], A[j], B2[j], B2[i]] if f1 > 0 else [A[i], A[j], B2[i]]
            K.oface([Vector((*p, z)) for p in q], Vector((*A[i], z + 3)), col, m)
    for f, z0, z1 in ((0.86, zb, zb + 0.12), (0.62, zb + 0.12, zb + 0.25), (0.36, zb + 0.25, zb + 0.4)):
        A = inner(f)
        for i in range(len(A)):
            j = (i + 1) % len(A)
            K.oface([Vector((*A[i], z0)), Vector((*A[j], z0)), Vector((*A[j], z1)), Vector((*A[i], z1))], Vector((*A[i], z0)) + (Vector((*A[i], 0)) - Vector((pcen.x, pcen.y, 0))).normalized(), gold, NEON)
    for i in range(len(Pc)):
        a, b = Pc[i], Pc[(i + 1) % len(Pc)]
        L, Ln = frame(a, b)
        cc = ramp(i / len(Pc))
        n = max(1, round(Ln / 3))
        for j in range(n):
            u0, u1 = Ln * j / n, Ln * (j + 1) / n
            fq(K, L, u0, u1, zb - 0.1, zt + 0.35, 0.02, scale(cc, 0.93 + rnd.random() * 0.14), COPPER)
        K.quad(lambda u, h, d, L=L, Ln=Ln: L(Ln - u, h, -0.25 - d), 0, Ln, zt, zt + 0.35, 0, cu_red, COPPER)
        K.face([L(0, zt + 0.35, 0.02), L(Ln, zt + 0.35, 0.02), L(Ln, zt + 0.35, -0.25), L(0, zt + 0.35, -0.25)], cu_red, COPPER)
        for h, col in ((zb + 0.12, aqua), (zt + 0.12, pink)):
            K.obox(L, 0, Ln, h - 0.05, h + 0.05, 0.02, 0.12, col, NEON, ('d-', 'u-', 'u+'))
    PF, PL = frame(G(-3018.6, 7057.4), G(-3057.0, 7065.6))  # its north side, reading left to right as you face it
    tst = Vector(PF(0, 0, 1)) - Vector(PF(0, 0, 0))
    if tst.dot(Vector((*G(-3036, 7050), 0)) - Vector((*G(-3036, 7070), 0))) < 0:
        PF, PL = frame(G(-3057.0, 7065.6), G(-3018.6, 7057.4))
    U = PL / 2
    K.text('QUAD CITIES CASINO · HOTEL', PF, U, zb + 0.42, 0.14, 0.95, name_, NEON, 0.1, bold=0.02, res=1)
    # the columns: two rows, clear of the drive
    cols = []
    for t in (0.14, 0.38, 0.62, 0.86):
        for q in (0.12, 0.64):
            a = Vector(PC[0]).lerp(Vector(PC[1]), t)
            b = Vector(PC[3]).lerp(Vector(PC[2]), t)
            cols.append(a.lerp(b, q))
    for p in cols:
        x, y_ = G(p.x, p.y)
        K.cyl(x, y_, 0.75, -1.5, 0.7, base, BODY, 16)
        K.cyl(x, y_, 0.48, 0.7, zb + 0.1, cu[1], COPPER, 16, top=False)
        for h in (0.8, 1.05, 4.6, 4.85):
            K.cyl(x, y_, 0.55, h, h + 0.09, gold if h in (1.05, 4.6) else lin('#d9b45a'), NEON if h in (1.05, 4.6) else BODY, 16)
        K.cyl(x, y_, 0.5, zb - 0.25, zb + 0.1, cu[4], COPPER, 16, r1=1.0, top=False)
    # the sign: a rising sun of gold and orange rays with bulbs round it, the name across it in red script
    SF = lambda u, h, d: PF(U + u, zt + 0.35 + h, d - 1.6)
    R0, R1, nr = 5.2, 9.6, 15
    disc = arcpts(0, 0.5, R0, 0, math.pi, 24)
    for a, b in zip(disc, disc[1:]):
        K.oface([Vector(SF(0, 0.5, 0)), Vector(SF(*a, 0)), Vector(SF(*b, 0))], Vector(SF(0, 2, -1)), lin('#f0a020'), BODY)
        K.oface([Vector(SF(0, 0.5, -0.5)), Vector(SF(*a, -0.5)), Vector(SF(*b, -0.5))], Vector(SF(0, 2, 1)), dark)
    for i in range(nr):
        a0, a1 = math.pi * (i + 0.12) / nr, math.pi * (i + 0.88) / nr
        am, rr = (a0 + a1) / 2, R1 if i % 2 == 0 else R1 - 1.4
        q = [(math.cos(a0) * (R0 + 0.3), 0.5 + math.sin(a0) * (R0 + 0.3)), (math.cos(a1) * (R0 + 0.3), 0.5 + math.sin(a1) * (R0 + 0.3)), (math.cos(am) * rr, 0.5 + math.sin(am) * rr)]
        col = gold if i % 2 == 0 else sun
        c = Vector(SF(math.cos(am) * 7, 0.5 + math.sin(am) * 7, -0.25))
        K.oface([Vector(SF(*p, 0)) for p in q], c, col, BODY)
        ribbon(K, SF, [((q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2), (q[2][0] * 0.94, q[2][1] * 0.94)], 0.09, 0.06, 0, mix(gold, sun, 0.4), NEON)
        K.oface([Vector(SF(*p, -0.5)) for p in q], c, dark)
        for j in range(3):
            A, B2 = q[j], q[(j + 1) % 3]
            K.oface([Vector(SF(*A, 0)), Vector(SF(*B2, 0)), Vector(SF(*B2, -0.5)), Vector(SF(*A, -0.5))], c, scale(col, 0.5))
        bulbs(SF, [q[0], q[2], q[1]], 0.08, 0.5, 0.08)
    for r_ in (4.7, 3.9, 3.1):
        ribbon(K, SF, arcpts(0, 0.55, r_, 0.03, math.pi - 0.03, 22), 0.09, 0.05, 0, [gold, sun, lin('#ff5a2a')][round((4.7 - r_) / 0.8)], NEON)
    bulbs(SF, disc, 0.08, 0.5, 0.1)
    K.obox(SF, -11.0, 11.0, -0.35, 0.6, -0.6, 0.2, cu[4], COPPER, ('h-',))
    bulbs(SF, [(-10.8, 0.12), (10.8, 0.12)], 0.26, 0.55, 0.09)
    script(K, SF, 0, 2.35, 2.35, 0.55, 0.45)
    for u in (-6, -2, 2, 6):  # what holds it up behind
        K.rod(SF(u, 0, -0.6), SF(u, 6 if abs(u) < 5 else 4, -0.55), 0.12, dark)
        K.rod(SF(u, 0, -4.0), SF(u, 5 if abs(u) < 5 else 3.4, -0.6), 0.1, dark)
    # ---- the lantern over the casino floor: a drum and a tapered glass tower with rings of light, a sun on top
    lx, ly = G(-2981.0, 7103.0)
    K.cyl(lx, ly, 11.0, CH - 0.2, CH + 2.6, cream, BODY, 28)
    K.cyl(lx, ly, 11.4, CH + 2.6, CH + 3.3, cu[1], COPPER, 28)
    K.cyl(lx, ly, 11.46, CH + 2.75, CH + 2.9, gold, NEON, 28, top=False)
    K.cyl(lx, ly, 7.4, CH + 3.3, CH + 5.0, taupe, BODY, 24)
    K.cyl(lx, ly, 7.7, CH + 5.0, CH + 5.5, cu[4], COPPER, 24)
    zz = CH + 5.5
    for j in range(6):
        r0, r1 = 5.2 - j * 0.28, 5.2 - (j + 1) * 0.28
        for i in range(20):
            a, b = 2 * math.pi * i / 20, 2 * math.pi * (i + 1) / 20
            K.face([(lx + math.cos(a) * r0, ly + math.sin(a) * r0, zz), (lx + math.cos(b) * r0, ly + math.sin(b) * r0, zz), (lx + math.cos(b) * r1, ly + math.sin(b) * r1, zz + 1.7), (lx + math.cos(a) * r1, ly + math.sin(a) * r1, zz + 1.7)], scale(ggold2, 0.8 + 0.4 * rnd.random()), LIT)
        zz += 1.7
        K.cyl(lx, ly, r1 + 0.22, zz - 0.12, zz + 0.12, mix(sun, pink, j / 5), NEON, 20)
    for i in range(10):
        a = 2 * math.pi * i / 10
        K.rod((lx + math.cos(a) * 5.28, ly + math.sin(a) * 5.28, CH + 5.5), (lx + math.cos(a) * 3.62, ly + math.sin(a) * 3.62, zz), 0.1, steel)
    K.cyl(lx, ly, 5.6, zz + 0.1, zz + 0.7, cu[0], COPPER, 24)
    K.cyl(lx, ly, 2.0, zz + 0.7, zz + 1.5, cu[3], COPPER, 16, r1=0.5)
    K.cyl(lx, ly, 0.16, zz + 1.5, zz + 6.5, steel, BODY, 6)
    K.cyl(lx, ly, 0.3, zz + 6.5, zz + 7.0, lin('#ff3030'), NEON, 6)
    for i in range(44):
        a = 2 * math.pi * i / 44
        bulb((lx + math.cos(a) * 5.7, ly + math.sin(a) * 5.7, zz + 0.4), 0.1)
    # ---- the restaurant at the hotel's foot: a low curved room in copper round dark glass
    Rp = ccw([G(*p) for p in [(-2919.0, 7076.6), (-2914.4, 7079.8), (-2908.4, 7087.2), (-2911.0, 7090.6), (-2914.9, 7093.0), (-2919.5, 7095.0), (-2923.0, 7095.8), (-2930, 7086)]])
    roof(K, Rp, 4.9, gravel)
    for i, L, Ln, m_ in sides(Rp):
        fq(K, L, 0, Ln, -3, 0.8, 0.12, taupe2)
        fq(K, L, 0, Ln, 0.8, 3.5, 0.02, gdark, GLASS)
        n = max(1, round(Ln / 1.8))
        for j in range(n + 1):
            K.obox(L, Ln * j / n - 0.05, Ln * j / n + 0.05, 0.8, 3.5, 0, 0.12, lin('#a39a8c'), BODY, ('d-', 'h-', 'h+'))
        cupanels(L, 0, Ln, 3.5, 5.3, 0.14, 2.2)
        K.obox(L, 0, Ln, 5.3, 5.4, -0.3, 0.24, cu_red, COPPER, ('d-',))
    # ---- the event center: tall pale panels, a copper cap, docks round the back
    EH = 12.6
    Ep = ccw([G(*p) for p in [(-2937.0, 7154.6), (-2931.4, 7181.2), (-2953.2, 7185.8), (-2952.1, 7191.1), (-2957.2, 7192.2), (-2951.8, 7216.3), (-2996.1, 7225.8), (-3002.1, 7196.3), (-3041.2, 7204.9), (-3052.3, 7152.6)]])
    roof(K, Ep, EH, gravel)
    for i, L, Ln, m_ in sides(Ep):
        fq(K, L, 0, Ln, -4, 1.2, 0.14, base)
        n = max(1, round(Ln / 6.0))
        for j in range(n):
            fq(K, L, Ln * j / n, Ln * (j + 1) / n, 1.2, EH - 1.0, 0, scale(cream if j % 2 else cream2, 0.96 + rnd.random() * 0.08))
            if j:
                K.obox(L, Ln * j / n - 0.04, Ln * j / n + 0.04, 1.2, EH - 1.0, -0.02, 0.05, scale(cream2, 0.6), BODY, ('d-', 'h-', 'h+'))
        for h in (4.6, 8.2):
            K.obox(L, 0, Ln, h - 0.05, h + 0.05, -0.02, 0.06, scale(cream2, 0.75), BODY, ('d-', 'u-', 'u+'))
        cupanels(L, 0, Ln, EH - 1.0, EH + 0.6, 0.2, 3)
        K.obox(L, 0, Ln, EH + 0.6, EH + 0.7, -0.4, 0.28, cu_red, COPPER, ('d-',))
        west = m_[0] < G(-3040, 0)[0] and Ln > 30
        if west:  # loading docks
            for j in range(4):
                u = 14 + j * 7
                K.obox(L, u - 2.1, u + 2.1, 1.0, 5.0, 0, 0.3, dark, BODY, ('d-',))
                fq(K, L, u - 1.7, u + 1.7, 1.1, 4.6, 0.33, lin('#c9ccce'))
                for h in (1.9, 2.7, 3.5):
                    K.obox(L, u - 1.7, u + 1.7, h - 0.02, h + 0.02, 0.32, 0.36, steel, BODY, ('d-', 'u-', 'u+'))
                K.obox(L, u - 1.9, u + 1.9, 0.5, 1.0, 0.14, 0.7, lin('#d9b020'), BODY, ('d-',))
                K.obox(L, u - 0.3, u + 0.3, 5.3, 5.5, 0, 0.4, lit, LIT, ('d-',))
        if m_[0] > G(-2945, 0)[0] and Ln > 24:  # its own doors and name on the river side
            fq(K, L, Ln / 2 - 4, Ln / 2 + 4, 0.1, 3.4, 0.05 + 0.12, lit, LIT)
            for j in range(9):
                K.obox(L, Ln / 2 - 4 + j - 0.05, Ln / 2 - 4 + j + 0.05, 0.1, 3.4, 0.1, 0.28, dark, BODY, ('d-', 'h-', 'h+'))
            K.obox(L, Ln / 2 - 5, Ln / 2 + 5, 3.5, 4.1, 0, 2.6, cu[1], COPPER, ('d-',))
            K.text('EVENT CENTER', L, Ln / 2, 5.4, 0.2, 1.3, name_, NEON, 0.12, bold=0.02, res=1)
    for gx, gz in ((-2950, 7110), (-2960, 7128), (-2985, 7132), (-3010, 7118), (-3035, 7110), (-3040, 7135), (-3012, 7140), (-2935, 7135)):
        x, y_ = G(gx, gz)
        K.box(x - 2, x + 2, y_ - 1.4, y_ + 1.4, CH, CH + 1.9, lin('#b4b6b4'))
        K.box(x - 1.2, x + 1.2, y_ - 1.45, y_ + 1.45, CH + 0.3, CH + 1.4, scale(steel, 0.6))
        for q in (-0.9, 0.9):
            K.cyl(x + q, y_, 0.65, CH + 1.9, CH + 2.15, dark, BODY, 10)
    for gx, gz in ((-2965, 7172), (-2985, 7165), (-3020, 7180), (-2975, 7205), (-3030, 7165)):
        x, y_ = G(gx, gz)
        K.box(x - 2.4, x + 2.4, y_ - 1.6, y_ + 1.6, EH, EH + 2.1, lin('#b4b6b4'))
        K.cyl(x, y_, 1.0, EH + 2.1, EH + 2.4, dark, BODY, 12)

    # ================================================================ the parking garage
    Gp = ccw([G(*p) for p in [(-3177.8, 7075.8), (-3195.8, 7129.4), (-3079.4, 7168.1), (-3064.8, 7123.6), (-3066.4, 7112.8)]])
    GL, GF = 5, 3.05
    gin = [((p[0] - sum(q[0] for q in Gp) / 5) * 0.94 + sum(q[0] for q in Gp) / 5, (p[1] - sum(q[1] for q in Gp) / 5) * 0.88 + sum(q[1] for q in Gp) / 5) for p in Gp]
    K.prism(gin, -1, GL * GF - 0.2, lin('#26241f'), top=False)
    K.face([(p[0], p[1], GL * GF) for p in Gp], lin('#8d8a83'))
    for f in range(GL + 1):
        z = f * GF
        if f:
            K.face([(p[0], p[1], z - 0.35) for p in Gp][::-1], lin('#6f6a60'))
        if f < GL:
            K.face([(p[0], p[1], z + 0.02) for p in Gp], lin('#5d5a54'))
    for i, L, Ln, m_ in sides(Gp):
        if Ln < 14:
            fq(K, L, 0, Ln, -3, GL * GF + 1.1, 0.02, cream2)
            continue
        n = max(1, round(Ln / 8.6))
        for f in range(GL + 1):
            z = f * GF
            K.obox(L, 0, Ln, z - 0.4 if f else -3, z + 1.05, -0.3, 0.12, cream if f % 2 else cream2, BODY, ('h-',) if not f else ())
            K.obox(L, 0, Ln, z + 1.05, z + 1.13, -0.34, 0.16, scale(cream2, 0.8), BODY, ('u-', 'u+'))
            if 0 < f:
                K.obox(L, 0.5, Ln - 0.5, z - 0.6, z - 0.52, -4.6, -4.4, white, LIT, ('u-', 'u+', 'h+'))
        for j in range(n + 1):
            u = min(max(Ln * j / n, 0.35), Ln - 0.35)
            K.obox(L, u - 0.35, u + 0.35, -3, GL * GF + 0.4, -0.5, 0.2, cream2, BODY, ('h-',))
        if Ln > 50:  # the copper stair tower and its sign, on the long sides
            for u in (5.0, Ln - 5.0):
                K.obox(L, u - 3.2, u + 3.2, -3, GL * GF + 3.6, -3.5, 0.9, taupe, BODY, ('h-',))
                curtain(L, u - 2.4, u + 2.4, 0.4, GL * GF + 2.2, 0.93, 1.6, 1.52, 0.95)
                K.obox(L, u - 3.5, u + 3.5, GL * GF + 3.6, GL * GF + 4.4, -3.8, 1.2, cu[1], COPPER)
            K.obox(L, Ln / 2 - 9, Ln / 2 + 9, GL * GF - 0.9, GL * GF + 1.9, 0.1, 0.45, cu[3], COPPER, ('d-',))
            K.text('FREE PARKING', L, Ln / 2, GL * GF - 0.2, 0.5, 1.6, name_, NEON, 0.1, bold=0.02, res=1)
    gc = (sum(p[0] for p in Gp) / 5, sum(p[1] for p in Gp) / 5)
    g1, g0 = Vector(G(-3079.4, 7168.1)), Vector(G(-3195.8, 7129.4))
    gx_, gy_ = (g1 - g0).normalized(), Vector(((g0 - g1).normalized().y, (g1 - g0).normalized().x))
    carc = [lin(c) for c in ('#b71c1c', '#eeeeee', '#1f1f1f', '#5d6d7e', '#1e4d8c', '#c0c0c0', '#6b2f1a')]
    RZ = GL * GF
    TF = lambda u, h, d: (gc[0] + gx_.x * u + gy_.x * d, gc[1] + gx_.y * u + gy_.y * d, h)
    for j in range(18):
        for d in (-22.0, -5.0, 5.0, 22.0):
            u = -48 + j * 5.6
            if rnd.random() < 0.3:
                c = carc[rnd.randrange(7)]
                K.obox(TF, u, u + 1.85, RZ + 0.25, RZ + 0.85, d - 2.2, d + 2.2, c)
                K.obox(TF, u + 0.12, u + 1.73, RZ + 0.85, RZ + 1.4, d - 1.2, d + 1.1, gdark, GLASS)
                K.obox(TF, u + 0.14, u + 1.71, RZ + 1.4, RZ + 1.45, d - 1.0, d + 0.9, c)
                for q in (-1.4, 1.4):
                    K.obox(TF, u - 0.02, u + 1.87, RZ, RZ + 0.6, d + q - 0.32, d + q + 0.32, dark)
        for d in (-19.5, 0, 19.5):
            pass
    for j in range(38):
        for d in (-22.0, -5.0, 5.0, 22.0):
            u = -49 + j * 2.75
            K.obox(TF, u - 0.05, u + 0.05, RZ + 0.012, RZ + 0.02, d - 2.5, d + 2.5, lin('#efefe8'), BODY, ('u-', 'u+', 'd-', 'd+', 'h-'))
    for u in (-36, 0, 36):
        a = TF(u, RZ, 0)
        K.cyl(a[0], a[1], 0.3, RZ, RZ + 0.8, cream2, BODY, 10)
        K.cyl(a[0], a[1], 0.1, RZ + 0.8, RZ + 7, dark, BODY, 8)
        for s in (-1, 1):
            K.obox(TF, u + s * 0.9 - 0.45, u + s * 0.9 + 0.45, RZ + 6.9, RZ + 7.1, -0.2, 0.2, dark, BODY, ())
            K.obox(TF, u + s * 0.9 - 0.38, u + s * 0.9 + 0.38, RZ + 6.82, RZ + 6.9, -0.15, 0.15, soffit, LIT, ('h+',))

    # ================================================================ the roadside sign by the interstate ramp
    px, py = G(-3012.0, 6904.0)
    XF = lambda s: (lambda u, h, d: (px + u * s * 0.94 + d * s * 0.342, py - u * s * 0.342 * -1 * -1 + d * s * 0.94, h))
    ea = math.radians(20)
    def XF(s):  # facing north (s 1) / south (s -1), turned a little to the traffic
        ex, ey = -math.cos(ea) * s, math.sin(ea) * s
        dx, dy = -ey if False else math.sin(ea) * s, math.cos(ea) * s
        return lambda u, h, d: (px + ex * u + dx * d, py + ey * u + dy * d, h)
    P1 = XF(1)
    K.obox(P1, -1.5, 1.5, -2, 0.9, -1.1, 1.1, base, BODY, ('h-',))
    K.obox(P1, -1.0, 1.0, 0.9, 17.0, -0.65, 0.65, cu[2], COPPER, ('h-',))
    for h in range(3, 11, 2):
        K.obox(P1, -1.04, 1.04, h, h + 0.14, -0.69, 0.69, gold, NEON, ())
    K.obox(P1, -5.2, 5.2, 10.6, 15.6, -0.75, 0.75, dark, BODY, ())       # the message board (its screens: src/balmys.js)
    K.obox(P1, -5.5, 5.5, 15.6, 16.1, -0.95, 0.95, cu[4], COPPER, ())
    K.obox(P1, -5.5, 5.5, 10.1, 10.6, -0.95, 0.95, cu[4], COPPER, ())
    for s in (1, -1):
        L = XF(s)
        hd = arcpts(0, 16.4, 5.6, 0, math.pi, 20)
        for a, b in zip(hd, hd[1:]):
            K.oface([Vector(L(0, 16.4, 0.4)), Vector(L(*a, 0.4)), Vector(L(*b, 0.4))], Vector(L(0, 18, 0)), lin('#f0a020'), BODY)
            K.oface([Vector(L(*a, 0.4)), Vector(L(*b, 0.4)), Vector(L(*b, 0)), Vector(L(*a, 0))], Vector(L(0, 18, 0.2)), sun)
        for i in range(11):
            a = math.pi * (i + 0.5) / 11
            ribbon(K, L, [(math.cos(a) * 6.1, 16.4 + math.sin(a) * 6.1), (math.cos(a) * (8.4 if i % 2 == 0 else 7.5), 16.4 + math.sin(a) * (8.4 if i % 2 == 0 else 7.5))], 0.55, 0.3, 0.3, gold if i % 2 else sun, BODY, sun)
            ribbon(K, L, [(math.cos(a) * 6.3, 16.4 + math.sin(a) * 6.3), (math.cos(a) * 7.3, 16.4 + math.sin(a) * 7.3)], 0.12, 0.35, 0, gold, NEON)
        for r_ in (5.1, 4.3, 3.5):
            ribbon(K, L, arcpts(0, 16.45, r_, 0.03, math.pi - 0.03, 20), 0.1, 0.46, 0, [gold, sun, lin('#ff5a2a')][round((5.1 - r_) / 0.8)], NEON)
        bulbs(L, hd, 0.5, 0.6, 0.1)
        for h in (10.35, 15.85):
            bulbs(L, [(-5.3, h), (5.3, h)], 1.02, 0.6, 0.1)
        script(K, L, 0, 17.5, 1.62, 0.95, 0.35)
        script(K1, L, 0, 17.5, 1.62, 0.95, detail=False)

    # ================================================================ outside: neon palms, planters, flags, the valet
    def neon_palm(gx, gz, h, lean=0.5, seed=0):
        x, y_ = G(gx, gz)
        r2 = random.Random(seed)
        a = r2.uniform(0, 6.28)
        T = [(x + math.cos(a) * lean * (t ** 2), y_ + math.sin(a) * lean * (t ** 2), h * t) for t in [i / 7 for i in range(8)]]
        K.cyl(x, y_, 0.55, -1, 0.35, base, BODY, 12)
        for i in range(7):
            K.rod(T[i], T[i + 1], 0.17 - 0.008 * i, lin('#7a4a26'), BODY, 7)
            K.cyl(T[i + 1][0], T[i + 1][1], 0.2 - 0.008 * i, T[i + 1][2] - 0.05, T[i + 1][2] + 0.05, gold, NEON, 8)
        tx, ty_, tz = T[7]
        for i in range(9):
            b = 6.283 * i / 9 + r2.uniform(-0.15, 0.15)
            Ln = h * 0.34 + r2.uniform(0, 0.4)
            P = [(tx + math.cos(b) * Ln * t, ty_ + math.sin(b) * Ln * t, tz + Ln * (0.55 * math.sin(t * 2.3) - 0.62 * t * t)) for t in [j / 5 for j in range(6)]]
            for j in range(5):
                K.rod(P[j], P[j + 1], 0.045, palm, NEON, 4)
                s_ = Vector((-math.sin(b), math.cos(b), 0))
                w = 0.5 * math.sin((j + 0.6) / 5.4 * math.pi) + 0.08
                p0, p1 = Vector(P[j]), Vector(P[j + 1])
                for sg in (-1, 1):  # the leaf either side of the tube, seen from both sides
                    q = [p0, p1, p1 + s_ * sg * w * 0.9 + Vector((0, 0, -0.18 * w)), p0 + s_ * sg * w + Vector((0, 0, -0.18 * w))]
                    K.face(q, lin('#1f8a4a'))
                    K.face(q[::-1], lin('#176b3a'))
        for i in range(3):
            K.cyl(tx + math.cos(i * 2.1) * 0.2, ty_ + math.sin(i * 2.1) * 0.2, 0.15, tz - 0.3, tz - 0.05, sun, NEON, 6)
    for i, (gx, gz, h) in enumerate([(-3005.6, 7080.9, 8.5), (-2989.0, 7072.5, 9.5), (-2971.0, 7071.6, 9.0), (-2954.5, 7075.4, 8.0), (-3064.8, 7086.4, 8.2), (-3066.5, 7097.0, 7.4), (-3022.0, 6904.5, 8.0), (-3003.0, 6902.0, 9.0)]):
        neon_palm(gx, gz, h, 0.7, i + 5)
    # flagpoles on the lawn between the hotel and the casino
    for i, (gx, gz) in enumerate(((-2948.0, 7062.0), (-2944.0, 7058.5), (-2940.0, 7055.0))):
        x, y_ = G(gx, gz)
        K.cyl(x, y_, 0.45, -1, 0.25, cream2, BODY, 12)
        K.cyl(x, y_, 0.08, 0.25, 12.0 + (i == 1) * 1.5, steel, BODY, 8, r1=0.05)
        z = 11.8 + (i == 1) * 1.5
        F = lambda u, h, d, x=x, y_=y_, z=z: (x + 0.1 + u, y_ + d + 0.25 * math.sin(u * 1.6), z - h)
        cols_ = [(lin('#b22234'), lin('#f2f2f2')), (lin('#f2f2f2'), lin('#f2f2f2')), (sun, gold)][i]
        for a in range(5):
            for b in range(6):
                col = cols_[b % 2]
                if i == 0 and a < 2 and b < 3:
                    col = lin('#3c3b6e')
                q = [F(a * 0.55, b * 0.28, 0), F((a + 1) * 0.55, b * 0.28, 0), F((a + 1) * 0.55, (b + 1) * 0.28, 0), F(a * 0.55, (b + 1) * 0.28, 0)]
                K.face(q, col)
                K.face(q[::-1], col)
    # raised planters along the curved front and by the doors, the valet stand with its umbrella, brass stanchions
    def planter(gx, gz, r, h=0.55):
        x, y_ = G(gx, gz)
        K.cyl(x, y_, r, -1, h, cu[1], COPPER, 18, top=False)
        K.cyl(x, y_, r + 0.06, h - 0.1, h, cu[4], COPPER, 18, top=True)
        K.cyl(x, y_, r - 0.12, h, h + 0.02, lin('#4a3524'), BODY, 18)
        for i in range(int(16 * r)):
            a, q = rnd.uniform(0, 6.28), math.sqrt(rnd.random()) * (r - 0.35)
            cx, cy = x + math.cos(a) * q, y_ + math.sin(a) * q
            c = [lin('#ff5a36'), lin('#ffb020'), lin('#ff3d7a'), lin('#3f7a34'), lin('#4f8f3a'), lin('#3f7a34')][i % 6]
            K.cyl(cx, cy, 0.17, h, h + 0.3 + rnd.random() * 0.25, c, BODY, 6, r1=0.05)
    for gx, gz, r in ((-3039.5, 7086.9, 0.0), (-2997.5, 7078.0, 1.3), (-2980.5, 7073.6, 1.5), (-2962.6, 7074.6, 1.3)):
        if r:
            planter(gx, gz, r)
    a, b = Vector(PC[0]).lerp(Vector(PC[3]), 0.36), Vector(PC[1]).lerp(Vector(PC[2]), 0.36)
    for t in (0.26, 0.74):  # two round beds between the columns
        p = a.lerp(b, t)
        planter(p.x, p.y, 2.0, 0.6)
        neon_palm(p.x, p.y, 4.3, 0.1, 31)
    v = a.lerp(b, 0.5)
    x, y_ = G(v.x, v.y)
    K.box(x - 0.55, x + 0.55, y_ - 0.35, y_ + 0.35, 0, 1.1, cu[4], COPPER)
    K.box(x - 0.65, x + 0.65, y_ - 0.45, y_ + 0.45, 1.1, 1.18, lin('#d9b45a'))
    K.cyl(x + 0.9, y_, 0.04, 0, 2.7, lin('#d9b45a'), BODY, 6)
    for i in range(10):
        t0, t1 = 6.283 * i / 10, 6.283 * (i + 1) / 10
        K.rod((x + 0.9, y_, 2.9), (x + 0.9 + math.cos(t0) * 1.6, y_ + math.sin(t0) * 1.6, 2.33), 0.015, steel, BODY, 4)
        q = [(x + 0.9, y_, 2.95), (x + 0.9 + math.cos(t0) * 1.6, y_ + math.sin(t0) * 1.6, 2.35), (x + 0.9 + math.cos(t1) * 1.6, y_ + math.sin(t1) * 1.6, 2.35)]
        K.face(q, sun if i % 2 else white)
        K.face([(a, b, h - 0.03) for a, b, h in q[::-1]], scale(sun if i % 2 else white, 0.7))
    VF = lambda u, h, d: (x - u, y_ + 0.35 + d, h)
    K.text('VALET', VF, 0, 0.5, 0.04, 0.32, white, NEON, 0.03, res=1)
    VF2 = lambda u, h, d: (x + u, y_ - 0.35 - d, h)
    K.text('VALET', VF2, 0, 0.5, 0.04, 0.32, white, NEON, 0.03, res=1)
    # a stone path with bollards to the hotel's end door
    for i in range(7):
        x, y_ = HP(-3.5, 1.5 + i * 3.0)
        if 2 <= i <= 4:
            continue
        K.cyl(x, y_, 0.14, -1, 0.95, dark, BODY, 8)
        K.cyl(x, y_, 0.12, 0.95, 1.1, soffit, LIT, 8)

    lod0 = K.obj('balmys_lod0')
    chase = C.obj('balmys_chase')
    # ================================================================ far: the masses, their bands of light and the signs
    HPp = ccw([HP(0, 0), HP(0, HW), HP(HL, HW), HP(HL, 0)])
    K1.prism(HPp, -3, top, taupe, topcol=gravel)
    K1.prism(HPp, top, par, cu[3], COPPER, topcol=gravel)
    for k in (0, 1):
        L = side(k)
        fq(K1, L, 11, 28, 1, top, 0.12, ggold2, LIT)
        fq(K1, L, 78, 86, 6, top, 0.12, ggold, LIT)
        for f in range(NF):
            y = F0 + FH * f
            fq(K1, L, 28, 78, y + 1.0, y + 3.0, 0.12, ggold2 if f == 3 else (lit if f == 1 else gdark), LIT if f in (1, 3) else GLASS)
            K1.obox(L, 0, 11, y - 0.5, y + 0.7, 0, 0.4, cu[0], COPPER, ('d-',))
        K1.rod(L(23.6, 0, 3.7), L(20.2, 21, 0.7), 0.35, aqua, NEON, 4)
        for f in range(NF):
            y = F0 + FH * f
            K1.obox(NE, 0 if k == 0 else 15, 6 if k == 0 else HW, y - 0.5, y + 0.7, 0, 0.4, cu[0], COPPER, ('d-',))
    K1.obox(NE, 6, 15, 0, top + 1.9, -4, 1, taupe, BODY, ('d-',))
    P = [NE(10.5 + math.cos(math.pi * i / 8) * 3.0, 10.4 + math.sin(math.pi * i / 8) * 3.0, 1.2) for i in range(9)]
    K1.oface([Vector(p) for p in P], Vector(NE(10.5, 11, 0)), sun, NEON)
    c4 = [Vector((*HP(*p), ty(p[0]))) for p in E4]
    c5 = [p - Vector((0, 0, TH)) for p in c4]
    K1.oface(c4, ctr, gravel)
    K1.oface(c5, ctr, cu[2], COPPER)
    for i in range(4):
        K1.oface([c4[i], c4[(i + 1) % 4], c5[(i + 1) % 4], c5[i]], ctr, cu[2], COPPER)
    K1.prism(Cp, -3, CH, taupe, topcol=gravel)
    K1.prism(Cp, CH, CH + 0.9, cu[2], COPPER, topcol=gravel)
    band(0.05, 3.2, 4.6, 5.3, lambda t: cu[0], COPPER, K1)
    band(0.05, 0.5, 5.4, 6.7, lambda t: gold, NEON, K1)
    band(-0.2, 0.12, 0.8, 4.6, lambda t: ggold2, LIT, K1)
    fq(K1, EF, 0, EL, 0.7, 4.8, 0.1, ggold2, LIT)
    K1.prism(Pc, zb, zt + 0.35, cu[2], COPPER, topcol=gravel)
    K1.face([(p[0], p[1], zb - 0.02) for p in Pc][::-1], glow_, NEON)
    for p in cols[::3]:
        K1.cyl(*G(p.x, p.y), 0.5, -1, zb, cu[1], COPPER, 5, top=False)
    P = arcpts(0, 0.5, 8.2, 0, math.pi, 10)
    K1.oface([Vector(SF(*p, 0)) for p in P], Vector(SF(0, 2, -1)), lin('#8a5a10'), NEON)
    K1.oface([Vector(SF(*p, -0.1)) for p in P], Vector(SF(0, 2, 1)), dark)
    script(K1, SF, 0, 2.35, 2.35, 0.55, detail=False)
    K1.cyl(lx, ly, 11, CH, CH + 3.3, cream, BODY, 10)
    K1.cyl(lx, ly, 5.2, CH + 3.3, zz, ggold2, LIT, 8, r1=3.5)
    K1.cyl(lx, ly, 5.6, zz, zz + 0.7, cu[0], COPPER, 8)
    K1.prism(Rp, -3, 5.2, cu[3], COPPER, topcol=gravel)
    K1.prism(Ep, -4, EH, cream, topcol=gravel)
    K1.prism(Ep, EH - 0.6, EH + 0.6, cu[2], COPPER, topcol=gravel)
    K1.prism(Gp, -3, GL * GF + 1.0, cream2, topcol=lin('#8d8a83'))
    for i, L, Ln, m_ in sides(Gp):
        if Ln > 14:
            for f in range(GL):
                fq(K1, L, 0.5, Ln - 0.5, f * GF + 1.1, f * GF + 2.6, 0.1, lin('#2a2824'))
    K1.obox(P1, -1.0, 1.0, -2, 17, -0.6, 0.6, cu[2], COPPER, ('h-',))
    K1.obox(P1, -5.5, 5.5, 10.1, 16.1, -0.75, 0.75, dark, BODY, ())
    for s in (1, -1):
        P = arcpts(0, 16.4, 7.4, 0, math.pi, 10)
        K1.oface([Vector(XF(s)(*p, 0.4)) for p in P], Vector(XF(s)(0, 18, -1)), lin('#8a5a10'), NEON)
    lod1 = K1.obj('balmys_lod1')
    res = finish('balmys', [lod0, lod1, chase], anchor)
    res['door'] = [round(v, 2) for v in EF(DC, 0, 1.5)]
    res['pylon'] = (px, py)
    MATS = old
    return res


B['balmys'] = balmys
